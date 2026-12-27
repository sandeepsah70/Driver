import { HOSPITALS_LIST, REHAB_CENTERS_LIST } from '../customer/customerData'
import { maskToVirtualPhone, supabase } from '../lib/supabaseClient'
import { isHospitalEligibleForBookings } from '../lib/masterRules'

export const HOSPITAL_ACCOUNTS_LOCAL_KEY = 'sai_seva_hospital_accounts_v1'
export const HOSPITAL_REQUESTS_LOCAL_KEY = 'sai_seva_hospital_bed_requests_v1'
export const HOSPITAL_SESSION_KEY = 'sai_seva_hospital_session_id'
export const HOSPITAL_ACCEPT_TIMEOUT_SEC = 120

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
    commissionFixed: 50,
    commissionMode: 'both',
    walletBalance: 1500,
    isDemoBalance: true,
    walletHistory: [],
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
    commissionFixed: 50,
    commissionMode: 'both',
    walletBalance: 1500,
    isDemoBalance: true,
    walletHistory: [],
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
  let local = []
  try {
    const saved = localStorage.getItem(HOSPITAL_ACCOUNTS_LOCAL_KEY)
    if (saved) local = JSON.parse(saved)
  } catch {
    // ignore
  }

  let remote = []
  try {
    const { data } = await supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'hospital_accounts')
      .maybeSingle()

    if (data?.value) {
      remote = typeof data.value === 'string' ? JSON.parse(data.value) : data.value
    }
  } catch {
    // fallback to localStorage
  }

  if (Array.isArray(remote) && remote.length > 0) {
    const byId = new Map()
    for (const h of remote) {
      if (h?.id) byId.set(h.id, h)
    }
    if (Array.isArray(local)) {
      for (const h of local) {
        if (!h?.id) continue
        const prev = byId.get(h.id)
        const locTs = Number(h.updatedAt || 0)
        const remTs = Number(prev?.updatedAt || 0)
        if (!prev || locTs > remTs) {
          byId.set(h.id, h)
        }
      }
    }
    const merged = mergeHospitalAccounts(Array.from(byId.values()))
    try {
      localStorage.setItem(HOSPITAL_ACCOUNTS_LOCAL_KEY, JSON.stringify(merged))
    } catch {
      // ignore
    }
    return merged
  }

  if (Array.isArray(local) && local.length > 0) {
    return mergeHospitalAccounts(local)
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
  let local = []
  try {
    const saved = localStorage.getItem(HOSPITAL_REQUESTS_LOCAL_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) local = parsed
    }
  } catch {
    // ignore
  }
  let remote = []
  try {
    const { data } = await supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'hospital_bed_requests')
      .maybeSingle()

    if (data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value
      if (Array.isArray(parsed)) remote = parsed
    }
  } catch {
    // fallback to localStorage
  }
  if (remote.length === 0) return local
  if (local.length === 0) {
    try {
      localStorage.setItem(HOSPITAL_REQUESTS_LOCAL_KEY, JSON.stringify(remote))
    } catch {
      // ignore
    }
    return remote
  }
  const byId = new Map()
  local.forEach((r) => {
    if (r?.id) byId.set(r.id, r)
  })
  remote.forEach((r) => {
    if (!r?.id) return
    const prev = byId.get(r.id)
    if (!prev || Number(r.updatedAt || 0) >= Number(prev.updatedAt || 0)) {
      byId.set(r.id, r)
    }
  })
  const merged = Array.from(byId.values()).sort(
    (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)
  )
  try {
    localStorage.setItem(HOSPITAL_REQUESTS_LOCAL_KEY, JSON.stringify(merged))
  } catch {
    // ignore
  }
  return merged
}

function pruneHospitalRequests(requests) {
  if (!Array.isArray(requests)) return []
  const now = Date.now()
  const sorted = [...requests].sort((a, b) => Number(b?.createdAt || 0) - Number(a?.createdAt || 0))
  const keepActive = sorted.filter((r) =>
    r && ['Waiting', 'Accepted'].includes(String(r.status || ''))
  )
  const keepOther = sorted
    .filter((r) => r && !['Waiting', 'Accepted'].includes(String(r.status || '')))
    .slice(0, Math.max(10, 35 - keepActive.length))
  const mergedMap = new Map()
  for (const r of [...keepActive, ...keepOther]) {
    if (!r?.id || mergedMap.has(r.id)) continue
    const st = String(r.status || '')
    const isOldOrClosed =
      ['Escalated', 'Cancelled', 'Rejected', 'Missed'].includes(st) ||
      now - Number(r.updatedAt || r.createdAt || 0) > 6 * 60 * 60 * 1000
    // Strip large base64 doc payloads from closed/old requests so Supabase stays fast (<60KB)
    mergedMap.set(
      r.id,
      isOldOrClosed && r.docFileDataUrl
        ? { ...r, docFileDataUrl: '', docFileStripped: true }
        : r
    )
  }
  return Array.from(mergedMap.values()).sort(
    (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)
  )
}

