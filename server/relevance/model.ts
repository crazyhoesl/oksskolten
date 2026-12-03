/**
 * Personal interest model for the "For you" ranking (fork feature).
 *
 * Oksskolten has one reader, so there is no crowd to learn from. What it does
 * know is which articles that reader saw and which ones they opened. From the
 * last WINDOW_DAYS it derives two sets of weights:
 *
 *   - per feed:  does the reader open this source more often than average?
 *   - per word:  do titles with this word get opened more often than average?
 *
 * Feed weights are smoothed log-ratios against the reader's overall open
 * rate: 0 = average, > 0 = opened more often, < 0 = skipped more often.
 *
 * Word weights are measured *beyond the source*: a word's opens are compared
 * with what its feeds would predict anyway. Otherwise every frequent word of a
 * favourite feed ("cent", "dezember" in a miles blog) would look like an
 * interest. Smoothing (FEED_PRIOR exposures, WORD_PRIOR expected opens) keeps
 * a single click from turning a feed or word into a favourite.
 */
import { allNamed } from '../db/connection.js'

const WINDOW_DAYS = 90
const FEED_PRIOR = 20
const WORD_PRIOR = 2
const MIN_WORD_EXPOSURES = 5
const MAX_WEIGHT = 2
const CACHE_TTL_MS = 10 * 60 * 1000

export interface InterestModel {
  /** Share of seen articles the reader opened */
  openRate: number
  feed: Map<number, number>
  word: Map<string, number>
  /** How often the reader opened an article with this word (for showing it as a reason) */
  wordOpens: Map<string, number>
  exposures: number
  opens: number
}

// Short, frequent words carry no topic. German, English and French, the
// languages of the feeds this fork is used with.
const STOPWORDS = new Set([
  // de
  'aber', 'alle', 'als', 'also', 'auch', 'auf', 'aus', 'bei', 'beim', 'bis', 'dann', 'das', 'dass', 'dem', 'den',
  'der', 'des', 'die', 'dies', 'diese', 'dieser', 'doch', 'durch', 'eine', 'einem', 'einen', 'einer', 'eines',
  'für', 'gegen', 'gibt', 'hat', 'haben', 'ihr', 'ihre', 'im', 'immer', 'ist', 'jetzt', 'kann', 'kein', 'keine',
  'mehr', 'mit', 'nach', 'neue', 'neuen', 'neuer', 'neues', 'nicht', 'noch', 'nur', 'oder', 'ohne', 'schon',
  'sein', 'seine', 'sich', 'sie', 'sind', 'so', 'soll', 'über', 'um', 'und', 'uns', 'unter', 'vom', 'von', 'vor',
  'war', 'was', 'weil', 'wenn', 'wer', 'wie', 'wieder', 'will', 'wird', 'wir', 'zum', 'zur', 'zwei', 'jahr', 'jahre',
  // en
  'about', 'after', 'all', 'also', 'and', 'are', 'before', 'but', 'can', 'could', 'from', 'for', 'get', 'gets',
  'has', 'have', 'here', 'how', 'into', 'its', 'just', 'more', 'new', 'not', 'now', 'off', 'one', 'only', 'our',
  'out', 'over', 'says', 'than', 'that', 'the', 'their', 'there', 'these', 'they', 'this', 'what', 'when',
  'which', 'while', 'who', 'why', 'will', 'with', 'you', 'your', 'year', 'years',
  // fr
  'avec', 'ces', 'cette', 'dans', 'des', 'elle', 'est', 'les', 'leur', 'mais', 'nous', 'par', 'pas', 'plus',
  'pour', 'qui', 'que', 'sans', 'ses', 'son', 'sont', 'sur', 'une', 'vous',
])

/** Lower-cased topic words of a title: letters and digits, at least 3 long, no stopwords, no duplicates. */
export function titleWords(title: string): string[] {
  const words = title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(w => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w))
  return [...new Set(words)]
}

function weight(opens: number, exposures: number, prior: number, openRate: number): number {
  const smoothed = (opens + prior * openRate) / (exposures + prior)
  const w = Math.log(smoothed / openRate)
  return Math.max(-MAX_WEIGHT, Math.min(MAX_WEIGHT, w))
}

export function buildInterestModel(): InterestModel {
  const rows = allNamed<{ feed_id: number; title: string; opened: number }>(`
    SELECT a.feed_id, a.title,
           (a.read_at IS NOT NULL OR a.liked_at IS NOT NULL OR a.bookmarked_at IS NOT NULL) AS opened
    FROM active_articles a
    WHERE a.seen_at IS NOT NULL
      AND julianday(COALESCE(a.published_at, a.fetched_at)) > julianday('now', @window)
  `, { window: `-${WINDOW_DAYS} days` })

  const exposures = rows.length
  const opens = rows.reduce((n, r) => n + (r.opened ? 1 : 0), 0)
  // Laplace-smoothed so an empty history gives a neutral model, not NaN
  const openRate = (opens + 1) / (exposures + 2)

  const feedCounts = new Map<number, { o: number; e: number }>()
  for (const r of rows) {
    const f = feedCounts.get(r.feed_id) ?? { o: 0, e: 0 }
    f.e++
    if (r.opened) f.o++
    feedCounts.set(r.feed_id, f)
  }
  const feed = new Map<number, number>()
  const feedRate = new Map<number, number>()
  for (const [id, c] of feedCounts) {
    feed.set(id, weight(c.o, c.e, FEED_PRIOR, openRate))
    feedRate.set(id, (c.o + FEED_PRIOR * openRate) / (c.e + FEED_PRIOR))
  }

  // per word: opens, exposures, and the opens its feeds alone would predict
  const wordCounts = new Map<string, { o: number; e: number; expected: number }>()
  for (const r of rows) {
    const rate = feedRate.get(r.feed_id) ?? openRate
    for (const w of titleWords(r.title)) {
      const c = wordCounts.get(w) ?? { o: 0, e: 0, expected: 0 }
      c.e++
      c.expected += rate
      if (r.opened) c.o++
      wordCounts.set(w, c)
    }
  }
  const word = new Map<string, number>()
  const wordOpens = new Map<string, number>()
  for (const [w, c] of wordCounts) {
    if (c.e < MIN_WORD_EXPOSURES) continue
    const v = Math.max(-MAX_WEIGHT, Math.min(MAX_WEIGHT, Math.log((c.o + WORD_PRIOR) / (c.expected + WORD_PRIOR))))
    if (Math.abs(v) >= 0.05) {
      word.set(w, v)
      wordOpens.set(w, c.o)
    }
  }
  return { openRate, feed, word, wordOpens, exposures, opens }
}

let cached: { model: InterestModel; at: number } | null = null

/** The interest model, rebuilt at most every CACHE_TTL_MS. */
export function getInterestModel(now = Date.now()): InterestModel {
  if (!cached || now - cached.at > CACHE_TTL_MS) {
    cached = { model: buildInterestModel(), at: now }
  }
  return cached.model
}

export function resetInterestModelCache(): void {
  cached = null
}
