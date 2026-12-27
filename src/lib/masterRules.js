/**
 * Shared Pure Business Rules for Phases 5, 7, 9, 12 & 14:
 * - IST (Asia/Kolkata) 12:00 AM daily income rollover & date-wise records
 * - Driver & Hospital Wallet Minimum Balance + Deadline auto-block / auto-restore
 * - Hospital Approval & Wallet Eligibility gate
 */

export const IST_TIMEZONE = 'Asia/Kolkata'

export function getISTDateKey(input = Date.now()) {
  const date = input instanceof Date ? input : new Date(input)
  if (Number.isNaN(date.getTime())) return getISTDateKey(Date.now())
  // en-CA formats reliably as YYYY-MM-DD in IST
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function getYesterdayISTDateKey(nowInput = Date.now()) {
  const nowDate = nowInput instanceof Date ? nowInput : new Date(nowInput)
  const yMs = nowDate.getTime() - 24 * 60 * 60 * 1000
  return getISTDateKey(yMs)
}

function getTripTimestampMs(trip) {
  if (!trip) return 0
  if (typeof trip.timestamp === 'number' && trip.timestamp > 0) return trip.timestamp
  if (trip.istDate && /^\d{4}-\d{2}-\d{2}$/.test(trip.istDate)) {
    const parsed = new Date(`${trip.istDate}T12:00:00+05:30`).getTime()
    if (Number.isFinite(parsed)) return parsed
  }
  if (trip.created_at) {
    const t = new Date(trip.created_at).getTime()
    if (Number.isFinite(t) && t > 0) return t
  }
  if (trip.updated_at) {
    const t = new Date(trip.updated_at).getTime()
    if (Number.isFinite(t) && t > 0) return t
  }
  return 0
}

/**
 * Computes accurate date-wise Driver income in IST (Asia/Kolkata):
 * - Today Income resets automatically to ₹0 at 12:00 AM IST!
 * - Yesterday Income stays preserved and accessible.
 * - Total Income sums every unique Completed trip.
 */
export function computeDriverIncomeStats(trips = [], nowInput = Date.now()) {
  const todayIstKey = getISTDateKey(nowInput)
  const yesterdayIstKey = getYesterdayISTDateKey(nowInput)
  const seenIds = new Set()
  const dateWiseMap = {}
  let todayIncome = 0
  let yesterdayIncome = 0
  let totalIncome = 0
  let completedCount = 0

  for (const trip of Array.isArray(trips) ? trips : []) {
    if (!trip?.id) continue
    if (String(trip.status || '').trim().toLowerCase() !== 'completed') continue
    const idKey = String(trip.id)
    if (seenIds.has(idKey)) continue
    seenIds.add(idKey)

    const fare = Math.max(0, Number(trip.driverEarning ?? trip.fare ?? 0))
    const tsMs = getTripTimestampMs(trip)
    const istKey = trip.istDate || (tsMs > 0 ? getISTDateKey(tsMs) : '')

    completedCount += 1
    totalIncome += fare
    if (istKey) {
      dateWiseMap[istKey] = (dateWiseMap[istKey] || 0) + fare
      if (istKey === todayIstKey) todayIncome += fare
      if (istKey === yesterdayIstKey) yesterdayIncome += fare
    }
  }

  return {
    todayIstKey,
    yesterdayIstKey,
    todayIncome,
    yesterdayIncome,
    totalIncome,
    completedCount,
    dateWiseMap,
  }
}

/**
 * Evaluates Driver / Hospital wallet eligibility against Minimum Required Balance & Deadline.
 * - Never interrupts ongoing trips (callers check this ONLY for new booking assignments).
 * - Automatically restores eligibility once balance >= minRequiredBalance!
 */
export function evaluateWalletEligibility({
  balance = 0,
  minRequiredBalance = 0,
  deadlineIso = '',
  isManuallyBlocked = false,
  nowMs = Date.now(),
}) {
  const bal = Number(balance || 0)
  const minBal = Number(minRequiredBalance || 0)

  if (isManuallyBlocked) {
    return {
      eligible: false,
      blockedByDeadline: false,
      warning: false,
      reason: 'Manually blocked by Admin',
      remainingMs: 0,
    }
  }

  // Balance meets or exceeds minimum -> ALWAYS eligible (auto-restore!)
  if (bal >= minBal) {
    return {
      eligible: true,
      blockedByDeadline: false,
      warning: false,
      reason: '',
      remainingMs: 0,
    }
  }

  // Balance is below minimum required
  if (deadlineIso) {
    const deadlineMs = new Date(deadlineIso).getTime()
    if (Number.isFinite(deadlineMs)) {
      const remainingMs = deadlineMs - nowMs
      if (remainingMs <= 0) {
        return {
          eligible: false,
          blockedByDeadline: true,
          warning: false,
          reason: `Wallet balance ₹${bal} is below required ₹${minBal} and deadline has expired. Recharge to resume new bookings.`,
          remainingMs: 0,
        }
      }
      return {
        eligible: true,
        blockedByDeadline: false,
        warning: true,
        reason: `Low wallet balance (₹${bal} / ₹${minBal}). Recharge before deadline to avoid auto-stop.`,
        remainingMs,
      }
    }
  }

  return {
    eligible: true,
    blockedByDeadline: false,
    warning: true,
    reason: `Low wallet balance (₹${bal} / ₹${minBal}). Please recharge soon.`,
    remainingMs: null,
  }
}

/**
 * Phase 12 & 14: Only Approved hospitals that also satisfy Wallet Balance & Deadline rules receive bookings.
 */
export function isHospitalEligibleForBookings(hospital, nowMs = Date.now()) {
  if (!hospital) return { eligible: false, reason: 'Hospital not found' }
  const status = String(hospital.approvalStatus || 'Approved').trim()
  if (status !== 'Approved') {
    return { eligible: false, reason: `Hospital approval status is ${status}` }
  }
  return evaluateWalletEligibility({
    balance: Number(hospital.walletBalance ?? 0),
    minRequiredBalance: Number(hospital.minRequiredBalance ?? 0),
    deadlineIso: hospital.walletDeadlineIso || '',
    isManuallyBlocked: Boolean(hospital.manuallyBlocked),
    nowMs,
  })
}

export function formatDeadlineRemaining(ms) {
  if (ms === null || ms === undefined) return 'No deadline'
  if (ms <= 0) return 'Expired'
  const totalMin = Math.ceil(ms / 60000)
  const hrs = Math.floor(totalMin / 60)
  const mins = totalMin % 60
  if (hrs > 0) return `${hrs}h ${mins}m left`
  return `${mins}m left`
}
