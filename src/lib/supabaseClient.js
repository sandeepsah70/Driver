import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://bqnuiqqyprvrrwedrnts.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_4H-2ySk0Xlv7Oqq3eXWf-g_VhsPqNIV'

const fetchWithTimeout = (input, init = {}) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6500)
  if (init?.signal) {
    if (init.signal.aborted) controller.abort()
    else init.signal.addEventListener('abort', () => controller.abort(), { once: true })
  }
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer))
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  global: { fetch: fetchWithTimeout },
})

export const LIVE_ORDERS_LOCAL_KEY = 'sai_seva_live_customer_orders_v1'
export const PORTAL_AUTH_LOCAL_KEY = 'sai_seva_portal_auth_accounts_v1'

function withTimeout(promise, ms = 3500, fallback = null) {
  return Promise.race([
    Promise.resolve(promise).catch(() => fallback),
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
  ])
}

export function normalizePhone10(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  return digits.length >= 10 ? digits.slice(-10) : digits
}

export function formatPhoneIN(phone) {
  const d = normalizePhone10(phone)
  return d ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : String(phone || '').trim()
}

export function getDriverIdFromPhone(phone) {
  const d = normalizePhone10(phone)
  return d === '9876543210' ? 'DRV2026' : `DRV-${d || Date.now()}`
}

export async function fetchPortalAuthAccounts() {
  let local = { drivers: {}, customers: {} }
  try {
    const raw = localStorage.getItem(PORTAL_AUTH_LOCAL_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        local = { drivers: parsed.drivers || {}, customers: parsed.customers || {} }
      }
    }
  } catch {
    // ignore
  }
  try {
    const res = await withTimeout(
      supabase
        .from('admin_settings')
        .select('value')
        .eq('key', 'portal_auth_accounts')
        .maybeSingle(),
      3500,
      null
    )
    const data = res?.data
    if (data?.value) {
      const remote = typeof data.value === 'string' ? JSON.parse(data.value) : data.value
      const merged = {
        drivers: { ...(local.drivers || {}), ...(remote?.drivers || {}) },
        customers: { ...(local.customers || {}), ...(remote?.customers || {}) },
      }
      localStorage.setItem(PORTAL_AUTH_LOCAL_KEY, JSON.stringify(merged))
      return merged
    }
  } catch {
    // fallback local
  }
  return local
}

export async function savePortalAuthAccounts(nextAccounts) {
  try {
    localStorage.setItem(PORTAL_AUTH_LOCAL_KEY, JSON.stringify(nextAccounts))
  } catch {
    // ignore
  }
  try {
    await withTimeout(
      supabase.from('admin_settings').upsert({
        key: 'portal_auth_accounts',
        value: JSON.stringify(nextAccounts),
        updated_at: new Date().toISOString(),
      }),
      2500,
      null
    )
  } catch {
    // non-blocking
  }
}

export async function registerDriverWithPassword({ driver, vehicle, docs }) {
  const p10 = normalizePhone10(driver?.mobile)
  const driverId = getDriverIdFromPhone(p10)
  const formattedMobile = formatPhoneIN(p10)
  const pwd = String(driver?.password || '').trim()
  const nowIso = new Date().toISOString()

  const accounts = await fetchPortalAuthAccounts()
  accounts.drivers[p10] = {
    id: driverId,
    name: driver?.name || 'Driver Partner',
    mobile: formattedMobile,
    phone10: p10,
    email: driver?.email || '',
    dob: driver?.dob || '',
    gender: driver?.gender || 'Male',
    password: pwd,
    vehicle: vehicle || {},
    docs: docs || {},
    createdAt: nowIso,
  }
  await savePortalAuthAccounts(accounts)

  const docsWithAuth = {
    ...(docs || {}),
    _auth: { password: pwd, phone10: p10, registeredAt: nowIso },
  }

  try {
    await withTimeout(
      supabase.from('drivers').upsert({
        id: driverId,
        name: driver?.name || 'Driver Partner',
        mobile: formattedMobile,
        email: driver?.email || '',
        dob: driver?.dob || '',
        gender: driver?.gender || 'Male',
        rating: 4.8,
        status: 'Pending Approval',
        is_online: true,
        duty_mode: 'ON DUTY',
        vehicle_name: vehicle?.name || vehicle?.type || '',
        vehicle_number: vehicle?.number || '',
        vehicle_brand: vehicle?.brand || '',
        vehicle_model: vehicle?.model || '',
        documents: docsWithAuth,
        updated_at: nowIso,
      }),
      2500,
      null
    )
  } catch {
    // non-blocking
  }

  return {
    driverId,
    mobile: formattedMobile,
    password: pwd,
  }
}

