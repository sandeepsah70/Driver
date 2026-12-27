import { mergeAdminConfig } from '../admin/adminConfig.js'

const AUDIO_CTX_HOLDER = { ctx: null }

function getAudioCtx() {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  if (!AUDIO_CTX_HOLDER.ctx) {
    AUDIO_CTX_HOLDER.ctx = new Ctx()
  }
  if (AUDIO_CTX_HOLDER.ctx.state === 'suspended') {
    AUDIO_CTX_HOLDER.ctx.resume().catch(() => {})
  }
  return AUDIO_CTX_HOLDER.ctx
}

export function unlockAlertAudio() {
  try {
    const ctx = getAudioCtx()
    if (!ctx) return false
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    return true
  } catch {
    return false
  }
}

export function playAlertTone(kind = 'quote_received') {
  try {
    const ctx = getAudioCtx()
    if (!ctx) return false
    const now = ctx.currentTime
    const patterns = {
      new_booking: [
        { f: 740, t: 0, d: 0.14 },
        { f: 988, t: 0.15, d: 0.18 },
        { f: 740, t: 0.36, d: 0.14 },
        { f: 988, t: 0.51, d: 0.22 },
      ],
      quote_received: [
        { f: 880, t: 0, d: 0.14 },
        { f: 1175, t: 0.16, d: 0.18 },
        { f: 1320, t: 0.38, d: 0.24 },
      ],
      offer_accepted: [
        { f: 523, t: 0, d: 0.12 },
        { f: 659, t: 0.13, d: 0.12 },
        { f: 784, t: 0.26, d: 0.26 },
      ],
      booking_confirmed: [
        { f: 587, t: 0, d: 0.12 },
        { f: 784, t: 0.13, d: 0.14 },
        { f: 1047, t: 0.29, d: 0.24 },
      ],
      driver_en_route: [
        { f: 659, t: 0, d: 0.12 },
        { f: 880, t: 0.14, d: 0.2 },
      ],
      driver_arrived: [
        { f: 784, t: 0, d: 0.12 },
        { f: 1047, t: 0.14, d: 0.16 },
        { f: 1047, t: 0.34, d: 0.18 },
      ],
      pickup_otp_verified: [
        { f: 523, t: 0, d: 0.1 },
        { f: 784, t: 0.12, d: 0.12 },
        { f: 1047, t: 0.26, d: 0.22 },
      ],
      drop_otp_verified: [
        { f: 523, t: 0, d: 0.1 },
        { f: 659, t: 0.11, d: 0.1 },
        { f: 784, t: 0.22, d: 0.1 },
        { f: 1047, t: 0.33, d: 0.28 },
      ],
      offer_rejected: [
        { f: 440, t: 0, d: 0.15 },
        { f: 330, t: 0.18, d: 0.22 },
      ],
      order_cancelled: [
        { f: 620, t: 0, d: 0.14 },
        { f: 420, t: 0.18, d: 0.14 },
        { f: 620, t: 0.36, d: 0.14 },
        { f: 350, t: 0.54, d: 0.28 },
      ],
    }
    const notes = patterns[kind] || patterns.quote_received
    notes.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = kind === 'order_cancelled' ? 'sawtooth' : 'triangle'
      osc.frequency.setValueAtTime(f, now + t)
      gain.gain.setValueAtTime(0.001, now + t)
      gain.gain.exponentialRampToValueAtTime(0.22, now + t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + d)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + t)
      osc.stop(now + t + d + 0.02)
    })
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(kind === 'order_cancelled' ? [300, 120, 300, 120, 450] : [200, 100, 260])
    }
    return true
  } catch {
    return false
  }
}

/**
 * Normalizes EVERY selected service / add-on with quantity and price so
 * zero booking details are ever dropped between Customer -> Driver -> Hospital.
 */
