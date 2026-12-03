/**
 * AI relevance rating for the "For you" ranking (fork feature).
 *
 * Every few minutes new unread articles are sent in small batches to the
 * cheapest model of the configured summary provider, together with a short
 * interest profile of the reader. The model answers with a 0..10 rating and a
 * few words why; both land in article_relevance and feed into rank.ts.
 *
 * The profile is generated from the headlines the reader actually opened and
 * refreshed weekly, unless the reader edited it (then it is left alone).
 * Token usage is summed per month so the settings page can show the cost.
 */
import { allNamed, getDb } from '../db/connection.js'
import { getSetting, upsertSetting, deleteSetting } from '../db/settings.js'
import { getProvider } from '../providers/llm/index.js'
import { DEFAULT_MODELS, MODELS_BY_PROVIDER, SUB_AGENT_MODELS, TASK_DEFAULTS } from '../../shared/models.js'
import { logger } from '../logger.js'

const log = logger.child('relevance')

export const BATCH_SIZE = 20
export const MAX_PER_RUN = 60
const LOOKBACK_DAYS = 3
const PROFILE_MAX_AGE_DAYS = 7
const PROFILE_MIN_OPENS = 10
const PROFILE_HEADLINES = 150
const EXCERPT_CHARS = 200

/** Settings keys (all in the settings table) */
export const RELEVANCE_KEYS = {
  ai: 'relevance.ai', // 'on' (default) | 'off'
  model: 'relevance.model', // optional override of the provider's cheapest model
  language: 'relevance.language', // language of profile and reasons, default 'de'
  profile: 'relevance.profile',
  profileSource: 'relevance.profile_source', // 'auto' | 'user'
  profileAt: 'relevance.profile_at', // ISO time of the last auto profile
  usage: 'relevance.usage', // JSON MonthlyUsage
} as const

const LANGUAGE_NAMES: Record<string, string> = { de: 'German', en: 'English', fr: 'French', ja: 'Japanese', zh: 'Chinese' }

export interface AiConfig {
  providerName: string
  model: string
}

export interface MonthlyUsage {
  month: string // YYYY-MM
  inputTokens: number
  outputTokens: number
  articles: number
  costUsd: number
}

interface PendingArticle {
  id: number
  title: string
  excerpt: string | null
  feed_name: string
}

export function aiEnabled(): boolean {
  return getSetting(RELEVANCE_KEYS.ai) !== 'off'
}

/** Provider and model for rating, or null when off or no provider is usable. */
export function resolveAiConfig(): AiConfig | null {
  if (!aiEnabled()) return null
  const providerName = getSetting('summary.provider') || TASK_DEFAULTS.summarize.provider
  const model = getSetting(RELEVANCE_KEYS.model)
    || SUB_AGENT_MODELS[providerName]
    || DEFAULT_MODELS[providerName]
    || getSetting('summary.model')
    || ''
  if (!model) return null
  try {
    getProvider(providerName).requireKey()
  } catch {
    return null
  }
  return { providerName, model }
}

function language(): string {
  const code = getSetting(RELEVANCE_KEYS.language) || 'de'
  return LANGUAGE_NAMES[code] ?? code
}

function modelPricing(model: string): [number, number] | null {
  for (const groups of Object.values(MODELS_BY_PROVIDER)) {
    for (const g of groups) {
      const m = g.models.find(x => x.value === model)
      if (m) return m.pricing
    }
  }
  return null
}

export function getUsage(now = new Date()): MonthlyUsage {
  const month = now.toISOString().slice(0, 7)
  try {
    const u = JSON.parse(getSetting(RELEVANCE_KEYS.usage) || '') as MonthlyUsage
    if (u.month === month) return u
  } catch { /* none yet */ }
  return { month, inputTokens: 0, outputTokens: 0, articles: 0, costUsd: 0 }
}

export function recordUsage(model: string, inputTokens: number, outputTokens: number, articles: number, now = new Date()): void {
  const u = getUsage(now)
  const price = modelPricing(model)
  u.inputTokens += inputTokens
  u.outputTokens += outputTokens
  u.articles += articles
  if (price) u.costUsd += (inputTokens * price[0] + outputTokens * price[1]) / 1_000_000
  upsertSetting(RELEVANCE_KEYS.usage, JSON.stringify(u))
}

