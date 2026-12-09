import { describe, it, expect, vi, afterEach } from 'vitest'
import { appBadgeSupported, appBadgeState, applyAppBadge, requestAppBadgePermission } from './app-badge'

function stubBadging(setAppBadge = vi.fn().mockResolvedValue(undefined), clearAppBadge = vi.fn().mockResolvedValue(undefined)) {
  Object.defineProperty(navigator, 'setAppBadge', { value: setAppBadge, configurable: true })
  Object.defineProperty(navigator, 'clearAppBadge', { value: clearAppBadge, configurable: true })
  return { setAppBadge, clearAppBadge }
}

function stubNotification(permission: NotificationPermission, requestPermission = vi.fn().mockResolvedValue(permission)) {
  vi.stubGlobal('Notification', { permission, requestPermission })
  return requestPermission
}

afterEach(() => {
  delete (navigator as unknown as Record<string, unknown>).setAppBadge
  delete (navigator as unknown as Record<string, unknown>).clearAppBadge
  vi.unstubAllGlobals()
})

describe('app badge', () => {
  it('is unsupported without the Badging API (e.g. Safari tab, jsdom)', async () => {
    expect(appBadgeSupported()).toBe(false)
    expect(appBadgeState()).toBe('unsupported')
    await expect(applyAppBadge(3)).resolves.toBeUndefined()
    await expect(requestAppBadgePermission()).resolves.toBe('unsupported')
  })

  it('reports the notification permission when badges are available', () => {
    stubBadging()
    stubNotification('default')
    expect(appBadgeState()).toBe('default')
  })

  it('sets the count and clears the badge at 0', async () => {
    const { setAppBadge, clearAppBadge } = stubBadging()
    await applyAppBadge(12)
    expect(setAppBadge).toHaveBeenCalledWith(12)
    await applyAppBadge(0)
    expect(clearAppBadge).toHaveBeenCalledOnce()
  })

  it('ignores a browser that refuses the badge', async () => {
    stubBadging(vi.fn().mockRejectedValue(new DOMException('not installed', 'NotAllowedError')))
    await expect(applyAppBadge(5)).resolves.toBeUndefined()
  })

  it('asks for notification permission', async () => {
    stubBadging()
    const request = stubNotification('default', vi.fn().mockResolvedValue('granted'))
    await expect(requestAppBadgePermission()).resolves.toBe('granted')
    expect(request).toHaveBeenCalledOnce()
  })
})
