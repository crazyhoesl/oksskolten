import type { CSSProperties } from 'react'

export interface Layout {
  name: string
  label: string
  description: string
}

export const layouts: Layout[] = [
  {
    name: 'list',
    label: 'List',
    description: 'Classic single-column list with excerpts',
  },
  {
    name: 'card',
    label: 'Card',
    description: 'Image-forward grid cards',
  },
  {
    name: 'magazine',
    label: 'Magazine',
    description: 'Featured hero card with smaller cards below',
  },
  {
    name: 'compact',
    label: 'Compact',
    description: 'Title-only dense list',
  },
]

export type LayoutName = 'list' | 'card' | 'magazine' | 'compact'

export const LAYOUT_VALUES: readonly LayoutName[] = ['list', 'card', 'magazine', 'compact']

/** Maximum number of cards per row in the card layout */
export type CardColumns = '2' | '3' | '4'

export const CARD_COLUMN_VALUES: readonly CardColumns[] = ['2', '3', '4']

/** Smallest a card may get before a row drops a column */
export const CARD_MIN_WIDTH_PX = 340
/** Width a card reaches when the list is at its widest */
export const CARD_TARGET_WIDTH_PX = 440
const CARD_GAP_PX = 16 // gap-4
const CARD_LIST_PADDING_PX = 48 // md:px-6 on both sides

/**
 * Card layout sizing. The list grows to fit `columns` cards of the target
 * width; the grid never shows more than `columns` per row and drops columns
 * (instead of shrinking cards below the minimum) when the window is narrow.
 */
export function cardLayoutStyles(columns: CardColumns): { list: CSSProperties; grid: CSSProperties } {
  const n = Number(columns)
  const maxWidth = n * CARD_TARGET_WIDTH_PX + (n - 1) * CARD_GAP_PX + CARD_LIST_PADDING_PX
  const perColumn = `calc((100% - ${(n - 1) * CARD_GAP_PX}px) / ${n})`
  return {
    list: { maxWidth: `${maxWidth}px` },
    grid: { gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, max(${CARD_MIN_WIDTH_PX}px, ${perColumn})), 1fr))` },
  }
}
