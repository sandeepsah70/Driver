# Sai Seva Ambulance — 20 KM DB Enforcement & Background FCM/Web Push Setup

This repository ships:
1. **Frontend + Backend (`syncCustomerBooking`) 20 KM Haversine Radius Check** (`src/admin/adminConfig.js`, `src/lib/supabaseClient.js`) — BOTH Pickup & Drop must lie within 20 KM of the Admin-selected city center (e.g. **Bhubaneswar**). Outside requests return **`ORDER NOT SERVICE AVAILABLE`**.
2. **PostgreSQL Trigger Migration** (`supabase/migrations/20261224_service_area_20km_and_push.sql`) — enforces the exact same 20 KM Haversine check directly inside Postgres on `INSERT` into `public.customer_bookings` and creates `public.push_subscriptions`.
3. **PWA Service Worker (`public/sw.js`) + `public/manifest.json` + `src/lib/pushNotifications.js`** — persistent OS notifications with vibration, `requireInteraction: true`, Accept/Reject action buttons, direct `?openBooking=<id>` launch, and reconnect sync.
4. **Supabase Edge Function (`supabase/functions/send-order-push/index.ts`) & `public/firebase-messaging-sw.js`** — sends high-priority FCM HTTP v1 pushes (Android Channel `sai_seva_urgent_orders` with `sound: "siren"`, Lock Screen `PUBLIC`, iOS APNs `sound: "siren.caf"`, `interruption-level: "time-sensitive"`).

## One-Time Activation Steps (Requires Your Supabase & Firebase Credentials)

### 1. Apply the Postgres Migration (Database-Level 20 KM Lock + Push Table)
Run `supabase/migrations/20261224_service_area_20km_and_push.sql` in **Supabase Dashboard → SQL Editor** (or `supabase db push`).

### 2. Deploy the Push Edge Function
```bash
supabase secrets set FCM_PROJECT_ID=your-project-id FCM_ACCESS_TOKEN=your-oauth2-token VAPID_PUBLIC_KEY=your-pub-key VAPID_PRIVATE_KEY=your-priv-key
supabase functions deploy send-order-push
```

### 3. Add Frontend Environment Variables (GitHub Actions / `.env`)
- `VITE_VAPID_PUBLIC_KEY` (for closed-browser Web Push subscription)
- `VITE_FIREBASE_API_KEY` (optional, for FCM Web/Native)

### 4. Android / iOS Native Terminated-State Custom Siren Sound
For continuous looping siren audio when the Android/iOS app is **force-closed (killed)** and the screen is locked:
- Wrap this Vite build using **Capacitor** (`@capacitor/core`, `@capacitor/android`, `@capacitor/push-notifications`).
- Place your alarm file at `android/app/src/main/res/raw/siren.mp3` and create Notification Channel `sai_seva_urgent_orders` (`IMPORTANCE_HIGH`, `LOCKSCREEN_PUBLIC`, `setSound(siren)`).
- Place `siren.caf` in the iOS Xcode bundle for APNs `sound: "siren.caf"`.
- Mobile web browsers alone (Chrome/Safari on GitHub Pages) **cannot** play infinite looping audio after a tab is completely force-closed; native APK/IPA is required by Android/iOS OS policy.
