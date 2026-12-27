import { createClient } from '@supabase/supabase-js'
import { checkAreaAllowed, mergeAdminConfig } from '../admin/adminConfig.js'
import {
  computeCommissionBreakdown,
  extractBookingAddonsList,
} from './bookingSettlement.js'
import {
  computeDriverIncentiveProgress,
  generateSeparateDropOtp,
} from './incentiveUtils.js'

const SUPABASE_URL = 'https://bqnuiqqyprvrrwedrnts.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_4H-2ySk0Xlv7Oqq3eXWf-g_VhsPqNIV'

const fetchWithTimeout = (input, init = {}) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  if (init?.signal) {
    if (init.signal.aborted) controller.abort()
    else init.signal.addEventListener('abort', () => controller.abort(), { once: true })
  }
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer))
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
  global: { fetch: fetchWithTimeout },
})

export const LIVE_ORDERS_LOCAL_KEY = 'sai_seva_live_customer_orders_v1'
const DRIVER_CLOSED_ORDERS_KEY = 'sai_seva_driver_closed_orders_v1'

export function getClosedOrderIdsSet() {
  try {
    const raw = localStorage.getItem(DRIVER_CLOSED_ORDERS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? parsed.filter(Boolean) : [])
  } catch {
    return new Set()
  }
}

export function addClosedOrderId(bookingId) {
  if (!bookingId) return
  try {
    const set = getClosedOrderIdsSet()
    set.add(String(bookingId))
    const trimmed = Array.from(set).slice(-300)
    localStorage.setItem(DRIVER_CLOSED_ORDERS_KEY, JSON.stringify(trimmed))
  } catch {
    // ignore storage errors
  }
}
export const PORTAL_AUTH_LOCAL_KEY = 'sai_seva_portal_auth_accounts_v1'
export const BOOKING_TELEMETRY_LOCAL_KEY = 'sai_seva_booking_live_telemetry_v1'

export const ACTIVE_DRIVER_BOOKING_STATUSES = [
  'Accepted',
  'Driver Assigned',
  'Driver Accepted',
  'Driver Coming',
  'Arrived',
  'Reached Pickup',
  'On Trip',
  'Ongoing',
]

export const ACTIVE_DRIVER_BOOKING_STAGES = [
  'accepted',
  'on_way',
  'arrived',
  'otp_verified',
  'in_trip',
  'ongoing',
]

export function triggerBrowserNotification(title, body) {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    if (Notification.permission === 'granted') {
      new Notification(title, { body, tag: `saiseva-${Date.now()}` })
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          new Notification(title, { body, tag: `saiseva-${Date.now()}` })
        }
      })
    }
  } catch {
    // ignore unsupported environments
  }
}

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

export const DRIVER_ROLE_EMAIL_DOMAIN = 'driver.saiseva.app'
export const CUSTOMER_ROLE_EMAIL_DOMAIN = 'customer.saiseva.app'

export function getRoleAuthEmail(role, phone10) {
  const clean = normalizePhone10(phone10)
  return role === 'driver'
    ? `drv.${clean}@${DRIVER_ROLE_EMAIL_DOMAIN}`
    : `cust.${clean}@${CUSTOMER_ROLE_EMAIL_DOMAIN}`
}

export async function checkPortalPhoneStatus(role, mobile) {
  const p10 = normalizePhone10(mobile)
  if (!p10 || p10.length !== 10) {
    return { ok: false, error: 'Please enter a valid 10-digit mobile number' }
  }
  const { data, error } = await supabase.rpc('check_portal_phone_status', {
    p_role: role,
    p_phone10: p10,
  })
  if (error) return { ok: false, error: error.message }
  return data || { ok: false, error: 'Could not verify mobile status' }
}

export async function requestPortalOtp(role, mobile, purpose = 'signup') {
  const p10 = normalizePhone10(mobile)
  if (!p10 || p10.length !== 10) {
    return { ok: false, error: 'Please enter a valid 10-digit mobile number' }
  }
  const { data, error } = await supabase.rpc('request_portal_otp', {
    p_role: role,
    p_phone10: p10,
    p_purpose: purpose,
  })
  if (error) return { ok: false, error: error.message }
  return data || { ok: false, error: 'Could not generate OTP' }
}

export async function verifyPortalOtp(role, mobile, purpose, code) {
  const p10 = normalizePhone10(mobile)
  const { data, error } = await supabase.rpc('verify_portal_otp', {
    p_role: role,
    p_phone10: p10,
    p_purpose: purpose,
    p_code: String(code || '').replace(/\D/g, ''),
  })
  if (error) return { ok: false, error: error.message }
  return data || { ok: false, error: 'OTP verification failed' }
}

export async function resetPortalPasswordWithOtp(role, mobile, code, newPassword) {
  const p10 = normalizePhone10(mobile)
  if (!newPassword || String(newPassword).length < 6) {
    return { ok: false, error: 'New password must be at least 6 characters.' }
  }
  const { data, error } = await supabase.rpc('reset_portal_password_with_otp', {
    p_role: role,
    p_phone10: p10,
    p_code: String(code || '').replace(/\D/g, ''),
    p_new_password: String(newPassword),
  })
  if (error) return { ok: false, error: error.message }
  return data || { ok: false, error: 'Password reset failed' }
}

export async function signOutPortalSession() {
  try {
    await supabase.auth.signOut()
  } catch {
    // ignore
  }
}

async function signInWithPasswordRetry(emailAlias, rawPassword) {
  const pwd = String(rawPassword || '')
  let res = await supabase.auth.signInWithPassword({ email: emailAlias, password: pwd })
  if (res.error && pwd !== pwd.trim() && pwd.trim().length > 0) {
    res = await supabase.auth.signInWithPassword({ email: emailAlias, password: pwd.trim() })
  }
  return res
}

function classifyAuthError(errMsg) {
  const m = String(errMsg || '').toLowerCase()
  if (m.includes('email not confirmed')) {
    return 'Auth email confirmation pending on server. Please contact Admin or try Forgot Password.'
  }
  if (m.includes('too many requests') || m.includes('rate limit')) {
    return 'Too many login attempts. Please wait 1 minute and try again.'
  }
  if (
    m.includes('abort') ||
    m.includes('timed out') ||
    m.includes('timeout') ||
    m.includes('502') ||
    m.includes('503') ||
    m.includes('504') ||
    m.includes('522')
  ) {
    return 'Server slow ya temporarily unavailable hai (timeout). 10 second baad dubara try karein — agar problem rahe to Supabase project restart karein.'
  }
  if (m.includes('failed to fetch') || m.includes('fetch failed') || m.includes('network')) {
    return 'Network error — please check your internet connection and retry.'
  }
  return ''
}

export async function registerDriverWithPassword({ driver, vehicle, docs }) {
  const p10 = normalizePhone10(driver?.mobile)
  if (!p10 || p10.length !== 10) {
    return { ok: false, error: 'Please enter a valid 10-digit mobile number.' }
  }
  const pwd = String(driver?.password || '').trim()
  if (pwd.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' }
  }

  // Enforce unique mobile number within Driver role (Customer & Driver use isolated auth aliases/tables)
  const status = await checkPortalPhoneStatus('driver', p10)
  if (status?.ok && status.exists) {
    return {
      ok: false,
      error: status.verified
        ? 'This mobile number is already registered as a Driver. Please Login.'
        : 'This mobile number is registered but OTP verification is pending. Please verify OTP.',
      needsOtpVerification: !status.verified,
      phone10: p10,
    }
  }

  const emailAlias = getRoleAuthEmail('driver', p10)
  let { data: authData, error: authError } = await supabase.auth.signUp({
    email: emailAlias,
    password: pwd,
  })
  // Self-heal orphan auth user (earlier partial signup where driver_profiles insert failed)
  if (authError?.message?.toLowerCase().includes('already registered')) {
    const retrySignIn = await signInWithPasswordRetry(emailAlias, pwd)
    if (retrySignIn.data?.user?.id) {
      authData = retrySignIn.data
      authError = null
    }
  }
  if (authError || !authData?.user?.id) {
    const netMsg = classifyAuthError(authError?.message)
    return {
      ok: false,
      error:
        netMsg ||
        (authError?.message?.toLowerCase().includes('already registered')
          ? 'This mobile number is already registered as a Driver. Please Login (or use Forgot Password).'
          : authError?.message || 'Driver registration failed.'),
    }
  }

  // Establish authenticated session immediately for RLS-protected profile insert
  if (!authData.session) {
    await signInWithPasswordRetry(emailAlias, pwd)
  }

  const driverId = getDriverIdFromPhone(p10)
  const formattedMobile = formatPhoneIN(p10)
  const nowIso = new Date().toISOString()

  const { error: profErr } = await supabase.from('driver_profiles').upsert(
    {
      auth_user_id: authData.user.id,
      driver_id: driverId,
      phone10: p10,
      full_name: driver?.name?.trim() || 'Driver Partner',
      email: driver?.email?.trim() || '',
      role: 'driver',
      phone_verified: false,
      is_active: false,
    },
    { onConflict: 'auth_user_id' }
  )
  if (profErr) {
    return { ok: false, error: profErr.message || 'Could not save driver profile.' }
  }

  // Save operational metadata in public.drivers (NO plaintext password stored!)
  const safeDocs = { ...(docs || {}) }
  delete safeDocs._auth
  try {
    await withTimeout(
      supabase.from('drivers').upsert({
        id: driverId,
        name: driver?.name?.trim() || 'Driver Partner',
        mobile: formattedMobile,
        email: driver?.email?.trim() || '',
        dob: driver?.dob || '',
        gender: driver?.gender || 'Male',
        rating: 4.8,
        status: 'Pending OTP Verification',
        is_online: false,
        duty_mode: 'OFF DUTY',
        vehicle_name: vehicle?.name || vehicle?.type || '',
        vehicle_number: vehicle?.number || '',
        vehicle_brand: vehicle?.brand || '',
        vehicle_model: vehicle?.model || '',
        enabled_services: {
          micro_ambulance: false,
          mini_ambulance: false,
          mini_non_ac: false,
          big_ambulance: false,
          icu_ambulance: false,
          dead_body_van: false,
          swargarath: false,
          outstation_rental: false,
          local_rental: false,
        },
        documents: safeDocs,
        updated_at: nowIso,
      }),
      3500,
      null
    )
  } catch {
    // non-blocking
  }

  // Sign out until OTP is verified
  await signOutPortalSession()

  const otpRes = await requestPortalOtp('driver', p10, 'signup')
  return {
    ok: true,
    driverId,
    phone10: p10,
    mobile: formattedMobile,
    needsOtpVerification: true,
    otpPreview: otpRes?.otp_preview || '',
    deliveryMode: otpRes?.delivery_mode || 'in_app_otp',
  }
}