export function extractBookingAddonsList(b = {}, addonPricing = {}) {
  const list = []
  const oxPrice = Number(addonPricing.oxygenPrice ?? 250)
  const acPrice = Number(addonPricing.acPrice ?? 200)
  const shiftBoyPrice = Number(addonPricing.shiftingBoyPrice ?? 300)
  const fridgePrice = Number(addonPricing.fridgeBoxPrice ?? 500)
  const patShiftPrice = Number(addonPricing.patientShiftingPrice ?? 400)
  const bedShiftPrice = Number(addonPricing.bedShiftingPrice ?? 500)

  const addons = b.addonsDetail || b.addons || {}
  const oxygen = Boolean(b.oxygen ?? addons.oxygen)
  const oxygenQty = oxygen
    ? Math.max(1, Number(b.oxygenQty ?? b.oxygen_qty ?? addons.oxygenQty ?? 1))
    : 0
  const ac = Boolean(b.ac ?? addons.ac)
  const freezerBox = Boolean(b.freezerBox ?? b.freezer_box ?? addons.freezerBox)
  const deadBodySupport = Boolean(b.deadBodySupport ?? b.dead_body_support ?? addons.deadBodySupport)
  const deadBodyPrice = Number(addonPricing.deadBodySupportPrice ?? 600)
  const shiftingBoys = Number(b.shiftingBoys ?? b.shifting_boys ?? addons.shiftingBoys ?? 0)
  const patientShifting = Boolean(b.patientShifting ?? addons.patientShifting)
  const bedShifting = Boolean(b.bedShifting ?? addons.bedShifting)
  const rentalHours = Number(b.rentalHours ?? b.rental_hours ?? 0)
  const customerNotes = String(b.customerNotes || addons.customerNotes || '').trim()

  if (oxygen) {
    list.push({
      key: 'oxygen',
      label: 'Oxygen Cylinder',
      qty: oxygenQty,
      price: oxygenQty * oxPrice,
    })
  }
  if (ac) list.push({ key: 'ac', label: 'AC Facility', qty: 1, price: acPrice })
  if (shiftingBoys > 0) {
    list.push({
      key: 'shiftingBoys',
      label: 'Shifting Boy',
      qty: shiftingBoys,
      price: shiftingBoys * shiftBoyPrice,
    })
  }
  if (patientShifting) {
    list.push({
      key: 'patientShifting',
      label: 'Patient Shifting',
      qty: 1,
      price: patShiftPrice,
    })
  }
  if (bedShifting) {
    list.push({
      key: 'bedShifting',
      label: 'Bed Shifting',
      qty: 1,
      price: bedShiftPrice,
    })
  }
  if (freezerBox) {
    list.push({
      key: 'freezerBox',
      label: 'Fridge / Freezer Box Shifting',
      qty: 1,
      price: fridgePrice,
    })
  }
  if (deadBodySupport) {
    list.push({
      key: 'deadBodySupport',
      label: 'Dead Body Support',
      qty: 1,
      price: deadBodyPrice,
    })
  }
  if (rentalHours > 0) {
    list.push({
      key: 'rental',
      label: `Rental Standby (${rentalHours} hrs${b.rentalStartTime ? ` • ${b.rentalStartTime}` : ''})`,
      qty: rentalHours,
      price: 0,
    })
  }
  if (b.patientAge || b.patient_age) {
    list.push({
      key: 'age',
      label: `Patient Age: ${b.patientAge || b.patient_age} yrs`,
      qty: 1,
      price: 0,
    })
  }
  if (b.disease) {
    list.push({ key: 'disease', label: `Condition: ${b.disease}`, qty: 1, price: 0 })
  }
  if (customerNotes) {
    list.push({ key: 'notes', label: `Req: ${customerNotes}`, qty: 1, price: 0 })
  }
  return list
}

/**
 * Computes single, consistent commission settlement for Customer, Driver, and Hospital.
 * Used with deterministic IDs (`TXN-DRV-<id>`, `TXN-HOSP-<id>`, `TXN-CUST-<id>`) so NO double deduction can happen.
 */
export function computeCommissionBreakdown({
  bookingId,
  totalFare,
  category = '',
  vehicleName = '',
  vehicleNumber = '',
  isHospitalBooking = false,
  adminConfig = null,
}) {
  const cfg = mergeAdminConfig(adminConfig || {})
  const totalAmount = Math.max(0, Math.round(Number(totalFare || 0)))
  const vNumLower = String(vehicleNumber || '').toLowerCase().trim()
  const vNameLower = String(vehicleName || '').toLowerCase().trim()

  const numRule = (cfg.vehicleNumberPricing || []).find(
    (r) => r.status === 'Active' && vNumLower && String(r.vehicleNumber || '').toLowerCase().trim() === vNumLower
  )
  const fareRule = (cfg.vehicleFares || []).find(
    (f) =>
      f.vehicleName &&
      vNameLower &&
      (f.vehicleName.toLowerCase() === vNameLower || vNameLower.includes(f.vehicleName.toLowerCase()))
  )

  const driverCommissionPct = Number(
    numRule?.commissionPct ?? fareRule?.adminCommissionPct ?? 10
  )
  const fixedDriverComm = Number(numRule?.fixedCommission || 0)
  const driverCommissionAmt =
    fixedDriverComm > 0
      ? Math.min(totalAmount, Math.round(fixedDriverComm))
      : Math.round((totalAmount * Math.max(0, driverCommissionPct)) / 100)

  const hospitalCommissionPct = isHospitalBooking
    ? Number(fareRule?.hospitalCommissionPct ?? cfg.systemSettings?.app?.hospitalCommissionPct ?? 5)
    : 0
  const hospitalCommissionAmt = isHospitalBooking
    ? Math.round((totalAmount * Math.max(0, hospitalCommissionPct)) / 100)
    : 0

  const totalCommissionDeducted = Math.min(totalAmount, driverCommissionAmt + hospitalCommissionAmt)
  const driverEarning = Math.max(0, totalAmount - driverCommissionAmt - hospitalCommissionAmt)
  const hospitalEarning = isHospitalBooking ? hospitalCommissionAmt : 0

  return {
    bookingId: String(bookingId || 'AMB'),
    category,
    totalAmount,
    driverCommissionPct,
    driverCommissionAmt,
    hospitalCommissionPct,
    hospitalCommissionAmt,
    commissionDeducted: totalCommissionDeducted,
    driverEarning,
    hospitalEarning,
    finalPayableAmount: totalAmount,
    date: new Date().toLocaleString('en-IN'),
    settledAt: Date.now(),
  }
}