export function pendingArticles(limit: number): PendingArticle[] {
  return allNamed<PendingArticle>(`
    SELECT a.id, a.title, a.excerpt, f.name AS feed_name
    FROM active_articles a
    JOIN feeds f ON f.id = a.feed_id
    LEFT JOIN article_relevance r ON r.article_id = a.id
    WHERE r.article_id IS NULL
      AND a.seen_at IS NULL
      AND julianday(COALESCE(a.published_at, a.fetched_at)) > julianday('now', @lookback)
    ORDER BY COALESCE(a.published_at, a.fetched_at) DESC
    LIMIT @limit
  `, { lookback: `-${LOOKBACK_DAYS} days`, limit })
}

function oneLine(text: string | null, max: number): string {
  if (!text) return ''
  const s = text.replace(/\s+/g, ' ').trim()
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

export function buildScoringPrompt(profile: string, articles: PendingArticle[], lang: string): { system: string; user: string } {
  const system = `You rate news articles for one reader, so their reader app can show the most interesting ones first.

The reader's interests:
${profile.trim() || '(not known yet; rate by general newsworthiness)'}

For each article give a score from 0 to 10 for how likely this reader wants to read it:
10 = must read, 7 = clearly interesting, 5 = maybe, 2 = probably skip, 0 = not interested.
Judge the topic against the interests, not the fame of the source. Deals, coupons and listicles score low unless they match an interest exactly.
Give a reason of at most 6 words in ${lang} that names the matching interest; leave it empty when the score is below 7.

Answer with a JSON array only, no prose: [{"id": <number>, "score": <0-10>, "reason": "<text>"}]`
  const user = articles
    .map(a => `[${a.id}] (${oneLine(a.feed_name, 40)}) ${oneLine(a.title, 200)}${a.excerpt ? ` — ${oneLine(a.excerpt, EXCERPT_CHARS)}` : ''}`)
    .join('\n')
  return { system, user }
}

/** Ratings from a model answer; tolerant of code fences and surrounding prose, ignores unknown ids. */
export function parseScores(text: string, ids: number[]): Map<number, { score: number; reason: string }> {
  const out = new Map<number, { score: number; reason: string }>()
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start === -1 || end <= start) return out
  let data: unknown
  try {
    data = JSON.parse(text.slice(start, end + 1))
  } catch {
    return out
  }
  if (!Array.isArray(data)) return out
  const wanted = new Set(ids)
  for (const item of data) {
    if (!item || typeof item !== 'object') continue
    const { id, score, reason } = item as { id?: unknown; score?: unknown; reason?: unknown }
    const n = Number(id)
    const s = Number(score)
    if (!wanted.has(n) || !Number.isFinite(s)) continue
    out.set(n, {
      score: Math.max(0, Math.min(10, s)),
      reason: typeof reason === 'string' ? oneLine(reason, 80) : '',
    })
  }
  return out
}

function openedHeadlines(limit: number): string[] {
  return allNamed<{ title: string }>(`
    SELECT a.title FROM active_articles a
    WHERE a.read_at IS NOT NULL OR a.liked_at IS NOT NULL OR a.bookmarked_at IS NOT NULL
    ORDER BY COALESCE(a.read_at, a.liked_at, a.bookmarked_at) DESC
    LIMIT @limit
  `, { limit }).map(r => r.title)
}

/** (Re)generate the interest profile from opened headlines. Returns it, or null if there is too little history. */
export async function generateProfile(cfg: AiConfig, now = new Date()): Promise<string | null> {
  const headlines = openedHeadlines(PROFILE_HEADLINES)
  if (headlines.length < PROFILE_MIN_OPENS) return null
  const provider = getProvider(cfg.providerName)
  const result = await provider.createMessage({
    model: cfg.model,
    maxTokens: 600,
    systemInstruction: `You describe a news reader's interests for a ranking system. Write 6 to 12 short bullet points in ${language()}, each starting with "- ". Be specific: name brands, companies, airlines, products, places and themes that recur. No intro, no generic filler such as "technology news".`,
    messages: [{ role: 'user', content: `Headlines this reader chose to open, newest first:\n${headlines.map(h => `- ${oneLine(h, 160)}`).join('\n')}` }],
  })
  recordUsage(cfg.model, result.inputTokens, result.outputTokens, 0, now)
  const profile = result.text.trim()
  upsertSetting(RELEVANCE_KEYS.profile, profile)
  upsertSetting(RELEVANCE_KEYS.profileSource, 'auto')
  upsertSetting(RELEVANCE_KEYS.profileAt, now.toISOString())
  return profile
}

