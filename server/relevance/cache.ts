/**
 * Ranked id lists per list snapshot (fork feature).
 *
 * A "For you" list is ranked once when page 1 loads; later pages of the same
 * list (same filters, same `as_of` snapshot) are cut from that ranking. Scores
 * change underneath (new AI ratings, a rebuilt interest model, time passing),
 * and re-ranking per page would show articles twice or skip them.
 */
import type { RelevanceReason } from '../../shared/types.js'

const TTL_MS = 30 * 60 * 1000
const MAX_ENTRIES = 50

export interface Ranking {
  ids: number[]
  reasons: Map<number, RelevanceReason[]>
}

const entries = new Map<string, { ranking: Ranking; at: number }>()

export function getRanking(key: string, now = Date.now()): Ranking | undefined {
  const hit = entries.get(key)
  if (!hit) return undefined
  if (now - hit.at > TTL_MS) {
    entries.delete(key)
    return undefined
  }
  return hit.ranking
}

export function putRanking(key: string, ranking: Ranking, now = Date.now()): void {
  entries.set(key, { ranking, at: now })
  // Map keeps insertion order: drop the oldest beyond the cap
  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value
    if (oldest === undefined) break
    entries.delete(oldest)
  }
}

export function clearRankings(): void {
  entries.clear()
}
