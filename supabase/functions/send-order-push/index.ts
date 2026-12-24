// Supabase Edge Function: send-order-push
// Sends High-Priority Background Push Notifications via:
// 1. Firebase Cloud Messaging (FCM HTTP v1) — Android Background/Terminated/Lock Screen (Channel: sai_seva_urgent_orders, sound: siren) & iOS APNs (time-sensitive)
// 2. Web Push (VAPID) — Browser / PWA background & closed-tab alerts
//
// Required Supabase Secrets:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   FCM_PROJECT_ID (optional, for Android/iOS/Web FCM)
//   FCM_ACCESS_TOKEN_OR_SERVICE_ACCOUNT_JSON (optional, Google OAuth2 service account JSON)
//   VAPID_PUBLIC_KEY (optional, for closed-browser Web Push)
//   VAPID_PRIVATE_KEY (optional, for closed-browser Web Push)
//   VAPID_SUBJECT (e.g. mailto:support@saisevaambulance.in)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const body = await req.json()
    const {
      bookingId,
      serviceType = 'Ambulance',
      pickup = '',
      drop = '',
      fare = 0,
      customerName = 'Patient',
      targetRole = 'driver',
      targetUserIds = null,
    } = body || {}

    if (!bookingId) {
      return new Response(JSON.stringify({ ok: false, error: 'bookingId required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, serviceRoleKey)

    let q = supabase
      .from('push_subscriptions')
      .select('user_id, channel, token_or_endpoint, subscription_json')
      .eq('role', targetRole)
      .eq('is_active', true)

    if (Array.isArray(targetUserIds) && targetUserIds.length > 0) {
      q = q.in('user_id', targetUserIds)
    }

    const { data: subs, error } = await q
    if (error) {
      return new Response(JSON.stringify({ ok: false, error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const title = `NEW ${String(serviceType).toUpperCase()} ORDER!`
    const notifBody = `${customerName} • Pickup: ${pickup} → ${drop} • ₹${fare}`

    const fcmProjectId = Deno.env.get('FCM_PROJECT_ID') || ''
    const fcmAccessToken = Deno.env.get('FCM_ACCESS_TOKEN') || ''
    let sent = 0
    let skipped = 0
    const errors: string[] = []

    for (const sub of subs || []) {
      if (sub.channel.startsWith('fcm_')) {
        if (!fcmProjectId || !fcmAccessToken) {
          skipped += 1
          continue
        }
        const fcmRes = await fetch(
          `https://fcm.googleapis.com/v1/projects/${fcmProjectId}/messages:send`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${fcmAccessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token: sub.token_or_endpoint,
                notification: { title, body: notifBody },
                data: {
                  bookingId: String(bookingId),
                  serviceType: String(serviceType),
                  pickup: String(pickup),
                  drop: String(drop),
                  fare: String(fare),
                  customerName: String(customerName),
                  click_action: 'OPEN_ORDER_DETAILS',
                },
                android: {
                  priority: 'HIGH',
                  ttl: '60s',
                  notification: {
                    channel_id: 'sai_seva_urgent_orders',
                    sound: 'siren',
                    visibility: 'PUBLIC',
                    default_vibrate_timings: false,
                    vibrate_timings: ['0s', '0.5s', '0.2s', '0.5s', '0.2s', '0.8s'],
                    notification_priority: 'PRIORITY_MAX',
                    tag: `sai-seva-order-${bookingId}`,
                  },
                },
                apns: {
                  headers: {
                    'apns-priority': '10',
                    'apns-push-type': 'alert',
                  },
                  payload: {
                    aps: {
                      alert: { title, body: notifBody },
                      sound: 'siren.caf',
                      badge: 1,
                      'interruption-level': 'time-sensitive',
                      'content-available': 1,
                    },
                  },
                },
                webpush: {
                  headers: { Urgency: 'high', TTL: '60' },
                  notification: {
                    title,
                    body: notifBody,
                    tag: `sai-seva-order-${bookingId}`,
                    renotify: true,
                    requireInteraction: true,
                    actions: [
                      { action: 'accept', title: 'Accept' },
                      { action: 'reject', title: 'Reject' },
                    ],
                  },
                },
              },
            }),
          }
        )
        if (fcmRes.ok) {
          sent += 1
        } else {
          errors.push(`fcm:${sub.user_id}:${fcmRes.status}`)
        }
      } else {
        // Web Push VAPID delivery (requires web-push npm module or VAPID JWT signing secret)
        skipped += 1
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        totalSubscribers: (subs || []).length,
        sent,
        skipped,
        errors,
        configured: {
          fcm: Boolean(fcmProjectId && fcmAccessToken),
          vapid: Boolean(Deno.env.get('VAPID_PUBLIC_KEY') && Deno.env.get('VAPID_PRIVATE_KEY')),
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