export async function saveHospitalRequests(requests) {
  const pruned = pruneHospitalRequests(requests)
  try {
    localStorage.setItem(HOSPITAL_REQUESTS_LOCAL_KEY, JSON.stringify(pruned))
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('sai_seva_orders_channel')
      ch.postMessage({ type: 'HOSPITAL_REQ_SYNC' })
      ch.close()
    }
  } catch {
    // ignore
  }
  try {
    await supabase.from('admin_settings').upsert({
      key: 'hospital_bed_requests',
      value: JSON.stringify(pruned),
      updated_at: new Date().toISOString(),
    })
  } catch {
    // non-blocking
  }
  return pruned
}

export function buildHospitalQueue(selectedHospital, allHospitals) {
  const approvedOnline = allHospitals.filter(
    (h) =>
      h.isOnline !== false &&
      isHospitalEligibleForBookings(h).eligible
  )
  const pool = approvedOnline

  if (pool.length === 0) return []

  if (!selectedHospital || selectedHospital.id === 'hosp-all') {
    const hospPool = pool.filter((h) => h.kind === 'Hospital')
    const base = hospPool.length ? hospPool : pool
    // Put custom partner-registered hospitals (like hosp-06386) ahead of seed hosp-1..8
    const customFirst = [
      ...base.filter((h) => !/^hosp-[1-8]$/.test(String(h.id))),
      ...base.filter((h) => /^hosp-[1-8]$/.test(String(h.id))),
    ]
    return customFirst.map((h) => h.id)
  }

  const sameKindOthers = pool.filter(
    (h) => h.id !== selectedHospital.id && h.kind === (selectedHospital.kind || 'Hospital')
  )
  const remainingOthers = pool.filter(
    (h) => h.id !== selectedHospital.id && h.kind !== (selectedHospital.kind || 'Hospital')
  )

  const selectedFunded = pool.some((h) => h.id === selectedHospital.id)
  return [
    ...(selectedFunded ? [selectedHospital.id] : []),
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
  if (queueIds.length === 0) {
    return {
      ok: false,
      error: 'No funded hospitals available right now (Hospital Wallet recharge required).',
    }
  }
  const firstHospitalId = queueIds[0]
  const firstHospital =
    allHospitals.find((h) => h.id === firstHospitalId) || selectedHospital || allHospitals[0]
  const now = Date.now()
  const virtualNumber = maskPhoneToVirtual(customerUser?.mobile)
  const admissionOtp = String(booking.otp || Math.floor(1000 + Math.random() * 9000))

  const newRequest = {
    id: booking.id,
    bookingId: booking.id,
    kind: booking.kind || 'Hospital Bed',
    bedType: booking.bedType || 'Hospital Bed',
    patientName: booking.patientName || customerUser?.name || 'Patient',
    disease: booking.disease || 'General Care',
    docMode: booking.docMode || 'no_document',
    docFileName: booking.docFileName || 'None',
    docFileDataUrl: booking.docFileDataUrl || '',
    docFileType: booking.docFileType || '',
    paymentScheme: booking.paymentScheme || 'Cash',
    admissionOtp,
    otpVerified: false,
    otpVerifiedAt: null,
    commissionSettled: false,
    commissionAmount: 0,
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
    isBroadcastAll: !selectedHospital || selectedHospital.id === 'hosp-all',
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

export function calcHospitalCommissionFee(hospital, referenceFare = 0) {
  if (!hospital) return 50
  const mode = String(hospital.commissionMode || 'both').toLowerCase()
  const fixed = Math.max(0, Number(hospital.commissionFixed ?? 50))
  const pct = Math.max(0, Number(hospital.commissionPct ?? 0))
  const pctBase = referenceFare > 0 ? referenceFare : 1000
  const pctAmt = Math.round((pctBase * pct) / 100)
  if (mode === 'fixed') return fixed
  if (mode === 'percent') return pctAmt || fixed
  const total = fixed + pctAmt
  return total > 0 ? total : 50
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
        reason: '2 min timeout (No response)',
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

// Web Audio API Synthesized Loud Ambulance Siren & Hospital Ringtone (zero external audio files needed)
let ringtoneTimer = null
let ambulanceSirenTimer = null
let audioCtx = null

function ensureAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return null
  if (!audioCtx) audioCtx = new AudioCtx()
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function playRingBurst() {
  try {
    const ctx = ensureAudioContext()
    if (!ctx || ctx.state !== 'running') return false

    const now = ctx.currentTime
    const playTone = (startOffset, dur, freq1, freq2) => {
      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const gain = ctx.createGain()
      osc1.type = 'sawtooth'
      osc2.type = 'triangle'
      osc1.frequency.setValueAtTime(freq1, now + startOffset)
      osc2.frequency.setValueAtTime(freq2, now + startOffset)

      gain.gain.setValueAtTime(0.001, now + startOffset)
      gain.gain.exponentialRampToValueAtTime(0.55, now + startOffset + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur)

      osc1.connect(gain)
      osc2.connect(gain)
      gain.connect(ctx.destination)

      osc1.start(now + startOffset)
      osc2.start(now + startOffset)
      osc1.stop(now + startOffset + dur + 0.02)
      osc2.stop(now + startOffset + dur + 0.02)
    }

    // Loud crisp dispatch ringtone burst + vibrate on Android
    playTone(0, 0.34, 659.25, 880)
    playTone(0.38, 0.36, 783.99, 1046.5)
    playTone(0.80, 0.40, 880, 1174.66)
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([350, 120, 350])
    }
    return true
  } catch {
    return false
  }
}

// High-volume authentic Emergency Ambulance Wail + Hi-Lo Siren ("Wee-Woo Wee-Woo")
function playAmbulanceSirenBurst() {
  try {
    const ctx = ensureAudioContext()
    if (!ctx || ctx.state !== 'running') return false

    const now = ctx.currentTime
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(2400, now)

    const master = ctx.createGain()
    master.gain.setValueAtTime(0.001, now)
    master.gain.exponentialRampToValueAtTime(0.95, now + 0.04)
    master.gain.setValueAtTime(0.95, now + 1.15)
    master.gain.exponentialRampToValueAtTime(0.001, now + 1.32)

    filter.connect(master)
    master.connect(ctx.destination)

    const mainOsc = ctx.createOscillator()
    const subOsc = ctx.createOscillator()
    mainOsc.type = 'sawtooth'
    subOsc.type = 'square'

    // Emergency ambulance two-tone wail + yelp sweep: Wee (high) -> Woo (low) -> Wee -> Woo
    mainOsc.frequency.setValueAtTime(620, now)
    mainOsc.frequency.linearRampToValueAtTime(1180, now + 0.32)
    mainOsc.frequency.linearRampToValueAtTime(640, now + 0.66)
    mainOsc.frequency.linearRampToValueAtTime(1220, now + 0.98)
    mainOsc.frequency.linearRampToValueAtTime(620, now + 1.30)

    subOsc.frequency.setValueAtTime(310, now)
    subOsc.frequency.linearRampToValueAtTime(590, now + 0.32)
    subOsc.frequency.linearRampToValueAtTime(320, now + 0.66)
    subOsc.frequency.linearRampToValueAtTime(610, now + 0.98)
    subOsc.frequency.linearRampToValueAtTime(310, now + 1.30)

    const subGain = ctx.createGain()
    subGain.gain.setValueAtTime(0.35, now)

    mainOsc.connect(filter)
    subOsc.connect(subGain)
    subGain.connect(filter)

    mainOsc.start(now)
    subOsc.start(now)
    mainOsc.stop(now + 1.34)
    subOsc.stop(now + 1.34)

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([450, 120, 450, 120, 450])
    }
    return true
  } catch {
    return false
  }
}

export function unlockHospitalAudio() {
  try {
    const audio = getCustomOrderAudio()
    if (audio) {
      audio.muted = true
      const p = audio.play()
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (!customOrderAudioPlaying) {
            audio.pause()
            audio.currentTime = 0
          }
          audio.muted = false
        }).catch(() => {
          audio.muted = false
        })
      } else {
        audio.muted = false
      }
    }
    const ctx = ensureAudioContext()
    if (!ctx) return false
    const buf = ctx.createBuffer(1, 1, 22050)
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.connect(ctx.destination)
    src.start(0)
    return ctx.state === 'running'
  } catch {
    return false
  }
}

