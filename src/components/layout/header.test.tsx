import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Header } from './header'

describe('Header', () => {
  it('renders menu button in list mode', () => {
    render(<Header mode="list" />)
    expect(screen.getByLabelText('Menu')).toBeTruthy()
  })

  it('renders back button in detail mode', () => {
    render(<Header mode="detail" />)
    expect(screen.getByLabelText('Back')).toBeTruthy()
  })

  it('shows feed name in list mode', () => {
    render(<Header mode="list" feedName="Tech News" />)
    expect(screen.getByText('Tech News')).toBeTruthy()
  })

  it('does not show feed name when not provided', () => {
    render(<Header mode="list" />)
    expect(screen.queryByText('Tech News')).toBeNull()
  })

  it('shows the unread count next to the feed name', () => {
    render(<Header mode="list" feedName="Inbox" unreadCount={42} />)
    const badge = screen.getByTestId('header-unread-count')
    expect(badge.textContent).toBe('42')
    expect(badge.getAttribute('aria-label')).toBe('42 unread')
  })

  it('hides the unread count when it is 0 or missing', () => {
    const { rerender } = render(<Header mode="list" feedName="Inbox" unreadCount={0} />)
    expect(screen.queryByTestId('header-unread-count')).toBeNull()
    rerender(<Header mode="list" feedName="Inbox" />)
    expect(screen.queryByTestId('header-unread-count')).toBeNull()
  })

  it('does not show a count without a feed name', () => {
    render(<Header mode="list" unreadCount={5} />)
    expect(screen.queryByTestId('header-unread-count')).toBeNull()
  })

  it('calls onMenuClick when menu button is clicked', async () => {
    const onMenuClick = vi.fn()
    render(<Header mode="list" onMenuClick={onMenuClick} />)
    await userEvent.click(screen.getByLabelText('Menu'))
    expect(onMenuClick).toHaveBeenCalledOnce()
  })

  it('calls onBack when back button is clicked', async () => {
    const onBack = vi.fn()
    render(<Header mode="detail" onBack={onBack} />)
    await userEvent.click(screen.getByLabelText('Back'))
    expect(onBack).toHaveBeenCalledOnce()
  })

  it('applies scrolled border style', () => {
    render(<Header mode="list" isScrolled />)
    const header = document.querySelector('[data-header]')!
    expect(header.className).toContain('border-border')
  })

  it('applies transparent border when not scrolled', () => {
    render(<Header mode="list" isScrolled={false} />)
    const header = document.querySelector('[data-header]')!
    expect(header.className).toContain('border-transparent')
  })
})
