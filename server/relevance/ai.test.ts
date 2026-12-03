import { describe, it, expect, beforeEach, vi } from 'vitest'

const { fakeProvider } = vi.hoisted(() => ({
  fakeProvider: {
    name: 'anthropic',
    requireKey: vi.fn(),
    createMessage: vi.fn(),
    streamMessage: vi.fn(),
  },
}))

vi.mock('../providers/llm/index.js', () => ({
  getProvider: () => fakeProvider,
}))

import { setupTestDb } from '../__tests__/helpers/testDb.js'
import { createFeed, insertArticle, recordArticleRead, getSetting, upsertSetting, getDb } from '../db.js'
import {
  buildScoringPrompt, parseScores, scorePendingArticles, generateProfile, setUserProfile,
  getUsage, getRelevanceStatus, resolveAiConfig, BATCH_SIZE,
} from './ai.js'

function seedFeed() {
  return createFeed({ name: 'Meilen', url: `https://m${Math.random()}.example` })
}

function seedArticle(feedId: number, title = 'Lufthansa ändert Meilen', hoursAgo = 2) {
  return insertArticle({
    feed_id: feedId,
    title,
    url: `https://example.com/${Math.random()}`,
    published_at: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
  })
}

function relevanceRows() {
  return getDb().prepare('SELECT article_id, ai_score, ai_reason, model FROM article_relevance ORDER BY article_id').all() as
    { article_id: number; ai_score: number | null; ai_reason: string | null; model: string }[]
}

beforeEach(() => {
  setupTestDb()
  fakeProvider.requireKey.mockReset()
  fakeProvider.createMessage.mockReset()
})

describe('parseScores', () => {
  it('reads a JSON array, also inside code fences and prose', () => {
    const text = 'Here you go:\n```json\n[{"id": 1, "score": 8, "reason": "Miles & More"}, {"id": 2, "score": 3, "reason": ""}]\n```'
    const r = parseScores(text, [1, 2])
    expect(r.get(1)).toEqual({ score: 8, reason: 'Miles & More' })
    expect(r.get(2)).toEqual({ score: 3, reason: '' })
  })

  it('clamps scores, ignores unknown ids and garbage', () => {
    const r = parseScores('[{"id":1,"score":14},{"id":99,"score":5},{"id":2,"score":"x"},null]', [1, 2])
    expect(r.get(1)?.score).toBe(10)
    expect(r.has(99)).toBe(false)
    expect(r.has(2)).toBe(false)
  })

  it('returns nothing for a non-JSON answer', () => {
    expect(parseScores('Sorry, I cannot help with that.', [1]).size).toBe(0)
  })
})

describe('buildScoringPrompt', () => {
  it('lists every article with id, source and title, and asks for the reason language', () => {
    const p = buildScoringPrompt('- Vielflieger', [
      { id: 7, title: 'Neue Lounge in Frankfurt', excerpt: 'Die Lufthansa eröffnet …', feed_name: 'Meilen' },
    ], 'German')
    expect(p.user).toContain('[7] (Meilen) Neue Lounge in Frankfurt — Die Lufthansa eröffnet …')
    expect(p.system).toContain('- Vielflieger')
    expect(p.system).toContain('in German')
  })
})