let customOrderAudio = null
let customOrderAudioPlaying = false
let customAudioBoostWired = false

function resolveSoundUrl() {
  try {
    const pathname = window.location.pathname || ''
    if (pathname.includes('/customer/')) {
      const rootPrefix = pathname.split('/customer/')[0].replace(/\/$/, '')
      return `${window.location.origin}${rootPrefix}/sounds/order-alert.mp3`
    }
    return new URL('./sounds/order-alert.mp3', window.location.href).href
  } catch {
    return './sounds/order-alert.mp3'
  }
}

function attachLoudBoostToMediaElement(audio) {
  if (!audio || customAudioBoostWired) return
  try {
    const ctx = ensureAudioContext()
    if (!ctx || typeof ctx.createMediaElementSource !== 'function') return
    const src = ctx.createMediaElementSource(audio)
    const boostGain = ctx.createGain()
    boostGain.gain.value = 2.4
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.setValueAtTime(-10, ctx.currentTime)
    compressor.ratio.setValueAtTime(8, ctx.currentTime)
    src.connect(boostGain)
    boostGain.connect(compressor)
    compressor.connect(ctx.destination)
    customAudioBoostWired = true
  } catch {
    // fallback: native audio.volume = 1.0 still works
  }
}

function getCustomOrderAudio() {
  if (typeof Audio === 'undefined') return null
  if (!customOrderAudio) {
    try {
      const url = resolveSoundUrl()
      customOrderAudio = new Audio(url)
      customOrderAudio.loop = true
      customOrderAudio.volume = 1.0
      customOrderAudio.preload = 'auto'
    } catch {
      return null
    }
  }
  return customOrderAudio
}

