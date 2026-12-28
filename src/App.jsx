import React, { useEffect, useState } from 'react'
import {
  Ambulance,
  ArrowLeft,
  Bell,
  Check,
  FileCheck2,
  Headphones,
  History,
  Home,
  Landmark,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Phone,
  PhoneCall,
  PhoneOff,
  Power,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react'
import {
  BankDetailsScreen,
  IncentivesScreen,
  NotificationsScreen,
  ProfileScreen,
  SettingsScreen,
  SupportScreen,
  VehicleDocumentsScreen,
  WalletScreen,
} from './components/AccountAndFinanceScreens'
import { LoginScreen, RegistrationFlow, SplashScreen } from './components/AuthScreens'
import { BrandLogo, DriverAvatar } from './components/BrandAssets'
import { DutyStatusScreen, HomeScreen, TripsScreen } from './components/DashboardScreens'
import {
  ActiveNavigationScreen,
  InquiryDetailsScreen,
  TripCompletedScreen,
} from './components/TripWorkflowScreens'
import { INITIAL_STATE, SAMPLE_INQUIRIES, TRANSLATIONS } from './data/initialData'
import {
  startOrderRingtone,
  stopOrderRingtone,
  unlockOrderAudio,
} from './hospital/hospitalStore'
import {
  addClosedOrderId,
  awardDriverIncentiveIfEligible,
  cancelBookingWithReason,
  claimBookingAtomicallyForDriver,
  confirmStartTripSliderOnServer,
  fetchBookingTelemetry,
  fetchDriverActiveBookingFromDb,
  fetchLiveBookingById,
  fetchPendingCustomerOrders,
  getClosedOrderIdsSet,
  isBookingRowActiveForDriver,
  saveDriverBankDetails,
  settleBookingCommissionOnce,
  signOutPortalSession,
  submitDriverWithdrawalRequest,
  submitRentalFareOffer,
  supabase,
  syncDriverState,
  syncDriverTrip,
  updateBookingDispatchState,
  upsertBookingTelemetry,
  verifyBookingDropOtpOnServer,
  verifyBookingStartOtpOnServer,
} from './lib/supabaseClient'
import { DEFAULT_ADMIN_CONFIG, mergeAdminConfig } from './admin/adminConfig'
import {
  computeDriverIncomeStats,
  evaluateWalletEligibility,
  formatDeadlineRemaining,
  getISTDateKey,
} from './lib/masterRules'
import { playAlertTone } from './lib/bookingSettlement'
import {
  closeOrderNotification,
  registerOrderServiceWorker,
  requestOrderNotificationPermission,
  showPersistentOrderNotification,
} from './lib/pushNotifications'
import {
  isNativeDriverApk,
  startNativeDutyService,
  stopNativeDutyService,
  stopNativeOrderAlarm,
} from './lib/nativeAndroidBridge'

const STORAGE_KEY = 'ambulance_driver_ola_portal_v3'
const SOUND_PLAYED_KEY = 'sai_seva_sound_played_orders_v1'
const SENT_QUOTES_KEY = 'sai_seva_driver_sent_quotes_v1'

function loadSoundPlayedSet() {
  try {
    const raw = localStorage.getItem(SOUND_PLAYED_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? parsed.filter(Boolean) : [])
  } catch {
    return new Set()
  }
}

function saveSoundPlayedId(id) {
  if (!id) return
  try {
    const set = loadSoundPlayedSet()
    set.add(String(id))
    localStorage.setItem(SOUND_PLAYED_KEY, JSON.stringify(Array.from(set).slice(-300)))
  } catch {
    // ignore
  }
}

function loadSentQuotesMap() {
  try {
    const raw = localStorage.getItem(SENT_QUOTES_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveSentQuotesMap(mapObj) {
  try {
    localStorage.setItem(SENT_QUOTES_KEY, JSON.stringify(mapObj || {}))
  } catch {
    // ignore
  }
}

function sanitizeDriverBootState(rawState) {
  const s = { ...INITIAL_STATE, ...(rawState || {}) }
  const cleanInquiries = Array.isArray(s.availableInquiries)
    ? s.availableInquiries
        .filter((i) => i && i.isLiveCustomerOrder && !String(i.id || '').startsWith('INQ-904'))
        .map(({ otp: _otp, ...rest }) => rest)
    : []
  let cleanActive = s.activeTrip
  if (cleanActive) {
    // Drop legacy fake sample inquiries or completed/cancelled trips stuck in local cache
    if (
      String(cleanActive.id || '').startsWith('INQ-904') ||
      ['Completed', 'Cancelled'].includes(String(cleanActive.status || ''))
    ) {
      cleanActive = null
    } else {
      const { otp: _otp, ...restActive } = cleanActive
      cleanActive = restActive
    }
  }
  // Deduplicate tripHistory by id
  const histMap = new globalThis.Map()
  for (const item of Array.isArray(s.tripHistory) ? s.tripHistory : INITIAL_STATE.tripHistory) {
    if (item?.id && !histMap.has(item.id)) {
      const { otp: _otp, ...cleanItem } = item
      histMap.set(item.id, cleanItem)
    }
  }
  return {
    ...s,
    availableInquiries: cleanInquiries,
    activeTrip: cleanActive,
    tripHistory: Array.from(histMap.values()),
  }
}

export function App() {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        return sanitizeDriverBootState(JSON.parse(saved))
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_STATE
  })

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const [activeCall, setActiveCall] = useState(null) // { number, name }
  const [sosModalOpen, setSosModalOpen] = useState(false)
  const [liveCoords, setLiveCoords] = useState(null)
  const [orderSoundEnabled, setOrderSoundEnabled] = useState(true)
  const [driverAudioBlocked, setDriverAudioBlocked] = useState(false)
  const [dismissedPopupIds, setDismissedPopupIds] = useState([])
  const rejectedOrderIdsRef = React.useRef(new Set())
  const seenLiveOrderIdsRef = React.useRef(new Set())
  const notifiedOrderIdsRef = React.useRef(new Set())
  const soundPlayedOrderIdsRef = React.useRef(loadSoundPlayedSet())
  const notifiedOfferRejectsRef = React.useRef(new Set())
  const closedTripIdsRef = React.useRef(getClosedOrderIdsSet())
  const tripHistoryRef = React.useRef(state.tripHistory || [])
  const completingTripRef = React.useRef(false)
  const sentQuotesRef = React.useRef(loadSentQuotesMap())
  const [sentQuotesMap, setSentQuotesMap] = useState(() => loadSentQuotesMap())
  const [quoteSuccessModal, setQuoteSuccessModal] = useState(null) // { bookingId, fare }
  const [enterAmountInquiry, setEnterAmountInquiry] = useState(null) // Step 2 popup after Driver clicks Accept
  const [quoteSendingBusy, setQuoteSendingBusy] = useState(false)
  const [popupRentalFareDraft, setPopupRentalFareDraft] = useState('')
  const [incomingAmountDrafts, setIncomingAmountDrafts] = useState({})
  const [acceptedForQuoteIds, setAcceptedForQuoteIds] = useState([])
  const [cancelReasonPopup, setCancelReasonPopup] = useState(null) // { id, reason }
  const [driverAdminCfg, setDriverAdminCfg] = useState(DEFAULT_ADMIN_CONFIG)
  const [ringingOrderId, setRingingOrderId] = useState(null)
  const [popupRemainingSec, setPopupRemainingSec] = useState(120)
  const popupDeadlinesRef = React.useRef({})
  const [expiredPopupIds, setExpiredPopupIds] = useState([])
  const [notifPerm, setNotifPerm] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  )
  const [isOnlineNet, setIsOnlineNet] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )

  const showToast = React.useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2800 ? null : prev))
    }, 3000)
  }, [])

  const isOnlineRef = React.useRef(state.isOnline)
  useEffect(() => {
    isOnlineRef.current = state.isOnline
  }, [state.isOnline])

  // Keep tripHistoryRef + closedTripIdsRef always fresh (prevents stale closure bringing back completed trips!)
  useEffect(() => {
    tripHistoryRef.current = state.tripHistory || []
    for (const h of state.tripHistory || []) {
      if (h?.id && ['Completed', 'Cancelled'].includes(String(h.status || ''))) {
        closedTripIdsRef.current.add(String(h.id))
      }
    }
  }, [state.tripHistory])

  // Register Service Worker for background / lock-screen / Web Push notifications
  useEffect(() => {
    registerOrderServiceWorker()
    const onOffline = () => setIsOnlineNet(false)
    const onOnline = () => {
      setIsOnlineNet(true)
      showToast('Back online! Checking pending orders...', 'info')
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [showToast])

  // Handle Notification click (?openBooking=<id>) & Service Worker Accept/Reject actions
  useEffect(() => {
    if (state.screen !== 'app') return
    const params = new URLSearchParams(window.location.search)
    const openBookingId = params.get('openBooking')
    const notifAction = params.get('notifAction')
    if (openBookingId) {
      if (notifAction === 'reject') {
        rejectedOrderIdsRef.current.add(openBookingId)
        closedTripIdsRef.current.add(openBookingId)
        addClosedOrderId(openBookingId)
        stopOrderRingtone()
        closeOrderNotification(openBookingId)
        setState((prev) => ({
          ...prev,
          availableInquiries: prev.availableInquiries.filter((i) => i.id !== openBookingId),
        }))
        showToast(`Booking ${openBookingId} declined.`, 'info')
      } else {
        setDismissedPopupIds((prev) => prev.filter((id) => id !== openBookingId))
        setState((prev) => ({ ...prev, activeTab: 'home' }))
      }
      params.delete('openBooking')
      params.delete('notifAction')
      const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`
      window.history.replaceState(window.history.state, '', cleanUrl)
    }

    const onSwMessage = (event) => {
      const msg = event?.data || {}
      if (msg.type === 'NOTIFICATION_ACTION' && msg.bookingId) {
        if (msg.action === 'reject') {
          rejectedOrderIdsRef.current.add(msg.bookingId)
          closedTripIdsRef.current.add(msg.bookingId)
          addClosedOrderId(msg.bookingId)
          stopOrderRingtone()
          closeOrderNotification(msg.bookingId)
          setState((prev) => ({
            ...prev,
            availableInquiries: prev.availableInquiries.filter((i) => i.id !== msg.bookingId),
          }))
        } else {
          setDismissedPopupIds((prev) => prev.filter((id) => id !== msg.bookingId))
          setState((prev) => ({ ...prev, activeTab: 'home' }))
        }
      }
    }
    navigator.serviceWorker?.addEventListener?.('message', onSwMessage)
    return () => {
      navigator.serviceWorker?.removeEventListener?.('message', onSwMessage)
    }
  }, [state.screen, showToast])

  // Enforce verified Supabase Auth Driver session on mount (no unauthenticated auto-entry)
  useEffect(() => {
    let active = true
    const verifyDriverSession = async () => {
      if (state.screen !== 'app') return
      try {
        const { data: sessionData } = await supabase.auth.getSession()
        const uid = sessionData?.session?.user?.id
        if (!uid) {
          if (active) setState((p) => ({ ...p, screen: 'splash' }))
          return
        }
        const { data: prof, error: profErr } = await supabase
          .from('driver_profiles')
          .select('driver_id, role, phone_verified, is_active')
          .eq('auth_user_id', uid)
          .maybeSingle()
        if (profErr) return
        if (!prof || prof.role !== 'driver' || !prof.phone_verified || !prof.is_active) {
          await signOutPortalSession()
          if (active) setState((p) => ({ ...p, screen: 'splash' }))
        }
      } catch {
        // Keep current state only if network unavailable during reload
      }
    }
    verifyDriverSession()
    return () => {
      active = false
    }
  }, [state.screen])

  const [gpsStatus, setGpsStatus] = useState('searching')
  const [lastGpsAt, setLastGpsAt] = useState(null)

  // Battery-friendly continuous GPS watchPosition during active trip + localStorage persistence
  useEffect(() => {
    try {
      const saved = localStorage.getItem('sai_seva_driver_last_gps_v1')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (parsed?.lat && parsed?.lng) {
          setLiveCoords({ lat: Number(parsed.lat), lng: Number(parsed.lng) })
          setLastGpsAt(Number(parsed.ts || Date.now()))
        }
      }
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (state.screen !== 'app') return
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('unavailable')
      return
    }
    const saveFix = (pos) => {
      const fix = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      }
      const ts = Date.now()
      setLiveCoords(fix)
      setGpsStatus('live')
      setLastGpsAt(ts)
      try {
        localStorage.setItem('sai_seva_driver_last_gps_v1', JSON.stringify({ ...fix, ts }))
      } catch {
        // ignore
      }
    }
    navigator.geolocation.getCurrentPosition(
      saveFix,
      () => setGpsStatus('unavailable'),
      { enableHighAccuracy: false, maximumAge: 10000, timeout: 8000 }
    )
    if (!state.activeTrip?.id) return
    const watchId = navigator.geolocation.watchPosition(
      saveFix,
      () => setGpsStatus('unavailable'),
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 10000 }
    )
    return () => {
      try {
        navigator.geolocation.clearWatch(watchId)
      } catch {
        // ignore
      }
    }
  }, [state.screen, state.activeTrip?.id])

  const lastDriverCfgTsRef = React.useRef(0)
  const lastDriverSyncSigRef = React.useRef('')
  const driverSyncTimerRef = React.useRef(null)

  useEffect(() => {
    if (state.screen !== 'app') return
    const driverId = state.driver?.driverId || 'DRV2026'
    const pullDriverAdminUpdates = async () => {
      try {
        const nowTs = Date.now()
        const shouldFetchCfg = nowTs - lastDriverCfgTsRef.current > 60000
        const [{ data }, cfgRes] = await Promise.all([
          supabase
            .from('drivers')
            .select('status, is_online, duty_mode, vehicle_name, vehicle_number, vehicle_brand, vehicle_model, enabled_services, subscription_active, subscription_valid_till, documents, bank_details')
            .eq('id', driverId)
            .maybeSingle(),
          shouldFetchCfg
            ? supabase
                .from('admin_settings')
                .select('value')
                .eq('key', 'admin_panel_config')
                .maybeSingle()
            : Promise.resolve(null),
        ])
        if (shouldFetchCfg && cfgRes?.data?.value) {
          lastDriverCfgTsRef.current = nowTs
          const parsedCfg =
            typeof cfgRes.data.value === 'string'
              ? JSON.parse(cfgRes.data.value)
              : cfgRes.data.value
          if (parsedCfg && typeof parsedCfg === 'object') delete parsedCfg.__runtimeHospitals
          setDriverAdminCfg(mergeAdminConfig(parsedCfg))
        }
        if (!data) return
        const meta = data.documents?._adminMeta || {}
        const blocked = String(data.status || '').toLowerCase() === 'blocked' || meta.blocked === true
        setState((prev) => {
          const nextOnline = blocked ? false : prev.isOnline
          const nextDuty = blocked ? 'BLOCKED' : prev.dutyMode === 'BLOCKED' ? 'OFF DUTY' : prev.dutyMode
          const nextStatus = data.status || prev.driver.status
          const nextVName = data.vehicle_name || prev.vehicle.name
          const nextVNum = data.vehicle_number || prev.vehicle.number
          const nextVBrand = data.vehicle_brand || prev.vehicle.brand
          const nextVModel = data.vehicle_model || prev.vehicle.model
          const nextSubActive = data.subscription_active ?? prev.subscription.active
          const nextSubValid = data.subscription_valid_till || prev.subscription.validTill
          const nextEnabled = data.enabled_services || prev.enabledServices
          const nextBank =
            data.bank_details && Object.keys(data.bank_details).length > 0
              ? { ...prev.bankDetails, ...data.bank_details }
              : prev.bankDetails

          const unchanged =
            nextOnline === prev.isOnline &&
            nextDuty === prev.dutyMode &&
            nextStatus === prev.driver.status &&
            (meta.blockReason || '') === (prev.driver.blockReason || '') &&
            (meta.walletDeadlineIso || '') === (prev.driver.walletDeadlineIso || '') &&
            (meta.minRequiredBalance ?? null) === (prev.driver.minRequiredBalance ?? null) &&
            (meta.warningNote || '') === (prev.driver.warningNote || '') &&
            nextVName === prev.vehicle.name &&
            nextVNum === prev.vehicle.number &&
            nextVBrand === prev.vehicle.brand &&
            nextVModel === prev.vehicle.model &&
            nextSubActive === prev.subscription.active &&
            nextSubValid === prev.subscription.validTill &&
            JSON.stringify(nextEnabled) === JSON.stringify(prev.enabledServices) &&
            JSON.stringify(nextBank) === JSON.stringify(prev.bankDetails)
          if (unchanged) return prev

          return {
            ...prev,
            isOnline: nextOnline,
            dutyMode: nextDuty,
            driver: {
              ...prev.driver,
              status: nextStatus,
              blockReason: meta.blockReason || '',
              walletDeadlineIso: meta.walletDeadlineIso || '',
              minRequiredBalance: meta.minRequiredBalance ?? null,
              warningNote: meta.warningNote || '',
            },
            bankDetails: nextBank,
            vehicle: {
              ...prev.vehicle,
              name: nextVName,
              number: nextVNum,
              brand: nextVBrand,
              model: nextVModel,
            },
            enabledServices: nextEnabled,
            subscription: {
              ...prev.subscription,
              active: nextSubActive,
              validTill: nextSubValid,
            },
          }
        })
      } catch {
        // ignore offline
      }
    }
    pullDriverAdminUpdates()
    const poll = window.setInterval(pullDriverAdminUpdates, 20000)
    const channel = supabase
      .channel(`driver-admin-sync-${driverId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'drivers', filter: `id=eq.${driverId}` },
        () => pullDriverAdminUpdates()
      )
      .subscribe()
    return () => {
      window.clearInterval(poll)
      supabase.removeChannel(channel)
    }
  }, [state.screen, state.driver?.driverId])

  // Real-time Customer -> Driver Order Receiver + Incoming Ringtone Sound
  useEffect(() => {
    if (state.screen !== 'app') {
      stopOrderRingtone()
      return
    }
    const pullCustomerOrders = async () => {
      // GUARD: Never poll/restore a trip while completing or cancelling it!
      if (completingTripRef.current) return
      const driverId = state.driver?.driverId || 'DRV2026'

      const excludedIds = new Set([
        ...closedTripIdsRef.current,
        ...rejectedOrderIdsRef.current,
        ...(tripHistoryRef.current || []).map((h) => String(h.id)),
      ])

      // 1. Reconcile Driver's Active Booking against Database (handles Customer Cancellations, Completions & Lock restoration)
      const currentActiveId = state.activeTrip?.id
      if (currentActiveId) {
        if (excludedIds.has(String(currentActiveId))) {
          stopOrderRingtone()
          closeOrderNotification(currentActiveId)
          setState((prev) =>
            prev.activeTrip?.id === currentActiveId
              ? { ...prev, activeTrip: null, sirenActive: false, availableInquiries: [] }
              : prev
          )
          return
        }
        const liveRow = await fetchLiveBookingById(currentActiveId)
        if (liveRow) {
          const st = String(liveRow.status || '').trim()
          const stg = String(liveRow.stage || '').trim()
          const assignedToOther =
            liveRow.driver_id &&
            liveRow.driver_id !== 'PENDING' &&
            liveRow.driver_id !== driverId
          if (st === 'Cancelled' || stg === 'cancelled' || assignedToOther) {
            stopOrderRingtone()
            closeOrderNotification(currentActiveId)
            closedTripIdsRef.current.add(String(currentActiveId))
            addClosedOrderId(currentActiveId)
            setState((prev) => {
              if (!prev.activeTrip || prev.activeTrip.id !== currentActiveId) return prev
              const cancelledRecord = {
                id: prev.activeTrip.id,
                bookingType: prev.activeTrip.bookingType || 'Local',
                dateLabel: 'Today, Cancelled',
                timestamp: Date.now(),
                pickup: prev.activeTrip.pickup,
                drop: prev.activeTrip.drop,
                routeShort: `${String(prev.activeTrip.pickup || '').split(',')[0]} → ${String(prev.activeTrip.drop || '').split(',')[0]}`,
                serviceType: prev.activeTrip.serviceType,
                patientName: prev.activeTrip.patientName,
                distanceKm: prev.activeTrip.distanceKm || 0,
                durationMin: 0,
                fare: prev.activeTrip.fare || 0,
                status: 'Cancelled',
              }
              return {
                ...prev,
                activeTrip: null,
                sirenActive: false,
                activeTab: prev.activeTab === 'navigation' ? 'home' : prev.activeTab,
                tripHistory: assignedToOther
                  ? prev.tripHistory
                  : [cancelledRecord, ...prev.tripHistory.filter((h) => h.id !== cancelledRecord.id)],
              }
            })
            if (!assignedToOther) {
              fetchBookingTelemetry(currentActiveId).then((tel) => {
                const reasonText = String(tel?.cancelReason || '').trim()
                setCancelReasonPopup({
                  id: currentActiveId,
                  patientName: liveRow.customer_name || 'Customer',
                  reason: reasonText || 'No cancellation reason provided.',
                })
                playAlertTone('order_cancelled')
                showToast(
                  `Booking ${currentActiveId} cancelled by Customer${reasonText ? `: ${reasonText}` : ''}`,
                  'info'
                )
              })
            }
            return
          }
          if (st === 'Completed' || stg === 'completed') {
            stopOrderRingtone()
            closeOrderNotification(currentActiveId)
            closedTripIdsRef.current.add(String(currentActiveId))
            addClosedOrderId(currentActiveId)
            setState((prev) =>
              prev.activeTrip?.id === currentActiveId
                ? { ...prev, activeTrip: null, sirenActive: false, availableInquiries: [] }
                : prev
            )
            return
          }
        }
        // DRIVER LOCK ACTIVE: While locked on an active booking, do NOT receive or ring for other customer bookings!
        stopOrderRingtone()
        setState((prev) =>
          prev.availableInquiries.length > 0 ? { ...prev, availableInquiries: [] } : prev
        )
        return
      }

      // Check if dbActive just became active via Customer accepting our Price Quote (Deal Done)!
      const dbActive = await fetchDriverActiveBookingFromDb(driverId, excludedIds)
      if (dbActive?.trip && !excludedIds.has(String(dbActive.row?.id)) && isBookingRowActiveForDriver(dbActive.row)) {
        stopOrderRingtone()
        const justAccepted =
          dbActive.telemetry?.rentalOfferStatus === 'accepted' &&
          !notifiedOfferRejectsRef.current.has(`acc-${dbActive.row.id}`)
        if (justAccepted) {
          notifiedOfferRejectsRef.current.add(`acc-${dbActive.row.id}`)
          playAlertTone('offer_accepted')
          showToast(
            `Booking Successful (₹${dbActive.trip.fare})! Going to Pickup — Live Map opened.`,
            'success'
          )
          const nextQuotes = {
            ...sentQuotesRef.current,
            [dbActive.row.id]: {
              ...(sentQuotesRef.current[dbActive.row.id] || {}),
              offeredFare: dbActive.trip.fare,
              status: 'accepted',
              updatedAt: Date.now(),
            },
          }
          sentQuotesRef.current = nextQuotes
          setSentQuotesMap(nextQuotes)
          saveSentQuotesMap(nextQuotes)
        }
        setState((prev) => ({
          ...prev,
          activeTrip: prev.activeTrip || {
            ...dbActive.trip,
            status: 'Accepted',
            autoOpenMapTs: justAccepted ? Date.now() : prev.activeTrip?.autoOpenMapTs || Date.now(),
          },
          availableInquiries: [],
          activeTab: !prev.activeTrip || justAccepted ? 'navigation' : prev.activeTab,
        }))
        return
      }

      // STRICT DUTY OFF LOCK: When Driver is OFF DUTY, NEVER fetch new bookings, NEVER ring, NEVER show waiting orders!
      if (!isOnlineRef.current) {
        stopOrderRingtone()
        stopNativeOrderAlarm()
        setRingingOrderId(null)
        setState((prev) =>
          prev.availableInquiries.length > 0 ? { ...prev, availableInquiries: [] } : prev
        )
        return
      }

      // 2. Driver is UNLOCKED & ON DUTY: Fetch only Pending / Unassigned bookings (Customer AMB-* & Hospital HAMB-*)
      const pending = await fetchPendingCustomerOrders({
        driverId,
        fallbackEnabledServices: state.enabledServices,
        fallbackVehicleName: state.vehicle?.name || '',
        excludeIds: excludedIds,
      })
      const cleanPending = pending.filter(
        (o) => o?.id && !excludedIds.has(String(o.id)) && !rejectedOrderIdsRef.current.has(String(o.id))
      )
      // Check if any Price Quote / Rental Offer sent by this driver was rejected by Customer
      for (const ord of cleanPending) {
        fetchBookingTelemetry(ord.id).then((tel) => {
          if (
            tel?.rentalOfferStatus === 'rejected' &&
            tel?.rentalFareOffer?.driverId === driverId &&
            !notifiedOfferRejectsRef.current.has(tel.rentalFareOffer.offerId)
          ) {
            notifiedOfferRejectsRef.current.add(tel.rentalFareOffer.offerId)
            const rejReason = String(
              tel.rentalFareOffer.rejectReason || tel.offerRejectReason || ''
            ).trim()
            const nextQuotes = {
              ...sentQuotesRef.current,
              [ord.id]: {
                ...(sentQuotesRef.current[ord.id] || {}),
                offeredFare: tel.rentalFareOffer.offeredFare,
                rejectReason: rejReason,
                status: 'rejected',
                updatedAt: Date.now(),
              },
            }
            sentQuotesRef.current = nextQuotes
            setSentQuotesMap(nextQuotes)
            saveSentQuotesMap(nextQuotes)
            playAlertTone('offer_rejected')
            showToast(
              `Customer rejected ₹${tel.rentalFareOffer.offeredFare} quote for ${ord.id}${rejReason ? ` — Reason: ${rejReason}` : ''}`,
              'info'
            )
            showPersistentOrderNotification({
              id: `${ord.id}-rej-${Date.now()}`,
              title: 'Price Quote Rejected',
              body: `Offer ₹${tel.rentalFareOffer.offeredFare} rejected${rejReason ? `: ${rejReason}` : ''}`,
            })
          }
        })
      }
      const brandNewOrders = cleanPending.filter(
        (o) =>
          !seenLiveOrderIdsRef.current.has(o.id) &&
          !notifiedOrderIdsRef.current.has(o.id) &&
          !sentQuotesRef.current[o.id]
      )
      // Play sound ONLY for genuinely NEW orders that have NEVER played sound before!
      const newUnsoundedOrder = brandNewOrders.find(
        (o) => !soundPlayedOrderIdsRef.current.has(String(o.id))
      )
      const freshOrder = brandNewOrders[0] || null

      setState((prev) => {
        if (!prev.isOnline || prev.activeTrip || completingTripRef.current) {
          return prev.availableInquiries.length ? { ...prev, availableInquiries: [] } : prev
        }
        let hasBrandNew = false
        for (const o of brandNewOrders) {
          hasBrandNew = true
          seenLiveOrderIdsRef.current.add(o.id)
          notifiedOrderIdsRef.current.add(o.id)
        }
        if (newUnsoundedOrder && prev.isOnline && orderSoundEnabled) {
          soundPlayedOrderIdsRef.current.add(String(newUnsoundedOrder.id))
          saveSoundPlayedId(newUnsoundedOrder.id)
          setRingingOrderId(String(newUnsoundedOrder.id))
          const ok = startOrderRingtone()
          setDriverAudioBlocked(!ok)
          showPersistentOrderNotification({
            id: newUnsoundedOrder.id,
            title: `New ${newUnsoundedOrder.bookingType === 'Rental' ? 'Rental' : 'Ambulance'} Booking!`,
            serviceType: newUnsoundedOrder.serviceType,
            pickup: newUnsoundedOrder.pickup,
            drop: newUnsoundedOrder.drop,
            fare: newUnsoundedOrder.fare,
            body: `${newUnsoundedOrder.serviceType} • Pickup: ${newUnsoundedOrder.pickup} → ${newUnsoundedOrder.drop} • ₹${newUnsoundedOrder.fare}`,
          })
        }
        return {
          ...prev,
          availableInquiries: cleanPending,
          notifications: hasBrandNew
            ? [
                {
                  id: `NTF-LIVE-${freshOrder?.id || Date.now()}`,
                  title: 'New Customer Booking Request!',
                  subtitle: `${freshOrder?.serviceType || 'Ambulance'}: ${freshOrder?.pickup} → ${freshOrder?.drop}`,
                  time: 'Just now',
                  read: false,
                  targetTab: 'home',
                },
                ...prev.notifications.filter(
                  (n) => n.id !== `NTF-LIVE-${freshOrder?.id || ''}`
                ),
              ]
            : prev.notifications,
        }
      })
      if (freshOrder && freshOrder.pickup) {
        showToast(`New Booking: ${freshOrder.pickup} → ${freshOrder.drop}`, 'success')
      }
    }

    pullCustomerOrders()
    const poll = window.setInterval(pullCustomerOrders, 3500)
    const channel = supabase
      .channel('driver-live-customer-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_bookings' }, () => {
        pullCustomerOrders()
      })
      .subscribe()

    let bc = null
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('sai_seva_orders_channel')
        bc.onmessage = () => pullCustomerOrders()
      }
    } catch {
      // ignore
    }
    const onStorage = (e) => {
      if (e.key === 'sai_seva_live_customer_orders_v1') pullCustomerOrders()
    }
    const onNetOnline = () => pullCustomerOrders()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') pullCustomerOrders()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('online', onNetOnline)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.clearInterval(poll)
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('online', onNetOnline)
      document.removeEventListener('visibilitychange', onVisibility)
      supabase.removeChannel(channel)
      if (bc) bc.close()
    }
  }, [state.screen, state.isOnline, state.activeTrip?.id, state.driver?.driverId, orderSoundEnabled, showToast])

  // STRICT SINGLE-RING CONTROLLER:
  // Ring ONLY when `ringingOrderId` is actively set for a genuinely NEW, unquoted, undismissed order.
  // NEVER repeat on old orders, NEVER restart on random screen taps!
  const activeRingingOrder =
    state.screen === 'app' &&
    !state.activeTrip &&
    state.isOnline &&
    orderSoundEnabled &&
    ringingOrderId &&
    !dismissedPopupIds.includes(ringingOrderId) &&
    sentQuotesMap[ringingOrderId]?.status !== 'pending_customer_approval' &&
    state.availableInquiries.some((i) => i.id === ringingOrderId)
      ? ringingOrderId
      : null

  useEffect(() => {
    if (!activeRingingOrder) {
      stopOrderRingtone()
      return
    }
    const ok = startOrderRingtone()
    setDriverAudioBlocked(!ok)
    // Auto-stop siren after 25s timeout and clear ringingOrderId so it NEVER restarts for this order
    const timeoutId = window.setTimeout(() => {
      stopOrderRingtone()
      setRingingOrderId((cur) => (cur === activeRingingOrder ? null : cur))
    }, 25000)
    return () => {
      window.clearTimeout(timeoutId)
      stopOrderRingtone()
    }
  }, [activeRingingOrder])

  // STRICT 1-AT-A-TIME LOCK: Also pause incoming popups while Driver has an active Price Quote waiting approval
  const hasPendingQuoteOrder =
    state.availableInquiries.some(
      (i) => sentQuotesMap[i.id]?.status === 'pending_customer_approval'
    )

  // 2-Minute (120s) countdown for incoming Driver Booking Popup (always unconditional hook!)
  const earlyActivePopupId =
    state.screen === 'app' &&
    state.isOnline &&
    !state.activeTrip &&
    !hasPendingQuoteOrder &&
    !enterAmountInquiry &&
    !quoteSuccessModal
      ? state.availableInquiries.find(
          (i) =>
            i.isLiveCustomerOrder &&
            !dismissedPopupIds.includes(i.id) &&
            !expiredPopupIds.includes(i.id) &&
            sentQuotesMap[i.id]?.status !== 'pending_customer_approval'
        )?.id || null
      : null

  useEffect(() => {
    if (!earlyActivePopupId) return
    if (!popupDeadlinesRef.current[earlyActivePopupId]) {
      popupDeadlinesRef.current[earlyActivePopupId] = Date.now() + 120 * 1000
    }
    const tick = () => {
      const rem = Math.max(
        0,
        Math.ceil((popupDeadlinesRef.current[earlyActivePopupId] - Date.now()) / 1000)
      )
      setPopupRemainingSec(rem)
      if (rem <= 0) {
        stopOrderRingtone()
        setRingingOrderId((cur) => (cur === earlyActivePopupId ? null : cur))
        setExpiredPopupIds((prev) =>
          prev.includes(earlyActivePopupId) ? prev : [...prev, earlyActivePopupId]
        )
      }
    }
    const timer = window.setInterval(tick, 1000)
    const initTimer = window.setTimeout(tick, 0)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(initTimer)
    }
  }, [earlyActivePopupId])

  useEffect(() => {
    const unlock = () => {
      const ok = unlockOrderAudio()
      if (ok) {
        setDriverAudioBlocked(false)
      }
    }
    window.addEventListener('pointerdown', unlock, { passive: true })
    window.addEventListener('touchstart', unlock, { passive: true })
    window.addEventListener('keydown', unlock, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('touchstart', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage errors
    }
    if (state.screen !== 'app') return
    const syncSig = JSON.stringify({
      id: state.driver?.driverId || '',
      n: state.driver?.name || '',
      m: state.driver?.mobile || '',
      e: state.driver?.email || '',
      on: !!state.isOnline,
      dm: state.dutyMode || '',
      gt: state.goToAddress || '',
      odo: Number(state.vehicle?.odometerKm || 0),
      te: Number(state.todayEarnings || 0),
      wb: Number(state.walletBalance || 0),
      ti: Number(state.totalIncentives || 0),
      wt: Number(state.weeklyTripsCount || 0),
      oa: !!state.outstationAutomator,
      bd: state.bankDetails || {},
    })
    if (syncSig === lastDriverSyncSigRef.current) return
    const isInitial = lastDriverSyncSigRef.current === ''
    lastDriverSyncSigRef.current = syncSig
    if (isInitial) return // avoid redundant DB write right on mount before user makes a change
    if (driverSyncTimerRef.current) window.clearTimeout(driverSyncTimerRef.current)
    driverSyncTimerRef.current = window.setTimeout(() => {
      syncDriverState(state)
    }, 2500)
    return () => {
      if (driverSyncTimerRef.current) window.clearTimeout(driverSyncTimerRef.current)
    }
  }, [state])

  const t = TRANSLATIONS[state.language] || TRANSLATIONS.en
  const unreadCount = state.notifications.filter((n) => !n.read).length
  const tabHistoryRef = React.useRef([])

  const navigateTab = (tab) => {
    setState((prev) => {
      if (prev.activeTab && prev.activeTab !== tab) {
        tabHistoryRef.current = [...tabHistoryRef.current.slice(-10), prev.activeTab]
      }
      return { ...prev, activeTab: tab }
    })
    setDrawerOpen(false)
    window.history.pushState({ saisevaDriver: true, tab }, '')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const goBackInApp = React.useCallback(() => {
    if (drawerOpen) {
      setDrawerOpen(false)
      return
    }
    if (sosModalOpen) {
      setSosModalOpen(false)
      return
    }
    if (activeCall) {
      setActiveCall(null)
      return
    }
    if (enterAmountInquiry) {
      setEnterAmountInquiry(null)
      return
    }
    if (quoteSuccessModal) {
      setQuoteSuccessModal(null)
      return
    }
    if (cancelReasonPopup) {
      setCancelReasonPopup(null)
      return
    }
    setState((prev) => {
      if (prev.screen === 'login' || prev.screen === 'register') {
        return { ...prev, screen: 'splash' }
      }
      if (prev.screen === 'app' && prev.activeTab !== 'home') {
        const prevTab = tabHistoryRef.current.pop()
        const fallback = prev.activeTab === 'inquiry_details' ? 'trips' : 'home'
        return { ...prev, activeTab: prevTab && prevTab !== prev.activeTab ? prevTab : fallback }
      }
      return prev
    })
  }, [drawerOpen, sosModalOpen, activeCall, enterAmountInquiry, quoteSuccessModal, cancelReasonPopup])

  // Sync native Android APK Foreground Duty Service + hardware Back bridge
  useEffect(() => {
    if (!isNativeDriverApk()) return
    if (state.screen === 'app' && state.isOnline && state.driver?.driverId) {
      startNativeDutyService(state.driver.driverId)
    } else {
      stopNativeDutyService()
    }
  }, [state.screen, state.isOnline, state.driver?.driverId])

  useEffect(() => {
    window.__saiSevaHandleNativeBack = () => {
      if (drawerOpen || sosModalOpen || activeCall || enterAmountInquiry || quoteSuccessModal || cancelReasonPopup) {
        goBackInApp()
        return true
      }
      if (state.screen === 'login' || state.screen === 'register') {
        goBackInApp()
        return true
      }
      if (state.screen === 'app' && state.activeTab !== 'home') {
        goBackInApp()
        return true
      }
      return false
    }
    return () => {
      delete window.__saiSevaHandleNativeBack
    }
  }, [drawerOpen, sosModalOpen, activeCall, enterAmountInquiry, quoteSuccessModal, cancelReasonPopup, state.screen, state.activeTab, goBackInApp])

  // Keep mobile/browser Back button inside the Driver Portal (closes modals -> previous tab -> home)
  useEffect(() => {
    if (!window.history.state?.saisevaDriver) {
      window.history.replaceState({ saisevaDriver: true, tab: state.activeTab }, '')
      window.history.pushState({ saisevaDriver: true, tab: state.activeTab }, '')
    }
    const onPopState = () => {
      goBackInApp()
      window.history.pushState({ saisevaDriver: true, tab: state.activeTab }, '')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [goBackInApp, state.activeTab])

  const toggleOnline = () => {
    if (String(state.driver?.status || '').toLowerCase() === 'blocked') {
      showToast('Account Blocked — Please complete recharge or contact Admin!', 'error')
      return
    }
    setState((prev) => {
      const nextOnline = !prev.isOnline
      if (!nextOnline) {
        stopOrderRingtone()
        stopNativeOrderAlarm()
        setRingingOrderId(null)
        setDismissedPopupIds((dPrev) => {
          const ids = (prev.availableInquiries || []).map((o) => o?.id).filter(Boolean)
          return Array.from(new Set([...dPrev, ...ids]))
        })
      }
      showToast(
        nextOnline ? 'You are now On Duty & Online' : 'You are now Off Duty',
        nextOnline ? 'success' : 'info'
      )
      return {
        ...prev,
        isOnline: nextOnline,
        dutyMode: nextOnline ? 'ON DUTY' : 'OFF DUTY',
        // Never revive stale cached inquiries when toggling Duty OFF/ON
        availableInquiries: nextOnline ? prev.availableInquiries.filter((o) => !closedTripIdsRef.current.has(String(o.id))) : [],
      }
    })
  }

  const handleSetDutyMode = (mode) => {
    if (mode !== 'OFF DUTY' && String(state.driver?.status || '').toLowerCase() === 'blocked') {
      showToast('Account Blocked — Recharge required to go On Duty!', 'error')
      return
    }
    setState((prev) => ({
      ...prev,
      dutyMode: mode,
      isOnline: mode !== 'OFF DUTY',
    }))
    showToast(`Duty mode changed to ${mode}`, 'success')
  }

  const handleSimulateInquiry = (kind = 'Local') => {
    if (state.activeTrip) {
      showToast('Account locked on active booking — complete current trip first!', 'error')
      return
    }
    const pool = SAMPLE_INQUIRIES.filter((item) => item.bookingType === kind)
    const source = pool.length > 0 ? pool : SAMPLE_INQUIRIES
    const template = source[Math.floor(Math.random() * source.length)]
    const { otp: _hiddenOtp, ...safeTemplate } = template
    const newInq = {
      ...safeTemplate,
      id: `INQ-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: 'Just now',
    }
    setState((prev) => ({
      ...prev,
      isOnline: true,
      dutyMode: prev.dutyMode === 'OFF DUTY' ? 'ON DUTY' : prev.dutyMode,
      availableInquiries: [newInq, ...prev.availableInquiries],
      notifications: [
        {
          id: `NTF-${Date.now()}`,
          title: `New ${newInq.bookingType} Booking Request`,
          subtitle: `${newInq.serviceType}: ${newInq.pickup} → ${newInq.drop}`,
          time: 'Just now',
          read: false,
          targetTab: 'trips',
        },
        ...prev.notifications,
      ],
    }))
    showToast(`New ${newInq.bookingType} booking request received!`, 'success')
  }

  const handleAcceptInquiry = async (inquiry) => {
    stopOrderRingtone()
    setRingingOrderId(null)
    soundPlayedOrderIdsRef.current.add(String(inquiry.id))
    saveSoundPlayedId(inquiry.id)
    closeOrderNotification(inquiry.id)
    setDismissedPopupIds((prev) => (prev.includes(inquiry.id) ? prev : [...prev, inquiry.id]))
    if (state.activeTrip) {
      showToast('Driver Locked: Complete or close your current active booking first!', 'error')
      return
    }

    const driverId = state.driver?.driverId || 'DRV2026'
    const completedCount =
      (state.tripHistory || []).filter((h) => h.status === 'Completed').length + 125

    const claim = await claimBookingAtomicallyForDriver(inquiry.id, {
      driverId,
      driverName: state.driver?.name || 'Rakesh Kumar',
      driverMobile: state.driver?.mobile || '9876543210',
      driverPhoto: state.driver?.photoUrl || '',
      driverRating: state.driver?.rating || 4.9,
      driverTripsCount: completedCount,
      vehicleModel: state.vehicle?.model || state.vehicle?.name || inquiry.serviceType,
      vehicleNumber: state.vehicle?.number || 'UP32 AB 1234',
      driverCoords: liveCoords,
    })

    if (!claim.ok) {
      const msg =
        claim.reason === 'DRIVER_LOCKED_ON_ACTIVE_BOOKING'
          ? `You already have an active booking (${claim.activeBookingId})!`
          : claim.reason === 'CATEGORY_LOCKED_BY_ADMIN'
          ? 'Locked Category: Admin has not assigned this vehicle category to your account.'
          : claim.reason === 'DRIVER_BLOCKED'
          ? 'Account Blocked by Admin — recharge or contact support.'
          : claim.reason === 'BOOKING_CLOSED'
          ? `This booking was already ${claim.status}.`
          : 'This booking was just claimed by another available driver!'
      setState((prev) => ({
        ...prev,
        availableInquiries: prev.availableInquiries.filter((i) => i.id !== inquiry.id),
      }))
      showToast(msg, 'error')
      return
    }

    const { otp: _stripOtp, ...cleanInquiry } = claim.trip || inquiry
    setState((prev) => ({
      ...prev,
      activeTrip: {
        ...cleanInquiry,
        arrivedAtPickup: false,
        otpVerified: false,
        tripStarted: false,
        status: 'Accepted',
        startOdometer: prev.vehicle.odometerKm || 42142,
      },
      // Clear pending list while locked on this active booking
      availableInquiries: [],
      activeTab: 'navigation',
      sirenActive: true,
    }))
    showToast('Booking Accepted & Locked! Customer notified with your profile & live GPS.', 'success')
  }

  const handleSendRentalOffer = async (inquiry, offeredFare) => {
    stopOrderRingtone()
    setRingingOrderId(null)
    soundPlayedOrderIdsRef.current.add(String(inquiry.id))
    saveSoundPlayedId(inquiry.id)
    closeOrderNotification(inquiry.id)

    const fareNum = Math.round(Number(offeredFare || 0))
    if (!fareNum || fareNum < 100) {
      showToast('Please enter a valid Price Quote (minimum ₹100).', 'error')
      return
    }
    if (quoteSendingBusy) return
    setQuoteSendingBusy(true)
    try {
      const driverId = state.driver?.driverId || 'DRV2026'
      const completedCount =
        (state.tripHistory || []).filter((h) => h.status === 'Completed').length + 125
      const res = await submitRentalFareOffer(
        inquiry.id,
        {
          driverId,
          driverName: state.driver?.name || 'Driver Partner',
          driverMobile: state.driver?.mobile || '9876543210',
          driverPhoto: state.driver?.photoUrl || '',
          driverRating: state.driver?.rating || 4.9,
          driverTripsCount: completedCount,
          vehicleModel: state.vehicle?.model || state.vehicle?.name || inquiry.serviceType,
          vehicleNumber: state.vehicle?.number || 'UP32 AB 1234',
          driverCoords: liveCoords,
        },
        fareNum
      )
      if (!res.ok) {
        showToast(res.error || 'Could not send price quote.', 'error')
        return
      }
      const nextQuotes = {
        ...sentQuotesRef.current,
        [inquiry.id]: {
          offeredFare: fareNum,
          status: 'pending_customer_approval',
          sentAt: Date.now(),
        },
      }
      sentQuotesRef.current = nextQuotes
      setSentQuotesMap(nextQuotes)
      saveSentQuotesMap(nextQuotes)
      setDismissedPopupIds((prev) => (prev.includes(inquiry.id) ? prev : [...prev, inquiry.id]))
      setEnterAmountInquiry(null)
      setPopupRentalFareDraft('')
      setQuoteSuccessModal({ bookingId: inquiry.id, fare: fareNum })
      showToast(`Sent Successfully! ₹${fareNum} quote sent — Approval Pending.`, 'success')
    } finally {
      setQuoteSendingBusy(false)
    }
  }

  const handleLogout = async () => {
    await signOutPortalSession()
    stopOrderRingtone()
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
    setState({ ...INITIAL_STATE, screen: 'splash' })
    showToast('Logged out securely', 'info')
  }

  const handleMarkArrived = async () => {
    if (!state.activeTrip?.id) return
    await updateBookingDispatchState(state.activeTrip.id, {
      status: 'Arrived',
      stage: 'arrived',
    })
    await upsertBookingTelemetry(state.activeTrip.id, {
      arrivedAtPickup: true,
      bookingTimelineStatus: 'Driver Reached Pickup Location',
    })
    setState((prev) => ({
      ...prev,
      activeTrip: prev.activeTrip
        ? { ...prev.activeTrip, arrivedAtPickup: true, status: 'Arrived', stage: 'arrived' }
        : null,
    }))
    showToast('Customer notified: Driver Reached Pickup Location!', 'success')
  }

  const handleDriverCancelTrip = async (trip, reason = '') => {
    if (!trip?.id) return
    const cleanReason = String(reason || '').trim()
    completingTripRef.current = true
    stopOrderRingtone()
    closeOrderNotification(trip.id)
    closedTripIdsRef.current.add(String(trip.id))
    seenLiveOrderIdsRef.current.add(String(trip.id))
    notifiedOrderIdsRef.current.add(String(trip.id))
    addClosedOrderId(trip.id)
    try {
      await cancelBookingWithReason(trip.id, cleanReason, 'driver')
      const cancelledRecord = {
        id: trip.id,
        bookingType: trip.bookingType || 'Local',
        dateLabel: 'Today, Cancelled',
        timestamp: Date.now(),
        istDate: getISTDateKey(Date.now()),
        pickup: trip.pickup,
        drop: trip.drop,
        routeShort: `${String(trip.pickup || '').split(',')[0]} → ${String(trip.drop || '').split(',')[0]}`,
        serviceType: trip.serviceType,
        patientName: trip.patientName,
        distanceKm: trip.distanceKm || 0,
        durationMin: 0,
        fare: trip.fare || 0,
        cancelReason: cleanReason,
        cancelledBy: 'driver',
        status: 'Cancelled',
      }
      setState((prev) => ({
        ...prev,
        activeTrip: null,
        availableInquiries: prev.availableInquiries.filter((i) => i.id !== trip.id),
        sirenActive: false,
        activeTab: 'home',
        tripHistory: [cancelledRecord, ...prev.tripHistory.filter((h) => h.id !== cancelledRecord.id)],
      }))
      showToast(`Booking ${trip.id} cancelled & reason sent to Customer.`, 'info')
    } finally {
      window.setTimeout(() => {
        completingTripRef.current = false
      }, 1500)
    }
  }

  const handleVerifyOtp = async (enteredOtp) => {
    if (!state.activeTrip?.id) return { ok: false, error: 'No active booking.' }
    const res = await verifyBookingStartOtpOnServer(state.activeTrip.id, enteredOtp)
    if (!res.ok) {
      showToast(res.error || 'Invalid Pickup OTP!', 'error')
      return res
    }
    playAlertTone('pickup_otp_verified')
    setState((prev) => ({
      ...prev,
      activeTrip: prev.activeTrip
        ? {
            ...prev.activeTrip,
            arrivedAtPickup: true,
            otpVerified: true,
            stage: 'otp_verified',
            autoOpenMapTs: Date.now(),
          }
        : null,
    }))
    showToast('Pickup OTP Verified! Live location started — Slide to Start Trip.', 'success')
    return { ok: true }
  }

  const handleVerifyDropOtp = async (enteredDropOtp) => {
    if (!state.activeTrip?.id) return { ok: false, error: 'No active booking.' }
    const res = await verifyBookingDropOtpOnServer(state.activeTrip.id, enteredDropOtp)
    if (!res.ok) {
      showToast(res.error || 'Invalid Drop OTP!', 'error')
      return res
    }
    playAlertTone('drop_otp_verified')
    setState((prev) => ({
      ...prev,
      activeTrip: prev.activeTrip
        ? { ...prev.activeTrip, dropOtpVerified: true }
        : null,
    }))
    showToast('Drop OTP Verified! Tap Complete Trip to finish & credit earnings.', 'success')
    return { ok: true }
  }

  const handleSlideStartTrip = async () => {
    if (!state.activeTrip?.id) return
    const res = await confirmStartTripSliderOnServer(state.activeTrip.id)
    if (!res.ok) {
      showToast(res.error || 'Verify OTP first', 'error')
      return
    }
    setState((prev) => ({
      ...prev,
      activeTrip: prev.activeTrip
        ? {
            ...prev.activeTrip,
            otpVerified: true,
            tripStarted: true,
            status: 'Ongoing',
            stage: 'in_trip',
            autoOpenMapTs: Date.now(),
          }
        : null,
    }))
    showToast('Trip Started (Ongoing)! Live Navigation to Destination started.', 'success')
  }

  const handleRejectInquiry = (inquiryId) => {
    stopOrderRingtone()
    setRingingOrderId(null)
    soundPlayedOrderIdsRef.current.add(String(inquiryId))
    saveSoundPlayedId(inquiryId)
    closeOrderNotification(inquiryId)
    rejectedOrderIdsRef.current.add(String(inquiryId))
    closedTripIdsRef.current.add(String(inquiryId))
    addClosedOrderId(inquiryId)
    setDismissedPopupIds((prev) => (prev.includes(inquiryId) ? prev : [...prev, inquiryId]))
    setState((prev) => ({
      ...prev,
      availableInquiries: prev.availableInquiries.filter((i) => i.id !== inquiryId),
      activeTab: prev.activeTab === 'inquiry_details' ? 'trips' : prev.activeTab,
    }))
    showToast('Inquiry declined', 'info')
  }

  const handleEndTrip = async (trip, endOdometer) => {
    const startOdo = trip.startOdometer || state.vehicle.odometerKm || 42142
    const finalEndOdo = endOdometer || Math.round(startOdo + Number(trip.distanceKm || 2))
    const drivenKm = Math.max(1, finalEndOdo - startOdo)
    const completedId = trip.id || `TRP-2026-${Math.floor(200 + Math.random() * 700)}`

    // IMMEDIATELY lock completion guard + permanently record ID as closed so old booking NEVER reappears!
    completingTripRef.current = true
    stopOrderRingtone()
    closeOrderNotification(completedId)
    closedTripIdsRef.current.add(String(completedId))
    seenLiveOrderIdsRef.current.add(String(completedId))
    notifiedOrderIdsRef.current.add(String(completedId))
    rejectedOrderIdsRef.current.add(String(completedId))
    addClosedOrderId(completedId)
    setDismissedPopupIds((prev) => prev.filter((id) => id !== completedId))

    const completed = {
      id: completedId,
      bookingType: trip.bookingType || 'Local',
      dateLabel: 'Today, Completed',
      timestamp: Date.now(),
      istDate: getISTDateKey(Date.now()),
      pickup: trip.pickup,
      drop: trip.drop,
      routeShort: `${String(trip.pickup || '').split(',')[0]} → ${String(trip.drop || '').split(',')[0]}`,
      serviceType: trip.serviceType,
      patientName: trip.patientName,
      distanceKm: Number(trip.distanceKm || drivenKm),
      startOdometer: startOdo,
      endOdometer: finalEndOdo,
      customerRatingGiven: null,
      durationMin: trip.etaMin,
      fare: trip.fare,
      status: 'Completed',
    }

    // Idempotent single-deduction commission settlement (NO double deduction!)
    const settleRes = await settleBookingCommissionOnce(trip, {
      driverId: state.driver?.driverId || 'DRV2026',
    })
    const bd = settleRes?.breakdown || {
      bookingId: completedId,
      totalAmount: trip.fare,
      driverCommissionAmt: 0,
      hospitalCommissionAmt: 0,
      commissionDeducted: 0,
      driverEarning: trip.fare,
      hospitalEarning: 0,
      finalPayableAmount: trip.fare,
      date: new Date().toLocaleString('en-IN'),
    }

    const txn = {
      id: `TXN-DRV-${completed.id}`,
      date: new Date().toLocaleDateString('en-IN'),
      title: `${completed.bookingType} Trip (${completed.id}) • Earned ₹${bd.driverEarning}`,
      type: 'credit',
      amount: bd.driverEarning,
      breakdown: bd,
    }

    setState((prev) => {
      const nextHist = [completed, ...prev.tripHistory.filter((h) => h.id !== completed.id)]
      const istStats = computeDriverIncomeStats(nextHist)
      return {
        ...prev,
        activeTrip: null,
        availableInquiries: prev.availableInquiries.filter((i) => i.id !== completedId),
        sirenActive: false,
        vehicle: {
          ...prev.vehicle,
          odometerKm: finalEndOdo,
        },
        lastCompletedTrip: completed,
        todayEarnings: istStats.todayIncome,
        walletBalance: prev.walletBalance + (settleRes.alreadySettled ? 0 : bd.driverEarning),
        weeklyTripsCount: prev.weeklyTripsCount + 1,
        tripHistory: nextHist,
        transactions: [txn, ...prev.transactions.filter((tItem) => tItem.id !== txn.id)],
        notifications: [
          {
            id: `NTF-DONE-${completed.id}`,
            title: 'Trip Completed & Commission Settled',
            subtitle: `Earned ₹${bd.driverEarning} (Total ₹${bd.totalAmount}, Comm -₹${bd.commissionDeducted})`,
            time: 'Just now',
            read: false,
            targetTab: 'wallet',
          },
          ...prev.notifications.filter((n) => n.id !== `NTF-LIVE-${completed.id}`),
        ],
        activeTab: 'trip_completed',
      }
    })

    try {
      const driverId = state.driver?.driverId || 'DRV2026'
      await Promise.all([
        syncDriverTrip(driverId, completed),
        trip.id
          ? updateBookingDispatchState(trip.id, {
              status: 'Completed',
              stage: 'completed',
              fare: trip.fare,
            })
          : Promise.resolve(),
        trip.id
          ? upsertBookingTelemetry(trip.id, {
              completedAt: Date.now(),
              bookingTimelineStatus: 'Trip Completed',
            })
          : Promise.resolve(),
      ])
      // Automatic Incentive Campaign Check & Wallet Credit (Point 5 & 6)
      const nextTrips = [completed, ...(tripHistoryRef.current || []).filter((h) => h.id !== completed.id)]
      const incRes = await awardDriverIncentiveIfEligible(
        driverId,
        state.driver?.name || driverId,
        nextTrips
      )
      if (incRes?.totalBonus > 0) {
        setState((prev) => ({
          ...prev,
          walletBalance: prev.walletBalance + incRes.totalBonus,
          totalIncentives: prev.totalIncentives + incRes.totalBonus,
          transactions: [
            ...incRes.awarded.map((a) => ({
              id: `TXN-${a.id}`,
              date: new Date().toLocaleDateString('en-IN'),
              title: `Incentive Bonus: ${a.campaignTitle}`,
              type: 'credit',
              amount: a.bonusAmount,
            })),
            ...prev.transactions,
          ],
        }))
        setDriverAdminCfg((prev) => ({
          ...prev,
          driverIncentiveClaims: [
            ...incRes.awarded,
            ...(prev.driverIncentiveClaims || []),
          ],
        }))
        showToast(`🎉 Milestone Bonus! ₹${incRes.totalBonus} Incentive credited to wallet!`, 'success')
      }
    } finally {
      window.setTimeout(() => {
        completingTripRef.current = false
      }, 2000)
    }

    showToast(
      `Trip completed! Earned ₹${bd.driverEarning} (Commission deducted once: ₹${bd.commissionDeducted}).`,
      'success'
    )
  }

  const handleRateCustomer = (tripId, stars, tags, note) => {
    setState((prev) => {
      const existing = prev.tripHistory.find((trp) => trp.id === tripId)
      if (existing?.customerRatingGiven) {
        return prev // Prevent duplicate rating for same trip (Phase 9)
      }
      if (existing) {
        syncDriverTrip(prev.driver?.driverId || 'DRV2026', {
          ...existing,
          customerRatingGiven: stars,
        })
      }
      upsertBookingTelemetry(tripId, {
        driverToCustomerRating: Number(stars),
        driverToCustomerTags: tags || [],
        driverToCustomerFeedback: String(note || '').trim(),
        driverRatedAt: Date.now(),
      })
      return {
        ...prev,
        lastCompletedTrip:
          prev.lastCompletedTrip?.id === tripId
            ? {
                ...prev.lastCompletedTrip,
                customerRatingGiven: stars,
                customerRatingTags: tags,
                customerRatingNote: note,
              }
            : prev.lastCompletedTrip,
        tripHistory: prev.tripHistory.map((trp) =>
          trp.id === tripId
            ? {
                ...trp,
                customerRatingGiven: stars,
                customerRatingTags: tags,
                customerRatingNote: note,
              }
            : trp
        ),
      }
    })
    showToast(`Customer rated ${stars} ★ — Thank you!`, 'success')
  }

  if (state.screen === 'splash') {
    return (
      <>
        <SplashScreen
          onGetStarted={() => {
            unlockOrderAudio()
            setState((p) => ({ ...p, screen: 'register' }))
          }}
          onLogin={() => {
            unlockOrderAudio()
            setState((p) => ({ ...p, screen: 'login' }))
          }}
        />
        <ToastBanner toast={toast} />
      </>
    )
  }

  if (state.screen === 'login') {
    return (
      <>
        <LoginScreen
          onBack={() => setState((p) => ({ ...p, screen: 'splash' }))}
          onRegister={() => setState((p) => ({ ...p, screen: 'register' }))}
          onSuccess={(payload) => {
            unlockOrderAudio()
            setState((p) => ({
              ...p,
              screen: 'app',
              activeTab: 'home',
              isOnline: true,
              dutyMode: 'ON DUTY',
              driver: { ...p.driver, ...(payload?.driver || {}) },
              vehicle: payload?.vehicle ? { ...p.vehicle, ...payload.vehicle } : p.vehicle,
              documents: payload?.docs || p.documents,
            }))
          }}
          showToast={showToast}
        />
        <ToastBanner toast={toast} />
      </>
    )
  }

  if (state.screen === 'register') {
    return (
      <>
        <RegistrationFlow
          initialDriver={state.driver}
          initialVehicle={state.vehicle}
          initialDocs={state.documents}
          onBackToLogin={() => setState((p) => ({ ...p, screen: 'login' }))}
          onComplete={({ driver, vehicle, docs }) => {
            unlockOrderAudio()
            setState((p) => ({
              ...p,
              screen: 'app',
              activeTab: 'home',
              isOnline: true,
              dutyMode: 'ON DUTY',
              driver: { ...p.driver, ...driver },
              vehicle: { ...p.vehicle, ...vehicle },
              documents: docs,
            }))
          }}
          showToast={showToast}
        />
        <ToastBanner toast={toast} />
      </>
    )
  }

  const sidebarLinks = [
    { id: 'home', label: t.home, icon: Home },
    { id: 'duty', label: 'Duty & Services', icon: SlidersHorizontal },
    { id: 'trips', label: 'Trips & Outstation', icon: History },
    { id: 'navigation', label: 'Live Map / Active Trip', icon: MapIcon },
    { id: 'incentives', label: t.incentives, icon: Trophy },
    { id: 'wallet', label: t.wallet, icon: Wallet },
    { id: 'documents', label: 'Vehicle & Documents', icon: FileCheck2 },
    { id: 'bank', label: 'Bank Details', icon: Landmark },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'support', label: 'Help & Support', icon: Headphones },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'profile', label: t.profile, icon: User },
  ]

  const bottomNav = [
    { id: 'home', label: t.home, icon: Home },
    { id: 'trips', label: t.trips, icon: Ambulance },
    { id: 'incentives', label: t.incentives, icon: Trophy },
    { id: 'wallet', label: t.wallet, icon: Wallet },
    { id: 'profile', label: t.profile, icon: User },
  ]

  const pageTitles = {
    home: 'Driver Dashboard',
    duty: 'Duty Status & Categories',
    trips: 'Trips & Outstation Bookings',
    inquiry_details: 'Inquiry Details',
    navigation: 'Live Navigation & OTP',
    trip_completed: 'Trip Completed & Rating',
    incentives: 'Incentives & Earnings',
    wallet: 'My Wallet',
    profile: 'Driver Profile',
    documents: 'Vehicle, Odometer & Documents',
    notifications: 'Notifications',
    bank: 'Bank Details',
    support: 'Help & Support',
    settings: 'Settings',
  }

  const walletEligibility = evaluateWalletEligibility({
    balance: state.walletBalance,
    minRequiredBalance:
      state.driver?.minRequiredBalance ??
      driverAdminCfg?.systemSettings?.wallet?.minDriverBalanceToAccept ??
      0,
    deadlineIso: state.driver?.walletDeadlineIso || '',
    isManuallyBlocked: String(state.driver?.status || '').toLowerCase() === 'blocked',
  })

  const activeIncomingPopup =
    state.screen === 'app' &&
    state.isOnline &&
    !state.activeTrip &&
    !hasPendingQuoteOrder &&
    walletEligibility.eligible &&
    !enterAmountInquiry &&
    !quoteSuccessModal
      ? state.availableInquiries.find(
          (i) =>
            i.isLiveCustomerOrder &&
            !dismissedPopupIds.includes(i.id) &&
            !expiredPopupIds.includes(i.id) &&
            sentQuotesMap[i.id]?.status !== 'pending_customer_approval'
        )
      : null

  const popupMm = String(Math.floor(popupRemainingSec / 60)).padStart(2, '0')
  const popupSs = String(popupRemainingSec % 60).padStart(2, '0')
  const popupPct = Math.max(0, Math.min(100, Math.round((popupRemainingSec / 120) * 100)))

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-clip bg-[#F3F5F7] text-slate-900 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <BrandLogo size="sm" />
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
              state.isOnline
                ? 'bg-green-100 text-green-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {state.isOnline ? 'ON DUTY' : 'OFF DUTY'}
          </span>
        </div>

        <div
          onClick={() => navigateTab('profile')}
          className="m-4 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3 cursor-pointer hover:border-green-400 transition"
        >
          <DriverAvatar name={state.driver.name} photoUrl={state.driver.photoUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-slate-900 truncate">{state.driver.name}</div>
            <div className="text-[11px] text-slate-500 truncate">
              {state.vehicle.number} • ★ {state.driver.rating}
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 pb-4 space-y-1 overflow-y-auto">
          {sidebarLinks.map((item) => {
            const Icon = item.icon
            const active = state.activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#16A34A] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </span>
                {item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      active ? 'bg-white text-green-700' : 'bg-red-600 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          <button
            type="button"
            onClick={() => setSosModalOpen(true)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-2 text-xs font-extrabold cursor-pointer shadow-xs"
          >
            <ShieldAlert className="w-4 h-4" />
            SOS EMERGENCY CALL
          </button>
          <a
            href="./customer/"
            className="block text-center py-1.5 text-xs font-bold text-green-700 hover:text-green-800"
          >
            Open Customer Website →
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 w-full max-w-full overflow-x-clip lg:pl-72 flex flex-col min-h-[100dvh]">
        {/* Sticky Top Header — Authentic Ola Partner Blue Bar on Home, Crisp White on Sub-Screens */}
        {state.activeTab === 'home' ? (
          <header className="sticky top-0 z-20 bg-gradient-to-r from-[#0B5ED7] via-[#1D74E8] to-[#0284C7] text-white px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 shadow-md">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-extrabold text-lime-200 tracking-wide">
                Sai Seva Partner
              </span>
            </div>

            {/* Center Authentic Ola Partner Pill Duty Switch (duty_switch_layout style) */}
            <button
              type="button"
              onClick={toggleOnline}
              aria-label="Toggle Online Duty"
              className={`relative h-10 min-w-[146px] sm:min-w-[168px] rounded-full px-1.5 flex items-center justify-between border shadow-lg transition-all cursor-pointer ${
                state.isOnline
                  ? 'bg-slate-950/95 border-emerald-400/80'
                  : 'bg-slate-900/90 border-white/40'
              }`}
            >
              <span
                className={`flex-1 text-center text-xs sm:text-sm font-extrabold tracking-wide transition-all ${
                  state.isOnline ? 'text-lime-300 pr-2' : 'text-slate-200 pl-7'
                }`}
              >
                {state.isOnline ? 'Online' : 'Offline'}
              </span>
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center shadow-md transition-all shrink-0 ${
                  state.isOnline
                    ? 'bg-[#16A34A] text-white order-last'
                    : 'bg-slate-500 text-white order-first'
                }`}
              >
                <Ambulance className="w-4 h-4" />
              </span>
            </button>

            {/* Right Wallet Balance Pill + Notifications Bell */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => navigateTab('wallet')}
                className="relative w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                title="Open Wallet"
                aria-label="Wallet"
              >
                <Wallet className="w-5 h-5" />
                <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[9px] font-extrabold leading-none shadow-sm tabular-nums whitespace-nowrap">
                  ₹{Math.round(Number(state.walletBalance || 0)).toLocaleString('en-IN')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigateTab('notifications')}
                className="relative w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 border border-blue-800" />
                )}
              </button>
            </div>
          </header>
        ) : (
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={goBackInApp}
              className="lg:hidden w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-900 cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="lg:hidden min-w-0">
              <div className="font-display font-extrabold text-sm text-slate-900 truncate">
                {pageTitles[state.activeTab] || 'Driver'}
              </div>
            </div>

            <div className="hidden lg:flex items-center gap-2.5">
              <button
                type="button"
                onClick={goBackInApp}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <h1 className="font-display font-bold text-lg text-slate-900">
                {pageTitles[state.activeTab] || 'Dashboard'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Global SOS Emergency Call Button */}
            <button
              type="button"
              onClick={() => setSosModalOpen(true)}
              className="px-2 sm:px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] sm:text-xs font-extrabold flex items-center gap-1 shadow-sm cursor-pointer"
              title="Emergency SOS Call"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>SOS</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !orderSoundEnabled
                setOrderSoundEnabled(next)
                if (next) unlockOrderAudio()
                else stopOrderRingtone()
              }}
              className={`px-2 sm:px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                orderSoundEnabled
                  ? 'bg-emerald-50 border-emerald-200 text-green-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
              title="Toggle New Order Ringtone"
            >
              {orderSoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{orderSoundEnabled ? 'Sound' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setState((p) => ({
                  ...p,
                  language: p.language === 'en' ? 'hi' : 'en',
                }))
              }
              className="px-2 sm:px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] sm:text-xs font-bold text-slate-700 cursor-pointer"
            >
              <span className="sm:hidden">{state.language === 'en' ? 'HI' : 'EN'}</span>
              <span className="hidden sm:inline">
                {state.language === 'en' ? 'EN / हिं' : 'हिं / EN'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleOnline}
              className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full sm:rounded-xl text-[11px] sm:text-xs font-extrabold text-white cursor-pointer shrink-0 ${
                state.isOnline ? 'bg-green-600 hover:bg-green-700' : 'bg-slate-700 hover:bg-slate-800'
              }`}
              title="Toggle On/Off Duty"
            >
              <Power className="w-3.5 h-3.5" />
              <span className="sm:hidden">{state.isOnline ? 'ON' : 'OFF'}</span>
              <span className="hidden sm:inline">{state.isOnline ? 'On Duty' : 'Off Duty'}</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab('notifications')}
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-800 cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 w-2.5 h-2.5 rounded-full bg-red-600 border-2 border-white" />
              )}
            </button>
          </div>
        </header>
        )}

        <main
          className={
            state.activeTab === 'home'
              ? 'relative flex-1 w-full p-0 pb-[3.85rem] lg:pb-0'
              : 'saiseva-main-pad flex-1 w-full max-w-2xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 lg:pb-10'
          }
        >
          <div className={state.activeTab === 'home' ? 'fixed top-16 inset-x-3 z-30 pointer-events-none lg:left-72 [&>*]:pointer-events-auto' : ''}>
          {!isOnlineNet && (
            <div className="mb-3 p-3 rounded-2xl bg-rose-600 text-white text-xs font-extrabold text-center shadow-sm">
              Internet Disconnected — Waiting to reconnect &amp; auto-sync pending orders...
            </div>
          )}
          {notifPerm === 'default' && (
            <div className="mb-3 p-3 rounded-2xl bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-blue-900">
                Enable Background Order Alerts so notifications &amp; ring alerts reach your lock screen!
              </span>
              <button
                type="button"
                onClick={async () => {
                  const res = await requestOrderNotificationPermission(state.driver?.driverId || 'DRV2026')
                  setNotifPerm(res.permission)
                  unlockOrderAudio()
                  showToast(
                    res.ok
                      ? 'Background Order Notifications enabled!'
                      : 'Please allow notifications in browser settings.',
                    res.ok ? 'success' : 'error'
                  )
                }}
                className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-extrabold cursor-pointer"
              >
                Enable Alerts
              </button>
            </div>
          )}
          {driverAudioBlocked && activeRingingOrder && orderSoundEnabled && (
            <div className="mb-4 p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-400 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-amber-900">
                New Customer Order Waiting! Tap to activate order alarm sound on phone.
              </div>
              <button
                type="button"
                onClick={() => {
                  unlockOrderAudio()
                  startOrderRingtone()
                  setDriverAudioBlocked(false)
                }}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Enable Ringtone
              </button>
            </div>
          )}
          {!walletEligibility.eligible && (
            <div className="mb-4 p-4 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 space-y-1">
              <div className="text-sm font-extrabold flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-600" />
                {walletEligibility.blockedByDeadline
                  ? 'New Bookings Stopped — Wallet Deadline Expired'
                  : 'Account Blocked — Recharge Pending'}
              </div>
              <div className="text-xs font-semibold">
                {walletEligibility.reason || state.driver?.blockReason}
              </div>
            </div>
          )}
          {walletEligibility.eligible && walletEligibility.warning && (
            <div className="mb-4 p-3 rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
              <span>
                ⚠ {walletEligibility.reason}{' '}
                {walletEligibility.remainingMs !== null
                  ? `(${formatDeadlineRemaining(walletEligibility.remainingMs)})`
                  : ''}
              </span>
              <button
                type="button"
                onClick={() => navigateTab('wallet')}
                className="px-3 py-1 rounded-xl bg-amber-500 text-slate-950 font-extrabold cursor-pointer"
              >
                Recharge Wallet
              </button>
            </div>
          )}
          </div>
          {state.activeTab === 'home' && (
            <HomeScreen
              state={state}
              t={t}
              liveCoords={liveCoords}
              sentQuotesMap={sentQuotesMap}
              quoteSendingBusy={quoteSendingBusy}
              orderSoundEnabled={orderSoundEnabled}
              onToggleSound={() => {
                const next = !orderSoundEnabled
                setOrderSoundEnabled(next)
                if (next) unlockOrderAudio()
                else stopOrderRingtone()
              }}
              onToggleLanguage={() =>
                setState((p) => ({
                  ...p,
                  language: p.language === 'en' ? 'hi' : 'en',
                }))
              }
              onOpenSos={() => setSosModalOpen(true)}
              onUpdateCoords={setLiveCoords}
              onToggleOnline={toggleOnline}
              onSetDutyMode={handleSetDutyMode}
              onNavigate={navigateTab}
              onAcceptInquiry={handleAcceptInquiry}
              onSendRentalOffer={handleSendRentalOffer}
              onRejectInquiry={handleRejectInquiry}
              onCancelTrip={handleDriverCancelTrip}
              onOpenInquiryDetails={(inq) =>
                setState((p) => ({
                  ...p,
                  selectedInquiry: inq,
                  activeTab: 'inquiry_details',
                }))
              }
              onSimulateInquiry={handleSimulateInquiry}
              onSetGoToAddress={(addr) => {
                setState((p) => ({ ...p, goToAddress: addr, dutyMode: 'GO TO', isOnline: true }))
                showToast(`Go-To route set: ${addr}`, 'success')
              }}
            />
          )}

          {state.activeTab === 'duty' && (
            <DutyStatusScreen
              state={state}
              onToggleOnline={toggleOnline}
              onToggleAutomator={() =>
                setState((p) => {
                  const next = !p.outstationAutomator
                  showToast(
                    next
                      ? 'Outstation Automator enabled (Auto-Match ON)'
                      : 'Outstation Automator turned OFF',
                    next ? 'success' : 'info'
                  )
                  return { ...p, outstationAutomator: next }
                })
              }
            />
          )}

          {state.activeTab === 'trips' && (
            <TripsScreen
              state={state}
              sentQuotesMap={sentQuotesMap}
              quoteSendingBusy={quoteSendingBusy}
              onAcceptInquiry={handleAcceptInquiry}
              onSendRentalOffer={handleSendRentalOffer}
              onRejectInquiry={handleRejectInquiry}
              onCancelTrip={handleDriverCancelTrip}
              onOpenInquiryDetails={(inq) =>
                setState((p) => ({
                  ...p,
                  selectedInquiry: inq,
                  activeTab: 'inquiry_details',
                }))
              }
              onOpenNavigation={() => navigateTab('navigation')}
              onSimulateInquiry={handleSimulateInquiry}
            />
          )}

          {state.activeTab === 'inquiry_details' && (
            <InquiryDetailsScreen
              inquiry={state.selectedInquiry}
              sentQuote={state.selectedInquiry ? sentQuotesMap[state.selectedInquiry.id] : null}
              quoteSendingBusy={quoteSendingBusy}
              onBack={() => navigateTab('trips')}
              onSendQuote={handleSendRentalOffer}
              onAccept={handleAcceptInquiry}
              onReject={handleRejectInquiry}
              onCall={(number, name) => setActiveCall({ number, name })}
            />
          )}

          {state.activeTab === 'navigation' && (
            <ActiveNavigationScreen
              key={state.activeTrip?.id || 'no-trip'}
              trip={state.activeTrip}
              driverName={state.driver?.name || 'Verified Driver'}
              liveCoords={liveCoords}
              gpsStatus={gpsStatus}
              lastGpsAt={lastGpsAt}
              sirenActive={state.sirenActive}
              onToggleSiren={() =>
                setState((p) => ({ ...p, sirenActive: !p.sirenActive }))
              }
              onMarkArrived={handleMarkArrived}
              onVerifyOtp={handleVerifyOtp}
              onVerifyDropOtp={handleVerifyDropOtp}
              onSlideStartTrip={handleSlideStartTrip}
              onCancelTrip={handleDriverCancelTrip}
              onEndTrip={handleEndTrip}
              onCall={(number, name) => setActiveCall({ number, name })}
              onOpenSos={() => setSosModalOpen(true)}
              onBackHome={() => navigateTab('home')}
            />
          )}

          {state.activeTab === 'trip_completed' && (
            <TripCompletedScreen
              trip={state.lastCompletedTrip}
              onRateCustomer={handleRateCustomer}
              onViewHistory={() => navigateTab('trips')}
              onBackHome={() => navigateTab('home')}
            />
          )}

          {state.activeTab === 'incentives' && (
            <IncentivesScreen
              state={state}
              campaigns={driverAdminCfg.incentiveCampaigns || []}
              claims={driverAdminCfg.driverIncentiveClaims || []}
            />
          )}

          {state.activeTab === 'wallet' && (
            <WalletScreen
              state={state}
              withdrawalRequests={(driverAdminCfg.withdrawalRequests || []).filter(
                (w) =>
                  (w.requesterType || 'Driver') === 'Driver' &&
                  String(w.driverId || '') === String(state.driver?.driverId || 'DRV2026')
              )}
              onSaveBank={async (bank) => {
                const res = await saveDriverBankDetails(state.driver?.driverId || 'DRV2026', bank)
                setState((p) => ({ ...p, bankDetails: res.bankDetails || bank }))
                showToast('Bank account saved & sent for Admin verification!', 'success')
              }}
              onAddMoney={(amt) => {
                setState((p) => ({
                  ...p,
                  walletBalance: p.walletBalance + amt,
                  transactions: [
                    {
                      id: `TXN-${Math.floor(1000 + Math.random() * 9000)}`,
                      date: new Date().toLocaleDateString('en-IN'),
                      title: 'Added Money via UPI',
                      type: 'credit',
                      amount: amt,
                    },
                    ...p.transactions,
                  ],
                }))
                showToast(`₹${amt} added to wallet`, 'success')
              }}
              onWithdraw={async (amt, bankData) => {
                if (amt > state.walletBalance) {
                  showToast('Insufficient wallet balance', 'error')
                  return
                }
                const res = await submitDriverWithdrawalRequest(state.driver, {
                  amount: amt,
                  bankDetails: bankData || state.bankDetails,
                })
                if (!res.ok) {
                  showToast(res.error || 'Could not submit withdrawal request', 'error')
                  return
                }
                setDriverAdminCfg((prev) => ({
                  ...prev,
                  withdrawalRequests: [res.request, ...(prev.withdrawalRequests || [])],
                }))
                setState((p) => ({
                  ...p,
                  walletBalance: p.walletBalance - amt,
                  transactions: [
                    {
                      id: `TXN-${res.request.id}`,
                      date: new Date().toLocaleDateString('en-IN'),
                      title: `Withdrawal Request (${res.request.id})`,
                      type: 'debit',
                      amount: amt,
                    },
                    ...p.transactions,
                  ],
                }))
                showToast(`Withdrawal ${res.request.id} (₹${amt}) sent to Admin Panel!`, 'success')
              }}
            />
          )}

          {state.activeTab === 'profile' && (
            <ProfileScreen
              state={state}
              onNavigate={navigateTab}
              onUpdateDriver={(driverForm) => {
                setState((p) => ({ ...p, driver: { ...p.driver, ...driverForm } }))
                showToast('Profile updated!', 'success')
              }}
              onLogout={handleLogout}
              onCallSupport={() =>
                setActiveCall({ number: '8658941501', name: 'Ambulance Driver Support' })
              }
            />
          )}

          {state.activeTab === 'documents' && (
            <VehicleDocumentsScreen
              state={state}
              onToggleDoc={(key) => {
                setState((p) => ({
                  ...p,
                  documents: {
                    ...p.documents,
                    [key]: {
                      ...p.documents[key],
                      uploaded: !p.documents[key].uploaded,
                      verified: !p.documents[key].uploaded,
                    },
                  },
                }))
                showToast('Document status updated', 'success')
              }}
            />
          )}

          {state.activeTab === 'notifications' && (
            <NotificationsScreen
              notifications={state.notifications}
              onMarkAllRead={() =>
                setState((p) => ({
                  ...p,
                  notifications: p.notifications.map((n) => ({ ...n, read: true })),
                }))
              }
              onSelectNotification={(notif) => {
                setState((p) => ({
                  ...p,
                  notifications: p.notifications.map((n) =>
                    n.id === notif.id ? { ...n, read: true } : n
                  ),
                  activeTab: notif.targetTab || 'home',
                }))
              }}
            />
          )}

          {state.activeTab === 'bank' && (
            <BankDetailsScreen
              bankDetails={state.bankDetails}
              onSave={async (bank) => {
                const res = await saveDriverBankDetails(state.driver?.driverId || 'DRV2026', {
                  ...bank,
                  verificationStatus: 'Pending Verification',
                })
                setState((p) => ({ ...p, bankDetails: res.bankDetails || bank }))
                showToast('Bank details saved & sent for Admin verification!', 'success')
              }}
            />
          )}

          {state.activeTab === 'support' && (
            <SupportScreen
              messages={state.supportMessages}
              onCallSupport={() =>
                setActiveCall({ number: '8658941501', name: '24×7 Driver Support' })
              }
              onSendMessage={(msgText) => {
                const now = new Date().toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
                const userMsg = {
                  id: `u-${Date.now()}`,
                  sender: 'driver',
                  text: msgText,
                  time: now,
                }
                const botReply = {
                  id: `b-${Date.now() + 1}`,
                  sender: 'bot',
                  text: 'Thank you! Our Ambulance Support Desk has logged your query (#SUP-409) and a coordinator will assist shortly.',
                  time: now,
                }
                setState((p) => ({
                  ...p,
                  supportMessages: [...p.supportMessages, userMsg, botReply],
                }))
              }}
            />
          )}

          {state.activeTab === 'settings' && (
            <SettingsScreen
              state={state}
              onToggleOnline={toggleOnline}
              onChangeLanguage={(lang) => {
                setState((p) => ({ ...p, language: lang }))
                showToast(lang === 'hi' ? 'भाषा हिन्दी चुनी गई' : 'Language set to English', 'success')
              }}
              onChangePassword={(pwd) => {
                if (!pwd) return
                showToast('Password updated successfully!', 'success')
              }}
              onLogout={handleLogout}
            />
          )}
        </main>

        {/* Sticky Mobile Bottom Navigation (Ola Partner clean bar, safe-area & 320px-friendly) */}
        <nav className="saiseva-bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 px-1 pt-1 pb-[max(0.45rem,env(safe-area-inset-bottom))] grid grid-cols-5 shadow-[0_-6px_24px_rgba(15,23,42,0.12)]">
          {bottomNav.map((item) => {
            const Icon = item.icon
            const active = state.activeTab === item.id
            const pendingCount =
              item.id === 'trips' && !state.activeTrip && state.isOnline
                ? state.availableInquiries.filter((i) => i.isLiveCustomerOrder).length
                : 0
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`relative py-1 px-0.5 min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-xl transition cursor-pointer ${
                  active ? 'text-[#0B5ED7]' : 'text-slate-500'
                }`}
              >
                {active && (
                  <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-[#0B5ED7]" />
                )}
                <span className="relative">
                  <Icon className="w-5 h-5 shrink-0" />
                  {pendingCount > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-600 text-white text-[9px] font-extrabold flex items-center justify-center leading-none">
                      {pendingCount}
                    </span>
                  )}
                </span>
                <span className={`text-[10px] truncate max-w-full leading-tight ${active ? 'font-extrabold' : 'font-bold'}`}>
                  {item.label}
                </span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <BrandLogo size="sm" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center gap-3">
              <DriverAvatar name={state.driver.name} photoUrl={state.driver.photoUrl} size="sm" />
              <div>
                <div className="text-sm font-bold text-slate-900">{state.driver.name}</div>
                <div className="text-xs text-slate-500">{state.driver.driverId} • ★ {state.driver.rating}</div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {sidebarLinks.map((item) => {
                const Icon = item.icon
                const active = state.activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTab(item.id)}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-sm font-semibold cursor-pointer ${
                      active ? 'bg-[#16A34A] text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.badge > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px]">
                        {item.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

  {/* Ola Partner Bottom-Sheet Incoming Order Popup (booking_p2p_v2 + bidding_bottom_sheet style) */}
      {activeIncomingPopup && (
        <div className="saiseva-modal-overlay fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="saiseva-modal-scroll bg-white rounded-t-[28px] sm:rounded-3xl max-w-md w-full px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-4 shadow-2xl border-t-4 sm:border-2 border-[#16A34A] flex flex-col justify-between gap-2.5">
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto sm:hidden" />
            {/* Compact Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-red-600 text-white flex items-center justify-center animate-pulse shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold text-white uppercase tracking-wider leading-none ${
                        activeIncomingPopup.isHospitalBooking ? 'bg-blue-700' : 'bg-emerald-700'
                      }`}
                    >
                      {activeIncomingPopup.isHospitalBooking
                        ? `HOSPITAL ORDER${activeIncomingPopup.linkedHospitalName ? ` • ${activeIncomingPopup.linkedHospitalName}` : ''}`
                        : 'CUSTOMER ORDER'}
                    </span>
                  </div>
                  <div className="font-display font-extrabold text-sm sm:text-base text-slate-900 truncate mt-0.5">
                    {activeIncomingPopup.serviceType}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="flex items-center justify-end gap-1.5 mb-0.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                      popupRemainingSec <= 30
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-slate-900 text-lime-300'
                    }`}
                  >
                    ⏱ {popupMm}:{popupSs}
                  </span>
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-green-700 leading-none">
                  ₹{activeIncomingPopup.fare}
                </div>
                <div className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full mt-0.5 inline-block">
                  {activeIncomingPopup.id}
                </div>
              </div>
            </div>

            {/* 2-Minute Countdown Progress Bar */}
            <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden shrink-0">
              <div
                className={`h-full transition-all duration-1000 ${
                  popupRemainingSec <= 30 ? 'bg-red-600' : 'bg-[#16A34A]'
                }`}
                style={{ width: `${popupPct}%` }}
              />
            </div>

            {/* Compact Details Block (All visible in 1 screen) */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-2.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2 font-bold text-slate-700">
                <span className="truncate">Customer: {activeIncomingPopup.patientName || 'Patient'}</span>
                <span className="inline-flex items-center gap-1 text-green-700 shrink-0 text-[11px]">
                  <Phone className="w-3 h-3" /> {activeIncomingPopup.virtualNumber}
                </span>
              </div>
              <div className="flex items-start gap-1.5">
                <span className="w-2 h-2 rounded-full bg-green-600 mt-1 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[9px] font-bold text-slate-400 uppercase leading-none">Pickup</div>
                  <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-tight">
                    {activeIncomingPopup.pickup}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-600 mt-1 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[9px] font-bold text-slate-400 uppercase leading-none">Drop</div>
                  <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-tight">
                    {activeIncomingPopup.drop}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold text-slate-700 pt-0.5">
                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200">
                  {activeIncomingPopup.distanceKm} km • {activeIncomingPopup.etaMin} min
                </span>
                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800">
                  {activeIncomingPopup.category || 'BLS'}
                </span>
                {activeIncomingPopup.acMode && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800">
                    {activeIncomingPopup.acMode}
                  </span>
                )}
                {activeIncomingPopup.selectedDriverName && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 font-extrabold">
                    Selected: {activeIncomingPopup.selectedDriverName}
                    {activeIncomingPopup.selectedVehicleNumber
                      ? ` • ${activeIncomingPopup.selectedVehicleNumber}`
                      : ''}
                  </span>
                )}
                {activeIncomingPopup.deadBodySupport && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white">
                    Dead Body Support
                  </span>
                )}
                {Number(activeIncomingPopup.rentalHours || 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 font-extrabold">
                    Rental: {activeIncomingPopup.rentalHours}h • {activeIncomingPopup.distanceKm} km
                  </span>
                )}
                {activeIncomingPopup.patientAge !== null &&
                  activeIncomingPopup.patientAge !== undefined &&
                  String(activeIncomingPopup.patientAge).trim() !== '' && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 font-extrabold">
                      Age: {activeIncomingPopup.patientAge} yrs
                    </span>
                  )}
                {activeIncomingPopup.paymentMode && (
                  <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                    {activeIncomingPopup.paymentMode}
                  </span>
                )}
                {Array.isArray(activeIncomingPopup.addonsList) &&
                  activeIncomingPopup.addonsList
                    .filter((a) => a.key !== 'notes')
                    .map((a) => (
                      <span
                        key={a.key}
                        className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900"
                      >
                        {a.label}
                        {a.qty > 1 ? ` ×${a.qty}` : ''}
                        {a.price > 0 ? ` (₹${a.price})` : ''}
                      </span>
                    ))}
              </div>
              {String(activeIncomingPopup.customerNotes || '').trim() && (
                <div className="rounded-xl bg-amber-50 border border-amber-400 px-2.5 py-1.5">
                  <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-800 leading-none">
                    Customer Requirement
                  </div>
                  <div className="text-[11px] font-bold text-slate-900 break-words leading-tight mt-0.5">
                    {activeIncomingPopup.customerNotes}
                  </div>
                </div>
              )}
            </div>

            {/* Two-Step Clean Driver Flow: Step 1 ACCEPT -> Step 2 Enter Fare Amount & Send Offer */}
            {!acceptedForQuoteIds.includes(activeIncomingPopup.id) ? (
              <div className="space-y-2">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-center text-[11px] font-bold text-emerald-900">
                  Estimated Fare: <span className="font-extrabold text-sm">₹{activeIncomingPopup.fare}</span> • Accept karke apna final amount bhejein
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      stopOrderRingtone()
                      stopNativeOrderAlarm()
                      setRingingOrderId(null)
                      soundPlayedOrderIdsRef.current.add(String(activeIncomingPopup.id))
                      saveSoundPlayedId(activeIncomingPopup.id)
                      setAcceptedForQuoteIds((prev) =>
                        prev.includes(activeIncomingPopup.id) ? prev : [...prev, activeIncomingPopup.id]
                      )
                    }}
                    className="py-3.5 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    Accept Order
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRejectInquiry(activeIncomingPopup.id)}
                    className="py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <X className="w-4 h-4 stroke-[3]" />
                    Reject
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-400 px-3 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-emerald-900 uppercase">
                      Step 2: Enter Your Fare (₹)
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                      Accepted ✓
                    </span>
                  </div>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="100"
                    autoFocus
                    value={
                      incomingAmountDrafts[activeIncomingPopup.id] ??
                      String(activeIncomingPopup.fare || '')
                    }
                    onChange={(e) =>
                      setIncomingAmountDrafts((p) => ({
                        ...p,
                        [activeIncomingPopup.id]: e.target.value,
                      }))
                    }
                    placeholder="Enter ₹ Amount"
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-emerald-500 bg-white text-center font-display text-xl font-extrabold text-slate-900 outline-none focus:border-green-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={quoteSendingBusy}
                    onClick={() => {
                      const enteredAmt = Number(
                        incomingAmountDrafts[activeIncomingPopup.id] ??
                          activeIncomingPopup.fare ??
                          0
                      )
                      handleSendRentalOffer(activeIncomingPopup, enteredAmt)
                    }}
                    className="py-3 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1 shadow-md cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    {quoteSendingBusy ? 'Sending...' : 'Send Offer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRejectInquiry(activeIncomingPopup.id)}
                    className="py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1 shadow-md cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              </div>
            )}

            {/* Compact Siren Toggle + Home Link */}
            <div className="flex items-center justify-between text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  unlockOrderAudio()
                  if (driverAudioBlocked || !orderSoundEnabled) {
                    setOrderSoundEnabled(true)
                    startOrderRingtone()
                    setDriverAudioBlocked(false)
                  } else {
                    setOrderSoundEnabled(false)
                    stopOrderRingtone()
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl cursor-pointer ${
                  driverAudioBlocked || !orderSoundEnabled
                    ? 'bg-amber-400 text-slate-950 font-extrabold animate-pulse'
                    : 'bg-emerald-50 text-green-800 hover:bg-emerald-100'
                }`}
              >
                {orderSoundEnabled && !driverAudioBlocked ? (
                  <Volume2 className="w-3.5 h-3.5 text-green-700" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-red-700" />
                )}
                {driverAudioBlocked
                  ? 'Tap for Siren'
                  : orderSoundEnabled
                  ? 'Siren ON'
                  : 'Siren Muted'}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopOrderRingtone()
                  setRingingOrderId(null)
                  soundPlayedOrderIdsRef.current.add(String(activeIncomingPopup.id))
                  saveSoundPlayedId(activeIncomingPopup.id)
                  setDismissedPopupIds((prev) => [...prev, activeIncomingPopup.id])
                  navigateTab('home')
                }}
                className="text-green-700 hover:underline cursor-pointer"
              >
                View on Home →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Enter Amount Popup (Opens immediately when Driver taps Accept!) */}
      {enterAmountInquiry && (
        <div className="fixed inset-0 z-[65] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-emerald-500 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase tracking-wider">
                  Step 2 • Enter Fare Amount
                </span>
                <h3 className="font-display text-lg font-extrabold text-slate-900 mt-1">
                  Enter Your Amount (₹)
                </h3>
                <p className="text-[11px] font-semibold text-slate-500">
                  {enterAmountInquiry.patientName} • {enterAmountInquiry.distanceKm} km •{' '}
                  {enterAmountInquiry.serviceType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnterAmountInquiry(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <div className="truncate font-semibold text-slate-700">
                <span className="text-green-600 font-bold">Pickup:</span> {enterAmountInquiry.pickup}
              </div>
              <div className="truncate font-semibold text-slate-700">
                <span className="text-red-600 font-bold">Drop:</span> {enterAmountInquiry.drop}
              </div>
              <div className="text-[11px] font-bold text-slate-500 pt-0.5">
                Suggested Est. Fare: ₹{enterAmountInquiry.fare}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">
                Apna Amount Daalein (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="100"
                autoFocus
                value={popupRentalFareDraft}
                onChange={(e) => setPopupRentalFareDraft(e.target.value)}
                placeholder="e.g. 3000"
                className="w-full px-4 py-3 rounded-2xl border-2 border-emerald-500 text-center font-display text-2xl font-extrabold text-slate-900 outline-none focus:border-green-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setEnterAmountInquiry(null)}
                className="py-3 rounded-2xl border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={quoteSendingBusy}
                onClick={() =>
                  handleSendRentalOffer(
                    enterAmountInquiry,
                    Number(popupRentalFareDraft || enterAmountInquiry.fare || 0)
                  )
                }
                className="py-3 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm shadow-md cursor-pointer disabled:opacity-60"
              >
                {quoteSendingBusy ? 'Sending...' : 'Send Amount →'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Quote Sent Successfully Modal */}
      {quoteSuccessModal && (
        <div className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xs w-full p-6 text-center shadow-2xl border-2 border-emerald-500 space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
              <Check className="w-9 h-9 stroke-[3]" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-2xl font-extrabold text-emerald-700">
                Sent Successfully!
              </h3>
              <p className="text-sm font-bold text-slate-900">
                ₹{Number(quoteSuccessModal.fare || 0).toLocaleString('en-IN')} Quote Sent
              </p>
              <span className="inline-flex px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
                Approval Pending
              </span>
              <p className="text-xs text-slate-500 pt-1">
                Booking ID: <strong>{quoteSuccessModal.bookingId}</strong> — Thank you! We will notify you with sound as soon as the customer responds.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQuoteSuccessModal(null)}
              className="w-full py-3 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm cursor-pointer"
            >
              OK / Thank You
            </button>
          </div>
        </div>
      )}

      {/* Customer Cancellation Reason Popup (Point 2) */}
      {cancelReasonPopup && (
        <div className="fixed inset-0 z-[75] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 text-center shadow-2xl border-2 border-red-500 space-y-4">
            <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 mx-auto flex items-center justify-center">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-xl font-extrabold text-red-600">
                Booking Cancelled by Customer
              </h3>
              <div className="text-xs font-bold text-slate-600">
                ID: {cancelReasonPopup.id} • {cancelReasonPopup.patientName}
              </div>
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-left text-xs">
                <span className="font-extrabold text-red-800 uppercase text-[10px] block">
                  Cancellation Reason
                </span>
                <span className="font-bold text-slate-900 break-words">
                  {cancelReasonPopup.reason}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCancelReasonPopup(null)}
              className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-black text-white font-extrabold text-sm cursor-pointer"
            >
              OK, Back to Available
            </button>
          </div>
        </div>
      )}

      {/* SOS Emergency Modal */}
      {sosModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-4 border-2 border-red-500">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center animate-pulse">
                  <ShieldAlert className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-display font-extrabold text-lg text-red-700">
                    SOS Emergency Call
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Instant 24×7 Police, Ambulance & Fleet Control
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSosModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-2.5">
              {[
                { label: 'National Ambulance Control', number: '108', color: 'bg-red-600 hover:bg-red-700' },
                { label: 'Police / Emergency Helpline', number: '112', color: 'bg-slate-900 hover:bg-black' },
                { label: 'Fleet SOS & Hospital Desk', number: '8658941501', color: 'bg-emerald-700 hover:bg-emerald-800' },
              ].map((item) => (
                <button
                  key={item.number}
                  type="button"
                  onClick={() => {
                    setSosModalOpen(false)
                    setActiveCall({ number: item.number, name: `SOS: ${item.label}` })
                  }}
                  className={`w-full p-3.5 rounded-2xl text-white flex items-center justify-between font-bold text-sm shadow-xs cursor-pointer ${item.color}`}
                >
                  <span className="text-left">
                    <span className="block text-xs opacity-90">{item.label}</span>
                    <span className="text-base font-extrabold">{item.number}</span>
                  </span>
                  <PhoneCall className="w-5 h-5" />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setSosModalOpen(false)
                showToast('Live GPS coordinates shared with Fleet Control & Police (112)', 'success')
              }}
              className="w-full py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MapPin className="w-4 h-4" />
              Share Live GPS Location Now
            </button>
          </div>
        </div>
      )}

      {/* Simulated Virtual / SOS Call Overlay */}
      {activeCall && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 text-white rounded-3xl max-w-xs w-full p-6 text-center space-y-5 border border-slate-700 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-green-600 mx-auto flex items-center justify-center animate-pulse-ring">
              <PhoneCall className="w-8 h-8" />
            </div>
            <div>
              <div className="text-xs font-semibold text-lime-300 uppercase tracking-wider">
                {String(activeCall.number || '').includes('XX')
                  ? 'Virtual Number Bridge'
                  : 'Connecting Call'}
              </div>
              <div className="font-display text-xl font-bold mt-1">{activeCall.name}</div>
              <div className="text-sm font-mono font-bold text-slate-200 mt-0.5">{activeCall.number}</div>
              {String(activeCall.number || '').includes('XX') && (
                <div className="text-[10px] text-slate-300 mt-1">
                  Personal phone hidden • Connecting via Helpline Bridge
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <a
                href={`tel:${
                  String(activeCall.number || '').includes('XX') ? '8658941501' : activeCall.number
                }`}
                className="flex-1 py-3 rounded-2xl bg-green-600 hover:bg-green-700 text-white font-bold text-sm flex items-center justify-center gap-1.5"
              >
                Dial Bridge
              </a>
              <button
                type="button"
                onClick={() => setActiveCall(null)}
                className="flex-1 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                End
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastBanner toast={toast} />
    </div>
  )
}

function ToastBanner({ toast }) {
  if (!toast) return null
  const styles =
    toast.type === 'error'
      ? 'bg-red-600 text-white'
      : toast.type === 'info'
      ? 'bg-slate-900 text-white'
      : 'bg-[#16A34A] text-white'

  return (
    <div className="fixed top-5 right-5 z-[60] max-w-xs animate-bounce-in">
      <div className={`px-4 py-3 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2 ${styles}`}>
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>{toast.message}</span>
      </div>
    </div>
  )
}

export default App