/** The profile to rate with: the reader's own, a fresh enough auto one, or a newly generated one. */
async function currentProfile(cfg: AiConfig, now: Date): Promise<string> {
  const profile = getSetting(RELEVANCE_KEYS.profile) || ''
  if (getSetting(RELEVANCE_KEYS.profileSource) === 'user') return profile
  const at = Date.parse(getSetting(RELEVANCE_KEYS.profileAt) || '')
  const fresh = profile && Number.isFinite(at) && now.getTime() - at < PROFILE_MAX_AGE_DAYS * 86_400_000
  if (fresh) return profile
  try {
    return (await generateProfile(cfg, now)) ?? profile
  } catch (err) {
    log.warn('Profile generation failed:', err)
    return profile
  }
}

/** Set the reader's own profile; an empty text hands it back to automatic generation. */
export function setUserProfile(text: string): void {
  const t = text.trim()
  if (t) {
    upsertSetting(RELEVANCE_KEYS.profile, t)
    upsertSetting(RELEVANCE_KEYS.profileSource, 'user')
  } else {
    deleteSetting(RELEVANCE_KEYS.profile)
    deleteSetting(RELEVANCE_KEYS.profileAt)
    upsertSetting(RELEVANCE_KEYS.profileSource, 'auto')
  }
}

function storeRatings(batch: PendingArticle[], ratings: Map<number, { score: number; reason: string }>, model: string): void {
  const stmt = getDb().prepare(`
    INSERT INTO article_relevance (article_id, ai_score, ai_reason, model, scored_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(article_id) DO UPDATE SET ai_score = excluded.ai_score, ai_reason = excluded.ai_reason,
      model = excluded.model, scored_at = excluded.scored_at
  `)
  for (const a of batch) {
    const r = ratings.get(a.id)
    // an article the model skipped is stored without score, so it is not sent again
    stmt.run(a.id, r ? r.score : null, r && r.reason ? r.reason : null, model)
  }
}

let running = false

/** Rate up to MAX_PER_RUN new unread articles. Returns what happened, or null when rating is off/unavailable. */
export async function scorePendingArticles(now = new Date()): Promise<{ rated: number; batches: number } | null> {
  if (running) return { rated: 0, batches: 0 }
  const cfg = resolveAiConfig()
  if (!cfg) return null
  running = true
  try {
    const pending = pendingArticles(MAX_PER_RUN)
    if (pending.length === 0) return { rated: 0, batches: 0 }
    const profile = await currentProfile(cfg, now)
    const provider = getProvider(cfg.providerName)
    let rated = 0
    let batches = 0
    for (let i = 0; i < pending.length; i += BATCH_SIZE) {
      const batch = pending.slice(i, i + BATCH_SIZE)
      const prompt = buildScoringPrompt(profile, batch, language())
      const result = await provider.createMessage({
        model: cfg.model,
        maxTokens: 60 * batch.length + 200,
        systemInstruction: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
      })
      const ratings = parseScores(result.text, batch.map(a => a.id))
      storeRatings(batch, ratings, cfg.model)
      recordUsage(cfg.model, result.inputTokens, result.outputTokens, ratings.size, now)
      rated += ratings.size
      batches++
    }
    return { rated, batches }
  } finally {
    running = false
  }
}

export interface RelevanceStatus {
  ai: 'on' | 'off'
  available: boolean
  provider: string | null
  model: string | null
  language: string
  profile: string
  profile_source: 'auto' | 'user'
  profile_at: string | null
  rated_total: number
  pending: number
  usage: MonthlyUsage
}

export function getRelevanceStatus(): RelevanceStatus {
  const cfg = resolveAiConfig()
  const providerName = getSetting('summary.provider') || TASK_DEFAULTS.summarize.provider
  const ratedTotal = (getDb().prepare('SELECT COUNT(*) AS n FROM article_relevance WHERE ai_score IS NOT NULL').get() as { n: number }).n
  return {
    ai: aiEnabled() ? 'on' : 'off',
    available: cfg != null,
    provider: cfg?.providerName ?? providerName,
    model: cfg?.model ?? null,
    language: getSetting(RELEVANCE_KEYS.language) || 'de',
    profile: getSetting(RELEVANCE_KEYS.profile) || '',
    profile_source: getSetting(RELEVANCE_KEYS.profileSource) === 'user' ? 'user' : 'auto',
    profile_at: getSetting(RELEVANCE_KEYS.profileAt) || null,
    rated_total: ratedTotal,
    pending: pendingArticles(1000).length,
    usage: getUsage(),
  }
}
