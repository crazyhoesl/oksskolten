import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { LocaleContext } from '../../lib/i18n'
import { SortToggle } from './sort-toggle'
import { RelevanceLine } from './relevance-line'

function wrap(ui: React.ReactNode) {
  return render(<LocaleContext.Provider value={{ locale: 'en', setLocale: vi.fn() }}>{ui}</LocaleContext.Provider>)
}

describe('SortToggle', () => {
  it('marks the active mode and switches on click', () => {
    const onChange = vi.fn()
    wrap(<SortToggle value="relevance" onChange={onChange} />)
    expect(screen.getByRole('radio', { name: 'For you' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Newest' }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('radio', { name: 'Newest' }))
    expect(onChange).toHaveBeenCalledWith('newest')
  })
})

describe('RelevanceLine', () => {
  it('renders the reasons as one line', () => {
    wrap(<RelevanceLine reasons={[{ kind: 'ai', text: 'Neue Meilen-Regeln' }, { kind: 'sources', count: 3 }]} />)
    expect(screen.getByTestId('relevance-line').textContent).toBe('Neue Meilen-Regeln · 3 sources')
  })

  it('names topic and feed reasons', () => {
    wrap(<RelevanceLine reasons={[{ kind: 'topic', word: 'rolex' }, { kind: 'feed' }]} />)
    expect(screen.getByTestId('relevance-line').textContent).toBe('You read about: rolex · A source you read often')
  })

  it('renders nothing without reasons', () => {
    wrap(<RelevanceLine reasons={[]} />)
    expect(screen.queryByTestId('relevance-line')).toBeNull()
  })
})
