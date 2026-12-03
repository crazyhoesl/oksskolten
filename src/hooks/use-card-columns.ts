import { createLocalStorageHook } from './create-local-storage-hook'
import type { CardColumns } from '../data/layouts'
import { CARD_COLUMN_VALUES } from '../data/layouts'

const useHook = createLocalStorageHook<CardColumns>('card-columns', '2', CARD_COLUMN_VALUES)

export function useCardColumns() {
  const [cardColumns, setCardColumns] = useHook()
  return { cardColumns, setCardColumns }
}