export async function loginDriverWithPassword(mobile, password) {
  const p10 = normalizePhone10(mobile)
  if (!p10 || p10.length < 10) {
    return { ok: false, error: 'Please enter a valid 10-digit phone number' }
  }
  const pwd = String(password || '').trim()
  if (!pwd) {
    return { ok: false, error: 'Please enter your password' }
  }

  // Run auth accounts lookup & drivers table lookup in parallel (max 3.5s)
  const [accounts, driversRes] = await Promise.all([
    fetchPortalAuthAccounts(),
    withTimeout(supabase.from('drivers').select('*').limit(100), 3500, null),
  ])
  let record = accounts.drivers?.[p10] || null
  let dbDriver = null
  if (Array.isArray(driversRes?.data)) {
    dbDriver = driversRes.data.find((d) => normalizePhone10(d.mobile) === p10) || null
  }

  const savedPwd = record?.password || dbDriver?.documents?._auth?.password || ''
  const isDemoDefault = p10 === '9876543210' && (pwd === 'driver@2026' || pwd === savedPwd)

  if (savedPwd && pwd !== savedPwd && !isDemoDefault) {
    return { ok: false, error: 'Incorrect password for this phone number' }
  }
  if (!savedPwd && !dbDriver && !isDemoDefault) {
    return { ok: false, error: 'Phone number not registered. Please Sign Up first.' }
  }
  if (dbDriver && !savedPwd && !isDemoDefault && pwd !== 'driver@2026') {
    return { ok: false, error: 'Incorrect password (or use registered password)' }
  }

  const driverId = dbDriver?.id || record?.id || getDriverIdFromPhone(p10)
  const formattedMobile = dbDriver?.mobile || record?.mobile || formatPhoneIN(p10)

  if (!record) {
    accounts.drivers[p10] = {
      id: driverId,
      name: dbDriver?.name || 'Driver Partner',
      mobile: formattedMobile,
      phone10: p10,
      email: dbDriver?.email || '',
      password: pwd,
      createdAt: new Date().toISOString(),
    }
    savePortalAuthAccounts(accounts)
  }

  return {
    ok: true,
    driver: {
      driverId,
      name: dbDriver?.name || record?.name || 'Rakesh Kumar',
      mobile: formattedMobile,
      email: dbDriver?.email || record?.email || '',
      dob: dbDriver?.dob || record?.dob || '15-07-1995',
      gender: dbDriver?.gender || record?.gender || 'Male',
      status: dbDriver?.status || 'Verified',
      password: pwd,
    },
    vehicle: dbDriver
      ? {
          name: dbDriver.vehicle_name || 'Maruti Suzuki Eeco',
          type: dbDriver.vehicle_name || 'Maruti Suzuki Eeco',
          brand: dbDriver.vehicle_brand || 'Maruti Suzuki',
          model: dbDriver.vehicle_model || 'Eeco Ambulance',
          number: dbDriver.vehicle_number || 'MP09 AB 1234',
        }
      : record?.vehicle || null,
    docs: dbDriver?.documents || record?.docs || null,
  }
}

export async function registerCustomerWithPassword({ name, mobile, password, email = '' }) {
  const p10 = normalizePhone10(mobile)
  const id = `CUST-${p10 || Date.now()}`
  const formattedMobile = formatPhoneIN(p10)
  const pwd = String(password || '').trim()
  const nowIso = new Date().toISOString()

  const accounts = await fetchPortalAuthAccounts()
  accounts.customers[p10] = {
    id,
    name: name.trim(),
    mobile: formattedMobile,
    phone10: p10,
    email: email.trim(),
    password: pwd,
    createdAt: nowIso,
  }
  await savePortalAuthAccounts(accounts)

  try {
    await withTimeout(
      supabase.from('customers').upsert({
        id,
        name: name.trim(),
        mobile: formattedMobile,
        email: email.trim(),
        emergency_contact: formattedMobile,
        wallet_balance: 0,
        updated_at: nowIso,
      }),
      2500,
      null
    )
  } catch {
    // non-blocking
  }

  return {
    ok: true,
    id,
    customer: { id, name: name.trim(), mobile: formattedMobile, email: email.trim() },
  }
}

