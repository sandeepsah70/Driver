import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  KeyRound,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  PhoneCall,
  Route,
  Send,
  Share2,
  ShieldAlert,
  Siren,
  Star,
  User,
} from 'lucide-react'
import { AmbulanceIllustration } from './BrandAssets'
import { GoogleLiveAmbulanceMap, InAppNavigationModal, calcRoadKm, parseOrLookupLocalCoords } from './CityMap'
import { buildInvoiceText, downloadTripInvoice, shareTripInvoice } from '../lib/invoiceUtils'
import {
  appendBookingChatMessage,
  fetchBookingTelemetry,
  upsertBookingTelemetry,
} from '../lib/supabaseClient'

/**
 * Interactive Slide-to-Start-Trip Slider:
 * Unlocked ONLY after Customer OTP is verified on the server.
 */
function StartTripSlider({ onSlideConfirm, disabled = false }) {
  const trackRef = useRef(null)
  const draggingRef = useRef(false)
  const confirmedRef = useRef(false)
  const [dragPct, setDragPct] = useState(0)
  const [confirmed, setConfirmed] = useState(false)

  const updateFromClientX = (clientX) => {
    if (!trackRef.current || confirmedRef.current || disabled) return
    const rect = trackRef.current.getBoundingClientRect()
    const thumbW = 48
    const maxTravel = Math.max(1, rect.width - thumbW - 8)
    const raw = clientX - rect.left - thumbW / 2 - 4
    const pct = Math.max(0, Math.min(100, (raw / maxTravel) * 100))
    setDragPct(pct)
    if (pct >= 84 && !confirmedRef.current) {
      confirmedRef.current = true
      draggingRef.current = false
      setConfirmed(true)
      setDragPct(100)
      onSlideConfirm?.()
    }
  }

  return (
    <div
      ref={trackRef}
      onPointerMove={(e) => {
        if (draggingRef.current) updateFromClientX(e.clientX)
      }}
      onPointerUp={() => {
        if (!confirmedRef.current) setDragPct(0)
        draggingRef.current = false
      }}
      onPointerCancel={() => {
        if (!confirmedRef.current) setDragPct(0)
        draggingRef.current = false
      }}
      className="relative w-full h-14 rounded-2xl bg-[#129458] overflow-hidden select-none touch-none shadow-md flex items-center"
    >
      <div
        className="absolute inset-y-0 left-0 bg-[#0C7B48] transition-all duration-75"
        style={{ width: `${Math.max(12, dragPct)}%` }}
      />
      <div className="relative z-10 w-full flex items-center justify-center gap-2 font-display font-extrabold text-xs sm:text-sm text-white tracking-wide pointer-events-none pl-10">
        <span>{confirmed ? 'Starting Trip (Ongoing)...' : 'Slide to Start Trip'}</span>
        {!confirmed && <span className="text-white/60 text-lg leading-none">››</span>}
      </div>
      <button
        type="button"
        aria-label="Slide to Start Trip"
        onPointerDown={(e) => {
          if (disabled || confirmedRef.current) return
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId)
          } catch {
            // ignore synthetic pointer events
          }
          draggingRef.current = true
        }}
        onClick={() => {
          if (!disabled && !confirmedRef.current && dragPct >= 50) {
            confirmedRef.current = true
            setConfirmed(true)
            setDragPct(100)
            onSlideConfirm?.()
          }
        }}
        style={{
          left: `calc(4px + ${(dragPct / 100).toFixed(4)} * (100% - 56px))`,
        }}
        className="absolute top-1 bottom-1 w-12 rounded-xl bg-white hover:bg-[#E6F4EA] text-[#1E1E1E] shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing z-20"
      >
        {confirmed ? <Check className="w-5 h-5 stroke-[3] text-[#129458]" /> : <ArrowRight className="w-5 h-5" />}
      </button>
    </div>
  )
}

