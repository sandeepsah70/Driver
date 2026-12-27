import React, { useEffect, useState } from 'react'
import {
  Ambulance,
  BedDouble,
  Home,
  ListChecks,
  Menu,
  Phone,
  PhoneCall,
  PhoneOff,
  ShieldAlert,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { DriverAvatar, SaiSevaLogo } from '../components/BrandAssets'
import { InAppNavigationModal, calcRoadKm, parseOrLookupLocalCoords } from '../components/CityMap'
import { reverseGeocodeIndia } from '../components/IndiaLocationInput'
import { saveGoogleMapsApiKey } from '../utils/googleMapsLoader'
import { playAlertTone, unlockAlertAudio } from '../lib/bookingSettlement'
import {
  CustomerAccountScreen,
  CustomerBookingsScreen,
  CustomerWalletScreen,
} from './CustomerAccountScreens'
import {
  BookAmbulanceScreen,
  LiveTrackingScreen,
} from './CustomerBookingAndTracking'
import {
  AMBULANCE_CATALOG,
  HELPLINE_NUMBER,
  INITIAL_CUSTOMER_STATE,
  SOS_NUMBER,
} from './customerData'
import {
  addClosedOrderId,
  cancelBookingWithReason,
  ensureBookingDropOtp,
  fetchBookedVehicleAndDriverLocks,
  fetchBookingTelemetry,
  fetchLiveBookingById,
  getCustomerId,
  maskToVirtualPhone,
  respondToRentalFareOffer,
  signOutPortalSession,
  submitCustomerWithdrawalRequest,
  supabase,
  syncCustomerBooking,
  syncCustomerProfile,
  syncWalletTransaction,
  triggerBrowserNotification,
  updateBookingDispatchState,
  upsertBookingTelemetry,
} from '../lib/supabaseClient'
import {
  computeAutoForwardedRequests,
  DEFAULT_HOSPITALS,
  dispatchHospitalBedRequest,
  fetchHospitalAccounts,
  fetchHospitalRequests,
  saveHospitalRequests,
} from '../hospital/hospitalStore'
import {
  checkAreaAllowed,
  DEFAULT_ADMIN_CONFIG,
  mergeAdminConfig,
} from '../admin/adminConfig'
import {
  BedBookingScreen,
  CustomerAuthScreen,
  CustomerHomeScreen,
  CustomerSplashScreen,
} from './CustomerHomeAndAuth'

export const CUSTOMER_STORAGE_KEY = 'ambulance_customer_sai_seva_v2'

export default function CustomerApp() {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(CUSTOMER_STORAGE_KEY)
      if (saved) return { ...INITIAL_CUSTOMER_STATE, ...JSON.parse(saved) }
    } catch {
      // ignore storage errors
    }
    return INITIAL_CUSTOMER_STATE
  })

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const [activeCall, setActiveCall] = useState(null)
  const [hospitals, setHospitals] = useState(DEFAULT_HOSPITALS)
  const [hospitalRequests, setHospitalRequests] = useState([])
  const [adminConfig, setAdminConfig] = useState(DEFAULT_ADMIN_CONFIG)
  const [showBookRouteMap, setShowBookRouteMap] = useState(false)
  const [bookedVehicleNames, setBookedVehicleNames] = useState([])
  const [cancelledPopup, setCancelledPopup] = useState(null) // { id, driverName }
  const [quoteActionBusy, setQuoteActionBusy] = useState(false)
  const quoteActionBusyRef = React.useRef(false)
  const notifiedBookingStageRef = React.useRef('')
  const notifiedRentalOfferRef = React.useRef('')
  const SEEN_QUOTE_OFFERS_KEY = 'sai_seva_seen_quote_offers_v1'
  const [dismissedQuoteIds, setDismissedQuoteIds] = useState(() => {
    try {
      const raw = localStorage.getItem(SEEN_QUOTE_OFFERS_KEY)
      const arr = raw ? JSON.parse(raw) : []
      return new Set(Array.isArray(arr) ? arr.map(String) : [])
    } catch {
      return new Set()
    }
  })
  const markQuoteOfferHandled = React.useCallback((offerId) => {
    if (!offerId) return
    const key = String(offerId)
    setDismissedQuoteIds((prev) => {
      const next = new Set(prev)
      next.add(key)
      try {
        localStorage.setItem(SEEN_QUOTE_OFFERS_KEY, JSON.stringify(Array.from(next).slice(-200)))
      } catch {
        // ignore storage errors
      }
      return next
    })
  }, [])
  const [custNavOpen, setCustNavOpen] = useState(false)
  const autoOpenedCustNavRef = React.useRef('')
  const [isOnlineNet, setIsOnlineNet] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )
  useEffect(() => {
    const goOnline = () => setIsOnlineNet(true)
    const goOffline = () => setIsOnlineNet(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])
  // Auto-open live navigation modal on app reopen when an active confirmed booking exists
  useEffect(() => {
    const b = state.activeBooking
    if (!b?.id || !b?.driverAssigned) return
    const stg = String(b.stage || '')
    if (!['on_way', 'arrived', 'otp_verified', 'in_trip'].includes(stg)) return
    const key = `${b.id}:${b.autoOpenMapTs || 'restore'}:${stg === 'in_trip' ? 'trip' : 'pick'}`
    if (autoOpenedCustNavRef.current !== key) {
      autoOpenedCustNavRef.current = key
      setState((p) => (p.activeTab === 'tracking' ? p : { ...p, activeTab: 'tracking' }))
      setCustNavOpen(true)
    }
  }, [state.activeBooking?.id, state.activeBooking?.driverAssigned, state.activeBooking?.stage, state.activeBooking?.autoOpenMapTs])
  const [popupRejectReasonOpen, setPopupRejectReasonOpen] = useState(false)
  const [popupRejectReason, setPopupRejectReason] = useState('')
  const [popupRejectError, setPopupRejectError] = useState('')
  const notifiedCancelIdsRef = React.useRef(new Set())

  // Unlock Customer Web Audio on first tap so Driver Price Quote sound plays reliably on mobile phones
  useEffect(() => {
    const unlock = () => {
      unlockAlertAudio()
    }
    window.addEventListener('pointerdown', unlock, { once: true, passive: true })
    window.addEventListener('touchstart', unlock, { once: true, passive: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('touchstart', unlock)
    }
  }, [])

  // STRICT SINGLE-RING: Play notification tone ONCE when a genuinely NEW Driver Offer ID arrives.
  const activePendingQuoteId =
    state.activeBooking?.rentalFareOffer?.status === 'pending_customer_approval'
      ? state.activeBooking.rentalFareOffer.offerId
      : null

  useEffect(() => {
    if (!activePendingQuoteId) {
      setPopupRejectReasonOpen(false)
      setPopupRejectReason('')
      setPopupRejectError('')
    }
  }, [activePendingQuoteId])

  const showToast = React.useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2800 ? null : prev))
    }, 3000)
  }, [])

  // Enforce verified Supabase Auth Customer session on mount
  useEffect(() => {
    let active = true
    const verifyCustomerSession = async () => {
      if (state.screen !== 'app') return
      try {
        const { data: sessionData } = await supabase.auth.getSession()
        const uid = sessionData?.session?.user?.id
        if (!uid) {
          if (active) setState((p) => ({ ...p, screen: 'splash' }))
          return
        }
        const { data: prof, error: profErr } = await supabase
          .from('customer_profiles')
          .select('customer_id, role, phone_verified, is_active')
          .eq('auth_user_id', uid)
          .maybeSingle()
        if (profErr) return
        if (!prof || prof.role !== 'customer' || !prof.phone_verified || !prof.is_active) {
          await signOutPortalSession()
          if (active) setState((p) => ({ ...p, screen: 'splash' }))
        }
      } catch {
        // preserve on transient offline
      }
    }
    verifyCustomerSession()
    return () => {
      active = false
    }
  }, [state.screen])

  const lastCustCfgTsRef = React.useRef(0)
  const lastCustomerSyncSigRef = React.useRef('')
  const customerSyncTimerRef = React.useRef(null)

  useEffect(() => {
    const refreshHospitalData = async () => {
      const nowTs = Date.now()
      const shouldFetchCfg = nowTs - lastCustCfgTsRef.current > 60000
      const [accts, reqs, cfgRes, locks] = await Promise.all([
        fetchHospitalAccounts(),
        fetchHospitalRequests(),
        shouldFetchCfg
          ? supabase.from('admin_settings').select('value').eq('key', 'admin_panel_config').maybeSingle()
          : Promise.resolve(null),
        fetchBookedVehicleAndDriverLocks(),
      ])
      if (locks?.bookedVehicleNames) {
        setBookedVehicleNames(Array.from(locks.bookedVehicleNames))
      }
      if (shouldFetchCfg && cfgRes?.data?.value) {
        lastCustCfgTsRef.current = nowTs
        try {
          const parsed =
            typeof cfgRes.data.value === 'string'
              ? JSON.parse(cfgRes.data.value)
              : cfgRes.data.value
          if (parsed && typeof parsed === 'object') delete parsed.__runtimeHospitals
          const mergedCfg = mergeAdminConfig(parsed)
          setAdminConfig(mergedCfg)
          if (mergedCfg?.systemSettings?.mapFirebase?.googleMapsApiKey !== undefined) {
            saveGoogleMapsApiKey(mergedCfg.systemSettings.mapFirebase.googleMapsApiKey)
          }
        } catch {
          // ignore
        }
      }
      setHospitals(accts)
      const { next, changed, updatedBookingsToSync } = computeAutoForwardedRequests(reqs, accts)
      if (changed) {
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
        setHospitalRequests(next)
      } else {
        setHospitalRequests(reqs)
      }
    }
    refreshHospitalData()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshHospitalData()
    }, 20000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage errors
    }
    if (state.screen !== 'app') return
    const syncSig = JSON.stringify({
      n: state.user?.name || '',
      m: state.user?.mobile || '',
      e: state.user?.email || '',
      ec: state.user?.emergencyContact || '',
      l: state.locationLabel || '',
      p: state.pickupAddress || '',
      d: state.dropAddress || '',
      w: Number(state.walletBalance || 0),
    })
    if (syncSig === lastCustomerSyncSigRef.current) return
    const isInitial = lastCustomerSyncSigRef.current === ''
    lastCustomerSyncSigRef.current = syncSig
    if (isInitial) return // avoid unnecessary write on mount
    if (customerSyncTimerRef.current) window.clearTimeout(customerSyncTimerRef.current)
    customerSyncTimerRef.current = window.setTimeout(() => {
      syncCustomerProfile(state)
    }, 2500)
    return () => {
      if (customerSyncTimerRef.current) window.clearTimeout(customerSyncTimerRef.current)
    }
  }, [state])

  // Sync live driver acceptance / stage transitions back to Customer Tracking screen
  useEffect(() => {
    const activeId = state.activeBooking?.id
    if (!activeId) return

    const syncActive = async () => {
      const [row, tel] = await Promise.all([
        fetchLiveBookingById(activeId),
        fetchBookingTelemetry(activeId),
      ])
      if (!row && !tel) return
      const st = String(row?.status || '').trim()
      const stg = String(row?.stage || '').trim()
      const mappedStage =
        stg === 'completed' || st === 'Completed'
          ? 'completed'
          : stg === 'in_trip' || st === 'On Trip' || st === 'Ongoing'
          ? 'in_trip'
          : stg === 'otp_verified' || tel?.otpUsed
          ? 'otp_verified'
          : stg === 'arrived' || st === 'Arrived' || st === 'Reached Pickup'
          ? 'arrived'
          : stg === 'on_way' || st === 'Accepted' || st === 'Driver Assigned'
          ? 'on_way'
          : null

      setState((prev) => {
        if (!prev.activeBooking || prev.activeBooking.id !== activeId) return prev
        if (st === 'Cancelled' || stg === 'cancelled') {
          addClosedOrderId(activeId)
          const cancelled = {
            ...prev.activeBooking,
            status: 'Cancelled',
            stage: 'cancelled',
          }
          if (!notifiedCancelIdsRef.current.has(activeId)) {
            notifiedCancelIdsRef.current.add(activeId)
            const reasonText = String(tel?.cancelReason || '').trim()
            playAlertTone('order_cancelled')
            triggerBrowserNotification(
              'Your Order Cancelled',
              `Booking ${activeId} was cancelled${reasonText ? `: ${reasonText}` : '.'}`
            )
            setCancelledPopup({
              id: activeId,
              driverName: tel?.driverName || row?.driver_name || 'Driver',
              reason: reasonText,
              cancelledBy: tel?.cancelledBy || 'driver',
            })
          }
          return {
            ...prev,
            activeBooking: null,
            bookings: [cancelled, ...prev.bookings.filter((b) => b.id !== cancelled.id)],
          }
        }
        if (mappedStage === 'completed') {
          addClosedOrderId(activeId)
          const bd = tel?.commissionBreakdown || null
          const finished = {
            ...prev.activeBooking,
            driverName: tel?.driverName || row?.driver_name || prev.activeBooking.driverName,
            driverPhone: maskToVirtualPhone(
              tel?.driverVirtualPhone || row?.driver_phone || HELPLINE_NUMBER
            ),
            vehicleNumber: tel?.vehicleNumber || row?.vehicle_number || prev.activeBooking.vehicleNumber,
            fare: Number(row?.fare || prev.activeBooking.fare),
            paymentMode: 'Paid via UPI',
            status: 'Completed',
            ratingGiven: null,
            commissionBreakdown: bd,
          }
          const custTxn = {
            id: `TXN-CUST-${activeId}`,
            date: new Date().toLocaleDateString('en-IN'),
            title: `Ambulance Booking (${activeId})`,
            type: 'debit',
            amount: Number(finished.fare || 0),
            breakdown: bd,
          }
          if (notifiedBookingStageRef.current !== `${activeId}:completed`) {
            notifiedBookingStageRef.current = `${activeId}:completed`
            playAlertTone('drop_otp_verified')
            showToast(`Trip Completed! Official Invoice ready for ${activeId}.`, 'success')
            triggerBrowserNotification('Trip Completed!', `Your ride ${activeId} is complete.`)
          }
          return {
            ...prev,
            activeBooking: null,
            lastCompletedBooking: finished,
            bookings: [finished, ...prev.bookings.filter((b) => b.id !== finished.id)],
            transactions: [custTxn, ...prev.transactions.filter((tItem) => tItem.id !== custTxn.id)],
          }
        }
        const rawDrv = String(row?.driver_id || '').trim()
        const rawTelDrv = String(tel?.driverId || '').trim()
        const isRealDrvId = (d) =>
          Boolean(
            d &&
              d !== 'PENDING' &&
              d !== 'UNASSIGNED' &&
              !d.startsWith('DEMO-DRV-') &&
              !d.startsWith('hosp-')
          )
        const isAssignedNow = isRealDrvId(rawDrv) || isRealDrvId(rawTelDrv)
        const nextDriverName = isAssignedNow
          ? tel?.driverName || row?.driver_name || prev.activeBooking.driverName
          : prev.activeBooking.driverName
        const nextVehicleNo = isAssignedNow
          ? tel?.vehicleNumber || row?.vehicle_number || prev.activeBooking.vehicleNumber
          : prev.activeBooking.vehicleNumber
        const nextStage = mappedStage || prev.activeBooking.stage
        const nextPhone = maskToVirtualPhone(
          tel?.driverVirtualPhone || row?.driver_phone || HELPLINE_NUMBER
        )

        if (isAssignedNow && notifiedBookingStageRef.current !== `${activeId}:${nextStage}`) {
          notifiedBookingStageRef.current = `${activeId}:${nextStage}`
          const toneKind =
            nextStage === 'on_way'
              ? 'driver_en_route'
              : nextStage === 'arrived'
              ? 'driver_arrived'
              : nextStage === 'otp_verified'
              ? 'pickup_otp_verified'
              : nextStage === 'in_trip'
              ? 'booking_confirmed'
              : null
          if (toneKind) playAlertTone(toneKind)
          const stageMsg =
            nextStage === 'on_way'
              ? `Driver Confirmed! ${nextDriverName} (${nextVehicleNo}) is on the way.`
              : nextStage === 'arrived'
              ? `${nextDriverName} reached your Pickup Location! Share Pickup OTP to start.`
              : nextStage === 'otp_verified'
              ? `Pickup OTP Verified! Ready to start trip.`
              : nextStage === 'in_trip'
              ? `Trip Started (Ongoing) with ${nextDriverName}! Drop OTP ready.`
              : null
          if (stageMsg) {
            showToast(stageMsg, 'success')
            triggerBrowserNotification('Sai Seva Ambulance Update', stageMsg)
          }
        }

        const isAlreadyConfirmedStage =
          isAssignedNow &&
          ['on_way', 'arrived', 'otp_verified', 'in_trip', 'completed'].includes(
            String(nextStage || '')
          )
        const rawIncomingOffer = tel?.rentalFareOffer || tel?.priceQuote || null
        const incomingOffer =
          rawIncomingOffer &&
          isAlreadyConfirmedStage &&
          rawIncomingOffer.status === 'pending_customer_approval'
            ? { ...rawIncomingOffer, status: 'accepted' }
            : rawIncomingOffer
        if (
          incomingOffer?.status === 'pending_customer_approval' &&
          incomingOffer?.offerId &&
          notifiedRentalOfferRef.current !== incomingOffer.offerId &&
          !dismissedQuoteIds.has(String(incomingOffer.offerId))
        ) {
          notifiedRentalOfferRef.current = incomingOffer.offerId
          playAlertTone('quote_received')
          const offerMsg = `${incomingOffer.driverName} quoted ₹${incomingOffer.offeredFare} for your booking!`
          showToast(offerMsg, 'info')
          triggerBrowserNotification('Driver Price Quote Received!', offerMsg)
        }

        if (isAssignedNow && !tel?.dropOtp && prev.activeBooking.otp) {
          ensureBookingDropOtp(activeId, prev.activeBooking.otp).catch(() => {})
        }

        return {
          ...prev,
          activeBooking: {
            ...prev.activeBooking,
            stage: nextStage,
            fare: Number(tel?.agreedFare || row?.fare || prev.activeBooking.fare),
            agreedFare: tel?.agreedFare ? Number(tel.agreedFare) : prev.activeBooking.agreedFare || null,
            dropOtp: tel?.dropOtp || prev.activeBooking.dropOtp || null,
            driverAssigned: isAssignedNow,
            driverId: tel?.driverId || row?.driver_id || prev.activeBooking.driverId,
            driverName: nextDriverName,
            driverPhoto: tel?.driverPhoto || prev.activeBooking.driverPhoto || '',
            driverRating: Number(tel?.driverRating || prev.activeBooking.driverRating || 4.9),
            driverTripsCount: Number(
              tel?.driverTripsCount || prev.activeBooking.driverTripsCount || 128
            ),
            vehicleModel:
              tel?.vehicleModel || row?.vehicle_name || prev.activeBooking.vehicleName,
            vehicleNumber: nextVehicleNo,
            driverPhone: nextPhone,
            driverLiveCoords: tel?.driverCoords || prev.activeBooking.driverLiveCoords || null,
            driverGpsAt: tel?.driverGpsAt || prev.activeBooking.driverGpsAt || null,
            rentalFareOffer: incomingOffer || prev.activeBooking.rentalFareOffer || null,
            chatMessages: Array.isArray(tel?.chatMessages)
              ? tel.chatMessages
              : prev.activeBooking.chatMessages || [],
          },
        }
      })
    }

    syncActive()
    const timer = window.setInterval(syncActive, 8000)
    const channel = supabase
      .channel(`cust-track-${activeId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'customer_bookings', filter: `id=eq.${activeId}` },
        () => syncActive()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_settings' },
        () => syncActive()
      )
      .subscribe()

    let bc = null
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('sai_seva_orders_channel')
        bc.onmessage = () => syncActive()
      }
    } catch {
      // ignore
    }

    return () => {
      window.clearInterval(timer)
      supabase.removeChannel(channel)
      if (bc) bc.close()
    }
  }, [state.activeBooking?.id])

  // Upgrade any cached "GPS (lat, lng)" string cleanly to readable Location Name + Pincode
  useEffect(() => {
    const raw = String(state.pickupAddress || '')
    const m = raw.match(/^GPS\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/i)
    if (!m) return
    const lat = parseFloat(m[1])
    const lng = parseFloat(m[2])
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    reverseGeocodeIndia(lat, lng).then((resolved) => {
      setState((p) => ({
        ...p,
        pickupCoords: { lat, lng },
        locationLabel: resolved,
        pickupAddress: resolved,
      }))
    })
  }, [state.pickupAddress])

  // Request browser GPS location permission automatically when app opens
  useEffect(() => {
    if (state.screen !== 'app') return
    if (typeof navigator === 'undefined' || !navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        const readableName = await reverseGeocodeIndia(lat, lng)
        setState((p) => ({
          ...p,
          pickupCoords: { lat, lng },
          locationLabel: readableName,
          pickupAddress: readableName,
        }))
      },
      () => {},
      { enableHighAccuracy: true, timeout: 7000 }
    )
  }, [state.screen])

  const navigate = (tab) => {
    setState((p) => ({ ...p, activeTab: tab }))
    setDrawerOpen(false)
    window.history.pushState({ screen: 'app', tab }, '')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Keep browser/mobile Back button inside the app instead of leaving the website
  useEffect(() => {
    if (!window.history.state?.saiseva) {
      window.history.replaceState({ saiseva: true, screen: state.screen, tab: state.activeTab }, '')
      window.history.pushState({ saiseva: true, screen: state.screen, tab: state.activeTab }, '')
    }
    const onPopState = (e) => {
      if (drawerOpen) {
        setDrawerOpen(false)
        window.history.pushState({ saiseva: true, screen: state.screen, tab: state.activeTab }, '')
        return
      }
      if (activeCall) {
        setActiveCall(null)
        window.history.pushState({ saiseva: true, screen: state.screen, tab: state.activeTab }, '')
        return
      }
      const targetTab = e.state?.tab
      const targetScreen = e.state?.screen
      setState((prev) => {
        if (prev.screen === 'auth') {
          return { ...prev, screen: 'splash' }
        }
        if (prev.screen === 'app' && prev.activeTab !== 'home') {
          return { ...prev, activeTab: targetTab && targetTab !== prev.activeTab ? targetTab : 'home' }
        }
        if (targetScreen && targetScreen !== prev.screen) {
          return { ...prev, screen: targetScreen }
        }
        return prev
      })
      window.history.pushState({ saiseva: true, screen: 'app', tab: 'home' }, '')
    }
    window.addEventListener('popstate', onPopState)
    window.__saiSevaHandleNativeBack = () => {
      if (drawerOpen) {
        setDrawerOpen(false)
        return true
      }
      if (activeCall) {
        setActiveCall(null)
        return true
      }
      if (state.screen === 'auth') {
        setState((prev) => ({ ...prev, screen: 'splash' }))
        return true
      }
      if (state.screen === 'app' && state.activeTab !== 'home') {
        setState((prev) => ({ ...prev, activeTab: 'home' }))
        return true
      }
      return false
    }
    return () => {
      window.removeEventListener('popstate', onPopState)
      delete window.__saiSevaHandleNativeBack
    }
  }, [drawerOpen, activeCall, state.screen, state.activeTab])

  const detectGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('GPS unavailable — type your city, area or pincode', 'info')
      return
    }
    showToast('Detecting your area & pincode...', 'info')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        const readableName = await reverseGeocodeIndia(lat, lng)
        setState((p) => ({
          ...p,
          pickupCoords: { lat, lng },
          locationLabel: readableName,
          pickupAddress: readableName,
        }))
        showToast(`Location detected: ${readableName}`, 'success')
      },
      () => {
        showToast('Location permission denied — type city or pincode manually', 'info')
      },
      { enableHighAccuracy: true, timeout: 7000 }
    )
  }

  if (state.screen === 'splash') {
    return (
      <>
        <CustomerSplashScreen
          onGetStarted={() => setState((p) => ({ ...p, screen: 'auth' }))}
        />
      <CustomerToast toast={toast} />
      </>
    )
  }

  if (state.screen === 'auth') {
    return (
      <>
        <CustomerAuthScreen
          initialUser={state.user}
          onBack={() => setState((p) => ({ ...p, screen: 'splash' }))}
          onLoginSuccess={(userPatch) =>
            setState((p) => ({
              ...p,
              screen: 'app',
              activeTab: 'home',
              user: { ...p.user, ...userPatch },
            }))
          }
          showToast={showToast}
        />
      <CustomerToast toast={toast} />
      </>
    )
  }

  const handleConfirmBooking = async (vehicle, totalFare, opts = {}) => {
    const pickupAddr = opts.pickupOverride || state.pickupAddress
    const dropAddr = opts.dropOverride || state.dropAddress
    const areaCheck = checkAreaAllowed(pickupAddr, dropAddr, adminConfig, {
      pickupCoords: state.pickupCoords || null,
      dropCoords: state.dropCoords || null,
    })
    if (!areaCheck.allowed) {
      showToast('ORDER NOT SERVICE AVAILABLE', 'error')
      return
    }
    const otp = String(Math.floor(1000 + Math.random() * 9000))
    const cat = opts.categoryOverride || state.selectedCategory || 'BLS'
    const bookingId = `AMB-${Math.floor(1000 + Math.random() * 9000)}`
    const pCoords = state.pickupCoords || parseOrLookupLocalCoords(pickupAddr, { lat: 22.7196, lng: 75.8577 })
    const dCoords = state.dropCoords || parseOrLookupLocalCoords(dropAddr, { lat: 22.7533, lng: 75.8937 })
    const routeDistanceKm = Math.max(1, Number(calcRoadKm(pCoords, dCoords) || 1))
    const syncedDistanceKm =
      cat === 'Rental' && Number(state.rentalKm || 0) > 0
        ? Math.max(1, Number(state.rentalKm))
        : routeDistanceKm
    const syncedEtaMin = Math.max(4, Math.round(syncedDistanceKm * 2.4))

    const booking = {
      id: bookingId,
      kind: 'Ambulance',
      category: cat,
      dateLabel: 'Today, Just now',
      vehicleName: vehicle.name,
      vehicleModel: vehicle.model || vehicle.name,
      pickup: pickupAddr,
      drop: dropAddr,
      pickupCoords: state.pickupCoords || null,
      dropCoords: state.dropCoords || null,
      distanceKm: syncedDistanceKm,
      etaMin: vehicle.etaMin || syncedEtaMin,
      durationMin: cat === 'Rental' ? state.rentalHours * 60 : syncedEtaMin + 6,
      rentalHours: cat === 'Rental' ? state.rentalHours : null,
      rentalStartTime: cat === 'Rental' ? state.rentalStartTime : null,
      oxygen: Boolean(state.addons.oxygen),
      oxygenQty: state.addons.oxygen ? Math.max(1, Number(state.addons.oxygenQty || 1)) : 0,
      ac: Boolean(state.addons.ac),
      shiftingBoys: Number(state.addons.shiftingBoys || 0),
      patientShifting: false,
      bedShifting: false,
      patientAge: cat === 'ICU' || cat === 'Outstation' ? state.addons.patientAge : null,
      freezerBox:
        cat === 'Dead Body' || cat === 'Outstation' ? Boolean(state.addons.freezerBox) : false,
      customerNotes: String(state.addons.customerNotes || '').trim(),
      addons: {
        oxygen: Boolean(state.addons.oxygen),
        oxygenQty: state.addons.oxygen ? Math.max(1, Number(state.addons.oxygenQty || 1)) : 0,
        ac: Boolean(state.addons.ac),
        shiftingBoys: Number(state.addons.shiftingBoys || 0),
        freezerBox:
          cat === 'Dead Body' || cat === 'Outstation' ? Boolean(state.addons.freezerBox) : false,
        deadBodySupport:
          cat === 'Outstation' ? Boolean(state.addons.deadBodySupport) : false,
        patientAge: cat === 'ICU' || cat === 'Outstation' ? state.addons.patientAge : null,
        customerNotes: String(state.addons.customerNotes || '').trim(),
      },
      deadBodySupport: cat === 'Outstation' ? Boolean(state.addons.deadBodySupport) : false,
      customerName: opts.patientNameOverride || state.user.name,
      customerPhone: state.user.mobile,
      fare: totalFare,
      otp,
      status: 'Pending Fare Offer',
      stage: 'searching',
      driverId: opts.selectedDriver?.driverId || 'PENDING',
      driverAssigned: false,
      driverName: opts.selectedDriver?.driverName
        ? `Requested: ${opts.selectedDriver.driverName}`
        : 'Searching Available Driver...',
      driverRating: opts.selectedDriver?.rating || 4.9,
      driverPhone: maskToVirtualPhone(HELPLINE_NUMBER),
      vehicleNumber: opts.selectedDriver?.vehicleNumber || 'Assigning...',
      selectedDriverMeta: opts.selectedDriver || null,
      linkedBedId: opts.linkedBedId || state.pendingLinkedBedId || null,
    }
    setState((p) => ({
      ...p,
      dropAddress: dropAddr,
      pendingLinkedBedId: null,
      activeBooking: booking,
      lastCompletedBooking: null,
      activeTab: 'tracking',
    }))
    if (booking.linkedBedId) {
      upsertBookingTelemetry(bookingId, { linkedBedId: booking.linkedBedId })
    }
    const syncRes = await syncCustomerBooking(state.user, booking)
    if (syncRes && syncRes.ok === false) {
      showToast(syncRes.error || 'ORDER NOT SERVICE AVAILABLE', 'error')
      setState((p) => ({
        ...p,
        activeBooking: p.activeBooking?.id === bookingId ? null : p.activeBooking,
        activeTab: 'book',
      }))
      return
    }
    // Best-effort background FCM/Web Push trigger via Supabase Edge Function (safe no-op if not deployed yet)
    try {
      supabase.functions
        ?.invoke?.('send-order-push', {
          body: {
            bookingId: booking.id,
            serviceType: booking.vehicleName || booking.category,
            pickup: booking.pickup,
            drop: booking.drop,
            fare: booking.fare,
            customerName: booking.customerName,
            targetRole: 'driver',
          },
        })
        ?.catch?.(() => {})
    } catch {
      // ignore if Edge Function is not deployed yet
    }
    // Notify matching/nearest Hospital Desk at /customer/admin/hosptial/ too
    const dropLower = String(state.dropAddress || '').toLowerCase()
    const matchedHospital =
      hospitals.find(
        (h) =>
          h.name &&
          (dropLower.includes(h.name.toLowerCase().split(' ')[0]) ||
            dropLower.includes((h.area || '').toLowerCase().split(',')[0]))
      ) || hospitals[0]
    if (matchedHospital) {
      dispatchHospitalBedRequest({
        booking: {
          ...booking,
          kind: 'Ambulance Order',
          bedType: `${cat} Emergency Arrival (${vehicle.shortName || vehicle.name})`,
          patientName: state.user.name,
          disease: `${cat} • Drop: ${state.dropAddress}`,
          paymentScheme: 'Cash / UPI',
        },
        selectedHospital: matchedHospital,
        customerUser: { ...state.user, location: state.pickupAddress },
        allHospitals: hospitals,
      }).then((newReq) => {
        if (newReq?.id) {
          setHospitalRequests((prev) => [newReq, ...prev.filter((r) => r.id !== newReq.id)])
        }
      })
    }
    showToast(`Order sent to Driver & Hospital Desk! OTP: ${otp}`, 'success')
  }

  const handleConfirmBed = ({
    hospital,
    bedType,
    patientName,
    disease,
    docMode,
    docFileName,
    docFileDataUrl,
    docFileType,
    paymentScheme,
    goToAmbulance,
    openAmbulanceFlowOnly,
    linkedVehicle,
  }) => {
    const hospDrop = `${hospital.name}, ${hospital.area}`
    // Button 2 ("Book Ambulance") opens Ambulance Booking Flow directly without duplicate bed record
    if (openAmbulanceFlowOnly) {
      setShowBookRouteMap(true)
      setState((p) => ({
        ...p,
        dropAddress: hospDrop,
        selectedCategory: 'BLS',
        selectedVehicleId: 'bls_eeco',
        activeTab: 'book',
      }))
      window.history.pushState({ saiseva: true, screen: 'app', tab: 'book' }, '')
      showToast(`Hospital "${hospital.name}" set as Drop — select your Ambulance!`, 'info')
      return
    }
    const admissionOtp = String(Math.floor(1000 + Math.random() * 9000))
    const bedId = `BED-${Math.floor(1000 + Math.random() * 9000)}`
    const bedRecord = {
      id: bedId,
      kind: hospital.kind || 'Hospital Bed',
      dateLabel: 'Today, Just now',
      vehicleName: `${bedType} • ${patientName}`,
      pickup: hospital.name,
      drop: `Disease: ${disease} • ${paymentScheme}`,
      patientName,
      disease,
      docMode,
      docFileName: docFileName || 'None',
      docFileDataUrl: docFileDataUrl || '',
      docFileType: docFileType || '',
      paymentScheme,
      otp: admissionOtp,
      customerName: state.user.name,
      customerPhone: state.user.mobile,
      distanceKm: hospital.distanceKm,
      durationMin: 10,
      fare: 0,
      paymentMode: paymentScheme,
      status: 'Pending',
      driverName: 'Facility Desk',
      driverRating: hospital.rating,
      vehicleNumber: 'BED-RES',
      ratingGiven: null,
    }
    setState((p) => ({
      ...p,
      bookings: [bedRecord, ...p.bookings],
      dropAddress: hospDrop,
      pendingLinkedBedId: goToAmbulance ? bedId : null,
      activeTab: goToAmbulance ? (linkedVehicle ? 'tracking' : 'book') : 'bookings',
    }))
    window.history.pushState(
      { saiseva: true, screen: 'app', tab: goToAmbulance ? (linkedVehicle ? 'tracking' : 'book') : 'bookings' },
      ''
    )
    syncCustomerBooking(state.user, bedRecord).then(() => {
      dispatchHospitalBedRequest({
        booking: bedRecord,
        selectedHospital: hospital,
        customerUser: { ...state.user, location: state.locationLabel },
        allHospitals: hospitals,
      }).then((newReq) => {
        if (newReq?.id) {
          setHospitalRequests((prev) => [newReq, ...prev])
          if (goToAmbulance && linkedVehicle) {
            handleConfirmBooking(linkedVehicle, Number(linkedVehicle.price || 1200), {
              dropOverride: hospDrop,
              categoryOverride: linkedVehicle.catalogCategory || 'BLS',
              linkedBedId: bedId,
              patientNameOverride: patientName || state.user.name,
            })
          } else {
            showToast(
              goToAmbulance
                ? `Bed request sent instantly to ${hospital.name}! Hospital OTP: ${admissionOtp}`
                : `Instant Bed Request sent to ${hospital.name}! Hospital OTP: ${admissionOtp}`,
              'success'
            )
          }
        } else if (newReq?.error) {
          showToast(newReq.error, 'error')
        }
      })
    })
  }

  const sidebarItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'book', label: 'Book Ambulance', icon: Ambulance },
    { id: 'beds', label: 'Bed & Rehab Booking', icon: BedDouble },
    { id: 'bookings', label: 'My Bookings', icon: ListChecks },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'account', label: 'Account', icon: User },
  ]

  const bottomTabs = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'bookings', label: 'Bookings', icon: ListChecks },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'account', label: 'Account', icon: User },
  ]

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-clip bg-[#F3F5F7] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <SaiSevaLogo size="sm" />
        </div>

        <div
          onClick={() => navigate('account')}
          className="m-4 p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3 cursor-pointer hover:border-green-500"
        >
          <DriverAvatar name={state.user.name} size="sm" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">{state.user.name}</div>
            <div className="text-[11px] text-slate-500 truncate">{state.user.mobile}</div>
          </div>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon
            const active = state.activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition cursor-pointer ${
                  active ? 'bg-[#16A34A] text-white shadow-xs' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          <button
            type="button"
            onClick={() =>
              setActiveCall({ number: HELPLINE_NUMBER, name: 'Sai Seva Helpline' })
            }
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Phone className="w-4 h-4 text-lime-300" />
            CALL {HELPLINE_NUMBER}
          </button>
          <button
            type="button"
            onClick={() => setActiveCall({ number: SOS_NUMBER, name: 'Emergency SOS 112' })}
            className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            SOS EMERGENCY ({SOS_NUMBER})
          </button>
          <div className="flex items-center justify-between pt-1 text-[11px] font-bold">
            <a href="../" className="text-slate-500 hover:text-slate-900">
              Driver Portal
            </a>
            <a href="./admin/hospital/" className="text-blue-700 hover:text-blue-800">
              Hospital Panel
            </a>
            <a href="./admin/" className="text-green-700 hover:text-green-800">
              Admin →
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 w-full max-w-full overflow-x-clip lg:pl-72 flex flex-col min-h-[100dvh]">
        <header className="sticky top-0 z-20 w-full bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <SaiSevaLogo size="sm" />
            </div>
            <h1 className="hidden lg:block font-display font-bold text-lg text-slate-900">
              Sai Seva Ambulance Service
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Dedicated Call Icon Button (8658941501) */}
            <button
              type="button"
              onClick={() =>
                setActiveCall({ number: HELPLINE_NUMBER, name: 'Sai Seva Helpline' })
              }
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              title={`Call ${HELPLINE_NUMBER}`}
            >
              <Phone className="w-3.5 h-3.5 text-lime-300" />
              <span className="hidden sm:inline">{HELPLINE_NUMBER}</span>
            </button>

            {/* SOS 112 Button */}
            <button
              type="button"
              onClick={() => setActiveCall({ number: SOS_NUMBER, name: 'Emergency SOS 112' })}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              SOS {SOS_NUMBER}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-2xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 lg:pb-10">
          {state.activeTab === 'home' && (
            <CustomerHomeScreen
              state={state}
              adminConfig={adminConfig}
              onBookSelection={(cat, vehicleId) => {
                // Allow Rental & Outstation to always open their dedicated category page immediately;
                // area restriction is still strictly enforced on Confirm Booking + backend!
                if (cat !== 'Rental' && cat !== 'Outstation') {
                  const areaCheck = checkAreaAllowed(state.pickupAddress, state.dropAddress, adminConfig, {
                    pickupCoords: state.pickupCoords || null,
                    dropCoords: state.dropCoords || null,
                  })
                  if (!areaCheck.allowed) {
                    showToast('ORDER NOT SERVICE AVAILABLE', 'error')
                    return
                  }
                }
                const list = AMBULANCE_CATALOG[cat] || AMBULANCE_CATALOG.BLS
                setShowBookRouteMap(true)
                setState((p) => ({
                  ...p,
                  selectedCategory: cat,
                  selectedVehicleId: vehicleId || list[0].id,
                  activeTab: 'book',
                }))
                window.history.pushState({ saiseva: true, screen: 'app', tab: 'book' }, '')
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onOpenBedBooking={() => navigate('beds')}
              onDetectGps={detectGps}
              onUpdateLocations={(patch) => {
                setState((p) => ({ ...p, ...patch }))
              }}
            />
          )}

          {state.activeTab === 'book' && (
            <BookAmbulanceScreen
              state={state}
              adminConfig={adminConfig}
              bookedVehicleNames={bookedVehicleNames}
              showRouteMap={showBookRouteMap}
              onBack={() => navigate('home')}
              onUpdateField={(field, val) => setState((p) => ({ ...p, [field]: val }))}
              onSelectCategory={(cat) => {
                const list = AMBULANCE_CATALOG[cat] || AMBULANCE_CATALOG.BLS
                setState((p) => ({
                  ...p,
                  selectedCategory: cat,
                  selectedVehicleId: list[0].id,
                }))
              }}
              onSelectVehicle={(id) => setState((p) => ({ ...p, selectedVehicleId: id }))}
              onToggleAddon={(id) =>
                setState((p) => ({
                  ...p,
                  addons: { ...p.addons, [id]: !p.addons[id] },
                }))
              }
              onChangeAddonField={(field, val) =>
                setState((p) => ({
                  ...p,
                  addons: { ...p.addons, [field]: val },
                }))
              }
              onConfirmBooking={handleConfirmBooking}
            />
          )}

          {state.activeTab === 'beds' && (
            <BedBookingScreen
              onBack={() => navigate('home')}
              onConfirmBed={handleConfirmBed}
              showToast={showToast}
              dynamicHospitals={hospitals}
              bookedVehicleNames={bookedVehicleNames}
            />
          )}

          {state.activeTab === 'tracking' && (
            <LiveTrackingScreen
              booking={state.activeBooking}
              completedBooking={state.lastCompletedBooking}
              linkedBedRequest={
                state.activeBooking?.linkedBedId
                  ? hospitalRequests.find(
                      (r) =>
                        r.id === state.activeBooking.linkedBedId ||
                        r.bookingId === state.activeBooking.linkedBedId
                    ) || null
                  : null
              }
              customerName={state.user?.name || 'Customer'}
              onOpenLiveNav={() => setCustNavOpen(true)}
              onRespondRentalOffer={async (decision, offer, rejectReason = '') => {
                if (!state.activeBooking?.id || quoteActionBusyRef.current) return
                quoteActionBusyRef.current = true
                setQuoteActionBusy(true)
                try {
                  const res = await respondToRentalFareOffer(
                    state.activeBooking.id,
                    decision,
                    offer,
                    rejectReason
                  )
                  if (!res.ok) {
                    showToast(res.error || 'Could not respond to fare offer', 'error')
                    return
                  }
                  if (offer?.offerId) markQuoteOfferHandled(offer.offerId)
                  if (decision === 'accept') {
                    playAlertTone('booking_confirmed')
                    const ts = Date.now()
                    setState((p) => ({
                      ...p,
                      activeTab: 'tracking',
                      activeBooking: p.activeBooking
                        ? {
                            ...p.activeBooking,
                            fare: res.fare,
                            agreedFare: res.fare,
                            dropOtp: res.dropOtp || p.activeBooking.dropOtp || null,
                            status: 'Accepted',
                            stage: 'on_way',
                            autoOpenMapTs: ts,
                            driverAssigned: true,
                            driverId: offer.driverId,
                            driverName: offer.driverName,
                            driverPhone: maskToVirtualPhone(offer.driverMobile),
                            vehicleModel: offer.vehicleModel,
                            vehicleNumber: offer.vehicleNumber,
                            rentalFareOffer: { ...offer, status: 'accepted' },
                          }
                        : null,
                    }))
                    setCustNavOpen(true)
                    showToast(`DEAL DONE (₹${res.fare})! Driver ${offer.driverName} confirmed — Live Map opened.`, 'success')
                  } else {
                    setState((p) => ({
                      ...p,
                      activeBooking: p.activeBooking
                        ? {
                            ...p.activeBooking,
                            status: 'Pending Fare Offer',
                            rentalFareOffer: {
                              ...offer,
                              status: 'rejected',
                              rejectReason,
                            },
                          }
                        : null,
                    }))
                    showToast('Offer rejected & reason sent to driver.', 'info')
                  }
                } finally {
                  quoteActionBusyRef.current = false
                  setQuoteActionBusy(false)
                }
              }}
              onSubmitRating={(bookingId, stars, feedback = '') => {
                setState((p) => {
                  const rated = p.bookings.find((b) => b.id === bookingId)
                  if (rated?.ratingGiven) return p // prevent duplicate ratings for same trip!
                  if (rated) syncCustomerBooking(p.user, { ...rated, ratingGiven: stars })
                  upsertBookingTelemetry(bookingId, {
                    customerToDriverRating: Number(stars),
                    customerToDriverFeedback: String(feedback || '').trim(),
                    customerRatedAt: Date.now(),
                  })
                  return {
                    ...p,
                    bookings: p.bookings.map((b) =>
                      b.id === bookingId
                        ? { ...b, ratingGiven: stars, ratingFeedback: String(feedback || '').trim() }
                        : b
                    ),
                  }
                })
                showToast(`Thank you for rating ${stars} ★!`, 'success')
              }}
              onCancelBooking={(booking, reason = '') => {
                addClosedOrderId(booking.id)
                const cancelled = {
                  ...booking,
                  dateLabel: 'Today, Just now',
                  paymentMode: 'Cancelled by user',
                  status: 'Cancelled',
                  stage: 'cancelled',
                  cancelReason: String(reason || '').trim(),
                  ratingGiven: null,
                }
                setState((p) => ({
                  ...p,
                  activeBooking: null,
                  lastCompletedBooking: null,
                  bookings: [cancelled, ...p.bookings.filter((b) => b.id !== cancelled.id)],
                  activeTab: 'bookings',
                }))
                cancelBookingWithReason(booking.id, reason, 'customer')
                syncCustomerBooking(state.user, cancelled)
                // Also cancel any matching Waiting hospital request so auto-forward stops
                const nextReqs = hospitalRequests.map((r) =>
                  r.id === booking.id || r.bookingId === booking.id
                    ? { ...r, status: 'Cancelled', updatedAt: Date.now() }
                    : r
                )
                setHospitalRequests(nextReqs)
                saveHospitalRequests(nextReqs)
                showToast('Booking cancelled & reason sent to Driver.', 'info')
              }}
              onCallDriver={(number, name) => setActiveCall({ number, name })}
              onOpenSos={() => setActiveCall({ number: SOS_NUMBER, name: 'Emergency SOS 112' })}
              onDoneToHome={() =>
                setState((p) => ({ ...p, lastCompletedBooking: null, activeTab: 'home' }))
              }
            />
          )}

          {state.activeTab === 'bookings' && (
            <CustomerBookingsScreen
              state={state}
              hospitalRequests={hospitalRequests}
              onVerifyHospitalOtp={async (reqObj, enteredOtp) => {
                const clean = String(enteredOtp || '').trim()
                const expected = String(reqObj.admissionOtp || '').trim()
                if (!clean || clean !== expected) {
                  showToast('Invalid Hospital OTP — please enter the exact 4-digit OTP.', 'error')
                  return false
                }
                const nextReqs = hospitalRequests.map((r) =>
                  r.id === reqObj.id
                    ? {
                        ...r,
                        customerOtpVerified: true,
                        customerOtpVerifiedAt: Date.now(),
                        // Legacy compatibility: full otpVerified only becomes true once Hospital also matches OTP
                        otpVerified: Boolean(r.hospitalOtpVerified),
                        status: r.hospitalOtpVerified
                          ? 'Admitted'
                          : r.status === 'Accepted'
                          ? 'Accepted'
                          : r.status,
                      }
                    : r
                )
                setHospitalRequests(nextReqs)
                await saveHospitalRequests(nextReqs)
                playAlertTone('booking_confirmed')
                showToast('Customer OTP Verified! Ab Hospital Desk par yahi 4-digit OTP match karwayein.', 'success')
                return true
              }}
              onResendHospitalOtp={async (reqObj) => {
                const freshOtp = String(Math.floor(1000 + Math.random() * 9000))
                const nextReqs = hospitalRequests.map((r) =>
                  r.id === reqObj.id
                    ? {
                        ...r,
                        admissionOtp: freshOtp,
                        customerOtpVerified: false,
                        hospitalOtpVerified: false,
                        otpVerified: false,
                      }
                    : r
                )
                setHospitalRequests(nextReqs)
                await saveHospitalRequests(nextReqs)
                showToast(`New Hospital OTP generated: ${freshOtp}`, 'info')
              }}
              onCancelBooking={async (booking, reason, liveReq) => {
                const now = Date.now()
                const cancelledObj = {
                  ...booking,
                  status: 'Cancelled',
                  stage: 'cancelled',
                  cancelReason: reason,
                }
                setState((p) => ({
                  ...p,
                  activeBooking: p.activeBooking?.id === booking.id ? null : p.activeBooking,
                  bookings: p.bookings.some((x) => x.id === booking.id)
                    ? p.bookings.map((x) => (x.id === booking.id ? cancelledObj : x))
                    : [cancelledObj, ...p.bookings],
                }))
                await Promise.all([
                  updateBookingDispatchState(booking.id, {
                    status: 'Cancelled',
                    stage: 'cancelled',
                  }),
                  upsertBookingTelemetry(booking.id, {
                    cancelReason: reason,
                    cancelledBy: 'customer',
                    cancelledByName: state.user?.name || 'Customer',
                    cancelledAt: now,
                    bookingTimelineStatus: `Cancelled by Customer: ${reason}`,
                  }),
                ])
                if (liveReq?.id || booking.kind !== 'Ambulance') {
                  const nextReqs = hospitalRequests.map((r) =>
                    r.id === liveReq?.id || r.bookingId === booking.id || r.id === booking.id
                      ? {
                          ...r,
                          status: 'Cancelled',
                          cancelledBy: 'customer',
                          cancelReason: reason,
                          updatedAt: now,
                        }
                      : r
                  )
                  setHospitalRequests(nextReqs)
                  await saveHospitalRequests(nextReqs)
                }
                playAlertTone('order_cancelled')
                showToast(`Booking ${booking.id} cancelled!`, 'info')
              }}
              onCallVirtual={(callInfo) => setActiveCall(callInfo)}
              onOpenBook={() => navigate('book')}
              onShowPassToast={() =>
                showToast('Sai Seva Care Pass activated — 15% Priority Discount!', 'success')
              }
            />
          )}

          {state.activeTab === 'wallet' && (
            <CustomerWalletScreen
              state={state}
              withdrawalRequests={(adminConfig?.withdrawalRequests || []).filter(
                (w) =>
                  w.requesterType === 'Customer' &&
                  (w.customerId === getCustomerId(state.user) ||
                    (state.user?.mobile && w.mobile === state.user.mobile))
              )}
              onWithdrawRequest={async (reqData) => {
                const res = await submitCustomerWithdrawalRequest(
                  { ...state.user, id: getCustomerId(state.user) },
                  reqData
                )
                if (!res.ok) {
                  showToast(res.error || 'Could not submit withdrawal request', 'error')
                  return res
                }
                setAdminConfig((prev) => ({
                  ...(prev || {}),
                  withdrawalRequests: [res.request, ...(prev?.withdrawalRequests || [])],
                }))
                showToast(`Withdrawal request ${res.request.id} sent to Admin Panel!`, 'success')
                return res
              }}
              onAddMoney={(amt) => {
                const txn = {
                  id: `CTX-${Math.floor(100 + Math.random() * 900)}`,
                  date: 'Today',
                  title: 'Added Money via UPI',
                  type: 'credit',
                  amount: amt,
                }
                setState((p) => ({
                  ...p,
                  walletBalance: p.walletBalance + amt,
                  transactions: [txn, ...p.transactions],
                }))
                syncWalletTransaction('customer', getCustomerId(state.user), txn)
                showToast(`₹${amt} added to wallet!`, 'success')
              }}
            />
          )}

          {state.activeTab === 'account' && (
            <CustomerAccountScreen
              state={state}
              onUpdateEmergencyContact={(num) => {
                setState((p) => ({ ...p, user: { ...p.user, emergencyContact: num } }))
                showToast('Emergency contact saved!', 'success')
              }}
              onUpdateProfile={(profileForm) => {
                setState((p) => ({
                  ...p,
                  user: { ...p.user, ...profileForm },
                }))
                showToast('Profile updated!', 'success')
              }}
              onSelectSavedPlace={(addr) => {
                setState((p) => ({ ...p, dropAddress: addr, activeTab: 'home' }))
                showToast(`Drop set to ${addr}`, 'success')
              }}
              onNavigate={navigate}
              onCallSupport={() =>
                setActiveCall({ number: HELPLINE_NUMBER, name: 'Sai Seva Helpline' })
              }
              onLogout={async () => {
                await signOutPortalSession()
                try {
                  localStorage.removeItem(CUSTOMER_STORAGE_KEY)
                } catch {
                  // ignore
                }
                setState({ ...INITIAL_CUSTOMER_STATE, screen: 'splash' })
                showToast('Logged out securely', 'info')
              }}
            />
          )}
        </main>

        {/* Bottom 4-Tab Nav (safe-area & 320px-friendly) */}
        <nav className="saiseva-bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-slate-200 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-4 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
          {bottomTabs.map((tab) => {
            const Icon = tab.icon
            const active = state.activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`py-1 px-0.5 min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer ${
                  active ? 'text-[#16A34A]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold">{tab.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <SaiSevaLogo size="sm" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>
            <div className="flex-1 p-3 space-y-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon
                const active = state.activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm font-semibold cursor-pointer ${
                      active ? 'bg-[#16A34A] text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                )
              })}
            </div>
            <div className="p-4 border-t border-slate-100 flex justify-between text-xs font-bold">
              <a href="../" className="text-slate-600">
                Driver Portal
              </a>
              <a href="./admin/" className="text-green-700">
                Admin Panel →
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Call Overlay */}
      {activeCall && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 text-white rounded-3xl max-w-xs w-full p-6 text-center space-y-5 border border-slate-700 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-green-600 mx-auto flex items-center justify-center animate-pulse-ring">
              <PhoneCall className="w-8 h-8" />
            </div>
            <div>
              <div className="text-xs font-semibold text-lime-300 uppercase tracking-wider">
                {String(activeCall.number || '').includes('XX')
                  ? 'Virtual Masked Bridge Call'
                  : 'Connecting Call'}
              </div>
              <div className="font-display text-xl font-bold mt-1">{activeCall.name}</div>
              <div className="text-base font-extrabold text-white mt-0.5 font-mono">
                {activeCall.number}
              </div>
              {String(activeCall.number || '').includes('XX') && (
                <div className="text-[10px] text-slate-300 mt-1">
                  Personal phone numbers hidden • Connecting via Helpline Bridge
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <a
                href={`tel:${
                  String(activeCall.number || '').includes('XX') ? HELPLINE_NUMBER : activeCall.number
                }`}
                className="flex-1 py-3 rounded-2xl bg-green-600 hover:bg-green-700 text-white font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4" />
                Dial Now
              </a>
              <button
                type="button"
                onClick={() => setActiveCall(null)}
                className="flex-1 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                End
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Driver Price Quote Approval Modal Popup (EXACTLY ONCE per offerId) */}
      {state.activeBooking?.rentalFareOffer?.status === 'pending_customer_approval' &&
        !dismissedQuoteIds.has(String(state.activeBooking?.rentalFareOffer?.offerId || '')) && (
        <div className="saiseva-modal-overlay fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="saiseva-modal-scroll relative bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-amber-400 space-y-4">
            <button
              type="button"
              onClick={() => markQuoteOfferHandled(state.activeBooking?.rentalFareOffer?.offerId)}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              aria-label="Close Quote Popup"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="text-center space-y-1">
              <span className="inline-flex px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold uppercase tracking-wider">
                Driver Price Quote Received
              </span>
              <h3 className="font-display text-xl font-extrabold text-slate-900">
                Approve Driver Price
              </h3>
              <p className="text-xs text-slate-500">
                {state.activeBooking.rentalFareOffer.driverName} •{' '}
                {state.activeBooking.rentalFareOffer.vehicleModel} (
                {state.activeBooking.rentalFareOffer.vehicleNumber})
              </p>
            </div>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-1">
              <div className="text-xs font-bold text-emerald-800">
                Total Distance: {state.activeBooking.distanceKm} km
              </div>
              <div className="font-display text-4xl font-extrabold text-green-700">
                ₹{Number(state.activeBooking.rentalFareOffer.offeredFare || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-slate-600">
                {state.activeBooking.pickup} → {state.activeBooking.drop}
              </div>
            </div>

            {!popupRejectReasonOpen ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={quoteActionBusy}
                  onClick={async () => {
                    if (quoteActionBusyRef.current || quoteActionBusy) return
                    quoteActionBusyRef.current = true
                    setQuoteActionBusy(true)
                    try {
                      const offer = state.activeBooking.rentalFareOffer
                      const res = await respondToRentalFareOffer(state.activeBooking.id, 'accept', offer)
                      if (!res.ok) {
                        showToast(res.error || 'Could not accept quote', 'error')
                        return
                      }
                      if (offer?.offerId) markQuoteOfferHandled(offer.offerId)
                      playAlertTone('booking_confirmed')
                      const ts = Date.now()
                      setState((p) => ({
                        ...p,
                        activeTab: 'tracking',
                        activeBooking: p.activeBooking
                          ? {
                              ...p.activeBooking,
                              fare: res.fare,
                              agreedFare: res.fare,
                              dropOtp: res.dropOtp || p.activeBooking.dropOtp || null,
                              status: 'Accepted',
                              stage: 'on_way',
                              autoOpenMapTs: ts,
                              driverAssigned: true,
                              driverId: offer.driverId,
                              driverName: offer.driverName,
                              driverPhone: maskToVirtualPhone(offer.driverMobile),
                              vehicleModel: offer.vehicleModel,
                              vehicleNumber: offer.vehicleNumber,
                              rentalFareOffer: { ...offer, status: 'accepted' },
                            }
                          : null,
                      }))
                      setCustNavOpen(true)
                      showToast(`Booking Successful (₹${res.fare})! Driver is Coming — Live Map opened.`, 'success')
                    } finally {
                      quoteActionBusyRef.current = false
                      setQuoteActionBusy(false)
                    }
                  }}
                  className="py-3.5 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
                >
                  {quoteActionBusy ? 'Please wait...' : 'Done / Approve'}
                </button>
                <button
                  type="button"
                  disabled={quoteActionBusy}
                  onClick={() => {
                    setPopupRejectReason('')
                    setPopupRejectError('')
                    setPopupRejectReasonOpen(true)
                  }}
                  className="py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
                >
                  REJECT
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <label className="text-xs font-extrabold text-slate-800 block">
                  Reject करने का कारण लिखें (Mandatory) *
                </label>
                <textarea
                  rows={2}
                  value={popupRejectReason}
                  onChange={(e) => {
                    setPopupRejectReason(e.target.value)
                    setPopupRejectError('')
                  }}
                  placeholder="e.g. Price too high / Need lower fare..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:border-red-500 resize-none"
                />
                {popupRejectError && (
                  <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
                    {popupRejectError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPopupRejectReasonOpen(false)}
                    className="py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={quoteActionBusy}
                    onClick={async () => {
                      const clean = popupRejectReason.trim()
                      if (clean.length < 2) {
                        setPopupRejectError('Please enter a reason to reject.')
                        return
                      }
                      if (quoteActionBusyRef.current || quoteActionBusy) return
                      quoteActionBusyRef.current = true
                      setQuoteActionBusy(true)
                      try {
                        const offer = state.activeBooking.rentalFareOffer
                        const res = await respondToRentalFareOffer(
                          state.activeBooking.id,
                          'reject',
                          offer,
                          clean
                        )
                        if (!res.ok) {
                          showToast(res.error || 'Could not reject quote', 'error')
                          return
                        }
                        if (offer?.offerId) markQuoteOfferHandled(offer.offerId)
                        setPopupRejectReasonOpen(false)
                        setPopupRejectReason('')
                        setState((p) => ({
                          ...p,
                          activeBooking: p.activeBooking
                            ? {
                                ...p.activeBooking,
                                status: 'Pending Fare Offer',
                                rentalFareOffer: {
                                  ...offer,
                                  status: 'rejected',
                                  rejectReason: clean,
                                },
                              }
                            : null,
                        }))
                        showToast('Offer rejected & reason sent to driver.', 'info')
                      } finally {
                        quoteActionBusyRef.current = false
                        setQuoteActionBusy(false)
                      }
                    }}
                    className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-60"
                  >
                    {quoteActionBusy ? 'Sending...' : 'Submit Reject'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Automatic Full-Screen Live Driver Tracking Modal (Opens on Deal Done / Accept & Reopen) */}
      {state.activeBooking && state.activeBooking.driverAssigned && (
        <InAppNavigationModal
          open={custNavOpen}
          onClose={() => setCustNavOpen(false)}
          role="customer"
          title={
            state.activeBooking.stage === 'in_trip'
              ? 'Live Trip Tracking to Destination'
              : 'Live Driver Tracking to Pickup'
          }
          origin={
            state.activeBooking.driverLiveCoords
              ? `${state.activeBooking.driverLiveCoords.lat},${state.activeBooking.driverLiveCoords.lng}`
              : state.activeBooking.pickup || ''
          }
          destination={
            state.activeBooking.stage === 'in_trip'
              ? state.activeBooking.drop || ''
              : state.activeBooking.pickup || ''
          }
          originLabel={`${state.activeBooking.driverName || 'Driver'} (Live)`}
          destinationLabel={
            state.activeBooking.stage === 'in_trip'
              ? state.activeBooking.drop
              : state.activeBooking.pickup
          }
          driverLiveCoords={state.activeBooking.driverLiveCoords || null}
          destinationCoords={
            state.activeBooking.stage === 'in_trip'
              ? state.activeBooking.dropCoords || null
              : state.activeBooking.pickupCoords || null
          }
          distanceKm={state.activeBooking.distanceKm || null}
          gpsStatus={state.activeBooking.driverLiveCoords ? 'live' : 'searching'}
          isOffline={!isOnlineNet}
          lastUpdatedAt={state.activeBooking.driverGpsAt || null}
          isInTrip={state.activeBooking.stage === 'in_trip'}
        />
      )}

      {/* Driver Cancelled Order Popup Modal */}
      {cancelledPopup && (
        <div className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 text-center shadow-2xl border-2 border-red-500 space-y-4">
            <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 mx-auto flex items-center justify-center">
              <ShieldAlert className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-2xl font-extrabold text-red-600">
                Your Order Cancelled
              </h3>
              <p className="text-xs font-semibold text-slate-600">
                Booking ID: <strong>{cancelledPopup.id}</strong> was cancelled by{' '}
                {cancelledPopup.driverName}. Please book another ambulance if needed.
              </p>
              {cancelledPopup.reason && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-left text-xs mt-2">
                  <span className="text-[10px] font-extrabold uppercase text-red-700 block">
                    Cancellation Reason
                  </span>
                  <span className="font-bold text-slate-900 break-words">
                    {cancelledPopup.reason}
                  </span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setCancelledPopup(null)
                navigate('home')
              }}
              className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-black text-white font-extrabold text-sm cursor-pointer"
            >
              OK, Back to Home
            </button>
          </div>
        </div>
      )}

      <CustomerToast toast={toast} />
    </div>
  )
}

function CustomerToast({ toast }) {
  if (!toast) return null
  const styles =
    toast.type === 'error'
      ? 'bg-red-600 text-white'
      : toast.type === 'info'
      ? 'bg-slate-900 text-white'
      : 'bg-[#16A34A] text-white'

  return (
    <div className="fixed top-5 right-5 z-[60] max-w-xs">
      <div className={`px-4 py-3 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2 ${styles}`}>
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>{toast.message}</span>
      </div>
    </div>
  )
}
