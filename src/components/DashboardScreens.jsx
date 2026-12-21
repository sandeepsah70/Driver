import React, { useState } from 'react'
import {
  Ambulance,
  Bot,
  Check,
  ChevronRight,
  Clock,
  Crosshair,
  ExternalLink,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  Power,
  Route,
  ShieldAlert,
  Star,
  Wallet,
  X,
} from 'lucide-react'
import { SERVICE_OPTIONS } from '../data/initialData'
import { AmbulanceIllustration } from './BrandAssets'

export function HomeScreen({
  state,
  t,
  liveCoords,
  onUpdateCoords,
  onToggleOnline,
  onSetDutyMode,
  onNavigate,
  onAcceptInquiry,
  onRejectInquiry,
  onOpenInquiryDetails,
  onSetGoToAddress,
}) {
  const [goToModal, setGoToModal] = useState(false)
  const [tempGoTo, setTempGoTo] = useState(state.goToAddress || 'Civil Hospital, Indore')
  const [gpsLoading, setGpsLoading] = useState(false)
  const [mapInteractive, setMapInteractive] = useState(false)

  const coords = liveCoords

  const detectCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return
    setGpsLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onUpdateCoords?.({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        })
        setGpsLoading(false)
      },
      () => {
        setGpsLoading(false)
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  const topInquiry =
    state.isOnline && state.availableInquiries.length > 0
      ? state.availableInquiries[0]
      : null
  const extraLiveInquiries = state.isOnline
    ? state.availableInquiries.slice(1).filter((i) => i.isLiveCustomerOrder).slice(0, 2)
    : []
  const waitingLiveOrdersCount = state.availableInquiries.filter((i) => i.isLiveCustomerOrder).length

  return (
    <div className="space-y-4">
      {/* If Driver is OFF DUTY while live Customer Bookings are waiting */}
      {!state.isOnline && waitingLiveOrdersCount > 0 && (
        <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm">
          <div>
            <div className="text-xs font-extrabold text-amber-900">
              {waitingLiveOrdersCount} Live Customer Booking{waitingLiveOrdersCount > 1 ? 's' : ''} Waiting!
            </div>
            <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
              You are currently OFF DUTY — Go Online to receive Pickup &amp; Drop details with sound
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleOnline}
            className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Go ON DUTY
          </button>
        </div>
      )}

      {/* Priority Incoming New Inquiry Card right at top of Home Page */}
      {topInquiry && (
        <div className="bg-white rounded-2xl border-2 border-green-500 shadow-lg p-4 space-y-3 relative overflow-hidden">
          {state.activeTrip && (
            <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 flex items-center justify-between gap-2">
              <span>Previous trip open — tap Accept to switch or Open Trip to finish</span>
              <button
                type="button"
                onClick={() => onNavigate('navigation')}
                className="underline shrink-0 cursor-pointer"
              >
                Open Trip
              </button>
            </div>
          )}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-extrabold flex items-center gap-1 animate-pulse">
                <ShieldAlert className="w-3.5 h-3.5" />
                {t.newInquiry} ({state.availableInquiries.length})
              </span>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  topInquiry.bookingType === 'Outstation'
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {topInquiry.bookingType === 'Outstation' ? 'OUTSTATION' : 'LOCAL'} •{' '}
                {topInquiry.serviceType}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1">
                <KeyRound className="w-3 h-3" />
                OTP: {topInquiry.otp}
              </span>
            </div>
            <span className="text-lg font-extrabold text-green-700">₹{topInquiry.fare}</span>
          </div>

          {topInquiry.scheduleLabel && (
            <div className="px-3 py-1.5 rounded-xl bg-indigo-50/70 border border-indigo-100 text-[11px] font-semibold text-indigo-800 flex items-center gap-1.5">
              <Route className="w-3.5 h-3.5 shrink-0" />
              {topInquiry.tripMode}: {topInquiry.scheduleLabel}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-center">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-xs font-bold">
                  Customer: {topInquiry.patientName || 'Patient'}
                </span>
                {topInquiry.category && (
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-bold">
                    {topInquiry.category}
                  </span>
                )}
                {topInquiry.paymentMode && (
                  <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 text-[11px] font-bold">
                    {topInquiry.paymentMode}
                  </span>
                )}
              </div>
              <div className="flex items-start gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-green-600 mt-1.5 shrink-0" />
                <div>
                  <div className="text-[11px] text-slate-400 font-semibold">Pickup Location</div>
                  <div className="text-sm font-bold text-slate-900">{topInquiry.pickup}</div>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 mt-1.5 shrink-0" />
                <div>
                  <div className="text-[11px] text-slate-400 font-semibold">Drop Location</div>
                  <div className="text-sm font-bold text-slate-900">{topInquiry.drop}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 pt-1">
                <span className="font-semibold">
                  {topInquiry.distanceKm} km | {topInquiry.etaMin} min
                </span>
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                  <Phone className="w-3.5 h-3.5 text-green-600" />
                  {topInquiry.virtualNumber}
                </span>
                {Number(topInquiry.shiftingBoys || 0) > 0 && (
                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">
                    +{topInquiry.shiftingBoys} Shifting Boy(s)
                  </span>
                )}
                {topInquiry.freezerBox && (
                  <span className="px-2 py-0.5 rounded bg-cyan-50 text-cyan-800 text-[10px] font-bold">
                    Freezer Box
                  </span>
                )}
                {topInquiry.patientAge && (
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                    Age: {topInquiry.patientAge} {topInquiry.disease ? `• ${topInquiry.disease}` : ''}
                  </span>
                )}
                {Number(topInquiry.rentalHours || 0) > 0 && (
                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                    Rental: {topInquiry.rentalHours}h
                  </span>
                )}
              </div>
            </div>

            <div className="hidden sm:flex flex-col items-center">
              <AmbulanceIllustration className="w-32 h-20" sirenOn />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={() => onAcceptInquiry(topInquiry, { forceReplace: !!state.activeTrip })}
              className="col-span-1 py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {t.accept}
            </button>
            <button
              type="button"
              onClick={() => onRejectInquiry(topInquiry.id)}
              className="col-span-1 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <X className="w-4 h-4" />
              {t.reject}
            </button>
            <button
              type="button"
              onClick={() => onOpenInquiryDetails(topInquiry)}
              className="col-span-1 py-3 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-1 cursor-pointer"
            >
              Details
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {extraLiveInquiries.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span>Other Live Bookings Waiting ({extraLiveInquiries.length}+)</span>
                <button
                  type="button"
                  onClick={() => onNavigate('trips')}
                  className="text-green-700 hover:underline cursor-pointer"
                >
                  View All →
                </button>
              </div>
              {extraLiveInquiries.map((inq) => (
                <div
                  key={inq.id}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {inq.patientName} • {inq.serviceType} • ₹{inq.fare}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {inq.pickup} → {inq.drop}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAcceptInquiry(inq, { forceReplace: !!state.activeTrip })}
                      className="px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onRejectInquiry(inq.id)}
                      className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Duty Mode Bar: OFF DUTY | ON DUTY | GO TO */}
      <div className="bg-white rounded-2xl p-1.5 border border-slate-200 shadow-2xs grid grid-cols-3 gap-1">
        {['OFF DUTY', 'ON DUTY', 'GO TO'].map((mode) => {
          const active = state.dutyMode === mode
          return (
            <button
              key={mode}
              type="button"
              onClick={() => {
                if (mode === 'GO TO') {
                  setGoToModal(true)
                }
                onSetDutyMode(mode)
              }}
              className={`py-2 rounded-xl text-xs font-bold tracking-wide transition cursor-pointer ${
                active
                  ? mode === 'OFF DUTY'
                    ? 'bg-slate-900 text-white'
                    : 'bg-[#16A34A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {mode}
            </button>
          )
        })}
      </div>

      {/* Exact Ola Driver Online / Offline Hero Card */}
      <div
        className={`rounded-2xl p-4 sm:p-5 text-white shadow-sm transition-colors ${
          state.isOnline
            ? 'bg-gradient-to-r from-[#16A34A] to-[#15803D]'
            : 'bg-gradient-to-r from-slate-800 to-slate-900'
        }`}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  state.isOnline ? 'bg-lime-300 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <span className="font-display font-bold text-lg">
                {state.isOnline ? t.online : t.offline}
              </span>
              {state.dutyMode === 'GO TO' && state.isOnline && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20">
                  GO TO: {state.goToAddress}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-white/90">
              {state.isOnline ? t.readyRequests : t.offDutyMsg}
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleOnline}
            aria-label="Toggle Online Duty"
            className={`w-16 h-9 rounded-full p-1 transition-colors flex items-center cursor-pointer border-2 border-white/80 shrink-0 ${
              state.isOnline ? 'bg-white/20 justify-end' : 'bg-black/30 justify-start'
            }`}
          >
            <span className="w-6 h-6 rounded-full bg-white shadow-md block" />
          </button>
        </div>
      </div>

      {/* Active Trip Alert Banner */}
      {state.activeTrip && (
        <div className="bg-emerald-950 text-white rounded-2xl p-4 flex items-center justify-between gap-3 shadow-md border border-emerald-700">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-green-600 flex items-center justify-center animate-pulse-ring shrink-0">
              <Navigation className="w-5 h-5 text-white" />
            </span>
            <div>
              <div className="text-xs font-bold text-lime-300 uppercase tracking-wider flex items-center gap-2">
                <span>{state.activeTrip.otpVerified ? 'ON TRIP' : 'VERIFY OTP & ODOMETER'}</span>
                <span>• {state.activeTrip.serviceType}</span>
              </div>
              <div className="text-sm font-semibold truncate max-w-[210px] sm:max-w-xs">
                {state.activeTrip.pickup} → {state.activeTrip.drop}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('navigation')}
            className="px-3.5 py-2 rounded-xl bg-green-600 hover:bg-green-500 text-xs font-bold shrink-0 cursor-pointer"
          >
            Open Map
          </button>
        </div>
      )}

      {/* Today's Earnings Card (Odometer & Trip/Wallet/Help/Services tiles removed as requested) */}
      <button
        type="button"
        onClick={() => onNavigate('incentives')}
        className="w-full bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs hover:border-green-400 transition flex items-center justify-between text-left cursor-pointer"
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-800">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-medium text-slate-500">{t.todaysEarnings}</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
              ₹{state.todayEarnings.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400" />
      </button>

      {/* Current Location Google Map */}
      {(() => {
        const locationQuery = coords
          ? `${coords.lat},${coords.lng}`
          : state.goToAddress || 'Indore, Madhya Pradesh'
        const mapEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(
          locationQuery
        )}&t=&z=15&ie=UTF8&iwloc=&output=embed`
        const openMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          locationQuery
        )}`

        return (
          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-green-600 animate-pulse" />
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Current Location
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 font-medium">
                  {coords
                    ? `Live GPS: ${coords.lat}, ${coords.lng}`
                    : 'Indore, Madhya Pradesh (Tap Refresh GPS for live location)'}
                </p>
              </div>

              <button
                type="button"
                onClick={detectCurrentLocation}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5 text-lime-300" />
                {gpsLoading ? 'Locating...' : 'Refresh GPS'}
              </button>
            </div>

            <div className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
              <iframe
                title="Driver Current Location Google Map"
                src={mapEmbedUrl}
                className={`w-full h-full border-0 ${
                  mapInteractive ? 'pointer-events-auto' : 'pointer-events-none'
                }`}
                referrerPolicy="no-referrer-when-downgrade"
              />
              <button
                type="button"
                onClick={() => setMapInteractive((v) => !v)}
                className={`absolute bottom-3 left-3 px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold shadow-md border cursor-pointer ${
                  mapInteractive
                    ? 'bg-slate-900 text-lime-300 border-slate-700'
                    : 'bg-white/95 text-slate-800 border-slate-200'
                }`}
              >
                {mapInteractive ? 'Enable Page Scroll' : 'Tap to Move Map'}
              </button>
              <a
                href={openMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute bottom-3 right-3 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-lg flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                Open in Google Maps
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )
      })()}

      {/* Go To Address Modal */}
      {goToModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <h3 className="font-display font-bold text-lg text-slate-900">Set Go-To Destination</h3>
            <p className="text-xs text-slate-500">
              Receive emergency inquiries along your preferred route towards a hospital or hub.
            </p>
            <input
              value={tempGoTo}
              onChange={(e) => setTempGoTo(e.target.value)}
              placeholder="e.g. Civil Hospital, Indore"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-green-600"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setGoToModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetGoToAddress(tempGoTo)
                  setGoToModal(false)
                }}
                className="flex-1 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold cursor-pointer"
              >
                Save Route
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function DutyStatusScreen({
  state,
  onToggleOnline,
  onToggleService,
  onToggleAutomator,
  onSaveServices,
}) {
  const badgeStyle = (badge) => {
    if (badge === 'Micro') return 'bg-sky-50 text-sky-700 border-sky-200'
    if (badge === 'Mini') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    if (badge === 'Big' || badge === 'Big / ICU') return 'bg-amber-50 text-amber-800 border-amber-200'
    if (badge === 'Swargarath') return 'bg-orange-50 text-orange-800 border-orange-200'
    if (badge === 'Outstation') return 'bg-indigo-50 text-indigo-700 border-indigo-200'
    return 'bg-slate-100 text-slate-700 border-slate-200'
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center shadow-2xs space-y-4">
        <div className="flex justify-center">
          <div
            className={`w-16 h-16 rounded-full flex items-center justify-center shadow-sm ${
              state.isOnline
                ? 'bg-green-600 text-white animate-pulse-ring'
                : 'bg-slate-200 text-slate-600'
            }`}
          >
            {state.isOnline ? (
              <Check className="w-9 h-9 stroke-[3]" />
            ) : (
              <Power className="w-8 h-8" />
            )}
          </div>
        </div>

        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900">
            {state.isOnline ? 'You are On Duty' : 'You are Off Duty'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {state.isOnline
              ? 'You will receive inquiries for your enabled Micro, Mini, Big & Outstation services.'
              : 'Turn On Duty to start receiving live emergency & hospital requests.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleOnline}
          className={`w-full py-3 rounded-xl font-bold text-sm text-white transition shadow-xs cursor-pointer ${
            state.isOnline
              ? 'bg-red-600 hover:bg-red-700'
              : 'bg-[#16A34A] hover:bg-[#15803D]'
          }`}
        >
          {state.isOnline ? 'Go Off Duty' : 'Go On Duty'}
        </button>
      </div>

      {/* Ambulance Categories & Service Toggles */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">
              Your Services & Vehicle Categories
            </h3>
            <p className="text-xs text-slate-500">
              Micro Category, Mini Category, Big Ambulance & Outstation toggles
            </p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
            {Object.values(state.enabledServices).filter(Boolean).length} Active
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {SERVICE_OPTIONS.map((svc) => {
            const enabled = !!state.enabledServices[svc.id]
            return (
              <div key={svc.id} className="py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        enabled ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      <Ambulance className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">
                          {state.language === 'hi' ? svc.hiName : svc.name}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeStyle(
                            svc.categoryBadge
                          )}`}
                        >
                          {svc.categoryBadge}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {svc.desc} • Base ₹{svc.baseFare}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleService(svc.id)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center cursor-pointer shrink-0 ${
                      enabled ? 'bg-[#16A34A] justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow" />
                  </button>
                </div>

                {/* Outstation Booking -> Automator Sub-Option */}
                {svc.id === 'outstation_rental' && enabled && (
                  <div className="ml-13 p-3 rounded-xl bg-indigo-50/80 border border-indigo-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <Bot className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-indigo-950">
                          Outstation Automator
                        </div>
                        <div className="text-[11px] text-indigo-700">
                          Auto-match & instant priority alert for inter-city outstation bookings
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleAutomator}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer shrink-0 ${
                        state.outstationAutomator
                          ? 'bg-indigo-600 justify-end'
                          : 'bg-slate-300 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <button
          type="button"
          onClick={onSaveServices}
          className="w-full mt-2 py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm shadow-xs cursor-pointer"
        >
          Save Changes
        </button>
      </div>
    </div>
  )
}

export function TripsScreen({
  state,
  onAcceptInquiry,
  onRejectInquiry,
  onOpenInquiryDetails,
  onOpenNavigation,
  onSimulateInquiry,
}) {
  const [subTab, setSubTab] = useState('available') // 'live' | 'available' | 'outstation' | 'history'
  const [sortOrder, setSortOrder] = useState('new')
  const [selectedTrip, setSelectedTrip] = useState(null)
  const [visibleCount, setVisibleCount] = useState(5)

  const outstationInquiries = state.availableInquiries.filter(
    (i) => i.bookingType === 'Outstation'
  )

  const sortedHistory = [...state.tripHistory].sort((a, b) =>
    sortOrder === 'new' ? b.timestamp - a.timestamp : a.timestamp - b.timestamp
  )

  const renderInquiryList = (list) =>
    list.length > 0 ? (
      <div className="space-y-3">
        {list.map((inq) => (
          <div
            key={inq.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    inq.bookingType === 'Outstation'
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {inq.bookingType === 'Outstation' ? 'OUTSTATION' : 'LOCAL'} • {inq.serviceType}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1">
                  <KeyRound className="w-3 h-3" /> OTP: {inq.otp}
                </span>
              </div>
              <span className="font-display font-extrabold text-lg text-slate-900">
                ₹{inq.fare}
              </span>
            </div>

            {inq.scheduleLabel && (
              <div className="px-3 py-1.5 rounded-xl bg-indigo-50/70 text-[11px] font-semibold text-indigo-800">
                {inq.tripMode} • {inq.scheduleLabel}
              </div>
            )}

            <div className="space-y-1.5 text-sm">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-green-600 shrink-0" />
                {inq.pickup}
              </div>
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 shrink-0" />
                {inq.drop}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2.5">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> {inq.distanceKm} km • {inq.etaMin} min
              </span>
              <span className="flex items-center gap-1 font-medium text-slate-700">
                <Phone className="w-3.5 h-3.5 text-green-600" /> {inq.virtualNumber}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onAcceptInquiry(inq)}
                className="py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs cursor-pointer"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={() => onRejectInquiry(inq.id)}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => onOpenInquiryDetails(inq)}
                className="py-2.5 rounded-xl border border-slate-300 text-slate-800 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                View Details
              </button>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">No Inquiries Yet</h3>
        <p className="text-xs text-slate-500">
          Stay on duty, new rides will pop up here. You can simulate Local or Outstation inquiries below.
        </p>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            onClick={() => onSimulateInquiry('Local')}
            className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
          >
            + Local Inquiry
          </button>
          <button
            type="button"
            onClick={() => onSimulateInquiry('Outstation')}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
          >
            + Outstation Booking
          </button>
        </div>
      </div>
    )

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-green-700 flex items-center justify-center">
            <Ambulance className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Total Rides</div>
            <div className="font-display text-xl font-extrabold text-slate-900">
              {state.tripHistory.length + (state.activeTrip ? 1 : 0)} Trips
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="new">New to Old</option>
            <option value="old">Old to New</option>
          </select>
          <button
            type="button"
            onClick={() => onSimulateInquiry('Local')}
            className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-black cursor-pointer"
          >
            + Local
          </button>
          <button
            type="button"
            onClick={() => onSimulateInquiry('Outstation')}
            className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
          >
            + Outstation
          </button>
        </div>
      </div>

      {/* Segmented Tabs: Live | Available | Outstation | History */}
      <div className="grid grid-cols-4 bg-white p-1 rounded-2xl border border-slate-200 shadow-2xs">
        {[
          { id: 'live', label: `Live (${state.activeTrip ? 1 : 0})` },
          { id: 'available', label: `All (${state.availableInquiries.length})` },
          { id: 'outstation', label: `Outstation (${outstationInquiries.length})` },
          { id: 'history', label: `History (${state.tripHistory.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`py-2.5 px-1 rounded-xl text-[11px] sm:text-xs font-bold transition cursor-pointer ${
              subTab === tab.id
                ? 'bg-[#16A34A] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'live' &&
        (state.activeTrip ? (
          <div className="bg-white rounded-2xl border-2 border-green-500 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="px-3 py-1 rounded-full bg-green-100 text-green-800 text-xs font-bold">
                {state.activeTrip.otpVerified ? 'ON TRIP IN PROGRESS' : 'OTP & ODOMETER PENDING'}
              </span>
              <span className="font-bold text-slate-900">₹{state.activeTrip.fare}</span>
            </div>
            <div className="space-y-1.5">
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-green-600" /> {state.activeTrip.pickup}
              </div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-red-600" /> {state.activeTrip.drop}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenNavigation}
              className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
            >
              Open Live Navigation
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-slate-100 mx-auto flex items-center justify-center text-slate-400">
              <Ambulance className="w-8 h-8" />
            </div>
            <h3 className="font-display font-bold text-base text-slate-900">No Live Trips Yet</h3>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Stay on duty, new emergency & outstation rides will pop up here.
            </p>
            <button
              type="button"
              onClick={() => setSubTab('available')}
              className="px-4 py-2 rounded-xl bg-green-600 text-white text-xs font-bold cursor-pointer"
            >
              Check Available Inquiries
            </button>
          </div>
        ))}

      {subTab === 'available' && renderInquiryList(state.availableInquiries)}
      {subTab === 'outstation' && renderInquiryList(outstationInquiries)}

      {subTab === 'history' && (
        <div className="space-y-3">
          {sortedHistory.slice(0, visibleCount).map((trip) => (
            <div
              key={trip.id}
              onClick={() => setSelectedTrip(trip)}
              className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-green-400 transition cursor-pointer shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                    <span>{trip.dateLabel}</span>
                    {trip.bookingType === 'Outstation' && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        OUTSTATION
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{trip.routeShort}</div>
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                    <span>{trip.serviceType}</span>
                    <span>• {trip.distanceKm} km</span>
                    {trip.startOdometer != null && trip.endOdometer != null && (
                      <span className="text-slate-600 font-medium">
                        • Odo: {trip.startOdometer}→{trip.endOdometer} km
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-display font-extrabold text-base text-slate-900">
                    ₹{trip.fare}
                  </div>
                  <div className="flex items-center justify-end gap-1 mt-1">
                    {trip.customerRatingGiven && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold inline-flex items-center gap-0.5">
                        {trip.customerRatingGiven}
                        <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full bg-green-100 text-green-700 text-[11px] font-bold">
                      {trip.status}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}

          {visibleCount < sortedHistory.length && (
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 4)}
              className="w-full py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Load More
            </button>
          )}
        </div>
      )}

      {/* Trip Detail Modal */}
      {selectedTrip && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">Trip Summary</h3>
              <button
                onClick={() => setSelectedTrip(null)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <div>
                <div className="text-xs text-emerald-700 font-semibold">{selectedTrip.id}</div>
                <div className="text-xs text-slate-600">{selectedTrip.dateLabel}</div>
              </div>
              <div className="text-xl font-extrabold text-emerald-700">₹{selectedTrip.fare}</div>
            </div>
            <div className="space-y-2 text-sm">
              <div>
                <span className="text-xs text-slate-400 block">Pickup</span>
                <span className="font-semibold text-slate-900">{selectedTrip.pickup}</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Drop</span>
                <span className="font-semibold text-slate-900">{selectedTrip.drop}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div>
                  <span className="text-slate-400 block">Start Odometer</span>
                  <span className="font-bold text-slate-900">
                    {selectedTrip.startOdometer || '—'} km
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">End Odometer</span>
                  <span className="font-bold text-slate-900">
                    {selectedTrip.endOdometer || '—'} km
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Trip OTP</span>
                  <span className="font-bold text-slate-900">{selectedTrip.otp || 'Verified'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Customer Rating</span>
                  <span className="font-bold text-amber-600">
                    {selectedTrip.customerRatingGiven
                      ? `${selectedTrip.customerRatingGiven} ★`
                      : 'Not rated'}
                  </span>
                </div>
              </div>
            </div>
            <button
              onClick={() => setSelectedTrip(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