export function InquiryDetailsScreen({
  inquiry,
  sentQuote = null,
  quoteSendingBusy = false,
  onBack,
  onSendQuote,
  onAccept,
  onReject,
  onCall,
}) {
  const [quoteAmt, setQuoteAmt] = useState(() => String(sentQuote?.offeredFare ?? inquiry?.fare ?? ''))
  if (!inquiry) {
    return (
      <div className="bg-white rounded-2xl p-6 text-center space-y-3 border border-slate-200">
        <p className="text-sm text-slate-600">No inquiry selected.</p>
        <button
          onClick={onBack}
          className="px-4 py-2 rounded-xl bg-green-600 text-white text-xs font-bold cursor-pointer"
        >
          Back to Trips
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Booking Details
        </button>
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          ID: {inquiry.id}
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col items-center">
          <AmbulanceIllustration className="w-56 h-28" sirenOn />
          <div className="mt-2 flex items-center gap-2 flex-wrap justify-center">
            <span className="px-4 py-1 rounded-full bg-[#16A34A] text-white text-xs font-bold">
              {inquiry.serviceType}
            </span>
            {inquiry.bookingType === 'Outstation' && (
              <span className="px-3 py-1 rounded-full bg-indigo-600 text-white text-xs font-bold">
                OUTSTATION • {inquiry.tripMode}
              </span>
            )}
          </div>
        </div>

        {inquiry.scheduleLabel && (
          <div className="px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-100 text-xs font-semibold text-indigo-800 flex items-center gap-2">
            <Route className="w-4 h-4 shrink-0" />
            <span>{inquiry.scheduleLabel}</span>
          </div>
        )}

        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-xl px-3.5 py-2.5">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Customer / Patient</div>
              <div className="text-sm font-extrabold text-slate-900">
                {inquiry.patientName || 'Patient'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {inquiry.category && (
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-bold">
                  {inquiry.category}
                </span>
              )}
              {inquiry.paymentMode && (
                <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 text-[11px] font-bold">
                  {inquiry.paymentMode}
                </span>
              )}
              {Number(inquiry.shiftingBoys || 0) > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 text-[11px] font-bold">
                  +{inquiry.shiftingBoys} Shifting Boy(s)
                </span>
              )}
              {inquiry.freezerBox && (
                <span className="px-2.5 py-1 rounded-lg bg-cyan-50 text-cyan-800 text-[11px] font-bold">
                  Freezer Box
                </span>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-slate-400">Customer Pickup Location</div>
              <div className="text-sm font-bold text-slate-900">{inquiry.pickup}</div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-slate-400">Customer Destination Location</div>
              <div className="text-sm font-bold text-slate-900">{inquiry.drop}</div>
            </div>
          </div>

          <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700">
            <span>Total Distance: {inquiry.distanceKm} km</span>
            <span>Est. Time: {inquiry.etaMin} min</span>
            <span className="text-green-700 text-sm">₹{inquiry.fare}</span>
          </div>
        </div>

      {/* Prominent Customer Requirement Message (Hidden if empty) */}
      {String(inquiry.customerNotes || '').trim() && (
        <div className="rounded-xl bg-amber-50 border-2 border-amber-400 p-3 space-y-0.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
            Customer Requirement
          </div>
          <div className="text-sm font-bold text-slate-900 break-words">
            {inquiry.customerNotes}
          </div>
        </div>
      )}

      {/* Rental Hours / Patient Age Highlights */}
      {(Number(inquiry.rentalHours || 0) > 0 ||
        (inquiry.patientAge !== null && inquiry.patientAge !== undefined && String(inquiry.patientAge).trim() !== '')) && (
        <div className="flex flex-wrap gap-2">
          {Number(inquiry.rentalHours || 0) > 0 && (
            <span className="px-3 py-1 rounded-xl bg-blue-100 text-blue-900 text-xs font-extrabold">
              Rental: {inquiry.rentalHours} Hours • {inquiry.distanceKm} km
            </span>
          )}
          {inquiry.patientAge !== null &&
            inquiry.patientAge !== undefined &&
            String(inquiry.patientAge).trim() !== '' && (
              <span className="px-3 py-1 rounded-xl bg-rose-100 text-rose-900 text-xs font-extrabold">
                Patient Age: {inquiry.patientAge} yrs • {inquiry.serviceType}
              </span>
            )}
        </div>
      )}

      {/* All Selected Services & Add-ons (Zero details omitted) */}
      {Array.isArray(inquiry.addonsList) && inquiry.addonsList.filter((a) => a.key !== 'notes').length > 0 && (
        <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-3 space-y-1.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
            Selected Services ({inquiry.addonsList.filter((a) => a.key !== 'notes').length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {inquiry.addonsList
              .filter((a) => a.key !== 'notes')
              .map((a) => (
                <span
                  key={a.key}
                  className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-xs font-bold text-slate-800"
                >
                  {a.label}
                  {a.qty > 1 ? ` ×${a.qty}` : ''}
                  {a.price > 0 ? ` (₹${a.price})` : ''}
                </span>
              ))}
          </div>
        </div>
      )}

      {/* Masked Virtual Number Box */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-400">Customer Virtual Number</div>
            <div className="text-sm font-bold text-slate-900">{inquiry.virtualNumber}</div>
          </div>
          <button
            type="button"
            onClick={() => onCall(inquiry.virtualNumber, inquiry.patientName)}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5" />
            Call Customer
          </button>
        </div>

        {sentQuote?.status === 'pending_customer_approval' ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold">
                <Check className="w-3.5 h-3.5" /> Sent Successfully (₹{Number(sentQuote.offeredFare).toLocaleString('en-IN')})
              </span>
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
                Approval Pending
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                min="100"
                value={quoteAmt}
                onChange={(e) => setQuoteAmt(e.target.value)}
                placeholder="Update Quote (₹)"
                className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-extrabold outline-none"
              />
              <button
                type="button"
                disabled={quoteSendingBusy}
                onClick={() => (onSendQuote ? onSendQuote(inquiry, Number(quoteAmt || inquiry.fare || 0)) : onAccept(inquiry))}
                className="px-4 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs cursor-pointer disabled:opacity-60"
              >
                {quoteSendingBusy ? 'Sending...' : 'Re-send'}
              </button>
              <button
                type="button"
                onClick={() => onReject(inquiry.id)}
                className="px-3 py-2.5 rounded-xl bg-red-50 text-red-700 border border-red-200 font-bold text-xs cursor-pointer"
              >
                Reject
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 pt-1">
            {sentQuote?.status === 'rejected' && (
              <div className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-800 space-y-0.5">
                <div>Customer rejected ₹{sentQuote.offeredFare} quote — Send a revised quote below.</div>
                {sentQuote.rejectReason && (
                  <div className="text-rose-950">Reason: <strong>{sentQuote.rejectReason}</strong></div>
                )}
              </div>
            )}
            {onSendQuote && (
              <input
                type="number"
                min="100"
                value={quoteAmt}
                onChange={(e) => setQuoteAmt(e.target.value)}
                placeholder="Enter Your Price Quote (₹)"
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-emerald-400 text-center text-base font-extrabold outline-none focus:border-green-600"
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onReject(inquiry.id)}
                className="py-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-sm border border-red-200 cursor-pointer"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={quoteSendingBusy}
                onClick={() => (onSendQuote ? onSendQuote(inquiry, Number(quoteAmt || inquiry.fare || 0)) : onAccept(inquiry))}
                className="py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
              >
                <Navigation className="w-4 h-4" />
                {quoteSendingBusy ? 'Sending...' : onSendQuote ? 'Send Price Quote' : 'Accept Booking'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function ActiveNavigationScreen({
  trip,
  driverName = 'Verified Driver',
  liveCoords = null,
  gpsStatus = 'live',
  lastGpsAt = null,
  sirenActive,
  onToggleSiren,
  onMarkArrived,
  onVerifyOtp,
  onVerifyDropOtp,
  onSlideStartTrip,
  onCancelTrip,
  onEndTrip,
  onCall,
  onOpenSos,
  onBackHome,
}) {
  const [viewMode, setViewMode] = useState('map') // 'map' | 'details'
  const [progress, setProgress] = useState(() => (trip?.tripStarted ? 0.35 : 0.14))
  const [otpInput, setOtpInput] = useState('')
  const [verifyingOtp, setVerifyingOtp] = useState(false)
  const [otpError, setOtpError] = useState('')
  const [dropOtpInput, setDropOtpInput] = useState('')
  const [verifyingDropOtp, setVerifyingDropOtp] = useState(false)
  const [dropOtpError, setDropOtpError] = useState('')
  const [cancelTripModalOpen, setCancelTripModalOpen] = useState(false)
  const [driverCancelReason, setDriverCancelReason] = useState('')
  const [driverCancelError, setDriverCancelError] = useState('')
  const [chatOpen, setChatOpen] = useState(false)
  const [chatText, setChatText] = useState('')
  const [chatMessages, setChatMessages] = useState([])
  const [routeMetrics, setRouteMetrics] = useState(null)
  const [inAppNavOpen, setInAppNavOpen] = useState(false)
  const autoOpenedMapForRef = useRef('')
  const latestDriverCoordsRef = useRef(null)
  const [isOfflineNet, setIsOfflineNet] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  )

  useEffect(() => {
    const on = () => setIsOfflineNet(false)
    const off = () => setIsOfflineNet(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  // Auto-open live in-app turn-by-turn navigation on Deal Done, after Pickup OTP verification, Trip Start, OR app reopen
  useEffect(() => {
    if (!trip?.id) return
    const key = `${trip.id}:${trip?.autoOpenMapTs || 'restore'}:${trip?.otpVerified ? 'otp' : 'pre'}:${trip?.tripStarted ? 'go' : 'wait'}`
    if (autoOpenedMapForRef.current !== key) {
      autoOpenedMapForRef.current = key
      setViewMode('map')
      setInAppNavOpen(true)
    }
  }, [trip?.id, trip?.autoOpenMapTs, trip?.otpVerified, trip?.tripStarted])

  const fromCoords = parseOrLookupLocalCoords(trip?.pickup, { lat: 22.7196, lng: 75.8577 })
  const toCoords = parseOrLookupLocalCoords(trip?.drop, { lat: 22.7533, lng: 75.8937 })

  // Smooth GPS movement along route & real-time telemetry broadcast to Customer Google Map
  useEffect(() => {
    if (!trip?.id) return
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (trip.tripStarted) {
          return prev >= 0.96 ? 0.96 : +(prev + 0.02).toFixed(3)
        }
        if (trip.arrivedAtPickup || trip.otpVerified) {
          return 0.02
        }
        return prev >= 0.18 ? 0.04 : +(prev + 0.02).toFixed(3)
      })
    }, 1800)
    return () => window.clearInterval(timer)
  }, [trip?.id, trip?.tripStarted, trip?.arrivedAtPickup, trip?.otpVerified])

  const realGpsNearPickup =
    liveCoords?.lat && liveCoords?.lng && calcRoadKm(liveCoords, fromCoords) <= 80

  const computedDriverCoords = trip
    ? trip.tripStarted
      ? {
          lat: Number((fromCoords.lat + (toCoords.lat - fromCoords.lat) * progress).toFixed(6)),
          lng: Number((fromCoords.lng + (toCoords.lng - fromCoords.lng) * progress).toFixed(6)),
        }
      : trip.arrivedAtPickup || trip.otpVerified
      ? { lat: fromCoords.lat, lng: fromCoords.lng }
      : realGpsNearPickup
      ? liveCoords
      : {
          lat: Number((fromCoords.lat - 0.008 * (1 - progress * 4)).toFixed(6)),
          lng: Number((fromCoords.lng - 0.006 * (1 - progress * 4)).toFixed(6)),
        }
    : null

  latestDriverCoordsRef.current = computedDriverCoords

  const openInAppNavigation = () => {
    setInAppNavOpen(true)
  }

  // Push Driver's live GPS & pull Customer Live Chat on a stable 4.5s interval (no write storm!)
  useEffect(() => {
    if (!trip?.id) return
    let active = true
    const pullChatOnly = async () => {
      const tel = await fetchBookingTelemetry(trip.id)
      if (active && Array.isArray(tel?.chatMessages)) {
        setChatMessages(tel.chatMessages)
      }
    }
    const syncTelemetry = async () => {
      const coords = latestDriverCoordsRef.current
      if (coords) {
        await upsertBookingTelemetry(trip.id, {
          driverCoords: coords,
          driverGpsAt: Date.now(),
        })
      }
      await pullChatOnly()
    }
    syncTelemetry()
    const poll = window.setInterval(syncTelemetry, 4500)
    let bc = null
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('sai_seva_orders_channel')
        bc.onmessage = (ev) => {
          if (ev?.data?.type === 'BOOKING_TELEMETRY' && ev?.data?.id === trip.id) {
            pullChatOnly()
          }
        }
      }
    } catch {
      // ignore
    }
    const onStorage = (e) => {
      if (e.key === 'sai_seva_booking_live_telemetry_v1') pullChatOnly()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      active = false
      window.clearInterval(poll)
      window.removeEventListener('storage', onStorage)
      if (bc) bc.close()
    }
  }, [trip?.id, trip?.arrivedAtPickup, trip?.tripStarted])

  if (!trip) {
    return (
      <div className="bg-white rounded-2xl p-6 text-center space-y-3 border border-slate-200">
        <p className="text-sm text-slate-600">No active trip running right now.</p>
        <button
          onClick={onBackHome}
          className="px-4 py-2 rounded-xl bg-green-600 text-white text-xs font-bold cursor-pointer"
        >
          Back to Home
        </button>
      </div>
    )
  }

  const totalDistanceKm = routeMetrics?.pickupToDropKm || trip.distanceKm
  const remainingKm = trip.tripStarted
    ? Math.max(0.2, totalDistanceKm * (1 - progress)).toFixed(1)
    : (routeMetrics?.driverToPickupKm || 1.2).toFixed(1)

  const handleOtpSubmit = async (e) => {
    e.preventDefault()
    setOtpError('')
    setVerifyingOtp(true)
    try {
      const res = await onVerifyOtp(otpInput.trim())
      if (res && res.ok === false) {
        setOtpError(res.error || 'Invalid OTP! Trip cannot start.')
      } else {
        setOtpInput('')
      }
    } finally {
      setVerifyingOtp(false)
    }
  }

  const handleDropOtpSubmit = async (e) => {
    e.preventDefault()
    setDropOtpError('')
    setVerifyingDropOtp(true)
    try {
      const res = await onVerifyDropOtp?.(dropOtpInput.trim())
      if (res && res.ok === false) {
        setDropOtpError(res.error || 'Invalid Drop OTP! Trip cannot complete.')
      } else {
        setDropOtpInput('')
      }
    } finally {
      setVerifyingDropOtp(false)
    }
  }

  const handleSendChat = async () => {
    if (!chatText.trim()) return
    const text = chatText.trim()
    setChatText('')
    const updated = await appendBookingChatMessage(trip.id, {
      from: 'driver',
      senderName: driverName,
      text,
    })
    if (Array.isArray(updated?.chatMessages)) {
      setChatMessages(updated.chatMessages)
    }
  }

  const statusBadgeText = trip.tripStarted
    ? 'ONGOING • TRIP STARTED'
    : trip.otpVerified
    ? 'OTP VERIFIED • SLIDE TO START'
    : trip.arrivedAtPickup
    ? 'REACHED PICKUP LOCATION'
    : 'GOING TO PICKUP'

  return (
    <div className="space-y-3">
      {/* Top Status + SOS + View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#16A34A] text-white text-xs font-extrabold tracking-wide shadow-sm">
            <span className="w-2 h-2 rounded-full bg-lime-300 animate-ping" />
            {statusBadgeText}
          </div>
          <button
            type="button"
            onClick={onOpenSos}
            className="px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center gap-1 shadow-sm cursor-pointer animate-siren"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            SOS
          </button>
        </div>

        <div className="flex bg-white p-1 rounded-xl border border-slate-200 text-xs font-bold">
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              viewMode === 'map' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Live Google Map
          </button>
          <button
            type="button"
            onClick={() => setViewMode('details')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              viewMode === 'details' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Booking Details
          </button>
        </div>
      </div>

      {/* GPS / Location Permission Warning when device GPS is unavailable */}
      {!liveCoords?.lat && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl px-3.5 py-2.5 text-[11px] font-bold text-amber-900 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
          <span>GPS / Location permission chalu karein taaki Customer ko aapki exact Live Location dikhe.</span>
        </div>
      )}

      {/* Step 1: Mark Reached Pickup Location */}
      {!trip.arrivedAtPickup && !trip.otpVerified && !trip.tripStarted && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-blue-950">
            Driving to Customer Pickup ({remainingKm} km away)
          </div>
          <button
            type="button"
            onClick={onMarkArrived}
            className="px-4 py-2 rounded-xl bg-[#0B5ED7] hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
          >
            Reached Pickup Location
          </button>
        </div>
      )}

      {viewMode === 'map' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <GoogleLiveAmbulanceMap
            pickup={trip.pickup}
            drop={trip.drop}
            driverLiveCoords={computedDriverCoords}
            showNearbySwarm={false}
            animateLoop={false}
            progress={progress}
            onRouteMetrics={setRouteMetrics}
            heightClass="h-68 sm:h-76"
          />

          <div className="px-4 py-2.5 bg-slate-50 border-y border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
            <span>Total Distance: {totalDistanceKm} km</span>
            <span className="text-green-700">
              {trip.tripStarted ? `${remainingKm} km to Destination` : `${remainingKm} km to Pickup`}
            </span>
            <span>Fare: ₹{trip.fare}</span>
          </div>

          {/* In-App Turn-by-Turn Navigation Button (stays inside website) */}
          <div className="px-4 pt-3">
            <button
              type="button"
              onClick={openInAppNavigation}
              className="w-full py-2.5 rounded-xl bg-[#0B5ED7] hover:bg-blue-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs cursor-pointer"
            >
              <Navigation className="w-4 h-4" />
              {trip.tripStarted
                ? 'Navigate to Destination Location'
                : 'Navigate to Pickup Location'}
            </button>
          </div>

          {/* Step 2: Secure Customer OTP Verification — Positioned BELOW the Google Map */}
          {!trip.otpVerified && !trip.tripStarted && (
            <form
              onSubmit={handleOtpSubmit}
              className="mx-4 mt-3 bg-emerald-50/50 rounded-2xl border-2 border-emerald-500 p-4 shadow-sm space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Customer Pickup OTP Verification
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Ask {trip.patientName} for their 4-digit OTP (visible only on Customer App)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <div className="grid grid-cols-4 gap-2 pointer-events-none">
                    {[0, 1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className={`h-12 rounded-xl border-2 flex items-center justify-center font-display text-xl font-extrabold tabular-nums transition ${
                          otpInput[idx]
                            ? 'bg-white border-[#129458] text-[#202124]'
                            : 'bg-white border-[#E8EAED] text-[#9AA0A6]'
                        }`}
                      >
                        {otpInput[idx] || '•'}
                      </div>
                    ))}
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    aria-label="Enter 4-digit Pickup OTP"
                    value={otpInput}
                    onChange={(e) => {
                      setOtpError('')
                      setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                  />
                </div>
                <button
                  type="submit"
                  disabled={verifyingOtp}
                  className="px-5 h-12 rounded-xl bg-[#129458] hover:bg-[#0C7B48] text-white font-extrabold text-xs sm:text-sm shadow-sm cursor-pointer shrink-0"
                >
                  {verifyingOtp ? 'Checking...' : 'Verify OTP'}
                </button>
              </div>

              {otpError && (
                <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                  {otpError}
                </div>
              )}
            </form>
          )}

          {/* Step 3: Start Trip Slider — Positioned BELOW the Google Map */}
          {trip.otpVerified && !trip.tripStarted && (
            <div className="mx-4 mt-3 bg-emerald-50/70 rounded-2xl border-2 border-emerald-500 p-3.5 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Customer Pickup OTP Verified! Slide below to start trip:</span>
              </div>
              <StartTripSlider onSlideConfirm={onSlideStartTrip} />
            </div>
          )}

          {/* Step 4: Separate DROP OTP Verification — Positioned BELOW the Google Map (Point 8) */}
          {trip.tripStarted && !trip.dropOtpVerified && (
            <form
              onSubmit={handleDropOtpSubmit}
              className="mx-4 mt-3 bg-blue-50/60 rounded-2xl border-2 border-blue-500 p-4 shadow-sm space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Customer Drop OTP Verification (Separate OTP)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Ask {trip.patientName} for their 4-digit <strong>Drop OTP</strong> after reaching Destination
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <div className="grid grid-cols-4 gap-2 pointer-events-none">
                    {[0, 1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className={`h-12 rounded-xl border-2 flex items-center justify-center font-display text-xl font-extrabold tabular-nums transition ${
                          dropOtpInput[idx]
                            ? 'bg-white border-blue-600 text-[#202124]'
                            : 'bg-white border-[#E8EAED] text-[#9AA0A6]'
                        }`}
                      >
                        {dropOtpInput[idx] || '•'}
                      </div>
                    ))}
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    aria-label="Enter 4-digit Drop OTP"
                    value={dropOtpInput}
                    onChange={(e) => {
                      setDropOtpError('')
                      setDropOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                  />
                </div>
                <button
                  type="submit"
                  disabled={verifyingDropOtp}
                  className="px-5 h-12 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs sm:text-sm shadow-sm cursor-pointer shrink-0 disabled:opacity-60"
                >
                  {verifyingDropOtp ? 'Checking...' : 'Verify Drop OTP'}
                </button>
              </div>

              {dropOtpError && (
                <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                  {dropOtpError}
                </div>
              )}
            </form>
          )}

          {trip.tripStarted && trip.dropOtpVerified && (
            <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-2xl bg-emerald-50 border-2 border-emerald-500 flex items-center gap-2 text-xs font-extrabold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              Drop OTP Verified! Tap &quot;Complete Trip&quot; below to finish &amp; generate bill.
            </div>
          )}

          {/* Bottom Patient / Trip Card */}
          <div className="p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 border border-slate-200 shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-base text-slate-900 truncate">
                    {trip.patientName}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <span>{trip.rating}</span>
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span className="text-slate-400 truncate">• {trip.serviceType}</span>
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700">
                    Virtual No: {trip.virtualNumber}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setChatOpen((v) => !v)}
                  className="relative w-10 h-10 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 flex items-center justify-center border border-blue-200 cursor-pointer"
                  title="Live Chat with Customer"
                >
                  <MessageCircle className="w-4 h-4" />
                  {chatMessages.length > 0 && (
                    <span className="absolute -top-1 -right-1 px-1.5 rounded-full bg-blue-600 text-white text-[9px] font-extrabold">
                      {chatMessages.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onCall(trip.virtualNumber, trip.patientName)}
                  className="w-10 h-10 rounded-full bg-emerald-50 hover:bg-emerald-100 text-green-700 flex items-center justify-center border border-emerald-200 cursor-pointer"
                  title="Call customer via virtual number"
                >
                  <PhoneCall className="w-4 h-4" />
                </button>
              </div>
            </div>

            {chatOpen && (
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2">
                <div className="text-[11px] font-extrabold text-slate-600">
                  Live Chat with {trip.patientName} (ID: {trip.id})
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1.5 text-xs">
                  {chatMessages.length === 0 ? (
                    <div className="text-slate-400 text-[11px]">
                      Send a quick message to update customer...
                    </div>
                  ) : (
                    chatMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`px-2.5 py-1.5 rounded-lg max-w-[85%] ${
                          m.from === 'driver'
                            ? 'bg-emerald-600 text-white ml-auto'
                            : 'bg-white border border-slate-200 text-slate-800'
                        }`}
                      >
                        <div>{m.text}</div>
                        <div className="text-[9px] opacity-75 mt-0.5">{m.time}</div>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleSendChat()
                      }
                    }}
                    placeholder="Type message to customer..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSendChat}
                    className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Send
                  </button>
                </div>
              </div>
            )}

            <div className="bg-slate-50 rounded-xl p-3 space-y-2 border border-slate-100">
              <div className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-slate-800">
                <span className="w-2.5 h-2.5 rounded-full bg-green-600 shrink-0 mt-1.5" />
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Customer Pickup Location
                  </span>
                  <span>{trip.pickup}</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-slate-800">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 shrink-0 mt-1.5" />
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Customer Destination Location
                  </span>
                  <span>{trip.drop}</span>
                </div>
              </div>
            </div>

            {/* Step 4: Complete Trip button unlocked ONLY after Drop OTP is verified! */}
            {trip.tripStarted ? (
              trip.dropOtpVerified ? (
                <button
                  type="button"
                  onClick={() => onEndTrip(trip)}
                  className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-base shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  Complete Trip • ₹{trip.fare}
                </button>
              ) : (
                <div className="w-full py-3 rounded-xl bg-slate-100 border border-slate-300 text-slate-600 font-bold text-xs text-center">
                  Verify Drop OTP above to unlock Complete Trip
                </div>
              )
            ) : (
              onCancelTrip && (
                <button
                  type="button"
                  onClick={() => {
                    setDriverCancelReason('')
                    setDriverCancelError('')
                    setCancelTripModalOpen(true)
                  }}
                  className="w-full py-2.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 font-bold text-xs cursor-pointer"
                >
                  Cancel Booking (Reason Required)
                </button>
              )
            )}
          </div>
        </div>
      ) : (
        /* Booking Details View */
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-green-600 animate-pulse" />
              {statusBadgeText}
            </span>
          </div>

          <div className="flex justify-center">
            <AmbulanceIllustration className="w-56 h-28" sirenOn={sirenActive} />
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-3 text-xs sm:text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-slate-900">Pickup Location</div>
                <div className="text-slate-600">{trip.pickup}</div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-slate-900">Destination Location</div>
                <div className="text-slate-600">{trip.drop}</div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap justify-between gap-2 font-bold text-slate-800">
              <span>Booking ID: {trip.id}</span>
              <span>Total Distance: {totalDistanceKm} km</span>
              <span className="text-green-700">Fare: ₹{trip.fare}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={onToggleSiren}
              className={`py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border cursor-pointer ${
                sirenActive
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              <Siren className="w-4 h-4" />
              {sirenActive ? 'Turn Off Siren' : 'Emergency Siren'}
            </button>
            <button
              type="button"
              onClick={() => onCall(trip.virtualNumber, trip.patientName)}
              className="py-3 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              Call Customer
            </button>
          </div>

          {trip.tripStarted && trip.dropOtpVerified && (
            <button
              type="button"
              onClick={() => onEndTrip(trip)}
              className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm shadow-sm cursor-pointer"
            >
              Complete Trip &amp; Generate Bill
            </button>
          )}
          {onCancelTrip && !(trip.tripStarted && trip.dropOtpVerified) && (
            <button
              type="button"
              onClick={() => {
                setDriverCancelReason('')
                setDriverCancelError('')
                setCancelTripModalOpen(true)
              }}
              className="w-full py-2.5 rounded-xl border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 font-bold text-xs cursor-pointer"
            >
              Cancel Booking (Reason Required)
            </button>
          )}
        </div>
      )}

      {/* Live In-App Turn-by-Turn Navigation Modal (No redirect to Google Maps app/site) */}
      <InAppNavigationModal
        open={inAppNavOpen}
        onClose={() => setInAppNavOpen(false)}
        role="driver"
        title={trip.tripStarted ? 'Navigate to Destination Location' : 'Navigate to Pickup Location'}
        origin={
          computedDriverCoords
            ? `${computedDriverCoords.lat},${computedDriverCoords.lng}`
            : trip.pickup || ''
        }
        destination={
          trip.tripStarted
            ? `${toCoords.lat},${toCoords.lng}`
            : `${fromCoords.lat},${fromCoords.lng}`
        }
        originLabel={trip.tripStarted ? trip.pickup : 'Your Current Location'}
        destinationLabel={trip.tripStarted ? trip.drop : trip.pickup}
        originCoords={computedDriverCoords}
        destinationCoords={trip.tripStarted ? toCoords : fromCoords}
        driverLiveCoords={computedDriverCoords}
        distanceKm={remainingKm}
        etaMin={Math.max(2, Math.round(Number(remainingKm || 1) * 2.4))}
        progress={progress}
        gpsStatus={gpsStatus}
        isOffline={isOfflineNet}
        lastUpdatedAt={lastGpsAt}
        isInTrip={Boolean(trip.tripStarted)}
      />

      {/* Mandatory Driver Cancellation Reason Modal (Phase 2) */}
      {cancelTripModalOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-red-500 space-y-3.5">
            <div>
              <h3 className="font-display text-lg font-extrabold text-slate-900">
                Driver Cancellation Reason *
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                Reason likhna zaroori hai — ye Customer aur Admin Panel dono mein dikhega.
              </p>
            </div>
            {/* Quick-select Cancellation Reasons (inspired by partner app pattern) */}
            <div className="flex flex-wrap gap-1.5">
              {[
                'Vehicle breakdown',
                'Heavy traffic / Delay',
                'Wrong pickup location',
                'Customer not reachable',
                'Personal emergency',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setDriverCancelReason(chip)
                    setDriverCancelError('')
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition ${
                    driverCancelReason === chip
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-red-300'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={driverCancelReason}
              onChange={(e) => {
                setDriverCancelReason(e.target.value)
                setDriverCancelError('')
              }}
              placeholder="e.g. Vehicle breakdown / Traffic block / Tyre puncture..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm outline-none focus:border-red-500 resize-none"
            />
            {driverCancelError && (
              <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-1.5">
                {driverCancelError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCancelTripModalOpen(false)}
                className="py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Keep Trip
              </button>
              <button
                type="button"
                onClick={() => {
                  const clean = driverCancelReason.trim()
                  if (clean.length < 3) {
                    setDriverCancelError('Please enter at least 3 characters.')
                    return
                  }
                  setCancelTripModalOpen(false)
                  onCancelTrip(trip, clean)
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer"
              >
                Submit &amp; Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function TripCompletedScreen({ trip, onRateCustomer, onViewHistory, onBackHome }) {
  const [showReceipt, setShowReceipt] = useState(true)
  const [billNotice, setBillNotice] = useState('')
  const [stars, setStars] = useState(5)
  const [selectedTags, setSelectedTags] = useState(['Polite & Cooperative'])
  const [note, setNote] = useState('')
  const [submitted, setSubmitted] = useState(!!trip?.customerRatingGiven)

  if (!trip) return null

  const tags = [
    'Polite & Cooperative',
    'Clear Location',
    'Timely Payment',
    'Smooth Hospital Handover',
  ]

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    )
  }

  const handleRatingSubmit = () => {
    onRateCustomer(trip.id, stars, selectedTags, note)
    setSubmitted(true)
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-3xl border border-[#E8EAED] overflow-hidden shadow-md">
        {/* Authentic Ola Partner.apk layout_ride_end_green_patch.xml (#1E812C) */}
        <div
          className="px-5 py-6 text-white text-center space-y-2"
          style={{ backgroundColor: '#1E812C' }}
        >
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-full bg-white text-[#1E812C] flex items-center justify-center shadow-lg">
              <Check className="w-9 h-9 stroke-[3]" />
            </div>
          </div>
          <div className="text-xs font-extrabold uppercase tracking-widest text-white/85">
            Trip Completed
          </div>
          <div className="font-display text-5xl font-extrabold tabular-nums tracking-tight">
            ₹{trip.fare}
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[11px] font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Added to your Sai Seva Wallet
          </div>
          {trip.startOdometer != null && trip.endOdometer != null && (
            <div className="text-xs font-bold text-white/90 pt-1">
              Odometer: {trip.startOdometer} → {trip.endOdometer} km ({trip.endOdometer - trip.startOdometer} km)
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-4">
        <div className="rounded-xl bg-[#E6F4EA] px-3.5 py-2.5 text-center text-xs font-extrabold text-[#188038]">
          Your trip has been completed successfully &amp; settled securely.
        </div>

        {showReceipt && (
          <div className="text-left bg-[#F5F9FF] rounded-2xl p-4 border border-[#E8EAED] divide-y divide-[#E8EAED] text-xs">
            <div className="flex justify-between py-2 font-semibold text-[#202124]">
              <span className="text-[#5F6368]">Trip ID</span>
              <span className="tabular-nums">{trip.id}</span>
            </div>
            <div className="flex justify-between py-2 text-[#5F6368]">
              <span>Booking Type</span>
              <span className="font-bold text-[#202124]">{trip.bookingType || 'Local'}</span>
            </div>
            <div className="flex justify-between py-2 text-[#5F6368]">
              <span>Route</span>
              <span className="font-medium text-[#202124] text-right max-w-[60%]">{trip.routeShort}</span>
            </div>
            <div className="flex justify-between py-2 text-[#5F6368]">
              <span>Service Type</span>
              <span className="text-[#202124] font-semibold">{trip.serviceType}</span>
            </div>
            <div className="flex justify-between py-2 text-[#5F6368]">
              <span>Verified OTP</span>
              <span className="tabular-nums">{trip.otp}</span>
            </div>
            <div className="flex justify-between pt-2.5 font-extrabold text-sm text-[#188038]">
              <span>Credited to Wallet</span>
              <span className="tabular-nums">+₹{trip.fare}</span>
            </div>
          </div>
        )}

        {/* Customer Rating Card */}
        <div className="text-left bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">
                Rate Customer / Patient ({trip.patientName})
              </h3>
              <p className="text-[11px] text-slate-500">
                Your feedback improves dispatch safety & priority
              </p>
            </div>
            {submitted && (
              <span className="px-2.5 py-1 rounded-full bg-green-100 text-green-700 text-[11px] font-bold">
                Rated {stars} ★
              </span>
            )}
          </div>

          <div className="flex items-center justify-center gap-2 py-1">
            {[1, 2, 3, 4, 5].map((num) => (
              <button
                key={num}
                type="button"
                disabled={submitted}
                onClick={() => setStars(num)}
                className="p-1 transition transform hover:scale-110 cursor-pointer disabled:cursor-default"
              >
                <Star
                  className={`w-8 h-8 ${
                    num <= stars
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
          </div>

          {!submitted && (
            <>
              <div className="flex flex-wrap gap-1.5 justify-center">
                {tags.map((tag) => {
                  const active = selectedTags.includes(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                        active
                          ? 'bg-green-600 text-white border-green-600'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {tag}
                    </button>
                  )
                })}
              </div>

              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note about customer / pickup..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-green-600"
              />

              <button
                type="button"
                onClick={handleRatingSubmit}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs cursor-pointer"
              >
                Submit Customer Rating
              </button>
            </>
          )}
        </div>

        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={async () => {
                await downloadTripInvoice({
                  ...trip,
                  drop: trip.drop || trip.routeShort,
                  vehicleName: trip.serviceType,
                  customerName: trip.patientName,
                })
                setBillNotice(`Bill downloaded for ${trip.id}`)
                setTimeout(() => setBillNotice(''), 3000)
              }}
              className="py-3 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-lime-300" />
              Download Bill
            </button>
            <button
              type="button"
              onClick={async () => {
                const payload = {
                  ...trip,
                  drop: trip.drop || trip.routeShort,
                  vehicleName: trip.serviceType,
                  customerName: trip.patientName,
                }
                const res = await shareTripInvoice(payload)
                if (res === 'copied') {
                  setBillNotice('Bill copied to clipboard!')
                  setTimeout(() => setBillNotice(''), 3000)
                } else if (res === 'whatsapp') {
                  window.open(
                    `https://wa.me/?text=${encodeURIComponent(buildInvoiceText(payload))}`,
                    '_blank',
                    'noopener,noreferrer'
                  )
                }
              }}
              className="py-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-green-800 border border-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              Share Bill
            </button>
          </div>
          {billNotice && (
            <div className="text-xs font-bold text-green-700 bg-emerald-50 border border-emerald-200 py-2 rounded-xl">
              {billNotice}
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowReceipt((v) => !v)}
            className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
          >
            {showReceipt ? 'Hide Fare Breakdown' : 'View Details'}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onViewHistory}
              className="py-3 rounded-xl border border-slate-300 text-slate-800 font-bold text-xs hover:bg-slate-50 cursor-pointer"
            >
              Trip History
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="py-3 rounded-xl bg-[#202124] text-white font-bold text-xs hover:bg-black cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
        </div>
      </div>
    </div>
  )
}