export async function loginDriverWithPassword(mobile, password) {
  const p10 = normalizePhone10(mobile)
  if (!p10 || p10.length !== 10) {
    return { ok: false, error: 'Please enter a valid 10-digit mobile number' }
  }
  const pwd = String(password || '')
  if (!pwd) {
    return { ok: false, error: 'Please enter your password' }
  }

  const emailAlias = getRoleAuthEmail('driver', p10)
  const { data: authData, error: authErr } = await signInWithPasswordRetry(emailAlias, pwd)
  if (authErr || !authData?.user?.id) {
    const netMsg = classifyAuthError(authErr?.message)
    if (netMsg) return { ok: false, error: netMsg }
    const st = await checkPortalPhoneStatus('driver', p10)
    if (st?.ok && !st.exists && st.exists_in_other_role) {
      return {
        ok: false,
        error: 'Yeh number Customer account mein registered hai. Driver Login ke liye pehle Driver Sign Up karein.',
      }
    }
    if (st?.ok && !st.exists) {
      return { ok: false, error: 'Mobile number is not registered as a Driver. Please Sign Up first.' }
    }
    return {
      ok: false,
      error: 'Incorrect password for this Driver account. Forgot Password (OTP Reset) use karein.',
    }
  }

  // Strictly enforce Driver Profile table role + OTP verification under RLS (auto-heal missing profile!)
  let { data: profile, error: profErr } = await supabase
    .from('driver_profiles')
    .select('*')
    .eq('auth_user_id', authData.user.id)
    .maybeSingle()

  if (!profile && !profErr) {
    const driverId = getDriverIdFromPhone(p10)
    const { data: healed } = await supabase
      .from('driver_profiles')
      .upsert(
        {
          auth_user_id: authData.user.id,
          driver_id: driverId,
          phone10: p10,
          full_name: 'Driver Partner',
          email: '',
          role: 'driver',
          phone_verified: false,
          is_active: false,
        },
        { onConflict: 'auth_user_id' }
      )
      .select('*')
      .maybeSingle()
    profile = healed || null
  }

  if (profErr || !profile || profile.role !== 'driver') {
    await signOutPortalSession()
    return { ok: false, error: 'Access denied: No valid Driver profile linked to this account.' }
  }
  if (!profile.phone_verified || !profile.is_active) {
    await signOutPortalSession()
    return {
      ok: false,
      needsOtpVerification: true,
      phone10: p10,
      error: 'Mobile OTP verification is pending! Please verify OTP to activate your Driver account.',
    }
  }

  const { data: dbDriver } = await withTimeout(
    supabase.from('drivers').select('*').eq('id', profile.driver_id).maybeSingle(),
    3500,
    null
  )

  const formattedMobile = dbDriver?.mobile || formatPhoneIN(p10)
  return {
    ok: true,
    driver: {
      driverId: profile.driver_id,
      name: dbDriver?.name || profile.full_name,
      mobile: formattedMobile,
      email: dbDriver?.email || profile.email || '',
      dob: dbDriver?.dob || '15-07-1995',
      gender: dbDriver?.gender || 'Male',
      status: dbDriver?.status || 'Pending Approval',
      rating: dbDriver?.rating ?? 4.8,
      photoUrl: dbDriver?.documents?.profilePhoto?.dataUrl || '',
    },
    vehicle: dbDriver
      ? {
          name: dbDriver.vehicle_name || 'Assigned by Admin',
          type: dbDriver.vehicle_name || 'Assigned by Admin',
          brand: dbDriver.vehicle_brand || '',
          model: dbDriver.vehicle_model || '',
          number: dbDriver.vehicle_number || 'Pending',
        }
      : null,
    enabledServices: dbDriver?.enabled_services || {
      micro_ambulance: false,
      mini_ambulance: false,
      mini_non_ac: false,
      big_ambulance: false,
      icu_ambulance: false,
      dead_body_van: false,
      swargarath: false,
      outstation_rental: false,
      local_rental: false,
    },
    docs: dbDriver?.documents || null,
  }
}

export async function registerCustomerWithPassword({ name, mobile, password, email = '' }) {
  const p10 = normalizePhone10(mobile)
  if (!p10 || p10.length !== 10) {
    return { ok: false, error: 'Please enter a valid 10-digit mobile number.' }
  }
  const pwd = String(password || '').trim()
  if (pwd.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' }
  }

  const status = await checkPortalPhoneStatus('customer', p10)
  if (status?.ok && status.exists) {
    return {
      ok: false,
      error: status.verified
        ? 'This mobile number is already registered as a Customer. Please Login.'
        : 'Account exists but OTP verification is pending. Please verify OTP.',
      needsOtpVerification: !status.verified,
      phone10: p10,
    }
  }

  const emailAlias = getRoleAuthEmail('customer', p10)
  let { data: authData, error: authError } = await supabase.auth.signUp({
    email: emailAlias,
    password: pwd,
  })
  // Self-heal orphan auth user (earlier partial signup where customer_profiles insert failed)
  if (authError?.message?.toLowerCase().includes('already registered')) {
    const retrySignIn = await signInWithPasswordRetry(emailAlias, pwd)
    if (retrySignIn.data?.user?.id) {
      authData = retrySignIn.data
      authError = null
    }
  }
  if (authError || !authData?.user?.id) {
    const netMsg = classifyAuthError(authError?.message)
    return {
      ok: false,
      error:
        netMsg ||
        (authError?.message?.toLowerCase().includes('already registered')
          ? 'This mobile number is already registered as a Customer. Please Login (or use Forgot Password).'
          : authError?.message || 'Customer registration failed.'),
    }
  }

  if (!authData.session) {
    await signInWithPasswordRetry(emailAlias, pwd)
  }

  const id = `CUST-${p10}`
  const formattedMobile = formatPhoneIN(p10)
  const nowIso = new Date().toISOString()

  const { error: profErr } = await supabase.from('customer_profiles').upsert(
    {
      auth_user_id: authData.user.id,
      customer_id: id,
      phone10: p10,
      full_name: name.trim(),
      email: email.trim(),
      role: 'customer',
      phone_verified: false,
      is_active: false,
    },
    { onConflict: 'auth_user_id' }
  )
  if (profErr) {
    return { ok: false, error: profErr.message || 'Could not save customer profile.' }
  }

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
      3500,
      null
    )
  } catch {
    // non-blocking
  }

  await signOutPortalSession()

  const otpRes = await requestPortalOtp('customer', p10, 'signup')
  return {
    ok: true,
    id,
    phone10: p10,
    needsOtpVerification: true,
    otpPreview: otpRes?.otp_preview || '',
    deliveryMode: otpRes?.delivery_mode || 'in_app_otp',
    customer: { id, name: name.trim(), mobile: formattedMobile, email: email.trim() },
  }
}

