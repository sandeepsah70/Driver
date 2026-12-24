/* Sai Seva Ambulance — Background Order Alert & Web Push Service Worker */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

function buildOrderNotificationOptions(payload = {}) {
  const bookingId = payload.bookingId || payload.id || `ORD-${Date.now()}`
  const body =
    payload.body ||
    [
      payload.serviceType ? `${payload.serviceType}` : 'Ambulance Request',
      payload.pickup ? `Pickup: ${payload.pickup}` : '',
      payload.fare ? `Est. Fare: ₹${payload.fare}` : '',
    ]
      .filter(Boolean)
      .join(' • ')

  return {
    body,
    icon: './favicon.svg',
    badge: './favicon.svg',
    tag: `sai-seva-order-${bookingId}`,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [500, 200, 500, 200, 800, 200, 500],
    timestamp: Date.now(),
    data: {
      bookingId,
      url: `./?openBooking=${encodeURIComponent(bookingId)}`,
    },
    actions: [
      { action: 'accept', title: 'Accept' },
      { action: 'reject', title: 'Reject' },
    ],
  }
}

// High-priority Web Push / FCM-compatible background push event
self.addEventListener('push', (event) => {
  let payload = {}
  try {
    if (event.data) {
      payload = event.data.json()
    }
  } catch {
    payload = { body: event.data ? event.data.text() : 'New Ambulance Order Received!' }
  }
  const title = payload.title || 'New Ambulance Booking!'
  event.waitUntil(self.registration.showNotification(title, buildOrderNotificationOptions(payload)))
})

// Allow active page (even while tab is backgrounded / screen locked) to show persistent OS notification
self.addEventListener('message', (event) => {
  const msg = event.data || {}
  if (msg.type === 'SHOW_ORDER_NOTIFICATION') {
    const title = msg.payload?.title || 'New Ambulance Booking!'
    event.waitUntil(
      self.registration.showNotification(title, buildOrderNotificationOptions(msg.payload))
    )
    return
  }
  if (msg.type === 'CLOSE_ORDER_NOTIFICATION' && msg.bookingId) {
    event.waitUntil(
      self.registration
        .getNotifications({ tag: `sai-seva-order-${msg.bookingId}` })
        .then((list) => list.forEach((n) => n.close()))
    )
  }
})

// Click / Accept / Reject handler — opens Booking Details directly inside Driver App
self.addEventListener('notificationclick', (event) => {
  const notif = event.notification
  const data = notif?.data || {}
  const bookingId = data.bookingId || ''
  const action = event.action || 'open'
  notif.close()

  const targetUrl = `./?openBooking=${encodeURIComponent(bookingId)}&notifAction=${encodeURIComponent(action)}`

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url && 'focus' in client) {
          client.postMessage({
            type: 'NOTIFICATION_ACTION',
            bookingId,
            action,
          })
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
      return undefined
    })
  )
})
