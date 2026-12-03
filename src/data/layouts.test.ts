import { describe, it, expect } from 'vitest'
import { cardLayoutStyles, CARD_MIN_WIDTH_PX } from './layouts'

describe('cardLayoutStyles', () => {
  it.each([
    ['2', 944],
    ['3', 1400],
    ['4', 1856],
  ] as const)('%s columns: list grows to fit cards of the target width', (cols, width) => {
    expect(cardLayoutStyles(cols).list.maxWidth).toBe(`${width}px`)
  })

  it('never lets a row hold more cards than configured', () => {
    const template = String(cardLayoutStyles('3').grid.gridTemplateColumns)
    // each column is at least a third of the row (minus gaps) ...
    expect(template).toContain('calc((100% - 32px) / 3)')
    // ... and at least the minimum card width, capped at the full width on phones
    expect(template).toContain(`min(100%, max(${CARD_MIN_WIDTH_PX}px`)
    expect(template.startsWith('repeat(auto-fill, minmax(')).toBe(true)
  })
})
