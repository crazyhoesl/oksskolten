/**
 * "For you" ranking (fork feature): orders articles by how interesting they
 * probably are to the reader, and says why.
 *
 * score =  FEED  * feed weight          (reader opens this source often)
 *        + TOPIC * title-word weight    (reader opens titles with these words)
 *        + SOURCES * ln(1 + other feeds covering the same story)
 *        + AI    * (ai_score - 5) / 2.5 (model's 0..10 rating vs. the profile)
 *        - AGE   * days since publication
 *
 * The weights are deliberately simple and visible here; they are tuned by
 * looking at real lists, not learned.
 */
import type { RelevanceReason } from '../../shared/types.js'
import { titleWords, type InterestModel } from './model.js'

export const RANK_WEIGHTS = {
  FEED: 0.7,
  TOPIC: 0.7,
  SOURCES: 0.5,
  AI: 1.0,
  AGE_PER_DAY: 0.3,
} as const

/** Thresholds for showing a reason on the card */
const SHOW_AI_FROM = 7
const SHOW_FEED_FROM = 0.4
const SHOW_TOPIC_FROM = 0.5
/** A word only becomes a visible reason after the reader opened it this often */
const SHOW_TOPIC_MIN_OPENS = 2
/** Near-identical titles (deal roundups) can match dozens of articles; beyond this it says nothing more */
const MAX_COUNTED_SOURCES = 4
const MAX_REASONS = 2

export interface RankCandidate {
  id: number
  feed_id: number
  title: string
  published_at: string | null
  fetched_at?: string | null
  similar_count: number
  ai_score: number | null
  ai_reason: string | null
}

export interface Scored {
  id: number
  score: number
  reasons: RelevanceReason[]
}

function parseTime(ts: string | null | undefined): number | null {
  if (!ts) return null
  // SQLite datetime('now') has no zone and means UTC
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(ts) ? ts.replace(' ', 'T') + 'Z' : ts
  const t = Date.parse(iso)
  return Number.isNaN(t) ? null : t
}

export function scoreArticle(a: RankCandidate, model: InterestModel, now: number): Scored {
  const feedW = model.feed.get(a.feed_id) ?? 0

  const words = titleWords(a.title)
    .map(w => ({ w, v: model.word.get(w) }))
    .filter((x): x is { w: string; v: number } => x.v !== undefined)
    .sort((x, y) => y.v - x.v)
  const top = words.slice(0, 2)
  const topicW = top.length > 0 ? top.reduce((n, x) => n + x.v, 0) / top.length : 0

  const sources = Math.log1p(Math.min(MAX_COUNTED_SOURCES, Math.max(0, a.similar_count)))
  const ai = a.ai_score != null ? (a.ai_score - 5) / 2.5 : 0

  const published = parseTime(a.published_at) ?? parseTime(a.fetched_at) ?? now
  const ageDays = Math.max(0, (now - published) / 86_400_000)

  const score = RANK_WEIGHTS.FEED * feedW
    + RANK_WEIGHTS.TOPIC * topicW
    + RANK_WEIGHTS.SOURCES * sources
    + RANK_WEIGHTS.AI * ai
    - RANK_WEIGHTS.AGE_PER_DAY * ageDays

  const reasons: RelevanceReason[] = []
  if (a.ai_score != null && a.ai_score >= SHOW_AI_FROM && a.ai_reason) {
    reasons.push({ kind: 'ai', text: a.ai_reason })
  }
  const shownTopic = top.find(x => x.v >= SHOW_TOPIC_FROM && (model.wordOpens.get(x.w) ?? 0) >= SHOW_TOPIC_MIN_OPENS)
  if (shownTopic) reasons.push({ kind: 'topic', word: shownTopic.w })
  if (a.similar_count >= 1 && a.similar_count <= MAX_COUNTED_SOURCES * 2) reasons.push({ kind: 'sources', count: a.similar_count + 1 })
  if (feedW >= SHOW_FEED_FROM) reasons.push({ kind: 'feed' })

  return { id: a.id, score, reasons: reasons.slice(0, MAX_REASONS) }
}

/** Highest score first; ties go to the newer article. */
export function rankArticles(candidates: RankCandidate[], model: InterestModel, now = Date.now()): Scored[] {
  const published = new Map(candidates.map(c => [c.id, parseTime(c.published_at) ?? 0]))
  return candidates
    .map(c => scoreArticle(c, model, now))
    .sort((x, y) => (y.score - x.score) || ((published.get(y.id) ?? 0) - (published.get(x.id) ?? 0)) || (y.id - x.id))
}
