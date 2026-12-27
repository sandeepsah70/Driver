import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  BadgeCheck,
  BedDouble,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Forward,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Phone,
  PhoneCall,
  PhoneOff,
  Plus,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react'
import {
  ADMIN_CONFIG_LOCAL_KEY,
  DEFAULT_ADMIN_CONFIG,
  mergeAdminConfig,
} from '../admin/adminConfig'
import { SaiSevaLogo } from '../components/BrandAssets'
import { maskPersonName } from '../lib/invoiceUtils'
import {
  fetchBookingTelemetryMap,
  respondToRentalFareOffer,
  supabase,
  triggerBrowserNotification,
  updateBookingDispatchState,
  upsertBookingTelemetry,
} from '../lib/supabaseClient'
import { GoogleLiveAmbulanceMap, InAppNavigationModal } from '../components/CityMap'
import { HELPLINE_NUMBER } from '../customer/customerData'
import { saveGoogleMapsApiKey } from '../utils/googleMapsLoader'
import { HospitalAmbulanceDispatchPanel } from './HospitalAmbulanceDispatchPanel'
import {
  startNativeHospitalService,
  stopNativeHospitalService,
} from '../lib/nativeAndroidBridge'
import {
  calcHospitalCommissionFee,
  computeAutoForwardedRequests,
  DEFAULT_HOSPITALS,
  fetchHospitalAccounts,
  fetchHospitalRequests,
  HOSPITAL_ACCEPT_TIMEOUT_SEC,
  HOSPITAL_SESSION_KEY,
  maskPhoneToVirtual,
  saveHospitalAccounts,
  saveHospitalRequests,
  startHospitalRingtone,
  stopHospitalRingtone,
  unlockHospitalAudio,
} from './hospitalStore'
import { playAlertTone } from '../lib/bookingSettlement'
import {
  formatDeadlineRemaining,
  isHospitalEligibleForBookings,
} from '../lib/masterRules'

const HANDLED_BED_IDS_KEY = 'sai_seva_hosp_handled_beds_v1'
function loadHandledBedIds() {
  try {
    const raw = localStorage.getItem(HANDLED_BED_IDS_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(arr) ? arr.filter(Boolean).map(String) : [])
  } catch {
    return new Set()
  }
}
function persistHandledBedId(id) {
  if (!id) return
  try {
    const set = loadHandledBedIds()
    set.add(String(id))
    localStorage.setItem(HANDLED_BED_IDS_KEY, JSON.stringify(Array.from(set).slice(-300)))
  } catch {
    // ignore
  }
}

