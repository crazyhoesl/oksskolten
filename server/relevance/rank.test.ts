import { describe, it, expect, beforeEach } from 'vitest'
import { setupTestDb } from '../__tests__/helpers/testDb.js'
import { createFeed, insertArticle, markArticleSeen, recordArticleRead } from '../db.js'
import { titleWords, buildInterestModel, type InterestModel } from './model.js'
import { rankArticles, scoreArticle, type RankCandidate } from './rank.js'

const NOW = Date.parse('2026-12-03T12:00:00Z')

function neutralModel(overrides: Partial<InterestModel> = {}): InterestModel {
  return { openRate: 0.05, feed: new Map(), word: new Map(), wordOpens: new Map(), exposures: 0, opens: 0, ...overrides }
}

function candidate(overrides: Partial<RankCandidate> = {}): RankCandidate {
  return {
    id: 1,
    feed_id: 1,
    title: 'Something happened',
    published_at: '2026-12-03T10:00:00Z',
    similar_count: 0,
    ai_score: null,
    ai_reason: null,
    ...overrides,
  }
}

describe('titleWords', () => {
  it('keeps topic words, drops stopwords, short words, numbers and duplicates', () => {
    expect(titleWords('Lufthansa streicht 2026 die Meilen für Lufthansa-Flüge')).toEqual(['lufthansa', 'streicht', 'meilen', 'flüge'])
    expect(titleWords('The new Apple Watch is here')).toEqual(['apple', 'watch'])
  })
})

describe('scoreArticle / rankArticles', () => {
  it('ranks a source the reader opens often above an average one', () => {
    const model = neutralModel({ feed: new Map([[2, 1.5]]) })
    const ranked = rankArticles([candidate({ id: 1, feed_id: 1 }), candidate({ id: 2, feed_id: 2 })], model, NOW)
    expect(ranked.map(r => r.id)).toEqual([2, 1])
    expect(ranked[0].reasons).toContainEqual({ kind: 'feed' })
  })

  it('ranks titles with words the reader opens above others and names the word', () => {
    const model = neutralModel({ word: new Map([['rolex', 1.2]]), wordOpens: new Map([['rolex', 4]]) })
    const ranked = rankArticles([
      candidate({ id: 1, title: 'Weather report' }),
      candidate({ id: 2, title: 'Rolex Daytona review' }),
    ], model, NOW)
    expect(ranked[0].id).toBe(2)
    expect(ranked[0].reasons).toContainEqual({ kind: 'topic', word: 'rolex' })
  })

  it('a word opened only once ranks but is not shown as a reason', () => {
    const model = neutralModel({ word: new Map([['rolex', 1.2]]), wordOpens: new Map([['rolex', 1]]) })
    const scored = scoreArticle(candidate({ title: 'Rolex Daytona review' }), model, NOW)
    expect(scored.score).toBeGreaterThan(0.5)
    expect(scored.reasons).toEqual([])
  })

  it('caps near-identical deal roundups instead of counting dozens of sources', () => {
    const few = scoreArticle(candidate({ similar_count: 4 }), neutralModel(), NOW)
    const many = scoreArticle(candidate({ similar_count: 24 }), neutralModel(), NOW)
    expect(many.score).toBe(few.score)
    expect(many.reasons).toEqual([])
  })

  it('a story covered by several feeds rises and says how many sources', () => {
    const ranked = rankArticles([candidate({ id: 1 }), candidate({ id: 2, similar_count: 3 })], neutralModel(), NOW)
    expect(ranked[0].id).toBe(2)
    expect(ranked[0].reasons).toContainEqual({ kind: 'sources', count: 4 })
  })

  it('a high AI rating outweighs a plain article, a low one sinks it', () => {
    const ranked = rankArticles([
      candidate({ id: 1, ai_score: 2 }),
      candidate({ id: 2 }),
      candidate({ id: 3, ai_score: 9, ai_reason: 'Miles & More changes' }),
    ], neutralModel(), NOW)
    expect(ranked.map(r => r.id)).toEqual([3, 2, 1])
    expect(ranked[0].reasons[0]).toEqual({ kind: 'ai', text: 'Miles & More changes' })
  })

  it('older articles sink', () => {
    const fresh = scoreArticle(candidate({ published_at: '2026-12-03T11:00:00Z' }), neutralModel(), NOW)
    const old = scoreArticle(candidate({ published_at: '2026-11-28T11:00:00Z' }), neutralModel(), NOW)
    expect(fresh.score).toBeGreaterThan(old.score)
  })

  it('shows at most two reasons and none for a plain article', () => {
    const model = neutralModel({ feed: new Map([[1, 1.5]]), word: new Map([['rolex', 1.2]]), wordOpens: new Map([['rolex', 3]]) })
    const busy = scoreArticle(candidate({ title: 'Rolex news', similar_count: 2, ai_score: 9, ai_reason: 'Uhren' }), model, NOW)
    expect(busy.reasons).toHaveLength(2)
    expect(scoreArticle(candidate(), neutralModel(), NOW).reasons).toEqual([])
  })

  it('ties go to the newer article', () => {
    const ranked = rankArticles([
      candidate({ id: 1, published_at: '2026-12-03T09:00:00Z' }),
      candidate({ id: 2, published_at: '2026-12-03T09:00:00Z' }),
    ], neutralModel({}), NOW)
    expect(ranked.map(r => r.id)).toEqual([2, 1])
  })
})

