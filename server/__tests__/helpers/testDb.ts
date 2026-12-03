import { _resetDb, runMigrations } from '../../db.js'
import { resetInterestModelCache } from '../../relevance/model.js'
import { clearRankings } from '../../relevance/cache.js'

export function setupTestDb() {
  _resetDb(':memory:')
  runMigrations()
  // fork: "For you" caches outlive a database reset
  resetInterestModelCache()
  clearRankings()
}