export async function loginCustomerWithPassword(mobile, password) {
  const p10 = normalizePhone10(mobile)
  if (!p10 || p10.length < 10) {
    return { ok: false, error: 'Please enter a valid 10-digit phone number' }
  }
  const pwd = String(password || '').trim()
  if (!pwd) {
    return { ok: false, error: 'Please enter your password' }
  }

  const [accounts, custsRes] = await Promise.all([
    fetchPortalAuthAccounts(),
    withTimeout(supabase.from('customers').select('*').limit(100), 3500, null),
  ])
  const record = accounts.customers?.[p10] || null
  let dbCust = null
  if (Array.isArray(custsRes?.data)) {
    dbCust = custsRes.data.find((c) => normalizePhone10(c.mobile) === p10) || null
  }

  if (!record && !dbCust) {
    return { ok: false, error: 'Phone number not registered. Please Sign Up first.' }
  }
  if (record?.password && pwd !== record.password) {
    return { ok: false, error: 'Incorrect password for this phone number' }
  }

  const id = dbCust?.id || record?.id || `CUST-${p10}`
  const name = dbCust?.name || record?.name || 'Customer'
  const formattedMobile = dbCust?.mobile || record?.mobile || formatPhoneIN(p10)
  const email = dbCust?.email || record?.email || ''

  if (!record) {
    accounts.customers[p10] = {
      id,
      name,
      mobile: formattedMobile,
      phone10: p10,
      email,
      password: pwd,
      createdAt: new Date().toISOString(),
    }
    savePortalAuthAccounts(accounts)
  }

  try {
    withTimeout(
      supabase.from('customers').upsert({
        id,
        name,
        mobile: formattedMobile,
        email,
        updated_at: new Date().toISOString(),
      }),
      2500,
      null
    )
  } catch {
    // non-blocking
  }

  return {
    ok: true,
    user: { id, name, mobile: formattedMobile, email },
    customer: { id, name, mobile: formattedMobile, email },
  }
}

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
      documents: state.driver?.password
        ? {
            ...(state.documents || {}),
            _auth: {
              ...(state.documents?._auth || {}),
              password: state.driver.password,
              phone10: normalizePhone10(state.driver?.mobile),
            },
          }
        : state.documents || {},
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

function isPendingAmbulanceOrderRow(r) {
  if (!r) return false
  const st = String(r.status || '').trim()
  const stage = String(r.stage || '').trim()
  const drvId = String(r.driver_id || '').trim()
  const payMode = String(r.payment_mode || '').toLowerCase()
  if (payMode.includes('cancelled')) return false
  if (['Completed', 'Cancelled', 'Driver Assigned', 'On Trip', 'Rejected'].includes(st)) {
    return false
  }
  if (stage === 'completed' || stage === 'cancelled' || stage === 'on_way' || stage === 'arrived' || stage === 'in_trip') {
    return false
  }
  if (drvId.startsWith('DRV')) return false
  if (st === 'Booked' || st === 'Searching Driver') return true
  // Fallback for ambulance orders whose status was touched by hospital alert while still waiting for driver
  return (
    (r.kind === 'Ambulance' || r.kind === 'Hospital Ambulance') &&
    (drvId === 'PENDING' || !drvId || stage === 'searching')
  )
}

export async function fetchPendingCustomerOrders() {
  let local = []
  try {
    const raw = localStorage.getItem(LIVE_ORDERS_LOCAL_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) {
      local = parsed.filter(isPendingAmbulanceOrderRow)
    }
  } catch {
    // ignore
  }
  let remote = []
  try {
    const res = await withTimeout(
      supabase
        .from('customer_bookings')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(35),
      4000,
      null
    )
    const data = res?.data
    if (Array.isArray(data)) {
      remote = data.filter(isPendingAmbulanceOrderRow)
    }
  } catch {
    // fallback local
  }
  const byId = new Map()
  local.forEach((r) => byId.set(r.id, r))
  remote.forEach((r) => byId.set(r.id, r))
  return Array.from(byId.values())
    .sort((a, b) => {
      const ta = new Date(a.updated_at || a.created_at || 0).getTime()
      const tb = new Date(b.updated_at || b.created_at || 0).getTime()
      return tb - ta
    })
    .map((r) => ({
    id: r.id,
    bookingId: r.id,
    isLiveCustomerOrder: true,
    bookingType: r.category === 'Outstation' ? 'Outstation' : r.category === 'Rental' ? 'Rental' : 'Local',
    category: r.category || 'BLS',
    serviceType: r.vehicle_name || r.category || 'Ambulance',
    patientName: r.customer_name || r.patient_name || 'Customer',
    patientAge: r.patient_age || null,
    disease: r.disease || null,
    shiftingBoys: Number(r.shifting_boys || 0),
    freezerBox: !!r.freezer_box,
    deadBodySupport: !!r.dead_body_support,
    rentalHours: r.rental_hours ?? null,
    rentalStartTime: r.rental_start_time ?? null,
    paymentMode: r.payment_mode || r.payment_scheme || 'Cash / UPI',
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
