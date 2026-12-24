/* Firebase Cloud Messaging (FCM) Background & Terminated Service Worker
 * Activate by adding Firebase config to window/self or replacing placeholders below.
 * Supports Android Background/Locked Screen & Web Push when tab is closed.
 */
/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js')

const FCM_CONFIG = {
  apiKey: self.__FCM_CONFIG__?.apiKey || '',
  authDomain: self.__FCM_CONFIG__?.authDomain || '',
  projectId: self.__FCM_CONFIG__?.projectId || '',
  storageBucket: self.__FCM_CONFIG__?.storageBucket || '',
  messagingSenderId: self.__FCM_CONFIG__?.messagingSenderId || '',
  appId: self.__FCM_CONFIG__?.appId || '',
}

if (FCM_CONFIG.apiKey && FCM_CONFIG.projectId && FCM_CONFIG.messagingSenderId) {
  firebase.initializeApp(FCM_CONFIG)
  const messaging = firebase.messaging()

  messaging.onBackgroundMessage((payload) => {
    const data = payload?.data || {}
    const bookingId = data.bookingId || `ORD-${Date.now()}`
    const title = payload?.notification?.title || data.title || 'New Ambulance Booking!'
    const body =
      payload?.notification?.body ||
      `${data.serviceType || 'Ambulance'} • Pickup: ${data.pickup || ''} • ₹${data.fare || ''}`

    return self.registration.showNotification(title, {
      body,
      icon: './favicon.svg',
      badge: './favicon.svg',
      tag: `sai-seva-order-${bookingId}`,
      renotify: true,
      requireInteraction: true,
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
  })
}