export default function HospitalApp() {
  const [hospitals, setHospitals] = useState(DEFAULT_HOSPITALS)
  const [requests, setRequests] = useState([])
  const requestsRef = React.useRef(requests)
  const hospitalsRef = React.useRef(hospitals)
  const syncGuardTsRef = React.useRef(0)

  useEffect(() => {
    requestsRef.current = requests
  }, [requests])

  useEffect(() => {
    hospitalsRef.current = hospitals
  }, [hospitals])
  const [currentHospitalId, setCurrentHospitalId] = useState(() => {
    try {
      return (
        sessionStorage.getItem(HOSPITAL_SESSION_KEY) ||
        localStorage.getItem(HOSPITAL_SESSION_KEY) ||
        ''
      )
    } catch {
      return ''
    }
  })

  const [authMode, setAuthMode] = useState('login') // 'login' | 'signup'
  const [loginIdentifier, setLoginIdentifier] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [authError, setAuthError] = useState('')

  const [signupForm, setSignupForm] = useState({
    name: '',
    kind: 'Hospital',
    area: '',
    fullAddress: '',
    pincode: '',
    mobile: '',
    email: '',
    password: '',
    regNumber: '',
    gstOrNabh: '',
    ownerName: '',
    coordinatorName: '',
    icuBeds: 5,
    ventilatorBeds: 3,
    oxygenBeds: 12,
    generalBeds: 20,
    specialties: ['24x7 Emergency', 'Ayushman Bharat', 'ICU / Ventilator'],
    logoDataUrl: '',
    photos: [],
    regDocName: '',
    regDocDataUrl: '',
    certDocName: '',
    certDocDataUrl: '',
    bankAccountHolder: '',
    bankAccountNumber: '',
    bankIfsc: '',
    bankName: '',
    upiId: '',
  })

  const [activeTab, setActiveTab] = useState('incoming') // 'incoming' | 'accepted' | 'missed' | 'book_ambulance' | 'wallet' | 'profile'
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [virtualCallModal, setVirtualCallModal] = useState(null)
  const [toast, setToast] = useState(null)
  const [bedDraft, setBedDraft] = useState(null)
  const [walletRechargeAmt, setWalletRechargeAmt] = useState('500')
  const [hospSentOrders, setHospSentOrders] = useState([])
  const [dismissedPopupIds, setDismissedPopupIds] = useState([])
  const handledBedIdsRef = React.useRef(loadHandledBedIds())
  const [handledBedIdsVersion, setHandledBedIdsVersion] = useState(0)
  const [hospAmbOrders, setHospAmbOrders] = useState([])
  const [hospAmbTelemetry, setHospAmbTelemetry] = useState({})
  const [hospNavModal, setHospNavModal] = useState(null)
  const [cancelModal, setCancelModal] = useState(null) // { type: 'hamb' | 'bed', item }
  const [cancelReasonText, setCancelReasonText] = useState('')
  const [cancelReasonErr, setCancelReasonErr] = useState('')
  const [cancelBusy, setCancelBusy] = useState(false)
  const [hospOfferBusy, setHospOfferBusy] = useState(false)
  const [hospRejectMode, setHospRejectMode] = useState(false)
  const [hospRejectReason, setHospRejectReason] = useState('')
  const [hospRejectError, setHospRejectError] = useState('')
  const [dismissedHospOfferIds, setDismissedHospOfferIds] = useState([])
  const playedHospOfferIdsRef = React.useRef(new Set())
  const [hospCancelledPopup, setHospCancelledPopup] = useState(null) // { id, by, reason, kind }
  const seenHospCancelIdsRef = React.useRef((() => {
    try {
      const raw = localStorage.getItem('sai_seva_hosp_seen_cancels_v1')
      const arr = raw ? JSON.parse(raw) : []
      return new Set(Array.isArray(arr) ? arr.map(String) : [])
    } catch {
      return new Set()
    }
  })())
  const markHospCancelSeen = React.useCallback((id) => {
    if (!id) return
    seenHospCancelIdsRef.current.add(String(id))
    try {
      localStorage.setItem(
        'sai_seva_hosp_seen_cancels_v1',
        JSON.stringify(Array.from(seenHospCancelIdsRef.current).slice(-200))
      )
    } catch {
      // ignore
    }
  }, [])
  const markBedHandled = React.useCallback((id) => {
    if (!id) return
    handledBedIdsRef.current.add(String(id))
    persistHandledBedId(id)
    setHandledBedIdsVersion((v) => v + 1)
    setDismissedPopupIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }, [])
  const [adminConfig, setAdminConfig] = useState(() => {
    try {
      const local = localStorage.getItem(ADMIN_CONFIG_LOCAL_KEY)
      if (local) return mergeAdminConfig(JSON.parse(local))
    } catch {
      // ignore
    }
    return DEFAULT_ADMIN_CONFIG
  })
  const [otpInputs, setOtpInputs] = useState({})
  const [docPreviewModal, setDocPreviewModal] = useState(null)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2800 ? null : prev))
    }, 3000)
  }, [])

  const lastCfgSyncTsRef = React.useRef(0)

  const syncAll = useCallback(async (forceCfg = false) => {
    const startedAt = Date.now()
    const shouldFetchCfg = forceCfg || startedAt - lastCfgSyncTsRef.current > 60000
    const [accts, reqs, cfgRes] = await Promise.all([
      fetchHospitalAccounts(),
      fetchHospitalRequests(),
      shouldFetchCfg
        ? supabase.from('admin_settings').select('value').eq('key', 'admin_panel_config').maybeSingle()
        : Promise.resolve(null),
    ])
    // Ignore stale poll responses if a local accept/OTP/wallet mutation happened after this fetch began
    if (syncGuardTsRef.current > startedAt) return
    setHospitals(accts)
    setRequests(reqs)
    // Detect Customer cancellation of a Hospital bed booking -> show popup ONCE with reason
    if (currentHospitalId && Array.isArray(reqs)) {
      for (const r of reqs) {
        if (!r?.id || r.kind === 'Ambulance Order') continue
        const matchesMe =
          r.targetHospitalId === currentHospitalId ||
          r.acceptedHospitalId === currentHospitalId
        if (
          matchesMe &&
          String(r.status || '') === 'Cancelled' &&
          r.cancelledBy !== 'hospital' &&
          !seenHospCancelIdsRef.current.has(String(r.id))
        ) {
          markHospCancelSeen(r.id)
          playAlertTone('booking_cancelled')
          setHospCancelledPopup({
            id: r.id,
            by: r.cancelledBy === 'driver' ? 'Driver' : 'Customer',
            reason: String(r.cancelReason || 'Cancelled by customer — no reason entered.'),
            kind: 'Bed Booking',
          })
          break
        }
      }
    }
    if (shouldFetchCfg) {
      lastCfgSyncTsRef.current = startedAt
      let rawCfg = cfgRes?.data?.value
      if (typeof rawCfg === 'string') {
        try {
          rawCfg = JSON.parse(rawCfg)
        } catch {
          rawCfg = null
        }
      }
      if (!rawCfg) {
        try {
          const local = localStorage.getItem(ADMIN_CONFIG_LOCAL_KEY)
          if (local) rawCfg = JSON.parse(local)
        } catch {
          // ignore
        }
      }
      if (rawCfg) {
        const merged = mergeAdminConfig(rawCfg)
        setAdminConfig(merged)
        if (merged?.systemSettings?.mapFirebase?.googleMapsApiKey !== undefined) {
          saveGoogleMapsApiKey(merged.systemSettings.mapFirebase.googleMapsApiKey)
        }
      }
    }
  }, [currentHospitalId, markHospCancelSeen])

  // Initial load + filtered Supabase Realtime (ignore noisy GPS telemetry writes) + 3s fallback polling
  useEffect(() => {
    let active = true
    const run = async () => {
      if (!active) return
      await syncAll(true)
    }
    run()

    const channel = supabase
      .channel('hospital-panel-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_settings' }, (payload) => {
        const k = payload?.new?.key || payload?.old?.key || ''
        if (k === 'booking_live_telemetry') return
        syncAll(k === 'admin_panel_config')
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_bookings' }, () => {
        syncAll(false)
      })
      .subscribe()

    const pollTimer = window.setInterval(() => {
      syncAll(false)
    }, 10000)

    let bc = null
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('sai_seva_orders_channel')
        bc.onmessage = () => syncAll()
      }
    } catch {
      // ignore
    }
    const onStorage = (e) => {
      if (e.key === 'sai_seva_hospital_bed_requests_v1' || e.key === 'sai_seva_hospital_accounts_v1') {
        syncAll()
      }
    }
    window.addEventListener('storage', onStorage)

    return () => {
      active = false
      window.clearInterval(pollTimer)
      window.removeEventListener('storage', onStorage)
      supabase.removeChannel(channel)
      if (bc) bc.close()
    }
  }, [syncAll])

  // 1-second clock tick + automatic 30-second forwarding engine
  useEffect(() => {
    const timer = window.setInterval(async () => {
      const t = Date.now()
      setNowMs(t)

      const curReqs = requestsRef.current
      const curHosps = hospitalsRef.current
      if (!curReqs.length || !curHosps.length) return

      const { next, changed, updatedBookingsToSync } = computeAutoForwardedRequests(
        curReqs,
        curHosps
      )
      if (!changed) return

      requestsRef.current = next
      setRequests(next)
      await saveHospitalRequests(next)
      for (const b of updatedBookingsToSync) {
        await supabase
          .from('customer_bookings')
          .update({
            status: b.status,
            driver_id: b.driver_id,
            driver_name: b.driver_name,
            driver_phone: b.driver_phone,
            updated_at: new Date().toISOString(),
          })
          .eq('id', b.id)
      }
    }, 1000)

    return () => window.clearInterval(timer)
  }, [])

  const currentHospital = useMemo(
    () => hospitals.find((h) => h.id === currentHospitalId) || null,
    [hospitals, currentHospitalId]
  )

  const incomingForMe = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'Waiting' &&
          !handledBedIdsRef.current.has(String(r.id)) &&
          (r.targetHospitalId === currentHospitalId ||
            (r.isBroadcastAll &&
              Array.isArray(r.queueIds) &&
              r.queueIds.includes(currentHospitalId)))
      ),
    [requests, currentHospitalId, handledBedIdsVersion]
  )

  // Always-active Driver Offer watcher across ALL Hospital Panel tabs (Incoming, Dispatch, Wallet, Accept)
  useEffect(() => {
    if (!currentHospitalId) {
      stopNativeHospitalService()
      return
    }
    startNativeHospitalService(currentHospitalId)
    let active = true
    const syncHamb = async () => {
      try {
        const [{ data }, telMap] = await Promise.all([
          supabase
            .from('customer_bookings')
            .select('id,status,stage,category,driver_id,driver_name,driver_phone,vehicle_name,vehicle_number,pickup,drop_location,distance_km,fare,otp,updated_at')
            .ilike('id', 'HAMB-%')
            .order('updated_at', { ascending: false })
            .limit(30),
          fetchBookingTelemetryMap(),
        ])
        if (!active) return
        setHospAmbTelemetry(telMap || {})
        if (Array.isArray(data)) {
          const mine = data.filter((r) => {
            const tel = telMap?.[r.id]
            return (
              tel?.linkedHospitalId === currentHospitalId ||
              hospSentOrders.some((o) => o.id === r.id)
            )
          })
          setHospAmbOrders(mine)
          for (const r of mine) {
            const telRow = telMap?.[r.id] || {}
            // Detect Driver cancellation of Hospital-booked ambulance -> show popup ONCE with reason
            if (
              String(r.status || '') === 'Cancelled' &&
              telRow?.cancelledBy !== 'hospital' &&
              !seenHospCancelIdsRef.current.has(String(r.id))
            ) {
              markHospCancelSeen(r.id)
              playAlertTone('booking_cancelled')
              setHospCancelledPopup({
                id: r.id,
                by: telRow?.cancelledBy === 'customer' ? 'Customer' : 'Driver',
                reason: String(telRow?.cancelReason || 'Cancelled by driver — no reason entered.'),
                kind: 'Ambulance Booking',
              })
            }
            const offer = telRow?.rentalFareOffer || telRow?.priceQuote
            if (
              offer?.status === 'pending_customer_approval' &&
              offer?.offerId &&
              !playedHospOfferIdsRef.current.has(offer.offerId)
            ) {
              playedHospOfferIdsRef.current.add(offer.offerId)
              playAlertTone('quote_received')
              triggerBrowserNotification(
                `Driver Offer Received (₹${offer.offeredFare})`,
                `${offer.driverName} offered ₹${offer.offeredFare} for ${r.id}`
              )
              showToast(
                `Driver ${offer.driverName} offered ₹${offer.offeredFare} for ${r.id}!`,
                'info'
              )
            }
          }
        }
      } catch {
        // ignore offline
      }
    }
    syncHamb()
    const timer = window.setInterval(syncHamb, 6000)
    const hambChannel = supabase
      .channel(`hospital-hamb-realtime-${currentHospitalId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_bookings' }, () => {
        syncHamb()
      })
      .subscribe()
    return () => {
      active = false
      window.clearInterval(timer)
      supabase.removeChannel(hambChannel)
    }
  }, [currentHospitalId, hospSentOrders, showToast, markHospCancelSeen])

  const activeHospDriverOffer = useMemo(() => {
    for (const r of hospAmbOrders) {
      if (['Accepted', 'Ongoing', 'Completed', 'Cancelled'].includes(String(r.status || ''))) continue
      const offer = hospAmbTelemetry[r.id]?.rentalFareOffer || hospAmbTelemetry[r.id]?.priceQuote
      if (
        offer?.status === 'pending_customer_approval' &&
        offer?.offerId &&
        !dismissedHospOfferIds.includes(offer.offerId)
      ) {
        return { order: r, offer }
      }
    }
    return null
  }, [hospAmbOrders, hospAmbTelemetry, dismissedHospOfferIds])

  const acceptedByMe = useMemo(
    () =>
      requests.filter(
        (r) =>
          (r.status === 'Accepted' || r.status === 'Admitted' || r.status === 'Bed Confirmed') &&
          r.acceptedHospitalId === currentHospitalId
      ),
    [requests, currentHospitalId]
  )

  const missedByMe = useMemo(
    () =>
      requests.filter((r) =>
        (r.missedHospitals || []).some((m) => m.hospitalId === currentHospitalId)
      ),
    [requests, currentHospitalId]
  )

  // Loud Hospital Ringtone + Browser Notification for NEW incoming Bed Booking (deduped per ID, stops on Accept/Reject/Mute)
  const playedHospNotifIdsRef = React.useRef(new Set())
  useEffect(() => {
    if (!currentHospital || !soundEnabled || incomingForMe.length === 0) {
      stopHospitalRingtone()
      return
    }
    const fresh = incomingForMe.find((r) => !playedHospNotifIdsRef.current.has(r.id))
    if (fresh) {
      playedHospNotifIdsRef.current.add(fresh.id)
      const ok = startHospitalRingtone()
      if (!ok) playAlertTone('new_booking')
      setAudioBlocked(!ok)
      triggerBrowserNotification(
        `New Bed Booking (${fresh.id})`,
        `${maskPersonName(fresh.patientName)} • ${fresh.bedType} • ${fresh.disease} • ${fresh.paymentScheme}`
      )
    }
    return () => {
      stopHospitalRingtone()
    }
  }, [currentHospital, soundEnabled, incomingForMe])

  // Unlock browser audio on first pointer interaction
  useEffect(() => {
    const onUnlock = () => {
      const ok = unlockHospitalAudio()
      if (ok) {
        setAudioBlocked(false)
        if (currentHospital && soundEnabled && incomingForMe.length > 0) {
          startHospitalRingtone()
        }
      }
    }
    window.addEventListener('pointerdown', onUnlock)
    return () => window.removeEventListener('pointerdown', onUnlock)
  }, [currentHospital, soundEnabled, incomingForMe.length])

  const loginHospital = (hosp) => {
    unlockHospitalAudio()
    setCurrentHospitalId(hosp.id)
    setBedDraft({
      icuBeds: hosp.icuBeds,
      oxygenBeds: hosp.oxygenBeds,
      generalBeds: hosp.generalBeds,
      area: hosp.area,
      coordinatorName: hosp.coordinatorName || 'Duty Medical Officer',
      regNumber: hosp.regNumber || '',
    })
    try {
      sessionStorage.setItem(HOSPITAL_SESSION_KEY, hosp.id)
      localStorage.setItem(HOSPITAL_SESSION_KEY, hosp.id)
    } catch {
      // ignore
    }
    setAuthError('')
    showToast(`Signed in as ${hosp.name}`, 'success')
  }

  const handleLoginSubmit = async (e) => {
    e.preventDefault()
    unlockHospitalAudio()
    const idf = loginIdentifier.trim().toLowerCase()
    const digits = idf.replace(/\D/g, '')
    const last10 = digits.length >= 10 ? digits.slice(-10) : digits
    const matchHospital = (list) =>
      list.find((h) => {
        const hDigits = String(h.mobile || '').replace(/\D/g, '')
        return (
          String(h.email || '').toLowerCase() === idf ||
          String(h.id || '').toLowerCase() === idf ||
          (last10.length >= 6 && hDigits.endsWith(last10))
        )
      })
    let found = matchHospital(hospitals)
    if (!found) {
      // Fresh fetch from Supabase in case user submitted login before initial sync finished
      const fresh = await fetchHospitalAccounts()
      setHospitals(fresh)
      found = matchHospital(fresh)
    }
    if (!found) {
      setAuthError('Hospital account not found. Please Sign Up or check Email/Mobile/Hospital ID.')
      return
    }
    if (String(found.password || '').trim() !== loginPassword.trim()) {
      setAuthError('Incorrect password. Please check and try again.')
      return
    }
    if (found.approvalStatus === 'Disapproved') {
      setAuthError(`This hospital registration is disapproved: ${found.declinedReason || 'Contact Admin'}`)
      return
    }
    loginHospital(found)
  }

  const handleSignupSubmit = async (e) => {
    e.preventDefault()
    unlockHospitalAudio()
    if (
      !signupForm.name.trim() ||
      !signupForm.area.trim() ||
      !signupForm.fullAddress.trim() ||
      !signupForm.pincode.trim() ||
      !signupForm.regNumber.trim() ||
      !signupForm.mobile.trim() ||
      !signupForm.password.trim()
    ) {
      setAuthError(
        'Please fill Hospital Name, City/Area, Full Address, Pincode, Reg/License No, Mobile and Password.'
      )
      return
    }

    const id = `hosp-${Date.now().toString().slice(-5)}`
    const newHospital = {
      id,
      kind: signupForm.kind,
      name: signupForm.name.trim(),
      area: signupForm.area.trim(),
      fullAddress: signupForm.fullAddress.trim(),
      pincode: signupForm.pincode.trim(),
      distanceKm: 2.0,
      icuBeds: Number(signupForm.icuBeds || 0),
      ventilatorBeds: Number(signupForm.ventilatorBeds || 0),
      oxygenBeds: Number(signupForm.oxygenBeds || 0),
      generalBeds: Number(signupForm.generalBeds || 0),
      rating: 4.8,
      email: signupForm.email.trim() || `${id}@saiseva.in`,
      mobile: signupForm.mobile.trim(),
      virtualNumber: maskPhoneToVirtual(signupForm.mobile),
      password: signupForm.password.trim(),
      regNumber: signupForm.regNumber.trim(),
      gstOrNabh: signupForm.gstOrNabh.trim(),
      ownerName: signupForm.ownerName.trim() || 'Hospital Director',
      coordinatorName: signupForm.coordinatorName.trim() || 'Duty Officer',
      specialties: signupForm.specialties || [],
      logoDataUrl: signupForm.logoDataUrl || '',
      photos: Array.isArray(signupForm.photos) ? signupForm.photos : [],
      regDocName: signupForm.regDocName || '',
      regDocDataUrl: signupForm.regDocDataUrl || '',
      certDocName: signupForm.certDocName || '',
      certDocDataUrl: signupForm.certDocDataUrl || '',
      bankDetails: {
        holderName: signupForm.bankAccountHolder || '',
        accountNumber: signupForm.bankAccountNumber || '',
        ifsc: String(signupForm.bankIfsc || '').toUpperCase(),
        bankName: signupForm.bankName || '',
        upiId: signupForm.upiId || '',
      },
      minRequiredBalance: 0,
      walletDeadlineIso: '',
      walletBalance: 1500,
      isDemoBalance: true,
      walletHistory: [
        {
          id: `HW-DEMO-${Date.now()}`,
          title: 'Demo Testing Initial Balance (Not Real Payment)',
          type: 'credit',
          amount: 1500,
          date: new Date().toLocaleString('en-IN'),
        },
      ],
      commissionPct: 5,
      isOnline: true,
      // Phase 14: New registrations start Pending until Admin reviews docs & approves!
      approvalStatus: 'Pending',
      createdAt: new Date().toISOString(),
    }

    const updated = await saveHospitalAccounts([...hospitals, newHospital])
    setHospitals(updated)
    loginHospital(newHospital)
    showToast(`${newHospital.name} submitted! Bookings activate once Admin verifies docs & approves.`, 'success')
  }

  const handleAcceptRequest = async (req) => {
    syncGuardTsRef.current = Date.now()
    stopHospitalRingtone()
    markBedHandled(req.id)
    const now = Date.now()
    const nextReqs = requests.map((r) =>
      r.id === req.id
        ? {
            ...r,
            status: 'Accepted',
            acceptedHospitalId: currentHospital.id,
            acceptedHospitalName: currentHospital.name,
            hospitalVirtualNumber: currentHospital.virtualNumber,
            otpVerified: Boolean(r.otpVerified),
            commissionSettled: Boolean(r.commissionSettled),
            acceptedAt: now,
            updatedAt: now,
          }
        : r
    )
    setRequests(nextReqs)
    await saveHospitalRequests(nextReqs)

    if (req.kind !== 'Ambulance Order') {
      await supabase
        .from('customer_bookings')
        .update({
          status: 'Hospital Accepted',
          driver_id: currentHospital.id,
          driver_name: currentHospital.name,
          driver_phone: currentHospital.virtualNumber,
          updated_at: new Date().toISOString(),
        })
        .eq('id', req.bookingId || req.id)
    }

    const expectedFee = req.kind === 'Ambulance Order' ? 0 : calcHospitalCommissionFee(currentHospital)
    showToast(
      expectedFee > 0
        ? `Request ${req.id} accepted! Commission ₹${expectedFee} tabhi katega jab Customer ka 4-digit OTP match hoga.`
        : `Request ${req.id} accepted! Ringtone stopped.`,
      'success'
    )
    setActiveTab('accepted')
  }

  const handleVerifyAdmissionOtp = async (req) => {
    const entered = String(otpInputs[req.id] || '').trim()
    const expected = String(req.admissionOtp || '').trim()
    if (!entered || entered.length < 4) {
      showToast('Kripya Customer ka 4-digit Hospital OTP enter karein.', 'error')
      return
    }
    if (expected && entered !== expected) {
      showToast(
        'OTP Match nahi hua! Wallet se koi commission nahi kata hai. Sahi OTP enter karein.',
        'error'
      )
      return
    }

    if (req.commissionSettled) {
      showToast(`Commission already settled once for ${req.id}. No double deduction.`, 'info')
      return
    }
    syncGuardTsRef.current = Date.now()

    const feeDeduction = req.kind === 'Ambulance Order' ? 0 : calcHospitalCommissionFee(currentHospital)
    const now = Date.now()
    const totalRefAmount = Number(req.fare || req.estimatedAmount || feeDeduction * 10 || feeDeduction)
    const txId = `HW-${req.id}`
    const txBreakdown = {
      bookingId: req.id,
      totalAmount: totalRefAmount,
      commissionDeducted: feeDeduction,
      driverEarning: req.kind === 'Ambulance Order' ? Math.max(0, totalRefAmount - feeDeduction) : 0,
      hospitalEarning: Math.max(0, totalRefAmount - feeDeduction),
      finalPayableAmount: feeDeduction,
      date: new Date().toLocaleString('en-IN'),
    }
    const nextReqs = requests.map((r) =>
      r.id === req.id
        ? {
            ...r,
            status: 'Admitted',
            hospitalOtpVerified: true,
            hospitalOtpVerifiedAt: now,
            otpVerified: true,
            otpVerifiedAt: now,
            commissionSettled: true,
            commissionAmount: feeDeduction,
            commissionBreakdown: txBreakdown,
            updatedAt: now,
          }
        : r
    )
    const nextBalance = Math.max(0, Number(currentHospital.walletBalance ?? 0) - feeDeduction)
    const updatedHospitals = hospitals.map((h) =>
      h.id === currentHospital.id
        ? {
            ...h,
            generalBeds: Math.max(0, Number(h.generalBeds || 1) - 1),
            walletBalance: nextBalance,
            updatedAt: now,
            walletHistory:
              feeDeduction > 0
                ? [
                    {
                      id: txId,
                      title: `OTP Matched & Admitted (${req.id})`,
                      amount: -feeDeduction,
                      date: txBreakdown.date,
                      breakdown: txBreakdown,
                    },
                    ...(h.walletHistory || []).filter((w) => w.id !== txId),
                  ]
                : h.walletHistory || [],
          }
        : h
    )
    setRequests(nextReqs)
    setHospitals(updatedHospitals)
    await Promise.all([
      saveHospitalRequests(nextReqs),
      saveHospitalAccounts(updatedHospitals),
    ])
    syncGuardTsRef.current = Date.now()

    if (req.kind !== 'Ambulance Order') {
      await supabase
        .from('customer_bookings')
        .update({
          status: 'Admitted',
          driver_id: currentHospital.id,
          driver_name: currentHospital.name,
          driver_phone: currentHospital.virtualNumber,
          updated_at: new Date().toISOString(),
        })
        .eq('id', req.bookingId || req.id)
    }

    setOtpInputs((prev) => ({ ...prev, [req.id]: '' }))
    showToast(
      `OTP Verified! Patient Admitted & Commission ₹${feeDeduction} wallet se settle ho gaya.`,
      'success'
    )
  }

  const handleRejectBedRequest = async (req) => {
    syncGuardTsRef.current = Date.now()
    stopHospitalRingtone()
    markBedHandled(req.id)
    const now = Date.now()
    const nextReqs = requests.map((r) =>
      r.id === req.id
        ? {
            ...r,
            status: 'Rejected',
            rejectedHospitalId: currentHospital.id,
            rejectedHospitalName: currentHospital.name,
            updatedAt: now,
          }
        : r
    )
    setRequests(nextReqs)
    await saveHospitalRequests(nextReqs)
    if (req.kind !== 'Ambulance Order') {
      await updateBookingDispatchState(req.bookingId || req.id, {
        status: 'Rejected',
        stage: 'cancelled',
        driver_name: `${currentHospital.name} (Rejected)`,
      })
    }
    showToast(`Request ${req.id} marked Rejected. Customer notified instantly.`, 'info')
  }

  const handleConfirmHospitalCancel = async () => {
    if (!cancelModal?.item || cancelBusy) return
    const reason = cancelReasonText.trim()
    if (reason.length < 3) {
      setCancelReasonErr('Please enter cancellation reason (min 3 characters).')
      return
    }
    setCancelBusy(true)
    setCancelReasonErr('')
    syncGuardTsRef.current = Date.now()
    stopHospitalRingtone()
    const now = Date.now()
    const { type, item } = cancelModal
    try {
      if (type === 'hamb') {
        await Promise.all([
          updateBookingDispatchState(item.id, {
            status: 'Cancelled',
            stage: 'cancelled',
          }),
          upsertBookingTelemetry(item.id, {
            cancelReason: reason,
            cancelledBy: 'hospital',
            cancelledByName: currentHospital?.name || 'Hospital',
            cancelledAt: now,
            bookingTimelineStatus: `Cancelled by Hospital: ${reason}`,
          }),
        ])
        setHospAmbOrders((prev) =>
          prev.map((o) => (o.id === item.id ? { ...o, status: 'Cancelled', stage: 'cancelled' } : o))
        )
        setHospAmbTelemetry((prev) => ({
          ...prev,
          [item.id]: { ...(prev[item.id] || {}), cancelReason: reason, cancelledBy: 'hospital' },
        }))
        setCancelModal(null)
        setCancelReasonText('')
        showToast(`Ambulance Order ${item.id} cancelled. Driver unlocked & notified.`, 'info')
      } else {
        markBedHandled(item.id)
        const nextReqs = requests.map((r) =>
          r.id === item.id
            ? {
                ...r,
                status: 'Cancelled',
                cancelledBy: 'hospital',
                cancelledHospitalId: currentHospital.id,
                cancelledHospitalName: currentHospital.name,
                cancelReason: reason,
                updatedAt: now,
              }
            : r
        )
        setRequests(nextReqs)
        await saveHospitalRequests(nextReqs)
        await Promise.all([
          updateBookingDispatchState(item.bookingId || item.id, {
            status: 'Cancelled',
            stage: 'cancelled',
            driver_name: `${currentHospital.name} (Cancelled)`,
          }),
          upsertBookingTelemetry(item.bookingId || item.id, {
            cancelReason: reason,
            cancelledBy: 'hospital',
            cancelledByName: currentHospital?.name || 'Hospital',
            cancelledAt: now,
            bookingTimelineStatus: `Cancelled by Hospital: ${reason}`,
          }),
        ])
        setCancelModal(null)
        setCancelReasonText('')
        showToast(`Bed Booking ${item.id} cancelled. Customer notified with reason.`, 'info')
      }
    } finally {
      setCancelBusy(false)
    }
  }

  const handleManualForward = async (req) => {
    stopHospitalRingtone()
    markBedHandled(req.id)
    const now = Date.now()
    const forcedExpired = requests.map((r) =>
      r.id === req.id ? { ...r, expiresAt: now - 1 } : r
    )
    const { next, updatedBookingsToSync } = computeAutoForwardedRequests(forcedExpired, hospitals)
    setRequests(next)
    await saveHospitalRequests(next)
    for (const b of updatedBookingsToSync) {
      await supabase
        .from('customer_bookings')
        .update({
          status: b.status,
          driver_id: b.driver_id,
          driver_name: b.driver_name,
          driver_phone: b.driver_phone,
          updated_at: new Date().toISOString(),
        })
        .eq('id', b.id)
    }
    showToast('Call forwarded to next hospital in queue', 'info')
  }

  // Android hardware / gesture Back button support for Hospital APK
  useEffect(() => {
    window.__saiSevaHandleNativeBack = () => {
      if (docPreviewModal) {
        setDocPreviewModal(null)
        return true
      }
      if (virtualCallModal) {
        setVirtualCallModal(null)
        return true
      }
      if (cancelModal) {
        setCancelModal(null)
        return true
      }
      if (hospNavModal) {
        setHospNavModal(null)
        return true
      }
      if (activeTab !== 'incoming') {
        setActiveTab('incoming')
        return true
      }
      return false
    }
    return () => {
      delete window.__saiSevaHandleNativeBack
    }
  }, [docPreviewModal, virtualCallModal, cancelModal, hospNavModal, activeTab])

  const handleLogout = () => {
    stopHospitalRingtone()
    stopNativeHospitalService()
    setCurrentHospitalId('')
    try {
      sessionStorage.removeItem(HOSPITAL_SESSION_KEY)
      localStorage.removeItem(HOSPITAL_SESSION_KEY)
    } catch {
      // ignore
    }
  }

  // LOGIN / SIGNUP SCREEN
  if (!currentHospital) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-br from-slate-900 via-[#0B2E4E] to-slate-950 flex items-start sm:items-center justify-center p-3 sm:p-4">
        <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-8 my-auto shadow-2xl border border-slate-200 space-y-5">
          <div className="flex flex-col items-center text-center">
            <SaiSevaLogo size="md" />
            <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-800 text-xs font-bold">
              <Building2 className="w-3.5 h-3.5 text-[#0B4DD8]" />
              Hospital &amp; Rehab Partner Portal
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              Receive real-time patient bed requests with Customer Profile, Virtual Number &amp; 2-Min Auto-Call Dispatch
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login')
                setAuthError('')
              }}
              className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                authMode === 'login' ? 'bg-[#0B4DD8] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              Hospital Login
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup')
                setAuthError('')
              }}
              className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                authMode === 'signup' ? 'bg-[#0B4DD8] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              New Hospital Sign Up
            </button>
          </div>

          {authMode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">
                  Hospital Email, Mobile or ID
                </label>
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 focus-within:border-[#0B4DD8]">
                  <Mail className="w-4 h-4 text-slate-400" />
                  <input
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="e.g. hosp1@saiseva.in or 9826000010"
                    className="w-full text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">Password</label>
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 focus-within:border-[#0B4DD8]">
                  <KeyRound className="w-4 h-4 text-slate-400" />
                  <input
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter hospital password"
                    className="w-full text-sm outline-none"
                  />
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#0B4DD8] hover:bg-blue-800 text-white font-bold text-sm shadow-md cursor-pointer"
              >
                Login to Hospital Desk
              </button>

              {/* Quick Demo Selector for Instant Testing */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="text-[11px] font-bold text-slate-500">
                  Quick Partner Login (Password: <code className="text-slate-800">Hospital@123</code>):
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                  {hospitals.slice(0, 6).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => loginHospital(h)}
                      className="p-2 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 text-left text-[11px] cursor-pointer"
                    >
                      <div className="font-bold text-slate-900 truncate">{h.name}</div>
                      <div className="text-slate-400 truncate">{h.email}</div>
                    </button>
                  ))}
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSignupSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 block mb-1">
                    Hospital / Rehab Center Name *
                  </label>
                  <input
                    value={signupForm.name}
                    onChange={(e) => setSignupForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Lifeline Multispeciality Hospital"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Facility Type</label>
                  <select
                    value={signupForm.kind}
                    onChange={(e) => setSignupForm((p) => ({ ...p, kind: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  >
                    <option value="Hospital">Hospital</option>
                    <option value="Rehab / Physiotherapy">Rehab / Physiotherapy Center</option>
                    <option value="Trauma & ICU Center">Trauma &amp; ICU Center</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">City / Area *</label>
                  <input
                    value={signupForm.area}
                    onChange={(e) => setSignupForm((p) => ({ ...p, area: e.target.value }))}
                    placeholder="e.g. Vijay Nagar, Indore"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 block mb-1">Complete Street Address *</label>
                  <input
                    value={signupForm.fullAddress}
                    onChange={(e) => setSignupForm((p) => ({ ...p, fullAddress: e.target.value }))}
                    placeholder="Plot / Building No, Road, Landmark"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Pincode *</label>
                  <input
                    value={signupForm.pincode}
                    onChange={(e) => setSignupForm((p) => ({ ...p, pincode: e.target.value }))}
                    placeholder="e.g. 452010"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">License / Reg No *</label>
                  <input
                    value={signupForm.regNumber}
                    onChange={(e) => setSignupForm((p) => ({ ...p, regNumber: e.target.value }))}
                    placeholder="MP-HOSP-2026"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Owner / Medical Director</label>
                  <input
                    value={signupForm.ownerName}
                    onChange={(e) => setSignupForm((p) => ({ ...p, ownerName: e.target.value }))}
                    placeholder="Dr. / Owner Name"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Duty Coordinator</label>
                  <input
                    value={signupForm.coordinatorName}
                    onChange={(e) => setSignupForm((p) => ({ ...p, coordinatorName: e.target.value }))}
                    placeholder="Emergency Desk Officer"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Desk Mobile *</label>
                  <input
                    value={signupForm.mobile}
                    onChange={(e) => setSignupForm((p) => ({ ...p, mobile: e.target.value }))}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Email</label>
                  <input
                    type="email"
                    value={signupForm.email}
                    onChange={(e) => setSignupForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="desk@hospital.in"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">NABH / GSTIN (Optional)</label>
                  <input
                    value={signupForm.gstOrNabh}
                    onChange={(e) => setSignupForm((p) => ({ ...p, gstOrNabh: e.target.value }))}
                    placeholder="NABH / GST Number"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Create Password *</label>
                  <input
                    type="password"
                    value={signupForm.password}
                    onChange={(e) => setSignupForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Min 6 chars"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">ICU Beds</label>
                    <input
                      type="number"
                      value={signupForm.icuBeds}
                      onChange={(e) => setSignupForm((p) => ({ ...p, icuBeds: e.target.value }))}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">Ventilator</label>
                    <input
                      type="number"
                      value={signupForm.ventilatorBeds}
                      onChange={(e) => setSignupForm((p) => ({ ...p, ventilatorBeds: e.target.value }))}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">Oxygen Beds</label>
                    <input
                      type="number"
                      value={signupForm.oxygenBeds}
                      onChange={(e) => setSignupForm((p) => ({ ...p, oxygenBeds: e.target.value }))}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">General Beds</label>
                    <input
                      type="number"
                      value={signupForm.generalBeds}
                      onChange={(e) => setSignupForm((p) => ({ ...p, generalBeds: e.target.value }))}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 block mb-1.5">
                    Hospital Facilities &amp; Specialties
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      '24x7 Emergency',
                      'ICU / Ventilator',
                      'Ayushman Bharat',
                      'Insurance Cashless',
                      'Trauma & Ortho',
                      'Neuro & Rehab',
                      'Dead Body Freezer',
                    ].map((sp) => {
                      const active = signupForm.specialties.includes(sp)
                      return (
                        <button
                          key={sp}
                          type="button"
                          onClick={() =>
                            setSignupForm((p) => ({
                              ...p,
                              specialties: active
                                ? p.specialties.filter((x) => x !== sp)
                                : [...p.specialties, sp],
                            }))
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-[#0B4DD8] text-white border-[#0B4DD8]'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {sp}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Phase 14: Logo, Photos, Registration Docs, Certificates & Bank Details */}
                <div className="sm:col-span-2 pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">Hospital Logo</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (!file || file.size > 2 * 1024 * 1024) return
                        const reader = new FileReader()
                        reader.onload = () => setSignupForm((p) => ({ ...p, logoDataUrl: String(reader.result || '') }))
                        reader.readAsDataURL(file)
                      }}
                      className="w-full text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">Hospital Photos (max 3)</label>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []).slice(0, 3)
                        files.forEach((file) => {
                          if (file.size > 2 * 1024 * 1024) return
                          const reader = new FileReader()
                          reader.onload = () =>
                            setSignupForm((p) => ({
                              ...p,
                              photos: [...(p.photos || []), { name: file.name, dataUrl: String(reader.result || '') }].slice(0, 3),
                            }))
                          reader.readAsDataURL(file)
                        })
                      }}
                      className="w-full text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">Registration Document</label>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (!file || file.size > 3 * 1024 * 1024) return
                        const reader = new FileReader()
                        reader.onload = () =>
                          setSignupForm((p) => ({
                            ...p,
                            regDocName: file.name,
                            regDocDataUrl: String(reader.result || ''),
                          }))
                        reader.readAsDataURL(file)
                      }}
                      className="w-full text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">Required Certificate (NABH/License)</label>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (!file || file.size > 3 * 1024 * 1024) return
                        const reader = new FileReader()
                        reader.onload = () =>
                          setSignupForm((p) => ({
                            ...p,
                            certDocName: file.name,
                            certDocDataUrl: String(reader.result || ''),
                          }))
                        reader.readAsDataURL(file)
                      }}
                      className="w-full text-[11px]"
                    />
                  </div>
                  <input
                    value={signupForm.bankAccountHolder}
                    onChange={(e) => setSignupForm((p) => ({ ...p, bankAccountHolder: e.target.value }))}
                    placeholder="Bank Account Holder Name"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                  <input
                    value={signupForm.bankAccountNumber}
                    onChange={(e) => setSignupForm((p) => ({ ...p, bankAccountNumber: e.target.value }))}
                    placeholder="Bank Account Number"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                  <input
                    value={signupForm.bankIfsc}
                    onChange={(e) => setSignupForm((p) => ({ ...p, bankIfsc: e.target.value }))}
                    placeholder="IFSC Code"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                  <input
                    value={signupForm.upiId}
                    onChange={(e) => setSignupForm((p) => ({ ...p, upiId: e.target.value }))}
                    placeholder="UPI ID (optional)"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 font-bold text-rose-700">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" /> Register Hospital &amp; Open Panel
              </button>
            </form>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900 flex flex-col">
      {/* Hospital Top Header */}
      <header className="sticky top-0 z-30 bg-[#0B4DD8] text-white h-14 sm:h-16 px-3 sm:px-6 flex items-center justify-between gap-2 shadow-md">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 sm:w-5 sm:h-5 text-lime-300" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-xs sm:text-base truncate">
              {currentHospital.name}
            </div>
            <div className="text-[10px] sm:text-[11px] text-blue-100 truncate">
              {currentHospital.kind} • {currentHospital.virtualNumber}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const nextVal = !soundEnabled
              setSoundEnabled(nextVal)
              if (nextVal) unlockHospitalAudio()
              else stopHospitalRingtone()
            }}
            className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              soundEnabled ? 'bg-white/20 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden sm:inline">{soundEnabled ? 'Sound ON' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={syncAll}
            className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sync</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
        {/* Audio Blocked Warning Banner */}
        {audioBlocked && incomingForMe.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 border-2 border-amber-400 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-amber-900">
              Incoming Patient Call is waiting! Tap &quot;Activate Ringtone Sound&quot; if your browser muted autoplay.
            </div>
            <button
              type="button"
              onClick={() => {
                unlockHospitalAudio()
                startHospitalRingtone()
                setAudioBlocked(false)
              }}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              Activate Ringtone Sound
            </button>
          </div>
        )}

        {/* INCOMING RINGING REQUESTS (2-Minute Countdown + Customer Profile + Virtual Number) */}
        {incomingForMe.map((req) => {
          const secLeft = Math.max(0, Math.ceil((Number(req.expiresAt || 0) - nowMs) / 1000))
          const timeLabel = `${Math.floor(secLeft / 60)}:${String(secLeft % 60).padStart(2, '0')}`
          const pct = Math.min(100, (secLeft / HOSPITAL_ACCEPT_TIMEOUT_SEC) * 100)
          return (
            <div
              key={req.id}
              className="bg-white rounded-2xl border-2 border-rose-500 p-5 shadow-xl space-y-4 ring-4 ring-rose-500/20"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center animate-bounce shrink-0">
                    <PhoneCall className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-rose-600 uppercase tracking-wider">
                      Incoming {req.kind || 'Inquiry'} • Ringing ({timeLabel} to Auto-Forward)
                    </div>
                    <h2 className="font-display font-extrabold text-lg text-slate-900">
                      {maskPersonName(req.patientName)} • {req.bedType}
                    </h2>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-center">
                    <div className="text-[10px] font-bold text-rose-600 uppercase">
                      Auto-Forward Timer (2 Min)
                    </div>
                    <div className="text-xl font-extrabold text-rose-700 flex items-center gap-1 justify-center">
                      <Clock className="w-4 h-4" /> {timeLabel}
                    </div>
                  </div>
                </div>
              </div>

              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-rose-600 transition-all duration-1000"
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* Masked Summary Before Accept (Full Customer Details Unlock After Accept) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-400 uppercase text-[10px] flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-blue-600" /> Inquiry Summary (Masked)
                  </div>
                  <div className="font-extrabold text-sm text-slate-900">
                    {maskPersonName(req.customerProfile?.name || req.patientName)}
                  </div>
                  <div className="text-slate-600">
                    Case / Disease: <strong>{req.disease}</strong>
                  </div>
                  <div className="text-slate-500">
                    Area / City: {String(req.customerProfile?.location || 'Indore').split(',')[0]}
                  </div>
                  <div className="text-[11px] font-bold text-amber-700 pt-1">
                    Full Name &amp; Exact Address locked until Accept
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1.5">
                  <div className="font-bold text-blue-700 uppercase text-[10px] flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5" /> Virtual Number (Pre-Accept)
                  </div>
                  <div className="font-mono font-extrabold text-base text-slate-900">
                    {req.virtualNumber}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Accept within {timeLabel} to unlock Customer Profile &amp; Virtual Call Bridge
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                  <div className="font-bold text-emerald-700 uppercase text-[10px] flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" /> Scheme &amp; Dispatch Info
                  </div>
                  <div className="font-extrabold text-sm text-emerald-900">
                    {req.paymentScheme}
                  </div>
                  <div className="text-slate-700 space-y-1.5">
                    <div>
                      Document:{' '}
                      <strong>
                        {req.docMode === 'with_document'
                          ? req.docFileName || 'Document Attached'
                          : 'No Document'}
                      </strong>
                    </div>
                    {req.docMode === 'with_document' && req.docFileDataUrl && (
                      <div className="flex items-center gap-2 pt-0.5">
                        {String(req.docFileType || '').startsWith('image/') && (
                          <img
                            src={req.docFileDataUrl}
                            alt={req.docFileName || 'Patient Document'}
                            className="w-10 h-10 rounded-lg object-cover border border-emerald-300 shrink-0"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setDocPreviewModal({
                              fileName: req.docFileName || 'Patient Document',
                              dataUrl: req.docFileDataUrl,
                              fileType: req.docFileType,
                              patientName: maskPersonName(req.customerProfile?.name || req.patientName),
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" /> View Doc
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Queue Attempt: #{Number(req.currentIndex || 0) + 1} of{' '}
                    {(req.queueIds || []).length} • No accept = Auto next hospital
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleRejectBedRequest(req)}
                  className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" /> Reject
                </button>
                <button
                  type="button"
                  onClick={() => handleManualForward(req)}
                  className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-300 hover:bg-rose-100 text-rose-700 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Forward className="w-4 h-4" /> Forward Next
                </button>
                <button
                  type="button"
                  onClick={() => handleAcceptRequest(req)}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Accept Patient &amp; Stop Sound
                </button>
              </div>
            </div>
          )
        })}

        {/* Hospital Wallet Stopped Alert */}
        {Number(currentHospital.walletBalance ?? 0) <= 0 && (
          <div className="bg-rose-50 border-2 border-rose-400 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-extrabold text-rose-800">
                Hospital Wallet Balance Empty (₹0) — Bed Bookings Paused!
              </div>
              <div className="text-xs font-semibold text-rose-700 mt-0.5">
                Jab tak Wallet me paise add nahi honge, customer ki bed booking is hospital ko nahi aayegi.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('wallet')}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
            >
              Add Money in Wallet →
            </button>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500">Incoming Ringing</div>
            <div className="text-2xl font-extrabold text-rose-600 mt-1">{incomingForMe.length}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500">Accepted Bookings</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-1">
              {acceptedByMe.length}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500">Missed / Forwarded (2 min)</div>
            <div className="text-2xl font-extrabold text-amber-500 mt-1">{missedByMe.length}</div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('wallet')}
            className="bg-white rounded-xl border border-slate-200 p-4 text-left hover:border-blue-400 cursor-pointer"
          >
            <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
              <span>Hospital Wallet</span>
              <Wallet className="w-4 h-4 text-emerald-600" />
            </div>
            <div
              className={`text-2xl font-extrabold mt-1 ${
                Number(currentHospital.walletBalance ?? 0) > 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              ₹{Number(currentHospital.walletBalance ?? 0).toLocaleString('en-IN')}
            </div>
          </button>
        </div>

        {/* Navigation Tabs — Exact Ordered Top Bar */}
        <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: 'incoming', label: `Incoming (${incomingForMe.length})` },
            { id: 'book_ambulance', label: 'Dispatch Ambulance' },
            { id: 'wallet', label: `Wallet (₹${Number(currentHospital.walletBalance ?? 0)})` },
            { id: 'accepted', label: `Accept (${acceptedByMe.length + hospAmbOrders.filter((o) => ['Accepted', 'Ongoing', 'Arrived', 'Completed'].includes(String(o.status || ''))).length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#0B4DD8] text-white'
                  : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'incoming' && incomingForMe.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <BedDouble className="w-10 h-10 text-blue-600 mx-auto opacity-80" />
            <div className="font-display font-bold text-base text-slate-800">
              No Incoming Calls Right Now
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              When any customer selects <strong>{currentHospital.name}</strong> (or if the previous hospital does not respond within 2 minutes), the incoming call ringtone and customer profile will appear automatically here.
            </p>
          </div>
        )}

        {activeTab === 'book_ambulance' && (
          <HospitalAmbulanceDispatchPanel
            currentHospital={currentHospital}
            adminConfig={adminConfig}
            sentOrders={hospSentOrders}
            onOrderDispatched={(bookingObj) => {
              setHospSentOrders((prev) => [bookingObj, ...prev])
              setHospAmbOrders((prev) => [
                {
                  id: bookingObj.id,
                  status: bookingObj.status || 'Pending Fare Offer',
                  stage: bookingObj.stage || 'searching',
                  category: bookingObj.category,
                  driver_id: bookingObj.driverId || 'PENDING',
                  driver_name: bookingObj.driverName,
                  driver_phone: bookingObj.driverPhone,
                  vehicle_name: bookingObj.vehicleName,
                  vehicle_number: bookingObj.vehicleNumber,
                  pickup: bookingObj.pickup,
                  drop_location: bookingObj.drop,
                  distance_km: bookingObj.distanceKm,
                  fare: bookingObj.fare,
                  otp: bookingObj.otp,
                  updated_at: new Date().toISOString(),
                },
                ...prev.filter((o) => o.id !== bookingObj.id),
              ])
            }}
            showToast={showToast}
          />
        )}

        {activeTab === 'wallet' && (() => {
          const hElig = isHospitalEligibleForBookings(currentHospital, nowMs)
          return (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 max-w-xl">
            {!hElig.eligible && (
              <div className="rounded-xl bg-rose-50 border-2 border-rose-300 p-3 text-xs font-bold text-rose-800">
                ⛔ New bookings stopped: {hElig.reason}
              </div>
            )}
            {hElig.eligible && hElig.warning && (
              <div className="rounded-xl bg-amber-50 border-2 border-amber-300 p-3 text-xs font-bold text-amber-900">
                ⚠ {hElig.reason} {hElig.remainingMs !== null ? `(${formatDeadlineRemaining(hElig.remainingMs)})` : ''}
              </div>
            )}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">
                  Hospital Wallet &amp; Booking Credits
                </h3>
                <p className="text-xs text-slate-500">
                  Min Required: ₹{Number(currentHospital.minRequiredBalance ?? 0).toLocaleString('en-IN')} • Commission: {currentHospital.commissionPct ?? 5}% + ₹{currentHospital.commissionFixed ?? 0} Fixed
                </p>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-bold text-slate-400">
                  Available Balance
                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold">
                    Demo Testing Balance
                  </span>
                </div>
                <div
                  className={`text-2xl font-extrabold ${
                    Number(currentHospital.walletBalance ?? 0) >= Number(currentHospital.minRequiredBalance ?? 0)
                      ? 'text-emerald-700'
                      : 'text-rose-600'
                  }`}
                >
                  ₹{Number(currentHospital.walletBalance ?? 0).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {['500', '1000', '2000', '5000'].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setWalletRechargeAmt(amt)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    walletRechargeAmt === amt
                      ? 'bg-[#0B4DD8] text-white border-blue-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  + ₹{amt}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={walletRechargeAmt}
                onChange={(e) => setWalletRechargeAmt(e.target.value)}
                placeholder="Enter amount (₹)"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold outline-none focus:border-blue-600"
              />
              <button
                type="button"
                onClick={async () => {
                  const addAmt = Number(walletRechargeAmt || 0)
                  if (addAmt <= 0) {
                    showToast('Enter valid recharge amount', 'error')
                    return
                  }
                  const updatedHospitals = hospitals.map((h) =>
                    h.id === currentHospital.id
                      ? {
                          ...h,
                          walletBalance: Number(h.walletBalance ?? 0) + addAmt,
                          walletHistory: [
                            {
                              id: `HW-${Date.now()}`,
                              title: 'Hospital Wallet Top-up (UPI / Online)',
                              amount: addAmt,
                              date: new Date().toLocaleString('en-IN'),
                            },
                            ...(h.walletHistory || []),
                          ],
                        }
                      : h
                  )
                  setHospitals(updatedHospitals)
                  await saveHospitalAccounts(updatedHospitals)
                  showToast(`₹${addAmt} added! Incoming bed bookings active.`, 'success')
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Money
              </button>
            </div>

            {Array.isArray(currentHospital.walletHistory) && currentHospital.walletHistory.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
                <div className="font-bold text-slate-600">Wallet History</div>
                {currentHospital.walletHistory.slice(0, 12).map((tx) => (
                  <div key={tx.id} className="p-2.5 rounded-lg bg-slate-50 space-y-1.5 border border-slate-100">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-800">{tx.title}</div>
                        <div className="text-[10px] text-slate-400">{tx.date} • {tx.id}</div>
                      </div>
                      <span className={`font-extrabold ${tx.amount >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {tx.amount >= 0 ? `+₹${tx.amount}` : `-₹${Math.abs(tx.amount)}`}
                      </span>
                    </div>
                    {tx.breakdown && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1 border-t border-slate-200/70 text-[10px]">
                        <div>
                          <span className="text-slate-400 block">Total</span>
                          <span className="font-bold text-slate-800">₹{tx.breakdown.totalAmount}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Comm Deducted</span>
                          <span className="font-bold text-rose-600">-₹{tx.breakdown.commissionDeducted}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Driver Earning</span>
                          <span className="font-bold text-emerald-700">₹{tx.breakdown.driverEarning}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Hospital Net</span>
                          <span className="font-bold text-blue-700">₹{tx.breakdown.hospitalEarning}</span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          )
        })()}

        {activeTab === 'accepted' && (
          <div className="space-y-4">
            {/* Confirmed / Live Tracked Hospital Ambulance Orders */}
            {hospAmbOrders.filter((o) => ['Accepted', 'Ongoing', 'Arrived', 'Completed', 'Cancelled', 'Fare Offered', 'Pending Fare Offer'].includes(String(o.status || ''))).length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900">
                  Ambulance Orders &amp; Live Tracking
                </h3>
                <div className="space-y-3">
                  {hospAmbOrders
                    .filter((o) => ['Accepted', 'Ongoing', 'Arrived', 'Completed', 'Cancelled', 'Fare Offered', 'Pending Fare Offer'].includes(String(o.status || '')))
                    .map((ord) => {
                      const tel = hospAmbTelemetry[ord.id] || {}
                      const pendingOffer =
                        tel.rentalFareOffer?.status === 'pending_customer_approval'
                          ? tel.rentalFareOffer
                          : tel.priceQuote?.status === 'pending_customer_approval'
                          ? tel.priceQuote
                          : null
                      const isConfirmed =
                        ['Accepted', 'Ongoing', 'Arrived', 'Completed'].includes(String(ord.status || '')) ||
                        tel.rentalOfferStatus === 'accepted'
                      const isCancelled = ord.status === 'Cancelled'
                      const isClosed = ord.status === 'Completed' || isCancelled
                      const fareVal = tel.agreedFare ?? pendingOffer?.offeredFare ?? ord.fare
                      return (
                        <div
                          key={ord.id}
                          className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                            isCancelled
                              ? 'border-red-200 bg-red-50/40'
                              : 'border-emerald-200 bg-emerald-50/40'
                          }`}
                        >
                          <div className="flex flex-wrap justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-slate-900">
                                {ord.id} • {ord.category} • {tel.vehicleModel || ord.vehicle_name}
                              </div>
                              <div className="text-[11px] text-slate-600">{ord.pickup} → {ord.drop_location}</div>
                              {isCancelled && tel.cancelReason && (
                                <div className="text-[11px] font-bold text-red-700 mt-1">
                                  Cancel Reason: {tel.cancelReason}
                                </div>
                              )}
                            </div>
                            <div className="text-right">
                              <div className={`font-extrabold text-sm ${isCancelled ? 'text-red-700' : 'text-emerald-700'}`}>
                                ₹{Number(fareVal || 0).toLocaleString('en-IN')}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-full text-white text-[10px] font-bold ${
                                  isCancelled ? 'bg-red-600' : 'bg-emerald-600'
                                }`}
                              >
                                {ord.status === 'Accepted' ? 'Booking Confirmed' : ord.status}
                              </span>
                            </div>
                          </div>
                          {/* Inline Driver Offer Accept button in case Hospital minimized the popup */}
                          {!isConfirmed && !isClosed && pendingOffer && (
                            <div className="rounded-xl bg-amber-50 border-2 border-amber-400 p-3 flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[10px] font-extrabold uppercase text-amber-800">
                                  Driver Fare Offer Received
                                </div>
                                <div className="font-bold text-slate-900 truncate">
                                  {pendingOffer.driverName} • ₹{Number(pendingOffer.offeredFare || 0).toLocaleString('en-IN')}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setDismissedHospOfferIds((p) =>
                                    p.filter((id) => id !== pendingOffer.offerId)
                                  )
                                }
                                className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold cursor-pointer shrink-0"
                              >
                                Review &amp; Accept ₹{pendingOffer.offeredFare}
                              </button>
                            </div>
                          )}
                          {isConfirmed && !isClosed && (
                            <div className="space-y-2">
                              {/* Pickup OTP / Drop OTP Box for Hospital Staff -> Driver Verification */}
                              {ord.stage !== 'in_trip' ? (
                                <div className="rounded-xl bg-amber-50 border-2 border-amber-300 px-3 py-2.5 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <KeyRound className="w-4 h-4 text-amber-700 shrink-0" />
                                    <div className="min-w-0">
                                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                                        {ord.stage === 'arrived'
                                          ? 'Driver Pickup par aa gaye — OTP dein!'
                                          : ord.stage === 'otp_verified'
                                          ? 'Pickup OTP Verified ✓'
                                          : 'Pickup Start OTP (Driver ko batayein)'}
                                      </div>
                                      <div className="text-[11px] font-semibold text-slate-600 truncate">
                                        {tel.driverName || ord.driver_name || 'Assigned Driver'} • {tel.vehicleNumber || ord.vehicle_number || 'Ambulance'}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="font-mono text-lg font-extrabold px-2.5 py-1 rounded-lg bg-white border border-amber-400 text-slate-900 tracking-widest shrink-0">
                                    {ord.otp || tel.pickupOtp || '----'}
                                  </span>
                                </div>
                              ) : (
                                <div className="rounded-xl bg-emerald-50 border-2 border-emerald-300 px-3 py-2.5 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                                    <div className="min-w-0">
                                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                                        Trip Ongoing • Drop OTP (Hospital / Destination)
                                      </div>
                                      <div className="text-[11px] font-semibold text-slate-600 truncate">
                                        {tel.driverName || ord.driver_name || 'Assigned Driver'} • {tel.vehicleNumber || ord.vehicle_number || 'Ambulance'}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="font-mono text-lg font-extrabold px-2.5 py-1 rounded-lg bg-white border border-emerald-400 text-emerald-900 tracking-widest shrink-0">
                                    {tel.dropOtp || '----'}
                                  </span>
                                </div>
                              )}
                              <div className="rounded-xl overflow-hidden border border-emerald-300 bg-white">
                                <GoogleLiveAmbulanceMap
                                  pickup={ord.pickup}
                                  drop={ord.drop_location}
                                  driverLiveCoords={tel.driverCoords || null}
                                  showNearbySwarm={false}
                                  animateLoop={false}
                                  progress={ord.stage === 'in_trip' ? 0.65 : ord.stage === 'arrived' ? 0.04 : 0.25}
                                  heightClass="h-44 sm:h-52"
                                />
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setHospNavModal({ order: ord, tel })}
                                  className="w-full py-2.5 px-2 rounded-xl bg-[#0B5ED7] hover:bg-blue-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                                >
                                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                                  <span>Live Map</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelReasonText('')
                                    setCancelReasonErr('')
                                    setCancelModal({ type: 'hamb', item: ord })
                                  }}
                                  className="w-full py-2.5 px-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5 shrink-0" />
                                  <span>Cancel</span>
                                </button>
                              </div>
                            </div>
                          )}
                          {!isConfirmed && !isClosed && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelReasonText('')
                                  setCancelReasonErr('')
                                  setCancelModal({ type: 'hamb', item: ord })
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-extrabold text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                Cancel Order
                              </button>
                            </div>
                          )}
                          {isConfirmed && !isCancelled && (
                            <div className="rounded-lg bg-white border border-emerald-200 p-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
                              <div><span className="text-slate-400 block">Driver Name</span><strong>{tel.driverName || ord.driver_name}</strong></div>
                              <div><span className="text-slate-400 block">Driver Contact</span><strong className="font-mono text-emerald-700">{tel.driverVirtualPhone || ord.driver_phone || maskPhoneToVirtual(HELPLINE_NUMBER)}</strong></div>
                              <div><span className="text-slate-400 block">Reg No.</span><strong className="font-mono">{tel.vehicleNumber || ord.vehicle_number}</strong></div>
                              <div><span className="text-slate-400 block">Status</span><strong>{ord.status === 'Accepted' ? 'Booking Confirmed' : ord.status}</strong></div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                </div>
              </div>
            )}

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-slate-900">
              Accepted Customer Bed Bookings ({acceptedByMe.length})
            </h3>
            {acceptedByMe.length === 0 ? (
              <div className="text-xs text-slate-400 py-8 text-center">
                No accepted requests yet.
              </div>
            ) : (
              acceptedByMe.map((req) => {
                const pendingFee =
                  req.kind === 'Ambulance Order' ? 0 : calcHospitalCommissionFee(currentHospital)
                const isAdmitted =
                  Boolean(req.hospitalOtpVerified || req.commissionSettled || req.status === 'Admitted')
                const isCustOtpDone = Boolean(req.customerOtpVerified)
                return (
                  <div
                    key={req.id}
                    className={`p-4 rounded-xl border space-y-3 text-xs ${
                      isAdmitted
                        ? 'border-emerald-300 bg-emerald-50/50'
                        : 'border-amber-300 bg-amber-50/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="font-extrabold text-sm text-slate-900 flex flex-wrap items-center gap-2">
                          {req.patientName} ({req.bedType})
                          <span
                            className={`px-2 py-0.5 rounded text-white text-[10px] ${
                              isAdmitted ? 'bg-emerald-600' : 'bg-amber-600'
                            }`}
                          >
                            {isAdmitted ? 'Bed Confirmed (OTP Matched)' : 'Accepted • Waiting OTP'}
                          </span>
                        </div>
                        <div className="text-slate-600">
                          Customer: <strong>{req.customerProfile?.name}</strong> • Virtual No:{' '}
                          <strong className="font-mono text-blue-800">{req.virtualNumber}</strong>
                        </div>
                        <div className="text-slate-600">
                          Condition: <strong>{req.disease}</strong> • Scheme:{' '}
                          <strong>{req.paymentScheme}</strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setVirtualCallModal({
                              number: req.virtualNumber,
                              name: req.customerProfile?.name || req.patientName,
                            })
                          }
                          className="px-3.5 py-2 rounded-lg bg-[#0B4DD8] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <PhoneCall className="w-3.5 h-3.5" /> Call Virtual No
                        </button>
                        {!isAdmitted && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelReasonText('')
                              setCancelReasonErr('')
                              setCancelModal({ type: 'bed', item: req })
                            }}
                            className="px-3.5 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" /> Cancel Booking
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Customer Uploaded Document Box */}
                    <div className="p-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {req.docMode === 'with_document' &&
                        req.docFileDataUrl &&
                        String(req.docFileType || '').startsWith('image/') ? (
                          <img
                            src={req.docFileDataUrl}
                            alt={req.docFileName}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 truncate">
                            {req.docMode === 'with_document'
                              ? req.docFileName || 'Customer Uploaded Document'
                              : 'No Document Uploaded'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {req.docMode === 'with_document'
                              ? req.docFileDataUrl
                                ? 'Uploaded document available to view & download'
                                : 'File attached by name'
                              : 'Customer selected No Document'}
                          </div>
                        </div>
                      </div>

                      {req.docMode === 'with_document' && req.docFileDataUrl && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setDocPreviewModal({
                                fileName: req.docFileName || 'Patient Document',
                                dataUrl: req.docFileDataUrl,
                                fileType: req.docFileType,
                                patientName: req.patientName,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> View Document
                          </button>
                          <a
                            href={req.docFileDataUrl}
                            download={req.docFileName || `doc-${req.id}`}
                            className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" /> Download
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Customer ↔ Hospital Dual OTP Match Box (Commission Deducts ONLY When Hospital Matches OTP) */}
                    {req.kind !== 'Ambulance Order' && (
                      <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-extrabold">
                          <span
                            className={`px-2 py-0.5 rounded-full ${
                              isCustOtpDone
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            Customer OTP: {isCustOtpDone ? 'Verified ✓' : 'Pending'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full ${
                              isAdmitted
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            Hospital OTP: {isAdmitted ? 'Verified ✓' : 'Pending'}
                          </span>
                        </div>
                        {isAdmitted ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-800">
                            <div className="font-extrabold inline-flex items-center gap-1.5">
                              <BadgeCheck className="w-4 h-4 text-emerald-600" />
                              Hospital OTP Matched • Patient Admitted
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-extrabold">
                              Commission Settled: ₹{Number(req.commissionAmount ?? pendingFee)}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                                <KeyRound className="w-4 h-4 text-amber-600" />
                                Match Customer 4-Digit OTP
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Commission (₹{pendingFee}) tabhi wallet se katega jab customer ka OTP match hoga
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={4}
                                value={otpInputs[req.id] || ''}
                                onChange={(e) =>
                                  setOtpInputs((prev) => ({
                                    ...prev,
                                    [req.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                                  }))
                                }
                                placeholder="4-digit OTP"
                                className="w-28 px-3 py-2 rounded-lg border border-slate-300 font-mono font-extrabold text-center tracking-widest outline-none focus:border-emerald-600"
                              />
                              <button
                                type="button"
                                onClick={() => handleVerifyAdmissionOtp(req)}
                                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                              >
                                Match OTP &amp; Admit
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
          </div>
        )}

        {activeTab === 'missed' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-slate-900">
              Timed Out / Auto-Forwarded Requests ({missedByMe.length})
            </h3>
            {missedByMe.length === 0 ? (
              <div className="text-xs text-slate-400 py-8 text-center">
                No missed or forwarded calls.
              </div>
            ) : (
              missedByMe.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 text-xs flex flex-wrap justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {maskPersonName(req.patientName)} ({req.bedType}) • {req.disease}
                    </div>
                    <div className="text-slate-600">
                      Forwarded to: <strong>{req.acceptedHospitalName || req.targetHospitalName}</strong> ({req.status})
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-amber-100 text-amber-800 font-bold self-center">
                    2 Min Timeout Auto-Forwarded
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 max-w-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">
                  Hospital Registration &amp; Bed Availability
                </h3>
                <p className="text-xs text-slate-500">
                  Reg No: {currentHospital.regNumber} • Pincode: {currentHospital.pincode || '452010'} • Status:{' '}
                  {currentHospital.approvalStatus}
                </p>
              </div>
              <BadgeCheck className="w-6 h-6 text-emerald-600" />
            </div>

            {currentHospital.fullAddress && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <div>
                  <strong>Address:</strong> {currentHospital.fullAddress} ({currentHospital.area})
                </div>
                {currentHospital.ownerName && (
                  <div>
                    <strong>Medical Director / Owner:</strong> {currentHospital.ownerName}
                  </div>
                )}
                {Array.isArray(currentHospital.specialties) && currentHospital.specialties.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {currentHospital.specialties.map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[10px] font-bold border border-blue-200"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-600 block mb-1">ICU Beds</label>
                <input
                  type="number"
                  value={bedDraft?.icuBeds ?? currentHospital.icuBeds}
                  onChange={(e) =>
                    setBedDraft((p) => ({
                      ...(p || currentHospital),
                      icuBeds: Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Oxygen Beds</label>
                <input
                  type="number"
                  value={bedDraft?.oxygenBeds ?? currentHospital.oxygenBeds}
                  onChange={(e) =>
                    setBedDraft((p) => ({
                      ...(p || currentHospital),
                      oxygenBeds: Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">General Beds</label>
                <input
                  type="number"
                  value={bedDraft?.generalBeds ?? currentHospital.generalBeds}
                  onChange={(e) =>
                    setBedDraft((p) => ({
                      ...(p || currentHospital),
                      generalBeds: Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-600 block mb-1">Address / Area</label>
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300">
                  <MapPin className="w-4 h-4 text-slate-400" />
                  <input
                    value={bedDraft?.area ?? currentHospital.area}
                    onChange={(e) =>
                      setBedDraft((p) => ({ ...(p || currentHospital), area: e.target.value }))
                    }
                    className="w-full outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Duty Coordinator</label>
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300">
                  <Activity className="w-4 h-4 text-slate-400" />
                  <input
                    value={bedDraft?.coordinatorName ?? currentHospital.coordinatorName}
                    onChange={(e) =>
                      setBedDraft((p) => ({
                        ...(p || currentHospital),
                        coordinatorName: e.target.value,
                      }))
                    }
                    className="w-full outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                const updated = await saveHospitalAccounts(
                  hospitals.map((h) =>
                    h.id === currentHospital.id ? { ...h, ...(bedDraft || {}) } : h
                  )
                )
                setHospitals(updated)
                showToast('Hospital bed availability saved to Supabase!', 'success')
              }}
              className="px-5 py-2.5 rounded-xl bg-[#0B4DD8] text-white text-xs font-bold cursor-pointer"
            >
              Save Hospital Profile
            </button>
          </div>
        )}
      </main>

      {/* Full-Screen High-Priority Incoming Bed Booking Popup with Loud Alarm */}
      {(() => {
        const activePopupReq = incomingForMe.find((r) => !dismissedPopupIds.includes(r.id))
        if (!activePopupReq) return null
        const secLeft = Math.max(
          0,
          Math.ceil((Number(activePopupReq.expiresAt || 0) - nowMs) / 1000)
        )
        const timeLabel = `${Math.floor(secLeft / 60)}:${String(secLeft % 60).padStart(2, '0')}`
        const pct = Math.min(100, (secLeft / HOSPITAL_ACCEPT_TIMEOUT_SEC) * 100)
        return (
          <div className="saiseva-modal-overlay fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="saiseva-modal-scroll bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border-2 border-rose-500 ring-4 ring-rose-500/25 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center animate-bounce shrink-0">
                    <PhoneCall className="w-6 h-6" />
                  </span>
                  <div>
                    <div className="text-[11px] font-extrabold text-rose-600 uppercase tracking-wider">
                      New Incoming {activePopupReq.kind || 'Bed Booking'}
                    </div>
                    <h2 className="font-display font-extrabold text-lg text-slate-900">
                      {maskPersonName(activePopupReq.patientName)} • {activePopupReq.bedType}
                    </h2>
                  </div>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-center shrink-0">
                  <div className="text-[10px] font-bold text-rose-600 uppercase">Timer (2 Min)</div>
                  <div className="text-lg font-extrabold text-rose-700 flex items-center gap-1 justify-center">
                    <Clock className="w-4 h-4" /> {timeLabel}
                  </div>
                </div>
              </div>

              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-rose-600 transition-all duration-1000"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-700">
                    Booking ID: <strong className="font-mono text-slate-900">{activePopupReq.id}</strong>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      activePopupReq.customerOtpVerified
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    Cust OTP: {activePopupReq.customerOtpVerified ? 'Verified ✓' : 'Pending'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      activePopupReq.hospitalOtpVerified || activePopupReq.commissionSettled
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    Hosp OTP: {activePopupReq.hospitalOtpVerified || activePopupReq.commissionSettled ? 'Verified ✓' : 'Pending'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-700">
                    Customer: <strong className="text-slate-900">{maskPersonName(activePopupReq.patientName)}</strong>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {activePopupReq.createdAt ? new Date(activePopupReq.createdAt).toLocaleString('en-IN') : ''}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-700">
                    Hospital / Bed: <strong className="text-slate-900">{activePopupReq.targetHospitalName} • {activePopupReq.bedType}</strong>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">
                    {activePopupReq.paymentScheme}
                  </span>
                </div>
                <div className="font-semibold text-slate-700">
                  Case / Disease: <strong className="text-slate-900">{activePopupReq.disease}</strong>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                  <span>
                    Virtual No:{' '}
                    <strong className="font-mono text-blue-700">{activePopupReq.virtualNumber}</strong>
                  </span>
                  <span>
                    Area: <strong>{String(activePopupReq.customerProfile?.location || 'India').split(',')[0]}</strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
                  <span className="font-semibold text-slate-700">
                    Doc:{' '}
                    <strong>
                      {activePopupReq.docMode === 'with_document'
                        ? activePopupReq.docFileName || 'Attached'
                        : 'No Document'}
                    </strong>
                  </span>
                  {activePopupReq.docMode === 'with_document' && activePopupReq.docFileDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setDocPreviewModal({
                          fileName: activePopupReq.docFileName || 'Patient Document',
                          dataUrl: activePopupReq.docFileDataUrl,
                          fileType: activePopupReq.docFileType,
                          patientName: maskPersonName(activePopupReq.patientName),
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" /> View Uploaded Doc
                    </button>
                  )}
                </div>
                <div className="text-[11px] font-semibold text-amber-700">
                  Accept karein (2 min ke andar) — bina accept ke call next hospital ko transfer ho jayegi
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleAcceptRequest(activePopupReq)}
                  className="py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  Accept Patient &amp; Stop Sound
                </button>
                <button
                  type="button"
                  onClick={() => handleManualForward(activePopupReq)}
                  className="py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <Forward className="w-5 h-5" />
                  Reject / Forward Next
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold pt-1">
                <button
                  type="button"
                  onClick={() => {
                    unlockHospitalAudio()
                    if (audioBlocked || !soundEnabled) {
                      setSoundEnabled(true)
                      startHospitalRingtone()
                      setAudioBlocked(false)
                    } else {
                      setSoundEnabled(false)
                      stopHospitalRingtone()
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl cursor-pointer ${
                    audioBlocked || !soundEnabled
                      ? 'bg-amber-400 text-slate-950 font-extrabold animate-pulse'
                      : 'bg-emerald-50 text-green-800 hover:bg-emerald-100'
                  }`}
                >
                  {soundEnabled && !audioBlocked ? (
                    <Volume2 className="w-4 h-4 text-green-700" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-red-700" />
                  )}
                  {audioBlocked
                    ? 'TAP FOR LOUD HOSPITAL ALARM'
                    : soundEnabled
                    ? 'Loud Alarm Ringing (Tap to Mute)'
                    : 'Alarm Muted (Tap to Ring)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDismissedPopupIds((prev) => [...prev, activePopupReq.id])
                    setActiveTab('incoming')
                  }}
                  className="text-blue-700 hover:underline cursor-pointer"
                >
                  Minimize to Queue →
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Always-Active Driver Offer Price Approval Popup (works on ANY Hospital tab!) */}
      {activeHospDriverOffer && (
        <div className="saiseva-modal-overlay fixed inset-0 z-[75] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="saiseva-modal-scroll bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-emerald-500 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                  <ShieldCheck className="w-3.5 h-3.5" /> Driver Price Offer
                </span>
                <h3 className="font-display text-xl font-extrabold text-slate-900 mt-1">
                  Approve Ambulance Fare
                </h3>
                <p className="text-xs text-slate-500">
                  Booking ID: <strong>{activeHospDriverOffer.order.id}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDismissedHospOfferIds((p) => [...p, activeHospDriverOffer.offer.offerId])
                }
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-1">
              <div className="text-xs font-bold text-slate-700">
                {activeHospDriverOffer.offer.driverName} • {activeHospDriverOffer.offer.vehicleModel}
              </div>
              <div className="text-[11px] font-mono font-bold text-slate-600">
                {activeHospDriverOffer.offer.vehicleNumber}
              </div>
              <div className="font-display text-4xl font-extrabold text-emerald-700 pt-1">
                ₹{Number(activeHospDriverOffer.offer.offeredFare || 0).toLocaleString('en-IN')}
              </div>
            </div>

            {!hospRejectMode ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={hospOfferBusy}
                  onClick={async () => {
                    if (hospOfferBusy) return
                    setHospOfferBusy(true)
                    try {
                      const res = await respondToRentalFareOffer(
                        activeHospDriverOffer.order.id,
                        'accept',
                        activeHospDriverOffer.offer
                      )
                      if (!res.ok) {
                        showToast(res.error || 'Could not accept offer', 'error')
                        return
                      }
                      playAlertTone('booking_confirmed')
                      const acceptedOrdId = activeHospDriverOffer.order.id
                      const acceptedOffer = activeHospDriverOffer.offer
                      setHospAmbOrders((prev) =>
                        prev.map((o) =>
                          o.id === acceptedOrdId
                            ? {
                                ...o,
                                status: 'Accepted',
                                stage: 'on_way',
                                fare: res.fare,
                                driver_id: acceptedOffer.driverId,
                                driver_name: acceptedOffer.driverName,
                                vehicle_number: acceptedOffer.vehicleNumber || o.vehicle_number,
                              }
                            : o
                        )
                      )
                      setDismissedHospOfferIds((p) => [...p, acceptedOffer.offerId])
                      setActiveTab('accepted')
                      // Auto-open live turn-by-turn Ambulance tracking modal immediately after Accept Offer
                      setHospNavModal({
                        order: {
                          ...activeHospDriverOffer.order,
                          status: 'Accepted',
                          stage: 'on_way',
                          fare: res.fare,
                          driver_id: acceptedOffer.driverId,
                          driver_name: acceptedOffer.driverName,
                          vehicle_number: acceptedOffer.vehicleNumber || activeHospDriverOffer.order.vehicle_number,
                        },
                        tel: {
                          ...(hospAmbTelemetry[acceptedOrdId] || {}),
                          driverName: acceptedOffer.driverName,
                          driverCoords:
                            hospAmbTelemetry[acceptedOrdId]?.driverCoords ||
                            acceptedOffer.driverCoords ||
                            null,
                        },
                      })
                      showToast(
                        `Deal Done (₹${res.fare})! Driver ${acceptedOffer.driverName} confirmed — Live Map opened.`,
                        'success'
                      )
                    } finally {
                      setHospOfferBusy(false)
                    }
                  }}
                  className="py-3 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm cursor-pointer disabled:opacity-60"
                >
                  {hospOfferBusy ? 'Confirming...' : 'Accept Offer'}
                </button>
                <button
                  type="button"
                  disabled={hospOfferBusy}
                  onClick={() => {
                    setHospRejectReason('')
                    setHospRejectError('')
                    setHospRejectMode(true)
                  }}
                  className="py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm cursor-pointer disabled:opacity-60"
                >
                  Reject Offer
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <textarea
                  rows={2}
                  value={hospRejectReason}
                  onChange={(e) => {
                    setHospRejectReason(e.target.value)
                    setHospRejectError('')
                  }}
                  placeholder="Enter reject reason..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:border-red-500 resize-none"
                />
                {hospRejectError && (
                  <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
                    {hospRejectError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setHospRejectMode(false)}
                    className="py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={hospOfferBusy}
                    onClick={async () => {
                      const clean = hospRejectReason.trim()
                      if (clean.length < 2) {
                        setHospRejectError('Please enter a reject reason.')
                        return
                      }
                      setHospOfferBusy(true)
                      try {
                        const res = await respondToRentalFareOffer(
                          activeHospDriverOffer.order.id,
                          'reject',
                          activeHospDriverOffer.offer,
                          clean
                        )
                        if (!res.ok) {
                          showToast(res.error || 'Could not reject offer', 'error')
                          return
                        }
                        setHospRejectMode(false)
                        setDismissedHospOfferIds((p) => [...p, activeHospDriverOffer.offer.offerId])
                        showToast('Offer rejected & Driver notified.', 'info')
                      } finally {
                        setHospOfferBusy(false)
                      }
                    }}
                    className="py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Submit Reject
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Customer Uploaded Document Viewer Modal */}
      {docPreviewModal && (
        <div className="fixed inset-0 z-[70] bg-slate-950/80 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-slate-500 uppercase">
                  Customer Uploaded Document • {docPreviewModal.patientName}
                </div>
                <h3 className="font-display font-bold text-base text-slate-900 truncate">
                  {docPreviewModal.fileName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDocPreviewModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-center max-h-[65vh] overflow-auto">
              {String(docPreviewModal.fileType || '').startsWith('image/') ||
              String(docPreviewModal.dataUrl || '').startsWith('data:image/') ? (
                <img
                  src={docPreviewModal.dataUrl}
                  alt={docPreviewModal.fileName}
                  className="max-h-[58vh] w-auto rounded-xl object-contain"
                />
              ) : (
                <iframe
                  title={docPreviewModal.fileName}
                  src={docPreviewModal.dataUrl}
                  className="w-full h-[55vh] rounded-xl border-0 bg-white"
                />
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <a
                href={docPreviewModal.dataUrl}
                download={docPreviewModal.fileName || 'patient-document'}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Download File
              </a>
              <button
                type="button"
                onClick={() => setDocPreviewModal(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Live Navigation Modal for Hospital Panel (No external Google Maps redirect) */}
      <InAppNavigationModal
        open={Boolean(hospNavModal)}
        onClose={() => setHospNavModal(null)}
        role="customer"
        isInTrip={hospNavModal?.order?.stage === 'in_trip'}
        lastUpdatedAt={hospNavModal?.tel?.driverGpsAt || null}
        title={
          hospNavModal?.order
            ? `${hospNavModal.order.id} • Live Pickup & Route Tracking`
            : 'Hospital Live Navigation'
        }
        origin={
          hospNavModal?.tel?.driverCoords?.lat && hospNavModal?.tel?.driverCoords?.lng
            ? `${hospNavModal.tel.driverCoords.lat},${hospNavModal.tel.driverCoords.lng}`
            : hospNavModal?.order?.pickup || ''
        }
        destination={
          hospNavModal?.order?.stage === 'in_trip'
            ? hospNavModal?.order?.drop_location || ''
            : hospNavModal?.order?.pickup || ''
        }
        originLabel={
          hospNavModal?.tel?.driverName || hospNavModal?.order?.driver_name
            ? `Driver: ${hospNavModal?.tel?.driverName || hospNavModal?.order?.driver_name}`
            : hospNavModal?.order?.pickup || 'Driver Live Location'
        }
        destinationLabel={
          hospNavModal?.order?.stage === 'in_trip'
            ? hospNavModal?.order?.drop_location || 'Destination'
            : hospNavModal?.order?.pickup || 'Pickup Location'
        }
        driverLiveCoords={hospNavModal?.tel?.driverCoords || null}
        distanceKm={hospNavModal?.order?.distance_km || null}
        etaMin={
          hospNavModal?.order?.distance_km
            ? Math.max(2, Math.round(Number(hospNavModal.order.distance_km) * 2.2))
            : null
        }
        progress={
          hospNavModal?.order?.stage === 'in_trip'
            ? 0.65
            : hospNavModal?.order?.stage === 'arrived'
            ? 0.04
            : 0.25
        }
      />

      {/* Hospital Accepted Booking Mandatory Cancel Reason Modal */}
      {cancelModal && (
        <div className="saiseva-modal-overlay fixed inset-0 z-[75] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="saiseva-modal-scroll bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-red-500 space-y-3.5">
            <div>
              <h3 className="font-display text-lg font-extrabold text-slate-900">
                Cancel {cancelModal.type === 'hamb' ? 'Ambulance Order' : 'Bed Booking'}
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                {cancelModal.item.id} • Cancel reason likhna zaroori hai —{' '}
                {cancelModal.type === 'hamb'
                  ? 'Driver turant unlock aur notify ho jayega.'
                  : 'Customer ko instantly notify kiya jayega.'}
              </p>
            </div>
            <textarea
              rows={3}
              value={cancelReasonText}
              onChange={(e) => {
                setCancelReasonText(e.target.value)
                setCancelReasonErr('')
              }}
              placeholder="e.g. Patient discharged / Bed unavailable / Booking error..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm outline-none focus:border-red-500 resize-none"
            />
            {cancelReasonErr && (
              <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-1.5">
                {cancelReasonErr}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={cancelBusy}
                onClick={() => setCancelModal(null)}
                className="py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancelBusy}
                onClick={handleConfirmHospitalCancel}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-60"
              >
                {cancelBusy ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incoming Cancellation Reason Alert Popup for Hospital App */}
      {hospCancelledPopup && (
        <div className="saiseva-modal-overlay fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="saiseva-modal-scroll bg-white rounded-3xl max-w-sm w-full p-5 text-center shadow-2xl border-2 border-red-500 space-y-4">
            <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 mx-auto flex items-center justify-center">
              <X className="w-8 h-8 stroke-[2.5]" />
            </div>
            <div className="space-y-1">
              <div className="inline-flex px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-extrabold uppercase">
                {hospCancelledPopup.kind} Cancelled
              </div>
              <h3 className="font-display text-xl font-extrabold text-red-700">
                Cancelled by {hospCancelledPopup.by}
              </h3>
              <p className="text-xs font-semibold text-slate-600">
                Booking ID: <strong>{hospCancelledPopup.id}</strong>
              </p>
            </div>
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-left text-xs">
              <span className="text-[10px] font-extrabold uppercase text-red-700 block">
                Cancellation Reason
              </span>
              <span className="font-bold text-slate-900 break-words mt-0.5 block">
                {hospCancelledPopup.reason}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setHospCancelledPopup(null)}
              className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-black text-white font-extrabold text-sm cursor-pointer"
            >
              OK, Got It
            </button>
          </div>
        </div>
      )}

      {/* Virtual Number Call Bridge Modal */}
      {virtualCallModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 text-white rounded-3xl max-w-xs w-full p-6 text-center space-y-5 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-blue-600/20 text-blue-400 mx-auto flex items-center justify-center animate-pulse">
              <PhoneCall className="w-8 h-8" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-lime-300 font-bold">
                Masked Virtual Call Bridge
              </div>
              <div className="font-display text-lg font-extrabold mt-1">
                {virtualCallModal.name}
              </div>
              <div className="font-mono text-base text-slate-300 mt-1">
                {virtualCallModal.number}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setVirtualCallModal(null)}
              className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" /> End Virtual Call
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed top-20 right-5 z-[60] max-w-xs">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2 ${
              toast.type === 'error'
                ? 'bg-rose-600 text-white'
                : toast.type === 'info'
                ? 'bg-slate-900 text-white'
                : 'bg-emerald-600 text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  )
}