export async function loginCustomerWithPassword(mobile, password) {
  const p10 = normalizePhone10(mobile)
  if (!p10 || p10.length !== 10) {
    return { ok: false, error: 'Please enter a valid 10-digit mobile number' }
  }
  const pwd = String(password || '')
  if (!pwd) {
    return { ok: false, error: 'Please enter your password' }
  }

  const emailAlias = getRoleAuthEmail('customer', p10)
  const { data: authData, error: authErr } = await signInWithPasswordRetry(emailAlias, pwd)
  if (authErr || !authData?.user?.id) {
    const netMsg = classifyAuthError(authErr?.message)
    if (netMsg) return { ok: false, error: netMsg }
    const st = await checkPortalPhoneStatus('customer', p10)
    if (st?.ok && !st.exists && st.exists_in_other_role) {
      return {
        ok: false,
        error: 'Yeh number Driver account mein registered hai. Customer Login ke liye pehle Customer Sign Up karein.',
      }
    }
    if (st?.ok && !st.exists) {
      return { ok: false, error: 'Mobile number is not registered as a Customer. Please Sign Up first.' }
    }
    return {
      ok: false,
      error: 'Incorrect password for this Customer account. Forgot Password (OTP Reset) use karein.',
    }
  }

  let { data: profile, error: profErr } = await supabase
    .from('customer_profiles')
    .select('*')
    .eq('auth_user_id', authData.user.id)
    .maybeSingle()

  if (!profile && !profErr) {
    const id = `CUST-${p10}`
    const { data: healed } = await supabase
      .from('customer_profiles')
      .upsert(
        {
          auth_user_id: authData.user.id,
          customer_id: id,
          phone10: p10,
          full_name: 'Customer',
          email: '',
          role: 'customer',
          phone_verified: false,
          is_active: false,
        },
        { onConflict: 'auth_user_id' }
      )
      .select('*')
      .maybeSingle()
    profile = healed || null
  }

  if (profErr || !profile || profile.role !== 'customer') {
    await signOutPortalSession()
    return { ok: false, error: 'Access denied: No valid Customer profile linked to this account.' }
  }
  if (!profile.phone_verified || !profile.is_active) {
    await signOutPortalSession()
    return {
      ok: false,
      needsOtpVerification: true,
      phone10: p10,
      error: 'Mobile OTP verification is pending! Please verify OTP to activate your Customer account.',
    }
  }

  const formattedMobile = formatPhoneIN(p10)
  return {
    ok: true,
    user: { id: profile.customer_id, name: profile.full_name, mobile: formattedMobile, email: profile.email || '' },
    customer: { id: profile.customer_id, name: profile.full_name, mobile: formattedMobile, email: profile.email || '' },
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
      // Note: enabled_services, vehicle_name, vehicle_number, vehicle_brand, vehicle_model are Admin-controlled ONLY!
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
  // BACKEND / API 20 KM SERVICE AREA RESTRICTION:
  // Validate BOTH Pickup & Drop against live Admin-selected city center (20 KM radius) before creating a new pending order.
  if (
    booking?.kind === 'Ambulance' &&
    (booking.stage === 'searching' || booking.status === 'Pending' || booking.status === 'Pending Fare Offer')
  ) {
    try {
      const cfgRes = await withTimeout(
        supabase.from('admin_settings').select('value').eq('key', 'admin_panel_config').maybeSingle(),
        3500,
        null
      )
      if (cfgRes?.data?.value) {
        const parsed =
          typeof cfgRes.data.value === 'string' ? JSON.parse(cfgRes.data.value) : cfgRes.data.value
        const liveCfg = mergeAdminConfig(parsed)
        const areaCheck = checkAreaAllowed(booking.pickup, booking.drop, liveCfg, {
          pickupCoords: booking.pickupCoords || null,
          dropCoords: booking.dropCoords || null,
        })
        if (!areaCheck.allowed) {
          return {
            ok: false,
            error: 'ORDER NOT SERVICE AVAILABLE',
            areaCheck,
          }
        }
      }
    } catch {
      // allow fallback only if config fetch fails offline
    }
  }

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
    const { error } = await supabase.from('customer_bookings').upsert(record)
    if (error) return { ok: false, error: error.message }
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error' }
  }
  // Persist full Add-ons & Customer Requirements in telemetry so ZERO details are lost for Driver
  try {
    const isOx = Boolean(booking.oxygen ?? booking.addons?.oxygen)
    const oxQty = isOx
      ? Math.max(1, Number(booking.oxygenQty ?? booking.addons?.oxygenQty ?? 1))
      : 0
    const addonsDetail = {
      oxygen: isOx,
      oxygenQty: oxQty,
      ac: Boolean(booking.ac ?? booking.addons?.ac),
      freezerBox: Boolean(booking.freezerBox ?? booking.addons?.freezerBox),
      deadBodySupport: Boolean(booking.deadBodySupport ?? booking.addons?.deadBodySupport),
      shiftingBoys: Number(booking.shiftingBoys ?? booking.addons?.shiftingBoys ?? 0),
      patientShifting: Boolean(booking.patientShifting ?? booking.addons?.patientShifting),
      bedShifting: Boolean(booking.bedShifting ?? booking.addons?.bedShifting),
      customerNotes: String(booking.customerNotes ?? booking.addons?.customerNotes ?? '').trim(),
    }
    const selMeta = booking.selectedDriverMeta || null
    const sepDropOtp =
      booking.kind === 'Ambulance' && booking.otp
        ? generateSeparateDropOtp(booking.otp)
        : null
    await upsertBookingTelemetry(booking.id, {
      addonsDetail,
      addonsBreakdown: extractBookingAddonsList({ ...booking, oxygenQty: oxQty, addonsDetail }),
      customerNotes: addonsDetail.customerNotes,
      selectedDriverId: selMeta?.driverId || (String(booking.driverId || '').startsWith('DEMO-DRV-') ? booking.driverId : null),
      selectedDriverName: selMeta?.driverName || (String(booking.driverName || '').replace(/^Requested:\s*/i, '').trim() || null),
      selectedVehicleNumber: selMeta?.vehicleNumber || booking.vehicleNumber || null,
      acMode: selMeta?.acMode || null,
      deadBodySupport: addonsDetail.deadBodySupport,
      linkedBedId: booking.linkedBedId || null,
      source: booking.source || (booking.linkedHospitalId ? 'hospital' : 'customer'),
      isHospitalBooking: Boolean(
        booking.isHospitalBooking || booking.linkedBedId || booking.linkedHospitalId || booking.kind === 'Hospital Ambulance'
      ),
      linkedHospitalId: booking.linkedHospitalId || null,
      linkedHospitalName: booking.linkedHospitalName || null,
      hospitalDetails: booking.hospitalDetails || null,
      ...(sepDropOtp ? { dropOtp: sepDropOtp } : {}),
    })
  } catch {
    // non-blocking
  }
  return { ok: true, record }
}

function isPlaceholderDriverId(drvId) {
  const s = String(drvId || '').trim()
  return (
    !s ||
    s === 'PENDING' ||
    s === 'UNASSIGNED' ||
    s.startsWith('DEMO-DRV-') ||
    s.startsWith('hosp-')
  )
}

export function isBookingRowActiveForDriver(r) {
  if (!r) return false
  if (r.kind && r.kind !== 'Ambulance' && r.kind !== 'Hospital Ambulance') return false
  const st = String(r.status || '').trim()
  const stage = String(r.stage || '').trim()
  const drvId = String(r.driver_id || '').trim()
  if (isPlaceholderDriverId(drvId)) return false
  if (['Completed', 'Cancelled', 'Rejected'].includes(st)) return false
  if (['completed', 'cancelled'].includes(stage)) return false
  const rowTs = new Date(r.updated_at || r.created_at || 0).getTime()
  if (rowTs > 0 && Date.now() - rowTs > 12 * 3600 * 1000) return false
  return (
    ACTIVE_DRIVER_BOOKING_STATUSES.includes(st) ||
    ACTIVE_DRIVER_BOOKING_STAGES.includes(stage)
  )
}

function isPendingAmbulanceOrderRow(r, telemetry = null) {
  if (!r) return false
  if (r.kind && r.kind !== 'Ambulance' && r.kind !== 'Hospital Ambulance') return false
  const stRaw = String(r.status || '').trim()
  const stLow = stRaw.toLowerCase()
  const stageLow = String(r.stage || '').trim().toLowerCase()
  const telStageLow = String(telemetry?.stage || '').trim().toLowerCase()
  const drvId = String(r.driver_id || '').trim()
  const payMode = String(r.payment_mode || '').toLowerCase()
  if (payMode.includes('cancelled') || payMode.includes('canceled')) return false
  const rowTs = new Date(r.updated_at || r.created_at || 0).getTime()
  if (rowTs > 0 && Date.now() - rowTs > 4 * 3600 * 1000) return false
  // Strictly block any cancelled / disapproved / rejected / completed / accepted / ongoing status (case-insensitive!)
  const blockedWords = [
    'complet',
    'cancel',
    'reject',
    'disapprov',
    'declin',
    'clos',
    'accept',
    'assign',
    'arriv',
    'reach',
    'on trip',
    'ongoing',
    'ended',
  ]
  if (blockedWords.some((w) => stLow.includes(w))) return false
  if (
    ['completed', 'cancelled', 'canceled', 'rejected', 'closed', 'on_way', 'arrived', 'otp_verified', 'in_trip', 'ongoing'].includes(stageLow) ||
    ['completed', 'cancelled', 'canceled', 'rejected', 'closed', 'on_way', 'arrived', 'otp_verified', 'in_trip', 'ongoing'].includes(telStageLow)
  ) {
    return false
  }
  if (
    drvId &&
    drvId !== 'PENDING' &&
    drvId !== 'UNASSIGNED' &&
    !drvId.startsWith('DEMO-DRV-') &&
    !drvId.startsWith('hosp-')
  ) {
    return false
  }
  return true
}

/**
 * Determine which Admin-assigned driver service keys match a booking order.
 */
export function resolveOrderServiceKeys(r) {
  const cat = String(r?.category || '').toLowerCase()
  const vName = String(r?.vehicle_name || r?.serviceType || '').toLowerCase()
  const text = `${cat} ${vName}`
  const keys = new Set()

  // Always include mode key if Rental/Outstation, AND also include matching vehicle/category key
  // so e.g. Outstation + N-ICU reaches both Outstation AND ICU drivers!
  if (text.includes('rental') || cat === 'rental') {
    keys.add('local_rental')
  }
  if (text.includes('outstation') || cat === 'outstation') {
    keys.add('outstation_rental')
  }
  if (text.includes('swargarath') || text.includes('swargath') || text.includes('special van')) {
    keys.add('swargarath')
  }
  if (text.includes('dead body') || text.includes('mortuary') || text.includes('freezer') || r?.dead_body_support) {
    keys.add('dead_body_van')
  }
  if (
    text.includes('icu') ||
    text.includes('n-icu') ||
    text.includes('ventilator') ||
    text.includes('als') ||
    text.includes('nicu') ||
    text.includes('cardiac')
  ) {
    keys.add('icu_ambulance')
  }
  if (text.includes('traveller') || text.includes('tempo') || text.includes('big')) {
    keys.add('big_ambulance')
  }
  if (text.includes('micro') || text.includes('omni')) {
    keys.add('micro_ambulance')
  }
  if (text.includes('non ac') || text.includes('non-ac')) {
    keys.add('mini_non_ac')
  }
  if (
    text.includes('bolero') ||
    text.includes('tavera') ||
    text.includes('innova') ||
    text.includes('winger') ||
    text.includes('eeco') ||
    text.includes('eco') ||
    text.includes('mini') ||
    text.includes('normal') ||
    text.includes('oxygen') ||
    (text.includes('bls') && !text.includes('omni') && !text.includes('micro'))
  ) {
    keys.add('mini_ambulance')
  }
  if (keys.size === 0) {
    keys.add('mini_ambulance')
  }
  return Array.from(keys)
}

export function isOrderAllowedForDriverServices(r, enabledServices, assignedVehicleName = '') {
  if (!enabledServices || typeof enabledServices !== 'object') return false
  const activeKeys = Object.entries(enabledServices)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k)
  if (activeKeys.length === 0) return false

  const orderKeys = resolveOrderServiceKeys(r)
  if (orderKeys.some((k) => Boolean(enabledServices[k]))) return true

  // Allow exact assigned vehicle name match (e.g. Admin assigned "Bolero Ambulance" specifically)
  const vAssign = String(assignedVehicleName || '').toLowerCase().trim()
  const vOrder = String(r?.vehicle_name || r?.serviceType || '').toLowerCase().trim()
  if (vAssign && vOrder && (vOrder.includes(vAssign) || vAssign.includes(vOrder))) {
    return true
  }
  return false
}

