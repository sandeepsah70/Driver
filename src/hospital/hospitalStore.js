import { HOSPITALS_LIST, REHAB_CENTERS_LIST } from '../customer/customerData'
import { maskToVirtualPhone, supabase } from '../lib/supabaseClient'

export const HOSPITAL_ACCOUNTS_LOCAL_KEY = 'sai_seva_hospital_accounts_v1'
export const HOSPITAL_REQUESTS_LOCAL_KEY = 'sai_seva_hospital_bed_requests_v1'
export const HOSPITAL_SESSION_KEY = 'sai_seva_hospital_session_id'
export const HOSPITAL_ACCEPT_TIMEOUT_SEC = 30

export const maskPhoneToVirtual = maskToVirtualPhone

function buildSeedHospitals() {
  const hospitals = HOSPITALS_LIST.filter((h) => h.id !== 'hosp-all').map((h, i) => ({
    id: h.id,
    kind: 'Hospital',
    name: h.name,
    area: h.area,
    distanceKm: h.distanceKm,
    icuBeds: h.icuBeds,
    oxygenBeds: h.oxygenBeds,
    generalBeds: h.generalBeds,
    rating: h.rating,
    email: `${h.id.replace('-', '')}@saiseva.in`,
    mobile: `+91 98260 000${10 + i}`,
    virtualNumber: `+91 731-409-00${10 + i}`,
    password: 'Hospital@123',
    regNumber: `MP-HOSP-${2026 + i}`,
    coordinatorName: 'Duty Medical Officer',
    isOnline: true,
    approvalStatus: 'Approved',
    commissionPct: 5,
    createdAt: '2026-12-01T00:00:00.000Z',
  }))

  const rehabs = REHAB_CENTERS_LIST.map((r, i) => ({
    id: r.id,
    kind: 'Rehab / Physiotherapy',
    name: r.name,
    area: r.area,
    distanceKm: r.distanceKm,
    icuBeds: r.icuBeds,
    oxygenBeds: r.oxygenBeds,
    generalBeds: r.generalBeds,
    rating: r.rating,
    email: `${r.id.replace('-', '')}@saiseva.in`,
    mobile: `+91 98260 001${10 + i}`,
    virtualNumber: `+91 731-409-01${10 + i}`,
    password: 'Hospital@123',
    regNumber: `MP-REHAB-${2030 + i}`,
    coordinatorName: 'Rehab Desk Officer',
    isOnline: true,
    approvalStatus: 'Approved',
    commissionPct: 5,
    createdAt: '2026-12-01T00:00:00.000Z',
  }))

  return [...hospitals, ...rehabs]
}

export const DEFAULT_HOSPITALS = buildSeedHospitals()

export function mergeHospitalAccounts(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_HOSPITALS
  const byId = new Map(DEFAULT_HOSPITALS.map((h) => [h.id, h]))
  raw.forEach((item) => {
    if (item && item.id) {
      const base = byId.get(item.id) || {}
      byId.set(item.id, { ...base, ...item })
    }
  })
  return Array.from(byId.values())
}

export async function fetchHospitalAccounts() {
  try {
    const { data } = await supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'hospital_accounts')
      .maybeSingle()

    if (data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value
      const merged = mergeHospitalAccounts(parsed)
      localStorage.setItem(HOSPITAL_ACCOUNTS_LOCAL_KEY, JSON.stringify(merged))
      return merged
    }
  } catch {
    // fallback to localStorage
  }
  try {
    const saved = localStorage.getItem(HOSPITAL_ACCOUNTS_LOCAL_KEY)
    if (saved) return mergeHospitalAccounts(JSON.parse(saved))
  } catch {
    // ignore
  }
  return DEFAULT_HOSPITALS
}

export async function saveHospitalAccounts(accounts) {
  const merged = mergeHospitalAccounts(accounts)
  try {
    localStorage.setItem(HOSPITAL_ACCOUNTS_LOCAL_KEY, JSON.stringify(merged))
  } catch {
    // ignore
  }
  try {
    await supabase.from('admin_settings').upsert({
      key: 'hospital_accounts',
      value: JSON.stringify(merged),
      updated_at: new Date().toISOString(),
    })
  } catch {
    // non-blocking
  }
  return merged
}

export async function fetchHospitalRequests() {
  try {
    const { data } = await supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'hospital_bed_requests')
      .maybeSingle()

    if (data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value
      if (Array.isArray(parsed)) {
        localStorage.setItem(HOSPITAL_REQUESTS_LOCAL_KEY, JSON.stringify(parsed))
        return parsed
      }
    }
  } catch {
    // fallback to localStorage
  }
  try {
    const saved = localStorage.getItem(HOSPITAL_REQUESTS_LOCAL_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // ignore
  }
  return []
}

