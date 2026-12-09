/**
 * App icon badge (Badging API).
 *
 * Works in installed web apps: on iPhone/iPad from iOS 16.4 for web apps on
 * the Home Screen, on desktop for installed Chromium/Safari web apps. iOS only
 * shows the badge once the user has allowed notifications for the app; the app
 * never sends any notification itself. Without push, the badge can only change
 * while the app is running, so it shows the count from the last time it was
 * open.
 */

export type AppBadgeState = 'unsupported' | NotificationPermission

export function appBadgeSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.setAppBadge === 'function'
}

/** Whether the badge can be shown here, and what the notification permission is. */
export function appBadgeState(): AppBadgeState {
  if (!appBadgeSupported() || typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission
}

/** Set the badge to `count`, clear it at 0. Never throws: outside an installed app the browser may refuse. */
export async function applyAppBadge(count: number): Promise<void> {
  if (!appBadgeSupported()) return
  try {
    if (count > 0) {
      await navigator.setAppBadge(count)
    } else if (typeof navigator.clearAppBadge === 'function') {
      await navigator.clearAppBadge()
    } else {
      await navigator.setAppBadge(0)
    }
  } catch {
    // Not installed, or the browser refuses badges here: nothing to do
  }
}

/** Ask for notification permission. Must run inside a user gesture (a tap) on iOS. */
export async function requestAppBadgePermission(): Promise<AppBadgeState> {
  if (appBadgeState() === 'unsupported') return 'unsupported'
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}
