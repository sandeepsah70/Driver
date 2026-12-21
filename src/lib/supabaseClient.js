import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://bqnuiqqyprvrrwedrnts.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_4H-2ySk0Xlv7Oqq3eXWf-g_VhsPqNIV'

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)

export const LIVE_ORDERS_LOCAL_KEY = 'sai_seva_live_customer_orders_v1'

export function maskToVirtualPhone(phone) {
  const digits = String(phone || '9876543210').replace(/\D/g, '')
  const last4 = digits.slice(-4) || '3210'
  const first2 = digits.slice(-10, -8) || '98'
  return `+91 ${first2}XX-XX-${last4}`
}

function broadcastOrderSignal(payload) {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('sai_seva_orders_channel')
      ch.postMessage(payload)
      ch.close()
    }
  } catch {
    // ignore
  }
}

function upsertLocalLiveOrder(row) {
  try {
    const raw = localStorage.getItem(LIVE_ORDERS_LOCAL_KEY)
    const list = raw ? JSON.parse(raw) : []
    const next = [row, ...(Array.isArray(list) ? list.filter((x) => x.id !== row.id) : [])].slice(0, 40)
    localStorage.setItem(LIVE_ORDERS_LOCAL_KEY, JSON.stringify(next))
    broadcastOrderSignal({ type: 'ORDER_SYNC', id: row.id })
  } catch {
    // ignore storage errors
  }
}

export async function syncDriverState(state) {
  try {
    const id = state.driver?.driverId || 'DRV2026'
    await supabase.from('drivers').upsert({
      id,
      name: state.driver?.name || 'Rakesh Kumar',
      mobile: state.driver?.mobile || '+91 98765 43210',
      email: state.driver?.email || '',
      dob: state.driver?.dob || '',
      gender: state.driver?.gender || '',
      rating: state.driver?.rating ?? 4.8,
      status: state.driver?.status || 'Verified',
      is_online: !!state.isOnline,
      duty_mode: state.dutyMode || 'ON DUTY',
      go_to_address: state.goToAddress || '',
      vehicle_name: state.vehicle?.name || state.vehicle?.type || '',
      vehicle_number: state.vehicle?.number || '',
      vehicle_brand: state.vehicle?.brand || '',
      vehicle_model: state.vehicle?.model || '',
      odometer_km: Number(state.vehicle?.odometerKm || 42142),
      today_earnings: Number(state.todayEarnings || 0),
      wallet_balance: Number(state.walletBalance || 0),
      total_incentives: Number(state.totalIncentives || 0),
      weekly_trips_count: Number(state.weeklyTripsCount || 0),
      subscription_plan: state.subscription?.planName || 'Monthly Package',
      subscription_price: Number(state.subscription?.price || 5000),
      subscription_active: !!state.subscription?.active,
      subscription_valid_till: state.subscription?.validTill || '',
      outstation_automator: !!state.outstationAutomator,
      enabled_services: state.enabledServices || {},
      documents: state.documents || {},
      bank_details: state.bankDetails || {},
      updated_at: new Date().toISOString(),
    })
  } catch {
    // keep UI non-blocking if offline
  }
}

export async function syncDriverTrip(driverId, trip) {
  try {
    await supabase.from('driver_trips').upsert({
      id: trip.id,
      driver_id: driverId || 'DRV2026',
      booking_type: trip.bookingType || 'Local',
      route_short: trip.routeShort || '',
      pickup: trip.pickup || '',
      drop_location: trip.drop || '',
      service_type: trip.serviceType || '',
      patient_name: trip.patientName || '',
      distance_km: Number(trip.distanceKm || 0),
      start_odometer: trip.startOdometer ?? null,
      end_odometer: trip.endOdometer ?? null,
      otp: trip.otp || null,
      customer_rating_given: trip.customerRatingGiven ?? null,
      duration_min: Number(trip.durationMin || 0),
      fare: Number(trip.fare || 0),
      status: trip.status || 'Completed',
      date_label: trip.dateLabel || '',
    })
  } catch {
    // ignore network errors
  }
}

export function getCustomerId(user) {
  const digits = (user?.mobile || '9876543210').replace(/\D/g, '')
  return `CUST-${digits.slice(-10) || '9876543210'}`
}

export async function syncCustomerProfile(state) {
  try {
    const id = getCustomerId(state.user)
    await supabase.from('customers').upsert({
      id,
      name: state.user?.name || 'Customer',
      mobile: state.user?.mobile || '+91 98765 43210',
      email: state.user?.email || '',
      emergency_contact: state.user?.emergencyContact || '',
      location_label: state.locationLabel || '',
      pickup_address: state.pickupAddress || '',
      drop_address: state.dropAddress || '',
      wallet_balance: Number(state.walletBalance || 0),
      updated_at: new Date().toISOString(),
    })
  } catch {
    // ignore network errors
  }
}