export async function saveHospitalRequests(requests) {
  try {
    localStorage.setItem(HOSPITAL_REQUESTS_LOCAL_KEY, JSON.stringify(requests))
  } catch {
    // ignore
  }
  try {
    await supabase.from('admin_settings').upsert({
      key: 'hospital_bed_requests',
      value: JSON.stringify(requests),
      updated_at: new Date().toISOString(),
    })
  } catch {
    // non-blocking
  }
  return requests
}

export function buildHospitalQueue(selectedHospital, allHospitals) {
  const approvedOnline = allHospitals.filter(
    (h) => h.approvalStatus === 'Approved' && h.isOnline !== false
  )
  const pool = approvedOnline.length > 0 ? approvedOnline : allHospitals

  if (!selectedHospital || selectedHospital.id === 'hosp-all') {
    const hospPool = pool.filter((h) => h.kind === 'Hospital')
    return (hospPool.length ? hospPool : pool).map((h) => h.id)
  }

  const sameKindOthers = pool.filter(
    (h) => h.id !== selectedHospital.id && h.kind === (selectedHospital.kind || 'Hospital')
  )
  const remainingOthers = pool.filter(
    (h) => h.id !== selectedHospital.id && h.kind !== (selectedHospital.kind || 'Hospital')
  )

  return [
    selectedHospital.id,
    ...sameKindOthers.map((h) => h.id),
    ...remainingOthers.map((h) => h.id),
  ]
}

export async function dispatchHospitalBedRequest({
  booking,
  selectedHospital,
  customerUser,
  allHospitals,
}) {
  const queueIds = buildHospitalQueue(selectedHospital, allHospitals)
  const firstHospitalId = queueIds[0] || selectedHospital?.id || 'hosp-1'
  const firstHospital =
    allHospitals.find((h) => h.id === firstHospitalId) || selectedHospital || allHospitals[0]
  const now = Date.now()
  const virtualNumber = maskPhoneToVirtual(customerUser?.mobile)

  const newRequest = {
    id: booking.id,
    bookingId: booking.id,
    kind: booking.kind || 'Hospital Bed',
    bedType: booking.bedType || 'Hospital Bed',
    patientName: booking.patientName || customerUser?.name || 'Patient',
    disease: booking.disease || 'General Care',
    docMode: booking.docMode || 'no_document',
    docFileName: booking.docFileName || 'None',
    paymentScheme: booking.paymentScheme || 'Cash',
    customerProfile: {
      name: customerUser?.name || 'Customer',
      mobile: customerUser?.mobile || '',
      email: customerUser?.email || '',
      emergencyContact: customerUser?.emergencyContact || '',
      location: customerUser?.location || booking.pickup || '',
    },
    virtualNumber,
    hospitalVirtualNumber: firstHospital?.virtualNumber || '+91 731-409-0010',
    queueIds,
    currentIndex: 0,
    targetHospitalId: firstHospitalId,
    targetHospitalName: firstHospital?.name || booking.pickup,
    acceptedHospitalId: null,
    acceptedHospitalName: null,
    missedHospitals: [],
    status: 'Waiting', // 'Waiting' | 'Accepted' | 'Escalated' | 'Cancelled'
    createdAt: now,
    expiresAt: now + HOSPITAL_ACCEPT_TIMEOUT_SEC * 1000,
    updatedAt: now,
  }

  const existing = await fetchHospitalRequests()
  const updated = [newRequest, ...existing.filter((r) => r.id !== newRequest.id)]
  await saveHospitalRequests(updated)
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('sai_seva_orders_channel')
      ch.postMessage({ type: 'HOSPITAL_REQ', id: newRequest.id })
      ch.close()
    }
  } catch {
    // ignore
  }

  // Mirror live target hospital & virtual number into customer_bookings ONLY for Bed/Rehab requests (never overwrite Ambulance dispatch status/driver_id!)
  if (newRequest.kind !== 'Ambulance Order') {
    try {
      await supabase
        .from('customer_bookings')
        .update({
          status: `Waiting: ${newRequest.targetHospitalName}`,
          driver_id: newRequest.targetHospitalId,
          driver_name: newRequest.targetHospitalName,
          driver_phone: newRequest.hospitalVirtualNumber,
          updated_at: new Date().toISOString(),
        })
        .eq('id', booking.id)
    } catch {
      // ignore
    }
  }

  return newRequest
}

