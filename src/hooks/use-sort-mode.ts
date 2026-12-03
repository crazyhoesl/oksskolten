import { createLocalStorageHook } from './create-local-storage-hook'

/** "For you" (relevance ranking, fork default) or plain newest-first */
export type SortMode = 'relevance' | 'newest'

export const SORT_MODE_VALUES: readonly SortMode[] = ['relevance', 'newest']

const useHook = createLocalStorageHook<SortMode>('sort-mode', 'relevance', SORT_MODE_VALUES)

export function useSortMode() {
  const [sortMode, setSortMode] = useHook()
  return { sortMode, setSortMode }
}