export async function syncCustomerBooking(customerUser, booking) {
  const customerId = getCustomerId(customerUser)
  const record = {
    id: booking.id,
    customer_id: customerId,
    customer_name: booking.customerName || customerUser?.name || 'Customer',
    customer_phone: maskToVirtualPhone(booking.customerPhone || customerUser?.mobile || ''),
    kind: booking.kind || 'Ambulance',
    category: booking.category || '',
    vehicle_name: booking.vehicleName || '',
    pickup: booking.pickup || '',
    drop_location: booking.drop || booking.drop_location || '',
    distance_km: Number(booking.distanceKm || 0),
    eta_min: Number(booking.etaMin || 0),
    duration_min: Number(booking.durationMin || 0),
    rental_hours: booking.rentalHours ?? null,
    rental_start_time: booking.rentalStartTime ?? null,
    shifting_boys: Number(booking.shiftingBoys || 0),
    patient_name: booking.patientName ?? null,
    patient_age: booking.patientAge ? String(booking.patientAge) : null,
    disease: booking.disease ?? null,
    doc_mode: booking.docMode ?? null,
    doc_file_name: booking.docFileName ?? null,
    payment_scheme: booking.paymentScheme ?? null,
    freezer_box: !!booking.freezerBox,
    dead_body_support: !!booking.deadBodySupport,
    fare: Number(booking.fare || 0),
    payment_mode: booking.paymentMode || booking.paymentScheme || 'Cash',
    otp: booking.otp ?? null,
    status: booking.status || (booking.stage === 'searching' ? 'Booked' : booking.stage || 'Booked'),
    stage: booking.stage || 'completed',
    driver_id: booking.driverId || 'PENDING',
    driver_name: booking.driverName || 'Assigning Nearest Driver...',
    driver_phone: maskToVirtualPhone(booking.driverPhone || '8658941501'),
    vehicle_number: booking.vehicleNumber || '',
    rating_given: booking.ratingGiven ?? null,
    date_label: booking.dateLabel || 'Today',
    updated_at: new Date().toISOString(),
  }
  upsertLocalLiveOrder(record)
  try {
    await supabase.from('customer_bookings').upsert(record)
  } catch {
    // ignore network errors
  }
}

export async function fetchPendingCustomerOrders() {
  let remote = []
  try {
    const { data } = await supabase
      .from('customer_bookings')
      .select('*')
      .in('status', ['Booked', 'Searching Driver'])
      .order('updated_at', { ascending: false })
      .limit(25)
    if (Array.isArray(data)) remote = data
  } catch {
    // fallback local
  }
  let local = []
  try {
    const raw = localStorage.getItem(LIVE_ORDERS_LOCAL_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) {
      local = parsed.filter((r) => r.status === 'Booked' || r.status === 'Searching Driver')
    }
  } catch {
    // ignore
  }
  const byId = new Map()
  local.forEach((r) => byId.set(r.id, r))
  remote.forEach((r) => byId.set(r.id, r))
  return Array.from(byId.values()).map((r) => ({
    id: r.id,
    bookingId: r.id,
    isLiveCustomerOrder: true,
    bookingType: r.category === 'Outstation' ? 'Outstation' : r.category === 'Rental' ? 'Rental' : 'Local',
    serviceType: r.vehicle_name || r.category || 'Ambulance',
    patientName: r.customer_name || r.patient_name || 'Customer',
    rating: 4.9,
    pickup: r.pickup || 'Pickup Location',
    drop: r.drop_location || 'Drop Location',
    distanceKm: Number(r.distance_km || 3.2),
    etaMin: Number(r.eta_min || 8),
    fare: Number(r.fare || 1200),
    otp: r.otp || '4829',
    virtualNumber: maskToVirtualPhone(r.customer_phone),
    urgency: r.kind === 'Ambulance' ? 'LIVE CUSTOMER ORDER' : r.kind,
    createdAt: r.date_label || 'Just now',
  }))
}

export async function updateBookingDispatchState(bookingId, patch) {
  if (!bookingId) return
  try {
    const raw = localStorage.getItem(LIVE_ORDERS_LOCAL_KEY)
    const list = raw ? JSON.parse(raw) : []
    if (Array.isArray(list)) {
      const updated = list.map((item) =>
        item.id === bookingId ? { ...item, ...patch, updated_at: new Date().toISOString() } : item
      )
      localStorage.setItem(LIVE_ORDERS_LOCAL_KEY, JSON.stringify(updated))
      broadcastOrderSignal({ type: 'ORDER_STATUS', id: bookingId, patch })
    }
  } catch {
    // ignore
  }
  try {
    await supabase
      .from('customer_bookings')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', bookingId)
  } catch {
    // ignore
  }
}

export async function fetchLiveBookingById(bookingId) {
  if (!bookingId) return null
  try {
    const { data } = await supabase
      .from('customer_bookings')
      .select('*')
      .eq('id', bookingId)
      .maybeSingle()
    if (data) return data
  } catch {
    // fallback local
  }
  try {
    const raw = localStorage.getItem(LIVE_ORDERS_LOCAL_KEY)
    const list = raw ? JSON.parse(raw) : []
    if (Array.isArray(list)) return list.find((x) => x.id === bookingId) || null
  } catch {
    // ignore
  }
  return null
}

export async function syncWalletTransaction(ownerType, ownerId, txn) {
  try {
    await supabase.from('wallet_transactions').upsert({
      id: txn.id,
      owner_type: ownerType,
      owner_id: ownerId,
      title: txn.title,
      txn_type: txn.type,
      amount: Number(txn.amount || 0),
      txn_date: txn.date || 'Today',
    })
  } catch {
    // ignore network errors
  }
}