export function computeAutoForwardedRequests(requests, allHospitals) {
  const now = Date.now()
  let changed = false
  const updatedBookingsToSync = []

  const next = requests.map((req) => {
    if (req.status !== 'Waiting') return req
    if (now < Number(req.expiresAt || 0)) return req

    changed = true
    const currentHospName = req.targetHospitalName || req.targetHospitalId
    const nextMissed = [
      ...(req.missedHospitals || []),
      {
        hospitalId: req.targetHospitalId,
        hospitalName: currentHospName,
        reason: '30s timeout (No response)',
        at: new Date(now).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      },
    ]

    const nextIdx = Number(req.currentIndex || 0) + 1
    const queue = req.queueIds || []

    if (nextIdx < queue.length) {
      const nextHospitalId = queue[nextIdx]
      const nextHospital = allHospitals.find((h) => h.id === nextHospitalId)
      const nextName = nextHospital?.name || nextHospitalId
      const nextVirt = nextHospital?.virtualNumber || '+91 731-409-0010'
      const forwardedReq = {
        ...req,
        currentIndex: nextIdx,
        targetHospitalId: nextHospitalId,
        targetHospitalName: nextName,
        hospitalVirtualNumber: nextVirt,
        missedHospitals: nextMissed,
        expiresAt: now + HOSPITAL_ACCEPT_TIMEOUT_SEC * 1000,
        updatedAt: now,
      }
      if (req.kind !== 'Ambulance Order') {
        updatedBookingsToSync.push({
          id: req.bookingId || req.id,
          status: `Forwarded to ${nextName}`,
          driver_id: nextHospitalId,
          driver_name: nextName,
          driver_phone: nextVirt,
        })
      }
      return forwardedReq
    }

    const escalatedReq = {
      ...req,
      missedHospitals: nextMissed,
      status: 'Escalated',
      updatedAt: now,
    }
    if (req.kind !== 'Ambulance Order') {
      updatedBookingsToSync.push({
        id: req.bookingId || req.id,
        status: 'Escalated to Helpline',
        driver_id: 'HELPLINE',
        driver_name: 'Sai Seva 24x7 Desk',
        driver_phone: '8658941501',
      })
    }
    return escalatedReq
  })

  return { next, changed, updatedBookingsToSync }
}

// Web Audio API Synthesized Incoming Call Ringtone (zero external audio files needed)
let ringtoneTimer = null
let audioCtx = null

function playRingBurst() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return false
    if (!audioCtx) audioCtx = new AudioCtx()
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
    if (audioCtx.state !== 'running') return false

    const now = audioCtx.currentTime
    const playTone = (startOffset, dur, freq1, freq2) => {
      const osc1 = audioCtx.createOscillator()
      const osc2 = audioCtx.createOscillator()
      const gain = audioCtx.createGain()
      osc1.type = 'sine'
      osc2.type = 'sine'
      osc1.frequency.setValueAtTime(freq1, now + startOffset)
      osc2.frequency.setValueAtTime(freq2, now + startOffset)

      gain.gain.setValueAtTime(0.001, now + startOffset)
      gain.gain.exponentialRampToValueAtTime(0.28, now + startOffset + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur)

      osc1.connect(gain)
      osc2.connect(gain)
      gain.connect(audioCtx.destination)

      osc1.start(now + startOffset)
      osc2.start(now + startOffset)
      osc1.stop(now + startOffset + dur + 0.02)
      osc2.stop(now + startOffset + dur + 0.02)
    }

    // Loud crisp ambulance dispatch ringtone burst + vibrate on Android
    playTone(0, 0.32, 659.25, 880)
    playTone(0.38, 0.35, 783.99, 1046.5)
    playTone(0.82, 0.38, 880, 1174.66)
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([300, 120, 300])
    }
    return true
  } catch {
    return false
  }
}

export function unlockHospitalAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return false
    if (!audioCtx) audioCtx = new AudioCtx()
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
    return audioCtx.state === 'running'
  } catch {
    return false
  }
}

export function startHospitalRingtone() {
  if (ringtoneTimer) return playRingBurst()
  const played = playRingBurst()
  ringtoneTimer = window.setInterval(() => {
    playRingBurst()
  }, 1600)
  return played
}

export function stopHospitalRingtone() {
  if (ringtoneTimer) {
    window.clearInterval(ringtoneTimer)
    ringtoneTimer = null
  }
}

export const startOrderRingtone = startHospitalRingtone
export const stopOrderRingtone = stopHospitalRingtone
export const unlockOrderAudio = unlockHospitalAudio