describe('buildInterestModel', () => {
  beforeEach(() => setupTestDb())

  it('learns which feeds the reader opens', () => {
    const liked = createFeed({ name: 'Uhren', url: 'https://uhren.example' })
    const skipped = createFeed({ name: 'Wetter', url: 'https://wetter.example' })
    const recent = new Date(Date.now() - 86_400_000).toISOString()
    for (let i = 0; i < 10; i++) {
      const a = insertArticle({ feed_id: liked.id, title: `Uhr Modell ${i}`, url: `https://uhren.example/${i}`, published_at: recent })
      recordArticleRead(a)
      const b = insertArticle({ feed_id: skipped.id, title: `Regen Prognose ${i}`, url: `https://wetter.example/${i}`, published_at: recent })
      markArticleSeen(b, true)
    }
    const model = buildInterestModel()
    expect(model.exposures).toBe(20)
    expect(model.opens).toBe(10)
    expect(model.feed.get(liked.id)!).toBeGreaterThan(0)
    expect(model.feed.get(skipped.id)!).toBeLessThan(0)
  })

  it('measures words beyond their source: a favourite feed\'s filler words stay neutral', () => {
    // one mixed tech feed: "lufthansa" titles get opened, "samsung" ones not;
    // "news" appears in every title of a feed that is always opened
    const tech = createFeed({ name: 'Tech', url: 'https://tech.example' })
    const miles = createFeed({ name: 'Miles', url: 'https://miles.example' })
    const recent = new Date(Date.now() - 86_400_000).toISOString()
    for (let i = 0; i < 8; i++) {
      recordArticleRead(insertArticle({ feed_id: tech.id, title: `Lufthansa Streik ${i}`, url: `https://tech.example/l${i}`, published_at: recent }))
      markArticleSeen(insertArticle({ feed_id: tech.id, title: `Samsung Galaxy ${i}`, url: `https://tech.example/s${i}`, published_at: recent }), true)
    }
    // a well-liked source: half of its 30 articles opened, all titled "... News"
    for (let i = 0; i < 30; i++) {
      const id = insertArticle({ feed_id: miles.id, title: `Meilen News ${i}`, url: `https://miles.example/${i}`, published_at: recent })
      if (i % 2 === 0) recordArticleRead(id)
      else markArticleSeen(id, true)
    }
    for (let i = 0; i < 30; i++) {
      markArticleSeen(insertArticle({ feed_id: createFeed({ name: `F${i}`, url: `https://f${i}.example` }).id, title: `Wetter Bericht ${i}`, url: `https://f${i}.example/a`, published_at: recent }), true)
    }
    const model = buildInterestModel()
    expect(model.word.get('lufthansa')!).toBeGreaterThan(0.3)
    expect(model.word.get('samsung')!).toBeLessThan(0)
    expect(Math.abs(model.word.get('news') ?? 0)).toBeLessThan(0.3)
    expect(model.wordOpens.get('lufthansa')).toBe(8)
  })

  it('is neutral without any history', () => {
    const model = buildInterestModel()
    expect(model.exposures).toBe(0)
    expect(model.feed.size).toBe(0)
    expect(Number.isFinite(model.openRate)).toBe(true)
  })
})