export function mapBookingRowToDriverTrip(r, telemetry = null) {
  if (!r) return null
  const st = String(r.status || '').trim()
  const stage = String(r.stage || '').trim()
  const isOngoing = st === 'Ongoing' || st === 'On Trip' || stage === 'in_trip' || stage === 'ongoing'
  const isArrived = st === 'Arrived' || st === 'Reached Pickup' || stage === 'arrived' || stage === 'otp_verified'
  const telAddons = telemetry?.addonsDetail || {}
  const merged = {
    oxygen: Boolean(telAddons.oxygen),
    oxygenQty: telAddons.oxygen
      ? Math.max(1, Number(telAddons.oxygenQty || 1))
      : 0,
    ac: Boolean(telAddons.ac),
    patientShifting: Boolean(telAddons.patientShifting),
    bedShifting: Boolean(telAddons.bedShifting),
    freezerBox: Boolean(r.freezer_box || telAddons.freezerBox),
    shiftingBoys: Number(r.shifting_boys || telAddons.shiftingBoys || 0),
    patientAge: r.patient_age || null,
    disease: r.disease || null,
    rentalHours: r.rental_hours ?? null,
    rentalStartTime: r.rental_start_time ?? null,
    customerNotes: String(telemetry?.customerNotes || telAddons.customerNotes || '').trim(),
  }
  const addonsList =
    Array.isArray(telemetry?.addonsBreakdown) && telemetry.addonsBreakdown.length > 0
      ? telemetry.addonsBreakdown
      : extractBookingAddonsList(merged)
  return {
    id: r.id,
    bookingId: r.id,
    isLiveCustomerOrder: true,
    bookingType: r.category === 'Outstation' ? 'Outstation' : r.category === 'Rental' ? 'Rental' : 'Local',
    category: r.category || 'BLS',
    serviceType: r.vehicle_name || r.category || 'Ambulance',
    patientName: r.customer_name || r.patient_name || 'Customer',
    patientAge: merged.patientAge,
    disease: merged.disease,
    oxygen: merged.oxygen,
    oxygenQty: merged.oxygenQty,
    ac: merged.ac,
    patientShifting: merged.patientShifting,
    bedShifting: merged.bedShifting,
    shiftingBoys: merged.shiftingBoys,
    freezerBox: merged.freezerBox,
    deadBodySupport: Boolean(r.dead_body_support || telAddons.deadBodySupport || telemetry?.deadBodySupport),
    selectedDriverName:
      telemetry?.selectedDriverName ||
      (String(r.driver_id || '').startsWith('DEMO-DRV-')
        ? String(r.driver_name || '').replace(/^Requested:\s*/i, '').trim()
        : ''),
    selectedVehicleNumber:
      telemetry?.selectedVehicleNumber ||
      (r.vehicle_number && r.vehicle_number !== 'Assigning...' ? r.vehicle_number : ''),
    acMode: telemetry?.acMode || '',
    customerNotes: merged.customerNotes,
    addonsDetail: merged,
    addonsList,
    rentalHours: merged.rentalHours,
    rentalStartTime: merged.rentalStartTime,
    paymentMode: r.payment_mode || r.payment_scheme || 'Cash / UPI',
    isHospitalBooking: Boolean(
      String(r.id || '').startsWith('HAMB-') ||
        telemetry?.isHospitalBooking ||
        telemetry?.source === 'hospital' ||
        r.kind === 'Hospital Ambulance'
    ),
    bookingSource:
      String(r.id || '').startsWith('HAMB-') ||
      telemetry?.isHospitalBooking ||
      telemetry?.source === 'hospital' ||
      r.kind === 'Hospital Ambulance'
        ? 'hospital'
        : 'customer',
    linkedHospitalName:
      telemetry?.linkedHospitalName || telemetry?.hospitalDetails?.name || '',
    rating: 4.9,
    pickup: r.pickup || 'Pickup Location',
    drop: r.drop_location || 'Drop Location',
    distanceKm: Number(r.distance_km || 3.2),
    etaMin: Number(r.eta_min || 8),
    fare: Number(telemetry?.agreedFare || r.fare || 1200),
    agreedFare: telemetry?.agreedFare ? Number(telemetry.agreedFare) : null,
    // SECURITY: Never expose Customer Pickup OTP or Drop OTP in Driver state or UI
    otpProtected: true,
    dropOtpProtected: true,
    otpVerified: Boolean(telemetry?.otpUsed || isOngoing || stage === 'otp_verified'),
    dropOtpVerified: Boolean(telemetry?.dropOtpUsed || st === 'Completed' || stage === 'completed'),
    tripStarted: isOngoing,
    arrivedAtPickup: Boolean(isArrived || isOngoing || telemetry?.arrivedAtPickup),
    cancelReason: String(telemetry?.cancelReason || '').trim(),
    offerRejectReason: String(telemetry?.offerRejectReason || '').trim(),
    status: st || 'Pending',
    stage: stage || 'searching',
    virtualNumber: maskToVirtualPhone(r.customer_phone),
    urgency: r.kind === 'Ambulance' ? 'LIVE CUSTOMER ORDER' : r.kind,
    createdAt: r.date_label || 'Just now',
  }
}

export async function fetchPendingCustomerOrders(driverFilter = null) {
  let allowedServices = null
  let assignedVehicleName = ''
  if (driverFilter?.driverId) {
    try {
      const { data: drvRow } = await withTimeout(
        supabase
          .from('drivers')
          .select('enabled_services, vehicle_name, status')
          .eq('id', driverFilter.driverId)
          .maybeSingle(),
        3000,
        null
      )
      if (drvRow) {
        if (String(drvRow.status || '').toLowerCase() === 'blocked') return []
        allowedServices = drvRow.enabled_services || {}
        assignedVehicleName = drvRow.vehicle_name || ''
      }
    } catch {
      // ignore
    }
    if (!allowedServices && driverFilter.fallbackEnabledServices) {
      allowedServices = driverFilter.fallbackEnabledServices
      assignedVehicleName = driverFilter.fallbackVehicleName || ''
    }
  }

  let local = []
  try {
    const raw = localStorage.getItem(LIVE_ORDERS_LOCAL_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) {
      local = parsed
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
        .limit(45),
      4000,
      null
    )
    const data = res?.data
    if (Array.isArray(data)) {
      remote = data
    }
  } catch {
    // fallback local
  }
  // Merge by id preferring newer updated_at so Cancelled/Accepted/Completed status in DB overrides stale local cache
  const byId = new Map()
  local.forEach((r) => {
    if (r?.id) byId.set(r.id, r)
  })
  remote.forEach((r) => {
    if (!r?.id) return
    const prev = byId.get(r.id)
    const prevTs = new Date(prev?.updated_at || prev?.created_at || 0).getTime()
    const remTs = new Date(r.updated_at || r.created_at || 0).getTime()
    if (!prev || remTs >= prevTs) {
      byId.set(r.id, r)
    }
  })
  const mergedAll = Array.from(byId.values())
  try {
    localStorage.setItem(LIVE_ORDERS_LOCAL_KEY, JSON.stringify(mergedAll.slice(0, 60)))
  } catch {
    // ignore
  }
  const closedIds = getClosedOrderIdsSet()
  if (driverFilter?.excludeIds) {
    driverFilter.excludeIds.forEach((id) => closedIds.add(String(id)))
  }
  const telMap = await fetchBookingTelemetryMap()
  // TESTING OVERRIDE: route all Demo Driver selector bookings (DEMO-DRV-*) to ANY online driver during testing
  const TEST_BROADCAST_DEMO_ORDERS_TO_ANY_DRIVER = true

  return mergedAll
    .filter((r) => r?.id && !closedIds.has(String(r.id)))
    .filter((r) => isPendingAmbulanceOrderRow(r, telMap?.[r.id] || null))
    .filter((r) => {
      const targetDrv = String(r.driver_id || telMap?.[r.id]?.selectedDriverId || '').trim()
      if (targetDrv.startsWith('DEMO-DRV-') && TEST_BROADCAST_DEMO_ORDERS_TO_ANY_DRIVER) {
        return true
      }
      // If targeted to a real specific driver (not PENDING / not DEMO), route only to that driver
      if (
        driverFilter?.driverId &&
        targetDrv &&
        targetDrv !== 'PENDING' &&
        targetDrv !== 'UNASSIGNED' &&
        !targetDrv.startsWith('DEMO-DRV-') &&
        !targetDrv.startsWith('hosp-') &&
        targetDrv !== driverFilter.driverId
      ) {
        return false
      }
      return allowedServices
        ? isOrderAllowedForDriverServices(r, allowedServices, assignedVehicleName)
        : true
    })
    .sort((a, b) => {
      const ta = new Date(a.updated_at || a.created_at || 0).getTime()
      const tb = new Date(b.updated_at || b.created_at || 0).getTime()
      return tb - ta
    })
    .map((r) => mapBookingRowToDriverTrip(r, telMap?.[r.id] || null))
}