export function startHospitalRingtone() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate([500, 150, 500, 150, 500])
  }
  const audio = getCustomOrderAudio()
  if (audio) {
    try {
      attachLoudBoostToMediaElement(audio)
      audio.muted = false
      audio.volume = 1.0
      audio.loop = true
      if (!customOrderAudioPlaying) audio.currentTime = 0
      const p = audio.play()
      customOrderAudioPlaying = true
      if (p && typeof p.then === 'function') {
        p.catch(() => {
          customOrderAudioPlaying = false
        })
      }
      return true
    } catch {
      customOrderAudioPlaying = false
    }
  }
  if (ringtoneTimer) return playRingBurst()
  const played = playRingBurst()
  ringtoneTimer = window.setInterval(() => {
    playRingBurst()
  }, 1400)
  return played
}

export function stopHospitalRingtone() {
  customOrderAudioPlaying = false
  if (customOrderAudio) {
    try {
      customOrderAudio.pause()
      customOrderAudio.currentTime = 0
    } catch {
      // ignore
    }
  }
  if (ringtoneTimer) {
    window.clearInterval(ringtoneTimer)
    ringtoneTimer = null
  }
}

export function startOrderRingtone() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate([500, 150, 500, 150, 500])
  }
  const audio = getCustomOrderAudio()
  if (audio) {
    try {
      attachLoudBoostToMediaElement(audio)
      audio.muted = false
      audio.volume = 1.0
      audio.loop = true
      if (!customOrderAudioPlaying) {
        audio.currentTime = 0
      }
      const p = audio.play()
      customOrderAudioPlaying = true
      if (p && typeof p.then === 'function') {
        p.catch(() => {
          customOrderAudioPlaying = false
        })
      }
      return true
    } catch {
      customOrderAudioPlaying = false
    }
  }
  if (ambulanceSirenTimer) return playAmbulanceSirenBurst()
  const played = playAmbulanceSirenBurst()
  ambulanceSirenTimer = window.setInterval(() => {
    playAmbulanceSirenBurst()
  }, 1400)
  return played
}

export function stopOrderRingtone() {
  customOrderAudioPlaying = false
  if (customOrderAudio) {
    try {
      customOrderAudio.pause()
      customOrderAudio.currentTime = 0
    } catch {
      // ignore
    }
  }
  if (ambulanceSirenTimer) {
    window.clearInterval(ambulanceSirenTimer)
    ambulanceSirenTimer = null
  }
}

export const unlockOrderAudio = unlockHospitalAudio
