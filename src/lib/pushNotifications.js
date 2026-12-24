import { supabase } from './supabaseClient'

let swRegistrationCache = null

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export function getPushEnvironmentStatus() {
  const supported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator
  const permission =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true
  const vapidConfigured = Boolean(import.meta?.env?.VITE_VAPID_PUBLIC_KEY)
  const fcmConfigured = Boolean(import.meta?.env?.VITE_FIREBASE_API_KEY)
  return {
    supported,
    permission,
    online,
    vapidConfigured,
    fcmConfigured,
    swReady: Boolean(swRegistrationCache),
  }
}

export async function registerOrderServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' })
    swRegistrationCache = reg
    return reg
  } catch {
    return null
  }
}

export async function requestOrderNotificationPermission(driverId = null) {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, permission: 'unsupported' }
  }
  let permission = Notification.permission
  if (permission === 'default') {
    permission = await Notification.requestPermission()
  }
  if (permission !== 'granted') {
    return { ok: false, permission }
  }

  const reg = swRegistrationCache || (await registerOrderServiceWorker())
  const vapidPublicKey = import.meta?.env?.VITE_VAPID_PUBLIC_KEY || ''

  // If VAPID public key is configured, store real Web Push subscription in Supabase for closed-browser pushes
  if (reg?.pushManager && vapidPublicKey && driverId) {
    try {
      let sub = await reg.pushManager.getSubscription()
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        })
      }
      if (sub) {
        await supabase.from('admin_settings').upsert({
          key: `push_sub_driver_${driverId}`,
          value: JSON.stringify({
            driverId,
            subscription: sub.toJSON(),
            updatedAt: new Date().toISOString(),
          }),
          updated_at: new Date().toISOString(),
        })
      }
    } catch {
      // non-fatal if browser blocks push subscription without HTTPS/VAPID
    }
  }

  return { ok: true, permission, swReady: Boolean(reg) }
}

export async function showPersistentOrderNotification(orderPayload) {
  const bookingId = orderPayload?.id || orderPayload?.bookingId || ''
  if (typeof window === 'undefined' || !('Notification' in window)) return false
  if (Notification.permission !== 'granted') return false

  try {
    const reg = swRegistrationCache || (await navigator.serviceWorker?.getRegistration('./'))
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(orderPayload.title || 'New Ambulance Booking!', {
        body:
          orderPayload.body ||
          `${orderPayload.serviceType || 'Ambulance'} • Pickup: ${orderPayload.pickup || ''} • ₹${orderPayload.fare || ''}`,
        icon: './favicon.svg',
        badge: './favicon.svg',
        tag: `sai-seva-order-${bookingId}`,
        renotify: true,
        requireInteraction: true,
        silent: false,
        vibrate: [500, 200, 500, 200, 800, 200, 500],
        data: {
          bookingId,
          url: `./?openBooking=${encodeURIComponent(bookingId)}`,
        },
        actions: [
          { action: 'accept', title: 'Accept' },
          { action: 'reject', title: 'Reject' },
        ],
      })
      return true
    }
    new Notification(orderPayload.title || 'New Ambulance Booking!', {
      body: orderPayload.body || `Pickup: ${orderPayload.pickup || ''}`,
      tag: `sai-seva-order-${bookingId}`,
      renotify: true,
      requireInteraction: true,
    })
    return true
  } catch {
    return false
  }
}

export async function closeOrderNotification(bookingId) {
  if (!bookingId || typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  try {
    const reg = swRegistrationCache || (await navigator.serviceWorker.getRegistration('./'))
    if (reg?.active) {
      reg.active.postMessage({ type: 'CLOSE_ORDER_NOTIFICATION', bookingId })
    }
    if (reg?.getNotifications) {
      const list = await reg.getNotifications({ tag: `sai-seva-order-${bookingId}` })
      list.forEach((n) => n.close())
    }
  } catch {
    // ignore
  }
}