describe('scorePendingArticles', () => {
  it('rates new unread articles, stores score and reason, and counts usage', async () => {
    const feed = seedFeed()
    const a = seedArticle(feed.id, 'Lufthansa ändert Meilen')
    const b = seedArticle(feed.id, 'Gutscheincode für Staubsauger')
    upsertSetting('relevance.profile', '- Vielflieger')
    upsertSetting('relevance.profile_source', 'user')
    fakeProvider.createMessage.mockResolvedValue({
      text: JSON.stringify([{ id: a, score: 9, reason: 'Lufthansa-Meilen' }, { id: b, score: 1, reason: '' }]),
      inputTokens: 1000,
      outputTokens: 200,
    })

    const result = await scorePendingArticles()

    expect(result).toEqual({ rated: 2, batches: 1 })
    expect(relevanceRows()).toEqual([
      { article_id: a, ai_score: 9, ai_reason: 'Lufthansa-Meilen', model: 'claude-haiku-4-5-20251001' },
      { article_id: b, ai_score: 1, ai_reason: null, model: 'claude-haiku-4-5-20251001' },
    ])
    const usage = getUsage()
    expect(usage.inputTokens).toBe(1000)
    expect(usage.articles).toBe(2)
    // Haiku 4.5: $1 / $5 per million tokens
    expect(usage.costUsd).toBeCloseTo(0.002, 6)
  })

  it('does not send an article twice, even if the model skipped it', async () => {
    const feed = seedFeed()
    seedArticle(feed.id)
    upsertSetting('relevance.profile_source', 'user')
    fakeProvider.createMessage.mockResolvedValue({ text: '[]', inputTokens: 10, outputTokens: 2 })
    await scorePendingArticles()
    await scorePendingArticles()
    expect(fakeProvider.createMessage).toHaveBeenCalledTimes(1)
    expect(relevanceRows()[0].ai_score).toBeNull()
  })

  it('splits into batches', async () => {
    const feed = seedFeed()
    for (let i = 0; i < BATCH_SIZE + 5; i++) seedArticle(feed.id, `Artikel ${i}`)
    upsertSetting('relevance.profile_source', 'user')
    fakeProvider.createMessage.mockResolvedValue({ text: '[]', inputTokens: 10, outputTokens: 2 })
    const result = await scorePendingArticles()
    expect(result?.batches).toBe(2)
  })

  it('leaves out read and old articles', async () => {
    const feed = seedFeed()
    const read = seedArticle(feed.id, 'schon gelesen')
    recordArticleRead(read)
    seedArticle(feed.id, 'zu alt', 24 * 5)
    upsertSetting('relevance.profile_source', 'user')
    const result = await scorePendingArticles()
    expect(result).toEqual({ rated: 0, batches: 0 })
    expect(fakeProvider.createMessage).not.toHaveBeenCalled()
  })

  it('does nothing when switched off or without a usable key', async () => {
    seedArticle(seedFeed().id)
    upsertSetting('relevance.ai', 'off')
    expect(await scorePendingArticles()).toBeNull()
    upsertSetting('relevance.ai', 'on')
    fakeProvider.requireKey.mockImplementation(() => { throw new Error('no key') })
    expect(resolveAiConfig()).toBeNull()
    expect(await scorePendingArticles()).toBeNull()
    expect(fakeProvider.createMessage).not.toHaveBeenCalled()
  })
})

describe('interest profile', () => {
  function seedOpened(n: number) {
    const feed = seedFeed()
    for (let i = 0; i < n; i++) recordArticleRead(seedArticle(feed.id, `Miles & More Aktion ${i}`, 48))
  }

  it('is generated from opened headlines before the first rating', async () => {
    seedOpened(12)
    seedArticle(seedFeed().id, 'Neu und ungelesen')
    fakeProvider.createMessage
      .mockResolvedValueOnce({ text: '- Vielflieger, Miles & More', inputTokens: 500, outputTokens: 40 })
      .mockResolvedValueOnce({ text: '[]', inputTokens: 100, outputTokens: 5 })
    await scorePendingArticles()
    expect(getSetting('relevance.profile')).toBe('- Vielflieger, Miles & More')
    expect(getSetting('relevance.profile_source')).toBe('auto')
    const profileCall = fakeProvider.createMessage.mock.calls[0][0]
    expect(profileCall.messages[0].content).toContain('Miles & More Aktion')
    expect(fakeProvider.createMessage.mock.calls[1][0].systemInstruction).toContain('- Vielflieger, Miles & More')
  })

  it('needs at least 10 opened articles', async () => {
    seedOpened(3)
    expect(await generateProfile({ providerName: 'anthropic', model: 'claude-haiku-4-5-20251001' })).toBeNull()
    expect(fakeProvider.createMessage).not.toHaveBeenCalled()
  })

  it('a profile the reader wrote is never overwritten', async () => {
    seedOpened(12)
    seedArticle(seedFeed().id)
    setUserProfile('- Uhren, besonders Rolex')
    fakeProvider.createMessage.mockResolvedValue({ text: '[]', inputTokens: 1, outputTokens: 1 })
    await scorePendingArticles()
    expect(getSetting('relevance.profile')).toBe('- Uhren, besonders Rolex')
    expect(fakeProvider.createMessage).toHaveBeenCalledTimes(1) // only the rating, no profile run
  })

  it('an empty text hands the profile back to automatic generation', () => {
    setUserProfile('- Uhren')
    setUserProfile('   ')
    const status = getRelevanceStatus()
    expect(status.profile).toBe('')
    expect(status.profile_source).toBe('auto')
  })
})