export async function updateBookingDispatchState(bookingId, patch) {
  if (!bookingId) return
  const nowIso = new Date().toISOString()
  const isClosing = ['Completed', 'Cancelled', 'Rejected'].includes(String(patch?.status || ''))
  if (isClosing) {
    addClosedOrderId(bookingId)
  }
  try {
    const raw = localStorage.getItem(LIVE_ORDERS_LOCAL_KEY)
    const list = raw ? JSON.parse(raw) : []
    if (Array.isArray(list)) {
      const exists = list.some((item) => item.id === bookingId)
      const updated = exists
        ? list.map((item) =>
            item.id === bookingId ? { ...item, ...patch, updated_at: nowIso } : item
          )
        : [{ id: bookingId, ...patch, updated_at: nowIso }, ...list]
      localStorage.setItem(LIVE_ORDERS_LOCAL_KEY, JSON.stringify(updated.slice(0, 60)))
      broadcastOrderSignal({
        type: isClosing ? 'ORDER_CLOSED' : 'ORDER_STATUS',
        id: bookingId,
        patch,
      })
    }
  } catch {
    // ignore
  }
  try {
    const { error } = await supabase
      .from('customer_bookings')
      .update({ ...patch, updated_at: nowIso })
      .eq('id', bookingId)
    return { ok: !error, error: error?.message || null }
  } catch (err) {
    return { ok: false, error: err?.message || 'Update failed' }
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

export async function fetchBookingTelemetryMap() {
  let local = {}
  try {
    const raw = localStorage.getItem(BOOKING_TELEMETRY_LOCAL_KEY)
    if (raw) local = JSON.parse(raw) || {}
  } catch {
    // ignore
  }
  let remote = {}
  try {
    const res = await withTimeout(
      supabase
        .from('admin_settings')
        .select('value')
        .eq('key', 'booking_live_telemetry')
        .maybeSingle(),
      3500,
      null
    )
    if (res?.data?.value) {
      remote =
        typeof res.data.value === 'string' ? JSON.parse(res.data.value) : res.data.value || {}
    }
  } catch {
    // fallback local
  }
  const merged = { ...remote }
  for (const [k, v] of Object.entries(local)) {
    const rem = merged[k]
    if (!rem || Number(v?.updatedAt || 0) >= Number(rem?.updatedAt || 0)) {
      merged[k] = { ...(rem || {}), ...(v || {}) }
    } else {
      merged[k] = { ...(v || {}), ...(rem || {}) }
    }
    // Always merge chat message lists cleanly by id
    const msgMap = new Map()
    for (const m of [...(rem?.chatMessages || []), ...(v?.chatMessages || [])]) {
      if (m?.id) msgMap.set(m.id, m)
    }
    if (msgMap.size > 0) {
      merged[k].chatMessages = Array.from(msgMap.values()).sort(
        (a, b) => Number(a.ts || 0) - Number(b.ts || 0)
      )
    }
  }
  try {
    localStorage.setItem(BOOKING_TELEMETRY_LOCAL_KEY, JSON.stringify(merged))
  } catch {
    // ignore
  }
  return merged
}

export async function fetchBookingTelemetry(bookingId) {
  if (!bookingId) return null
  const map = await fetchBookingTelemetryMap()
  return map[bookingId] || null
}

export async function upsertBookingTelemetry(bookingId, patch) {
  if (!bookingId) return null
  const map = await fetchBookingTelemetryMap()
  const prev = map[bookingId] || {}
  const nextEntry = {
    ...prev,
    ...patch,
    updatedAt: Date.now(),
  }
  // Keep up to 80 bookings, always prioritizing Hospital-linked & active offer entries so HAMB-* never evicts
  const entries = Object.entries({ ...map, [bookingId]: nextEntry })
    .sort((a, b) => {
      const aImp =
        a[1]?.linkedHospitalId ||
        a[0]?.startsWith('HAMB-') ||
        a[1]?.rentalOfferStatus === 'pending_customer_approval' ||
        a[1]?.rentalOfferStatus === 'accepted'
          ? 1
          : 0
      const bImp =
        b[1]?.linkedHospitalId ||
        b[0]?.startsWith('HAMB-') ||
        b[1]?.rentalOfferStatus === 'pending_customer_approval' ||
        b[1]?.rentalOfferStatus === 'accepted'
          ? 1
          : 0
      if (aImp !== bImp) return bImp - aImp
      return Number(b[1]?.updatedAt || 0) - Number(a[1]?.updatedAt || 0)
    })
    .slice(0, 80)
  const trimmed = Object.fromEntries(entries)
  try {
    localStorage.setItem(BOOKING_TELEMETRY_LOCAL_KEY, JSON.stringify(trimmed))
    broadcastOrderSignal({ type: 'BOOKING_TELEMETRY', id: bookingId })
  } catch {
    // ignore
  }
  try {
    await withTimeout(
      supabase.from('admin_settings').upsert({
        key: 'booking_live_telemetry',
        value: JSON.stringify(trimmed),
        updated_at: new Date().toISOString(),
      }),
      3500,
      null
    )
  } catch {
    // ignore
  }
  return nextEntry
}

export async function appendBookingChatMessage(bookingId, { from, senderName, text }) {
  if (!bookingId || !String(text || '').trim()) return null
  const cur = (await fetchBookingTelemetry(bookingId)) || {}
  const msg = {
    id: `MSG-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    from, // 'customer' | 'driver'
    senderName: senderName || (from === 'driver' ? 'Driver' : 'Customer'),
    text: String(text).trim(),
    time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    ts: Date.now(),
  }
  const nextList = [...(cur.chatMessages || []), msg]
  return upsertBookingTelemetry(bookingId, { chatMessages: nextList })
}

function reconcileLocalOrdersWithDbRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return
  try {
    const raw = localStorage.getItem(LIVE_ORDERS_LOCAL_KEY)
    const list = raw ? JSON.parse(raw) : []
    const byId = new Map()
    if (Array.isArray(list)) {
      list.forEach((item) => {
        if (item?.id) byId.set(String(item.id), item)
      })
    }
    rows.forEach((r) => {
      if (!r?.id) return
      const id = String(r.id)
      const st = String(r.status || '').trim()
      const stg = String(r.stage || '').trim().toLowerCase()
      if (['Completed', 'Cancelled', 'Rejected'].includes(st) || ['completed', 'cancelled'].includes(stg)) {
        addClosedOrderId(id)
      }
      byId.set(id, { ...(byId.get(id) || {}), ...r })
    })
    localStorage.setItem(LIVE_ORDERS_LOCAL_KEY, JSON.stringify(Array.from(byId.values()).slice(0, 60)))
  } catch {
    // ignore storage errors
  }
}

export async function fetchDriverActiveBookingFromDb(driverId, excludeIds = null) {
  if (!driverId) return null
  const closedSet = getClosedOrderIdsSet()
  if (excludeIds) {
    excludeIds.forEach((id) => closedSet.add(String(id)))
  }
  let dbRespondedCleanly = false
  try {
    const res = await withTimeout(
      supabase
        .from('customer_bookings')
        .select('*')
        .eq('driver_id', driverId)
        .order('updated_at', { ascending: false })
        .limit(15),
      4000,
      null
    )
    if (res && !res.error && Array.isArray(res.data)) {
      dbRespondedCleanly = true
      reconcileLocalOrdersWithDbRows(res.data)
      const activeRow = res.data.find(
        (r) => r?.id && !closedSet.has(String(r.id)) && isBookingRowActiveForDriver(r)
      )
      if (activeRow) {
        const tel = await fetchBookingTelemetry(activeRow.id)
        return { row: activeRow, trip: mapBookingRowToDriverTrip(activeRow, tel), telemetry: tel }
      }
      // DB is authoritative: if DB says this driver has NO active booking, NEVER fall back
      // to stale localStorage rows that another device may have already cancelled/completed!
      return null
    }
  } catch {
    // fallback local only when DB request actually failed / timed out
  }
  if (dbRespondedCleanly) return null
  try {
    const raw = localStorage.getItem(LIVE_ORDERS_LOCAL_KEY)
    const list = raw ? JSON.parse(raw) : []
    const activeRow = (Array.isArray(list) ? list : []).find((r) => {
      if (!r?.id || closedSet.has(String(r.id)) || r?.driver_id !== driverId) return false
      const ts = new Date(r.updated_at || r.created_at || 0).getTime()
      if (ts > 0 && Date.now() - ts > 2 * 3600 * 1000) return false
      return isBookingRowActiveForDriver(r)
    })
    if (activeRow) {
      const tel = await fetchBookingTelemetry(activeRow.id)
      return { row: activeRow, trip: mapBookingRowToDriverTrip(activeRow, tel), telemetry: tel }
    }
  } catch {
    // ignore
  }
  return null
}

export async function fetchBookedVehicleAndDriverLocks() {
  const lockedDriverIds = new Set()
  const bookedVehicleNames = new Set()
  const bookedVehicleNumbers = new Set()
  try {
    const res = await withTimeout(
      supabase
        .from('customer_bookings')
        .select('id,status,stage,driver_id,vehicle_name,vehicle_number,kind')
        .order('updated_at', { ascending: false })
        .limit(50),
      3500,
      null
    )
    for (const r of res?.data || []) {
      if (isBookingRowActiveForDriver(r)) {
        lockedDriverIds.add(String(r.driver_id))
        if (r.vehicle_name) bookedVehicleNames.add(String(r.vehicle_name).toLowerCase())
        if (r.vehicle_number) bookedVehicleNumbers.add(String(r.vehicle_number).toLowerCase())
      }
    }
  } catch {
    // ignore
  }
  return { lockedDriverIds, bookedVehicleNames, bookedVehicleNumbers }
}

/**
 * Atomic One-Active-Booking-Per-Driver Claim:
 * 1. Rejects if this driver already has ANY active booking in DB.
 * 2. Atomically claims booking ONLY if it is still Pending/Booked and unassigned.
 */
export async function claimBookingAtomicallyForDriver(bookingId, driverInfo, opts = {}) {
  if (!bookingId || !driverInfo?.driverId) {
    return { ok: false, reason: 'INVALID_ARGS' }
  }
  const existingActive = await fetchDriverActiveBookingFromDb(driverInfo.driverId)
  if (existingActive && existingActive.row?.id !== bookingId) {
    return {
      ok: false,
      reason: 'DRIVER_LOCKED_ON_ACTIVE_BOOKING',
      activeBookingId: existingActive.row.id,
    }
  }

  const currentRow = await fetchLiveBookingById(bookingId)
  if (currentRow) {
    const st = String(currentRow.status || '').trim()
    const drv = String(currentRow.driver_id || '').trim()
    if (['Cancelled', 'Completed', 'Rejected'].includes(st)) {
      return { ok: false, reason: 'BOOKING_CLOSED', status: st }
    }
    // Allow claiming placeholder driver IDs (PENDING, UNASSIGNED, DEMO-DRV-*, hosp-*)
    if (!isPlaceholderDriverId(drv) && drv !== driverInfo.driverId) {
      return { ok: false, reason: 'ALREADY_CLAIMED_BY_OTHER_DRIVER', assignedTo: drv }
    }
    // BACKEND CATEGORY LOCK CHECK: verify against real Admin-assigned enabled_services in DB
    const { data: drvDb } = await withTimeout(
      supabase
        .from('drivers')
        .select('enabled_services, vehicle_name, status')
        .eq('id', driverInfo.driverId)
        .maybeSingle(),
      3000,
      null
    )
    if (drvDb) {
      if (String(drvDb.status || '').toLowerCase() === 'blocked') {
        return { ok: false, reason: 'DRIVER_BLOCKED' }
      }
      const skipCatForDemoOffer =
        Boolean(opts.fromAcceptedOffer) && isPlaceholderDriverId(drv)
      if (
        !skipCatForDemoOffer &&
        !isOrderAllowedForDriverServices(currentRow, drvDb.enabled_services, drvDb.vehicle_name)
      ) {
        return { ok: false, reason: 'CATEGORY_LOCKED_BY_ADMIN' }
      }
    }
  }

  const virtualPhone = maskToVirtualPhone(driverInfo.driverMobile || '9876543210')
  const nowIso = new Date().toISOString()
  const agreedFareNum = Number(driverInfo.agreedFare || 0)
  const patch = {
    status: 'Accepted',
    stage: 'on_way',
    driver_id: driverInfo.driverId,
    driver_name: driverInfo.driverName || 'Verified Driver',
    driver_phone: virtualPhone,
    vehicle_number: driverInfo.vehicleNumber || 'MP09 AB 1234',
    ...(agreedFareNum > 0 ? { fare: Math.round(agreedFareNum) } : {}),
    updated_at: nowIso,
  }

  let updatedRow = null
  try {
    const orFilter = [
      'driver_id.is.null',
      'driver_id.eq.PENDING',
      'driver_id.eq.UNASSIGNED',
      'driver_id.like.DEMO-DRV-*',
      'driver_id.like.hosp-*',
      ...(currentRow?.driver_id && isPlaceholderDriverId(currentRow.driver_id)
        ? [`driver_id.eq.${String(currentRow.driver_id).trim()}`]
        : []),
      `driver_id.eq.${driverInfo.driverId}`,
    ].join(',')
    const { data, error } = await supabase
      .from('customer_bookings')
      .update(patch)
      .eq('id', bookingId)
      .or(orFilter)
      .select('*')

    if (!error && Array.isArray(data) && data.length === 0 && currentRow) {
      return { ok: false, reason: 'ALREADY_CLAIMED_RACE' }
    }
    if (error) {
      return { ok: false, reason: 'DB_UPDATE_ERROR', error: error.message }
    }
    if (Array.isArray(data) && data[0]) {
      updatedRow = data[0]
    }
  } catch (err) {
    return { ok: false, reason: 'NETWORK_ERROR', error: err?.message }
  }

  const freshRow = updatedRow || { ...(currentRow || {}), ...patch, id: bookingId }
  reconcileLocalOrdersWithDbRows([freshRow])
  broadcastOrderSignal({ type: 'ORDER_STATUS', id: bookingId, patch })

  const extraTel = opts.extraTelemetry && typeof opts.extraTelemetry === 'object' ? opts.extraTelemetry : {}
  const dropOtp = opts.ensureDropOtp ? generateSeparateDropOtp(freshRow?.otp) : undefined
  const tel = await upsertBookingTelemetry(bookingId, {
    driverId: driverInfo.driverId,
    driverName: driverInfo.driverName || 'Verified Driver',
    driverPhoto: driverInfo.driverPhoto || '',
    driverRating: Number(driverInfo.driverRating || 4.9),
    driverTripsCount: Number(driverInfo.driverTripsCount || 128),
    vehicleModel: driverInfo.vehicleModel || currentRow?.vehicle_name || 'Ambulance',
    vehicleNumber: driverInfo.vehicleNumber || 'MP09 AB 1234',
    driverVirtualPhone: virtualPhone,
    driverCoords: driverInfo.driverCoords || null,
    bookingTimelineStatus: 'Driver Accepted Your Booking',
    acceptedAt: Date.now(),
    ...(dropOtp ? { dropOtp } : {}),
    ...extraTel,
  })

  return {
    ok: true,
    dropOtp,
    trip: mapBookingRowToDriverTrip(freshRow, tel),
    telemetry: tel,
  }
}

/**
 * Server-side OTP Verification (Single-use, Attempt-limited, Never exposed to Driver):
 * Unlocks the Start Trip Slider without starting the trip prematurely.
 */
export async function verifyBookingStartOtpOnServer(bookingId, enteredOtp) {
  const cleanEntered = String(enteredOtp || '').replace(/\D/g, '').trim()
  if (!bookingId || cleanEntered.length < 4) {
    return { ok: false, error: 'Please enter the 4-digit OTP shared by Customer.' }
  }
  const [row, tel] = await Promise.all([
    fetchLiveBookingById(bookingId),
    fetchBookingTelemetry(bookingId),
  ])
  if (!row) {
    return { ok: false, error: 'Booking record not found on server.' }
  }
  if (['Cancelled', 'Completed'].includes(String(row.status || '').trim())) {
    return { ok: false, error: `Booking is already ${row.status}.` }
  }
  if (tel?.otpUsed || row.stage === 'in_trip' || row.status === 'Ongoing' || row.status === 'On Trip') {
    return { ok: false, error: 'This OTP has already been used and cannot be reused.' }
  }
  const attempts = Number(tel?.otpAttempts || 0)
  if (attempts >= 5) {
    return {
      ok: false,
      error: 'Maximum 5 wrong OTP attempts reached! Contact Customer / Support.',
    }
  }
  const createdTs = new Date(row.created_at || row.updated_at || Date.now()).getTime()
  if (Date.now() - createdTs > 6 * 3600 * 1000) {
    return { ok: false, error: 'OTP expired for this booking.' }
  }

  const expectedOtp = String(row.otp || '').trim()
  if (!expectedOtp || cleanEntered !== expectedOtp) {
    const nextAttempts = attempts + 1
    await upsertBookingTelemetry(bookingId, { otpAttempts: nextAttempts })
    return {
      ok: false,
      error: `Invalid OTP! Trip cannot start. (${Math.max(0, 5 - nextAttempts)} attempts remaining)`,
    }
  }

  await upsertBookingTelemetry(bookingId, {
    otpUsed: true,
    otpVerifiedAt: Date.now(),
    bookingTimelineStatus: 'OTP Verified • Ready to Slide & Start Trip',
  })
  await updateBookingDispatchState(bookingId, {
    status: 'Arrived',
    stage: 'otp_verified',
  })
  return { ok: true }
}

export async function confirmStartTripSliderOnServer(bookingId) {
  const [row, tel] = await Promise.all([
    fetchLiveBookingById(bookingId),
    fetchBookingTelemetry(bookingId),
  ])
  if (!tel?.otpUsed) {
    return { ok: false, error: 'Customer Pickup OTP must be verified before starting trip!' }
  }
  // Guarantee a separate 4-digit Drop OTP exists before trip finishes
  const dropOtp =
    tel?.dropOtp && String(tel.dropOtp) !== String(row?.otp || '')
      ? String(tel.dropOtp)
      : generateSeparateDropOtp(row?.otp)
  await updateBookingDispatchState(bookingId, {
    status: 'Ongoing',
    stage: 'in_trip',
  })
  await upsertBookingTelemetry(bookingId, {
    tripStartedAt: Date.now(),
    dropOtp,
    bookingTimelineStatus: 'Trip Started',
  })
  return { ok: true, dropOtp }
}

/**
 * Ensures a separate 4-digit Drop OTP (strictly different from Pickup OTP) exists in telemetry.
 */
export async function ensureBookingDropOtp(bookingId, pickupOtp) {
  if (!bookingId) return ''
  const tel = await fetchBookingTelemetry(bookingId)
  if (tel?.dropOtp && String(tel.dropOtp) !== String(pickupOtp || '')) {
    return String(tel.dropOtp)
  }
  const freshDropOtp = generateSeparateDropOtp(pickupOtp)
  await upsertBookingTelemetry(bookingId, { dropOtp: freshDropOtp })
  return freshDropOtp
}

/**
 * Separate Drop OTP Verification (Single-use, Attempt-limited, MUST differ from Pickup OTP):
 * Required before completing a trip.
 */
export async function verifyBookingDropOtpOnServer(bookingId, enteredDropOtp) {
  const cleanEntered = String(enteredDropOtp || '').replace(/\D/g, '').trim()
  if (!bookingId || cleanEntered.length < 4) {
    return { ok: false, error: 'Please enter the 4-digit Drop OTP shared by Customer.' }
  }
  const [row, tel] = await Promise.all([
    fetchLiveBookingById(bookingId),
    fetchBookingTelemetry(bookingId),
  ])
  if (!row) {
    return { ok: false, error: 'Booking record not found on server.' }
  }
  if (['Cancelled', 'Completed'].includes(String(row.status || '').trim())) {
    return { ok: false, error: `Booking is already ${row.status}.` }
  }
  if (tel?.dropOtpUsed) {
    return { ok: true, alreadyVerified: true }
  }
  const attempts = Number(tel?.dropOtpAttempts || 0)
  if (attempts >= 5) {
    return {
      ok: false,
      error: 'Maximum 5 wrong Drop OTP attempts reached! Contact Customer / Support.',
    }
  }
  const pickupOtp = String(row.otp || '').trim()
  if (pickupOtp && cleanEntered === pickupOtp) {
    return {
      ok: false,
      error: 'Pickup OTP cannot be used as Drop OTP! Ask Customer for the separate Drop OTP.',
    }
  }
  const expectedDropOtp = String(tel?.dropOtp || '').trim()
  if (!expectedDropOtp || cleanEntered !== expectedDropOtp) {
    const nextAttempts = attempts + 1
    await upsertBookingTelemetry(bookingId, { dropOtpAttempts: nextAttempts })
    return {
      ok: false,
      error: `Invalid Drop OTP! Trip cannot be completed. (${Math.max(0, 5 - nextAttempts)} attempts remaining)`,
    }
  }
  await upsertBookingTelemetry(bookingId, {
    dropOtpUsed: true,
    dropOtpVerifiedAt: Date.now(),
    bookingTimelineStatus: 'Drop OTP Verified • Completing Trip',
  })
  return { ok: true }
}

/**
 * Customer / Driver Cancellation with mandatory reason saved to telemetry + DB.
 */
export async function cancelBookingWithReason(bookingId, reason, cancelledBy = 'customer') {
  const cleanReason = String(reason || '').trim()
  if (!bookingId) return { ok: false, error: 'Booking ID missing.' }
  if (cancelledBy === 'customer' && cleanReason.length < 3) {
    return { ok: false, error: 'कृपया बुकिंग कैंसिल करने का कारण लिखें।' }
  }
  await upsertBookingTelemetry(bookingId, {
    cancelReason: cleanReason,
    cancelledBy,
    cancelledAt: Date.now(),
    stage: 'cancelled',
    bookingTimelineStatus: `Cancelled by ${cancelledBy}${cleanReason ? `: ${cleanReason}` : ''}`,
  })
  await updateBookingDispatchState(bookingId, {
    status: 'Cancelled',
    stage: 'cancelled',
    payment_mode: cancelledBy === 'customer' ? 'Cancelled by user' : 'Cancelled by driver',
  })
  return { ok: true, cancelReason: cleanReason }
}

/**
 * Rental Booking: Driver sends custom Fare Offer (₹) to Customer without locking/confirming booking.
 * Customer MUST accept before booking becomes Confirmed & Driver locks.
 */
export async function submitRentalFareOffer(bookingId, driverInfo, offeredFare) {
  const fareNum = Math.round(Number(offeredFare || 0))
  if (!bookingId || !driverInfo?.driverId || fareNum <= 0) {
    return { ok: false, error: 'Please enter a valid Fare Amount (₹).' }
  }
  const existingActive = await fetchDriverActiveBookingFromDb(driverInfo.driverId)
  if (existingActive && existingActive.row?.id !== bookingId) {
    return { ok: false, error: `Complete your active booking (${existingActive.row.id}) first.` }
  }
  const currentRow = await fetchLiveBookingById(bookingId)
  if (!currentRow || ['Cancelled', 'Completed'].includes(String(currentRow.status || ''))) {
    return { ok: false, error: 'Booking is no longer available.' }
  }
  const existingTel = await fetchBookingTelemetry(bookingId)
  if (existingTel?.rentalOfferStatus === 'accepted' || currentRow.status === 'Accepted' || currentRow.status === 'Ongoing') {
    return { ok: false, error: 'An offer has already been accepted for this booking.' }
  }
  const offer = {
    offerId: `OFR-${Date.now()}`,
    bookingId,
    driverId: driverInfo.driverId,
    driverName: driverInfo.driverName || 'Driver Partner',
    driverMobile: driverInfo.driverMobile || '9876543210',
    driverVirtualPhone: maskToVirtualPhone(driverInfo.driverMobile || '9876543210'),
    driverRating: Number(driverInfo.driverRating || 4.8),
    driverPhoto: driverInfo.driverPhoto || '',
    driverTripsCount: Number(driverInfo.driverTripsCount || 128),
    vehicleModel: driverInfo.vehicleModel || currentRow.vehicle_name || 'Rental Ambulance',
    vehicleNumber: driverInfo.vehicleNumber || 'Pending',
    driverCoords: driverInfo.driverCoords || null,
    offeredFare: fareNum,
    distanceKm: Number(currentRow.distance_km || 0),
    status: 'pending_customer_approval',
    createdAt: Date.now(),
  }
  await upsertBookingTelemetry(bookingId, {
    rentalFareOffer: offer,
    priceQuote: offer,
    rentalOfferStatus: 'pending_customer_approval',
    bookingTimelineStatus: 'Driver Price Quote Sent — Waiting Customer Approval',
  })
  await updateBookingDispatchState(bookingId, {
    status: 'Fare Offered',
  })
  return { ok: true, offer }
}

/**
 * Customer responds to Driver's Price Quote / Rental Fare Offer:
 * - Accept: confirms booking with agreed fare & atomically locks the driver.
 * - Reject: rejects offer & notifies driver without confirming booking.
 */
export async function respondToRentalFareOffer(bookingId, decision, offer, rejectReason = '') {
  if (!bookingId || !offer?.driverId) {
    return { ok: false, error: 'Offer details missing.' }
  }
  if (decision === 'reject') {
    const cleanReason = String(rejectReason || '').trim()
    if (cleanReason.length < 2) {
      return { ok: false, error: 'Please enter a reason to reject this offer.' }
    }
    const rejOffer = {
      ...offer,
      status: 'rejected',
      rejectReason: cleanReason,
      respondedAt: Date.now(),
    }
    await upsertBookingTelemetry(bookingId, {
      rentalFareOffer: rejOffer,
      priceQuote: rejOffer,
      rentalOfferStatus: 'rejected',
      offerRejectReason: cleanReason,
      bookingTimelineStatus: `Customer Rejected Price Quote: ${cleanReason}`,
    })
    await updateBookingDispatchState(bookingId, {
      status: 'Pending Fare Offer',
      stage: 'searching',
      driver_id: 'PENDING',
    })
    return { ok: true, decision: 'rejected', rejectReason: cleanReason }
  }

  // Accept Offer -> Atomically lock THAT SAME driver & confirm booking with agreed fare in 1 atomic PATCH + 1 telemetry write!
  const agreedFare = Math.round(Number(offer.offeredFare))
  const acceptedAt = Date.now()
  const acceptedOffer = { ...offer, status: 'accepted', respondedAt: acceptedAt }
  const claim = await claimBookingAtomicallyForDriver(
    bookingId,
    {
      driverId: offer.driverId,
      driverName: offer.driverName,
      driverMobile: offer.driverMobile,
      driverPhoto: offer.driverPhoto,
      driverRating: offer.driverRating,
      driverTripsCount: offer.driverTripsCount,
      vehicleModel: offer.vehicleModel,
      vehicleNumber: offer.vehicleNumber,
      driverCoords: offer.driverCoords,
      agreedFare,
    },
    {
      fromAcceptedOffer: true,
      ensureDropOtp: true,
      extraTelemetry: {
        rentalFareOffer: acceptedOffer,
        priceQuote: acceptedOffer,
        rentalOfferStatus: 'accepted',
        agreedFare,
        dealDoneAt: acceptedAt,
        driverEnRouteAt: acceptedAt,
        offerRejectReason: '',
        bookingTimelineStatus: 'Booking Confirmed',
      },
    }
  )
  if (!claim.ok) {
    const reasonMessages = {
      DRIVER_LOCKED_ON_ACTIVE_BOOKING: `Driver ${offer.driverName} is currently on another active booking (${claim.activeBookingId || ''}).`,
      DRIVER_BLOCKED: `Driver ${offer.driverName} is temporarily blocked by Admin.`,
      BOOKING_CLOSED: `This booking is already ${claim.status || 'closed'}.`,
      ALREADY_CLAIMED_BY_OTHER_DRIVER: `This booking was already confirmed with another driver (${claim.assignedTo || ''}).`,
      CATEGORY_LOCKED_BY_ADMIN: `Driver ${offer.driverName} is not assigned to this vehicle category in Admin Panel.`,
      DB_UPDATE_ERROR: claim.error || 'Database error while confirming booking.',
    }
    return {
      ok: false,
      reason: claim.reason,
      error:
        reasonMessages[claim.reason] ||
        'Could not confirm booking with this driver. Please try again.',
    }
  }
  return {
    ok: true,
    decision: 'accepted',
    fare: agreedFare,
    dropOtp: claim.dropOtp || claim.telemetry?.dropOtp || '',
    offer: acceptedOffer,
  }
}

/**
 * Idempotent Single-Deduction Commission Settlement on Trip Completion.
 * Deterministic transaction IDs (`TXN-DRV-<id>`, `TXN-HOSP-<id>`, `TXN-CUST-<id>`) prevent ANY double deduction.
 */
export async function settleBookingCommissionOnce(booking, { driverId = 'DRV2026', customerId = '', adminConfig = null } = {}) {
  const bookingId = booking?.id
  if (!bookingId) return { ok: false, alreadySettled: false }

  const tel = await fetchBookingTelemetry(bookingId)
  if (tel?.commissionSettled && tel?.commissionBreakdown) {
    return { ok: true, alreadySettled: true, breakdown: tel.commissionBreakdown }
  }

  let liveCfg = adminConfig
  if (!liveCfg) {
    try {
      const cfgRes = await withTimeout(
        supabase.from('admin_settings').select('value').eq('key', 'admin_panel_config').maybeSingle(),
        3000,
        null
      )
      if (cfgRes?.data?.value) {
        liveCfg = mergeAdminConfig(
          typeof cfgRes.data.value === 'string' ? JSON.parse(cfgRes.data.value) : cfgRes.data.value
        )
      }
    } catch {
      // use defaults
    }
  }

  const isHospitalBooking = Boolean(
    booking.isHospitalBooking ||
      tel?.isHospitalBooking ||
      tel?.linkedBedId ||
      booking.kind === 'Hospital Ambulance'
  )
  const breakdown = computeCommissionBreakdown({
    bookingId,
    totalFare: booking.fare,
    category: booking.category,
    vehicleName: booking.serviceType || booking.vehicleName,
    vehicleNumber: booking.vehicleNumber,
    isHospitalBooking,
    adminConfig: liveCfg,
  })

  await upsertBookingTelemetry(bookingId, {
    commissionSettled: true,
    commissionBreakdown: breakdown,
  })

  // Write deterministic single-entry wallet transactions (upsert prevents duplicate rows!)
  const nowStr = new Date().toLocaleDateString('en-IN')
  await syncWalletTransaction('driver', driverId, {
    id: `TXN-DRV-${bookingId}`,
    date: nowStr,
    title: `Trip ${bookingId} • Earned ₹${breakdown.driverEarning} (Comm -₹${breakdown.driverCommissionAmt})`,
    type: 'credit',
    amount: breakdown.driverEarning,
  })
  if (customerId) {
    await syncWalletTransaction('customer', customerId, {
      id: `TXN-CUST-${bookingId}`,
      date: nowStr,
      title: `Trip ${bookingId} Paid (Total ₹${breakdown.totalAmount})`,
      type: 'debit',
      amount: breakdown.totalAmount,
    })
  }
  if (isHospitalBooking && breakdown.hospitalEarning > 0) {
    await syncWalletTransaction('hospital', tel?.linkedHospitalId || 'HOSP-DESK', {
      id: `TXN-HOSP-${bookingId}`,
      date: nowStr,
      title: `Hospital Comm ${bookingId} (+₹${breakdown.hospitalEarning})`,
      type: 'credit',
      amount: breakdown.hospitalEarning,
    })
  }

  return { ok: true, alreadySettled: false, breakdown }
}

/**
 * Saves a Customer Withdrawal Request directly into admin_settings.admin_panel_config.withdrawalRequests
 * so Admin Panel receives it immediately and Customer can see live Pending/Approved/Disapproved status.
 */
export async function submitCustomerWithdrawalRequest(customerUser, reqData) {
  const customerId = String(customerUser?.id || `CUST-${String(customerUser?.mobile || '').replace(/\D/g, '').slice(-10) || 'USER'}`)
  const amount = Math.round(Number(reqData?.amount || 0))
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Please enter a valid withdrawal amount' }
  }
  const holderName = String(reqData?.holderName || '').trim()
  const bankName = String(reqData?.bankName || '').trim()
  const accountNumber = String(reqData?.accountNumber || '').trim()
  const ifsc = String(reqData?.ifsc || '').trim().toUpperCase()
  const upiId = String(reqData?.upiId || '').trim()
  if (!holderName || (!accountNumber && !upiId)) {
    return { ok: false, error: 'Please enter Account Holder Name and Bank Account or UPI ID' }
  }

  const reqObj = {
    id: `CWDR-${Math.floor(1000 + Math.random() * 9000)}`,
    requesterType: 'Customer',
    customerId,
    driverId: customerId,
    driverName: customerUser?.name || holderName,
    requesterName: customerUser?.name || holderName,
    mobile: customerUser?.mobile || '',
    amount,
    bankOrUpi: [
      bankName ? `${bankName}` : '',
      accountNumber ? `A/C ${accountNumber}` : '',
      ifsc ? `IFSC ${ifsc}` : '',
      upiId ? `UPI ${upiId}` : '',
      holderName ? `(${holderName})` : '',
    ]
      .filter(Boolean)
      .join(' • '),
    bankDetails: { holderName, bankName, accountNumber, ifsc, upiId },
    requestedAt: new Date().toLocaleString('en-IN'),
    status: 'Pending',
    reason: '',
  }

  try {
    const { data: row } = await supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'admin_panel_config')
      .maybeSingle()
    const current = row?.value
      ? typeof row.value === 'string'
        ? JSON.parse(row.value)
        : row.value
      : {}
    const existingList = Array.isArray(current.withdrawalRequests) ? current.withdrawalRequests : []
    const nextCfg = {
      ...current,
      withdrawalRequests: [reqObj, ...existingList].slice(0, 300),
    }
    const { error } = await supabase
      .from('admin_settings')
      .upsert({
        key: 'admin_panel_config',
        value: nextCfg,
        updated_at: new Date().toISOString(),
      })
    if (error) return { ok: false, error: error.message }
    return { ok: true, request: reqObj }
  } catch (err) {
    return { ok: false, error: String(err?.message || err) }
  }
}

/**
 * Save Driver bank details to Supabase `drivers.bank_details` with Pending Admin Verification.
 */
export async function saveDriverBankDetails(driverId, bankDetails) {
  if (!driverId) return { ok: false, error: 'Driver ID missing' }
  const payload = {
    holderName: String(bankDetails?.holderName || '').trim(),
    bankName: String(bankDetails?.bankName || '').trim(),
    accountNumber: String(bankDetails?.accountNumber || '').trim(),
    ifsc: String(bankDetails?.ifsc || '').trim().toUpperCase(),
    upiId: String(bankDetails?.upiId || '').trim(),
    verificationStatus: bankDetails?.verificationStatus || 'Pending Verification',
    updatedAt: new Date().toISOString(),
  }
  try {
    const { error } = await supabase
      .from('drivers')
      .update({ bank_details: payload, updated_at: new Date().toISOString() })
      .eq('id', driverId)
    if (error) return { ok: false, error: error.message, bankDetails: payload }
  } catch {
    // non-blocking offline save
  }
  return { ok: true, bankDetails: payload }
}

/**
 * Submit a Driver Withdrawal Request directly to Admin Panel (`admin_panel_config.withdrawalRequests`).
 */
export async function submitDriverWithdrawalRequest(driver, reqData) {
  const driverId = String(driver?.driverId || driver?.id || 'DRV2026')
  const amount = Math.round(Number(reqData?.amount || 0))
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Please enter a valid withdrawal amount.' }
  }
  const b = reqData?.bankDetails || {}
  const holderName = String(b.holderName || '').trim()
  const bankName = String(b.bankName || '').trim()
  const accountNumber = String(b.accountNumber || '').trim()
  const ifsc = String(b.ifsc || '').trim().toUpperCase()
  const upiId = String(b.upiId || '').trim()
  if (!holderName || (!accountNumber && !upiId)) {
    return { ok: false, error: 'Please add Account Holder Name and Bank Account Number or UPI ID first.' }
  }

  const reqObj = {
    id: `DWDR-${Math.floor(1000 + Math.random() * 9000)}`,
    requesterType: 'Driver',
    driverId,
    driverName: driver?.name || holderName,
    requesterName: driver?.name || holderName,
    mobile: driver?.mobile || '',
    amount,
    bankOrUpi: [
      bankName,
      accountNumber ? `A/C ${accountNumber}` : '',
      ifsc ? `IFSC ${ifsc}` : '',
      upiId ? `UPI ${upiId}` : '',
      `(${holderName})`,
    ]
      .filter(Boolean)
      .join(' • '),
    bankDetails: { holderName, bankName, accountNumber, ifsc, upiId },
    bankVerified: b.verificationStatus === 'Verified',
    requestedAt: new Date().toLocaleString('en-IN'),
    status: 'Pending',
    reason: '',
  }

  try {
    const { data: row } = await supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'admin_panel_config')
      .maybeSingle()
    const current = row?.value
      ? typeof row.value === 'string'
        ? JSON.parse(row.value)
        : row.value
      : {}
    const existingList = Array.isArray(current.withdrawalRequests) ? current.withdrawalRequests : []
    const nextCfg = {
      ...current,
      withdrawalRequests: [reqObj, ...existingList].slice(0, 300),
    }
    const { error } = await supabase.from('admin_settings').upsert({
      key: 'admin_panel_config',
      value: nextCfg,
      updated_at: new Date().toISOString(),
    })
    if (error) return { ok: false, error: error.message }
    return { ok: true, request: reqObj }
  } catch (err) {
    return { ok: false, error: String(err?.message || err) }
  }
}

/**
 * Automatically evaluates completed trips against active Admin Incentive Campaigns.
 * Idempotent: deterministic claim ID (`INC-<campaignId>-<driverId>`) ensures zero double credits.
 */
export async function awardDriverIncentiveIfEligible(driverId, driverName, completedTrips) {
  if (!driverId) return { awarded: [] }
  try {
    const { data: row } = await supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'admin_panel_config')
      .maybeSingle()
    const current = row?.value
      ? typeof row.value === 'string'
        ? JSON.parse(row.value)
        : row.value
      : {}
    const mergedCfg = mergeAdminConfig(current)
    const campaigns = (mergedCfg.incentiveCampaigns || []).filter((c) => c.status === 'Active')
    const claims = Array.isArray(mergedCfg.driverIncentiveClaims) ? mergedCfg.driverIncentiveClaims : []

    const progress = computeDriverIncentiveProgress({
      driverId,
      trips: completedTrips,
      campaigns,
      claims,
    })

    const newlyAwarded = []
    const existingIds = new Set(claims.map((c) => String(c.id)))

    for (const cr of progress.campaignResults) {
      if (!cr.reached) continue
      const claimId = `INC-${cr.id}-${driverId}`
      if (existingIds.has(claimId)) continue
      newlyAwarded.push({
        id: claimId,
        campaignId: cr.id,
        campaignTitle: cr.title,
        driverId,
        driverName: driverName || driverId,
        completedCount: cr.completedCount,
        targetBookings: cr.targetBookings,
        bonusAmount: cr.bonusAmount,
        earnedAt: new Date().toLocaleString('en-IN'),
        status: 'Approved',
        autoCredited: true,
        adminNote: 'Auto-credited on reaching completed booking milestone',
      })
    }

    if (newlyAwarded.length === 0) return { awarded: [], totalBonus: 0 }

    const nextCfg = {
      ...current,
      driverIncentiveClaims: [...newlyAwarded, ...claims].slice(0, 500),
    }
    await supabase.from('admin_settings').upsert({
      key: 'admin_panel_config',
      value: nextCfg,
      updated_at: new Date().toISOString(),
    })

    let totalBonus = 0
    for (const item of newlyAwarded) {
      totalBonus += Number(item.bonusAmount || 0)
      await syncWalletTransaction('driver', driverId, {
        id: `TXN-${item.id}`,
        date: new Date().toLocaleDateString('en-IN'),
        title: `Incentive Bonus: ${item.campaignTitle} (${item.targetBookings} trips)`,
        type: 'credit',
        amount: item.bonusAmount,
      })
    }
    return { awarded: newlyAwarded, totalBonus }
  } catch {
    return { awarded: [], totalBonus: 0 }
  }
}
