import React, { useState } from 'react'
import {
  Ambulance,
  Bot,
  Check,
  Clock,
  Lock,
  MapPin,
  Phone,
  Power,
  Route,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react'
import { SERVICE_OPTIONS } from '../data/initialData'
import { AmbulanceIllustration } from './BrandAssets'
import { DriverDarkHomeMap } from './CityMap'

export function HomeScreen({
  state,
  t,
  liveCoords,
  sentQuotesMap = {},
  quoteSendingBusy = false,
  onUpdateCoords,
  onToggleOnline,
  onSetDutyMode,
  onNavigate,
  onSendRentalOffer,
  onRejectInquiry,
  onOpenInquiryDetails,
  onSetGoToAddress,
}) {
  const [goToModal, setGoToModal] = useState(false)
  const [tempGoTo, setTempGoTo] = useState(state.goToAddress || 'Civil Hospital, Indore')
  const [rentalOfferDrafts, setRentalOfferDrafts] = useState({})
  const [homeAcceptedIds, setHomeAcceptedIds] = useState([])

  const coords = liveCoords

  const detectCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onUpdateCoords?.({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        })
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  // One Active Booking Per Driver Lock: do not display new incoming inquiries while locked on an active trip
  const isDriverLocked = Boolean(state.activeTrip)
  const topInquiry =
    !isDriverLocked && state.isOnline && state.availableInquiries.length > 0
      ? state.availableInquiries[0]
      : null
  const extraLiveInquiries =
    !isDriverLocked && state.isOnline
      ? state.availableInquiries.slice(1).filter((i) => i.isLiveCustomerOrder).slice(0, 2)
      : []
  const waitingLiveOrdersCount = !isDriverLocked
    ? state.availableInquiries.filter((i) => i.isLiveCustomerOrder).length
    : 0

  return (
    <div className="space-y-4">
      {/* Duty OFF: clean offline card — do NOT show stale waiting orders when driver is OFF DUTY */}

      {/* Priority Incoming New Inquiry Card right at top of Home Page (Only when Driver is UNLOCKED) */}
      {topInquiry && (
        <div className="bg-white rounded-2xl border-2 border-green-500 shadow-lg p-4 space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-extrabold flex items-center gap-1 animate-pulse">
                <ShieldAlert className="w-3.5 h-3.5" />
                {t.newInquiry} ({state.availableInquiries.length})
              </span>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold text-white ${
                  topInquiry.isHospitalBooking ? 'bg-blue-700' : 'bg-emerald-700'
                }`}
              >
                {topInquiry.isHospitalBooking
                  ? `HOSPITAL${topInquiry.linkedHospitalName ? `: ${topInquiry.linkedHospitalName}` : ''}`
                  : 'CUSTOMER'}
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
                {Array.isArray(topInquiry.addonsList) &&
                  topInquiry.addonsList.map((a) => (
                    <span
                      key={a.key}
                      className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-bold"
                    >
                      {a.label}
                      {a.qty > 1 ? ` ×${a.qty}` : ''}
                      {a.price > 0 ? ` (₹${a.price})` : ''}
                    </span>
                  ))}
              </div>
            </div>

            <div className="hidden sm:flex flex-col items-center">
              <AmbulanceIllustration className="w-32 h-20" sirenOn />
            </div>
          </div>

          {sentQuotesMap[topInquiry.id]?.status === 'pending_customer_approval' ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-extrabold">
                  <Check className="w-3.5 h-3.5" /> Sent Successfully (₹{Number(sentQuotesMap[topInquiry.id].offeredFare).toLocaleString('en-IN')})
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                  Approval Pending
                </span>
              </div>
              <div className="space-y-2">
                <input
                  type="number"
                  min="100"
                  value={rentalOfferDrafts[topInquiry.id] ?? sentQuotesMap[topInquiry.id].offeredFare ?? ''}
                  onChange={(e) =>
                    setRentalOfferDrafts((p) => ({ ...p, [topInquiry.id]: e.target.value }))
                  }
                  placeholder="Update Quote (₹)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-extrabold outline-none focus:border-emerald-600"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={quoteSendingBusy}
                    onClick={() =>
                      onSendRentalOffer?.(
                        topInquiry,
                        Number(rentalOfferDrafts[topInquiry.id] ?? sentQuotesMap[topInquiry.id].offeredFare ?? 0)
                      )
                    }
                    className="w-full py-2.5 px-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-extrabold cursor-pointer disabled:opacity-60 text-center"
                  >
                    {quoteSendingBusy ? 'Sending...' : 'Re-send'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInquiryDetails(topInquiry)}
                    className="w-full py-2.5 px-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-extrabold cursor-pointer text-center"
                  >
                    Details
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              {sentQuotesMap[topInquiry.id]?.status === 'rejected' && (
                <div className="text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-300 rounded-xl px-3 py-2 space-y-0.5">
                  <div>
                    Customer rejected ₹{sentQuotesMap[topInquiry.id].offeredFare} quote — Send a revised quote below.
                  </div>
                  {sentQuotesMap[topInquiry.id].rejectReason && (
                    <div className="text-rose-950">
                      Reason: <span className="font-extrabold">{sentQuotesMap[topInquiry.id].rejectReason}</span>
                    </div>
                  )}
                </div>
              )}
              <div className="text-[11px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-1.5">
                {topInquiry.bookingType} ({topInquiry.distanceKm} km): Pehle Accept karein, phir apna final Price (₹) bhejein.
              </div>
              {!homeAcceptedIds.includes(topInquiry.id) ? (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setHomeAcceptedIds((prev) =>
                        prev.includes(topInquiry.id) ? prev : [...prev, topInquiry.id]
                      )
                    }
                    className="w-full py-2.5 px-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] sm:text-xs font-extrabold cursor-pointer text-center"
                  >
                    Accept Order
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectInquiry(topInquiry.id)}
                    className="w-full py-2.5 px-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] sm:text-xs font-extrabold cursor-pointer text-center"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInquiryDetails(topInquiry)}
                    className="w-full py-2.5 px-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-[11px] sm:text-xs font-extrabold cursor-pointer text-center"
                  >
                    Details
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    min="100"
                    value={rentalOfferDrafts[topInquiry.id] ?? topInquiry.fare ?? ''}
                    onChange={(e) =>
                      setRentalOfferDrafts((p) => ({ ...p, [topInquiry.id]: e.target.value }))
                    }
                    placeholder="Enter Your Fare (₹)"
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-emerald-400 text-sm font-extrabold outline-none focus:border-green-600"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={quoteSendingBusy}
                      onClick={() =>
                        onSendRentalOffer?.(
                          topInquiry,
                          Number(rentalOfferDrafts[topInquiry.id] ?? topInquiry.fare ?? 0)
                        )
                      }
                      className="w-full py-2.5 px-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] sm:text-xs font-extrabold cursor-pointer disabled:opacity-60 text-center"
                    >
                      {quoteSendingBusy ? 'Sending...' : 'Send Quote'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRejectInquiry(topInquiry.id)}
                      className="w-full py-2.5 px-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] sm:text-xs font-extrabold cursor-pointer text-center"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInquiryDetails(topInquiry)}
                      className="w-full py-2.5 px-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-[11px] sm:text-xs font-extrabold cursor-pointer text-center"
                    >
                      Details
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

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
                      onClick={() => onOpenInquiryDetails(inq)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Quote / View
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

      {/* Clean Active Booking Lock Pill (Replaces removed dark VERIFY OTP TO START box) */}
      {state.activeTrip && (
        <div className="bg-blue-50 border border-blue-300 text-blue-950 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Lock className="w-4 h-4 text-blue-700 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-blue-900 truncate">
                Booking Locked • {state.activeTrip.tripStarted ? 'Trip Ongoing' : 'Active Customer Ride'}
              </div>
              <div className="text-[11px] text-blue-700 truncate">
                {state.activeTrip.pickup} → {state.activeTrip.drop}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('navigation')}
            className="px-3.5 py-1.5 rounded-xl bg-[#0B5ED7] hover:bg-blue-700 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Continue Trip
          </button>
        </div>
      )}

      {/* Ola Partner-Style Live Google Road Map (Day / Dark / Google Live + Zoom + GPS Recenter + Dual Source Badge) */}
      <DriverDarkHomeMap
        coords={coords}
        isOnline={state.isOnline}
        fallbackPlace={state.goToAddress || 'Bhubaneswar, Odisha'}
        todayEarnings={state.todayEarnings}
        ridesCompleted={state.tripHistory.filter((h) => h.status === 'Completed').length}
        vehiclesAvailable={state.activeTrip ? 0 : state.isOnline ? 1 : 0}
        onDetectGps={detectCurrentLocation}
        onOpenEarnings={() => onNavigate('wallet')}
        onOpenTrips={() => onNavigate('trips')}
        onOpenVehicle={() => onNavigate('documents')}
      />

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
  onToggleAutomator,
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

      {/* Admin-Controlled Vehicle Categories (Locked for Driver Self-Change) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-600" />
              Assigned Vehicle Categories (Admin Controlled)
            </h3>
            <p className="text-xs text-slate-500">
              Only Admin Panel can assign or change your vehicle category. Unassigned categories are locked on both UI &amp; Backend.
            </p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            {Object.values(state.enabledServices || {}).filter(Boolean).length} Active
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {SERVICE_OPTIONS.map((svc) => {
            const enabled = !!state.enabledServices?.[svc.id]
            return (
              <div key={svc.id} className="py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        enabled ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {enabled ? <Ambulance className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-sm font-bold ${
                            enabled ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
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

                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 ${
                      enabled
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}
                  >
                    {enabled ? (
                      <>
                        <Check className="w-3 h-3" /> Active
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" /> Locked
                      </>
                    )}
                  </span>
                </div>

                {/* Additional Option stays unlocked when assigned */}
                {svc.id === 'outstation_rental' && enabled && (
                  <div className="ml-13 p-3 rounded-xl bg-indigo-50/80 border border-indigo-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <Bot className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-indigo-950">
                          Outstation Automator (Additional Option)
                        </div>
                        <div className="text-[11px] text-indigo-700">
                          Auto-match &amp; priority alert for inter-city outstation bookings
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

        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-900">
          Need a different vehicle category? Contact Admin — your app updates automatically once Admin changes your assignment.
        </div>
      </div>
    </div>
  )
}

export function TripsScreen({
  state,
  sentQuotesMap = {},
  quoteSendingBusy = false,
  onSendRentalOffer,
  onRejectInquiry,
  onCancelTrip,
  onOpenInquiryDetails,
  onOpenNavigation,
  onSimulateInquiry,
}) {
  const [subTab, setSubTab] = useState('available') // 'live' | 'available' | 'outstation' | 'history'
  const [sortOrder, setSortOrder] = useState('new')
  const [selectedTrip, setSelectedTrip] = useState(null)
  const [visibleCount, setVisibleCount] = useState(5)
  const [rentalDrafts, setRentalDrafts] = useState({})
  const [tripAcceptedIds, setTripAcceptedIds] = useState([])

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
                <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                  Pending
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

            <div className="space-y-2 pt-1">
              {Array.isArray(inq.addonsList) && inq.addonsList.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {inq.addonsList.map((a) => (
                    <span
                      key={a.key}
                      className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-bold"
                    >
                      {a.label}
                      {a.qty > 1 ? ` ×${a.qty}` : ''}
                      {a.price > 0 ? ` (₹${a.price})` : ''}
                    </span>
                  ))}
                </div>
              )}
              {sentQuotesMap[inq.id]?.status === 'pending_customer_approval' ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-extrabold">
                      <Check className="w-3 h-3" /> Sent Successfully (₹{Number(sentQuotesMap[inq.id].offeredFare).toLocaleString('en-IN')})
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                      Approval Pending
                    </span>
                  </div>
                  <div className="space-y-2">
                    <input
                      type="number"
                      min="100"
                      value={rentalDrafts[inq.id] ?? sentQuotesMap[inq.id].offeredFare ?? ''}
                      onChange={(e) =>
                        setRentalDrafts((prev) => ({ ...prev, [inq.id]: e.target.value }))
                      }
                      placeholder="Update Quote (₹)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-extrabold outline-none focus:border-emerald-600"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={quoteSendingBusy}
                        onClick={() =>
                          onSendRentalOffer?.(
                            inq,
                            Number(rentalDrafts[inq.id] ?? sentQuotesMap[inq.id].offeredFare ?? 0)
                          )
                        }
                        className="w-full py-2.5 px-2 rounded-xl bg-slate-900 hover:bg-black text-white font-extrabold text-xs cursor-pointer disabled:opacity-60 text-center"
                      >
                        {quoteSendingBusy ? 'Sending...' : 'Re-send'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenInquiryDetails(inq)}
                        className="w-full py-2.5 px-2 rounded-xl border border-slate-300 bg-white text-slate-800 font-extrabold text-xs cursor-pointer text-center"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="text-[11px] font-bold text-emerald-800">
                    {sentQuotesMap[inq.id]?.status === 'rejected'
                      ? `Previous ₹${sentQuotesMap[inq.id].offeredFare} quote rejected${sentQuotesMap[inq.id].rejectReason ? ` (Reason: ${sentQuotesMap[inq.id].rejectReason})` : ''} — Send revised quote:`
                      : 'Pehle Accept karein, phir apna Price Quote (₹) bhejein.'}
                  </div>
                  {!tripAcceptedIds.includes(inq.id) ? (
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setTripAcceptedIds((prev) => (prev.includes(inq.id) ? prev : [...prev, inq.id]))
                        }
                        className="w-full py-2.5 px-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-[11px] sm:text-xs cursor-pointer text-center"
                      >
                        Accept Order
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectInquiry(inq.id)}
                        className="w-full py-2.5 px-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-[11px] sm:text-xs cursor-pointer text-center"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenInquiryDetails(inq)}
                        className="w-full py-2.5 px-1.5 rounded-xl border border-slate-300 text-slate-800 font-extrabold text-[11px] sm:text-xs hover:bg-slate-50 cursor-pointer text-center"
                      >
                        Details
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        min="100"
                        value={rentalDrafts[inq.id] ?? String(inq.fare || '')}
                        onChange={(e) =>
                          setRentalDrafts((prev) => ({ ...prev, [inq.id]: e.target.value }))
                        }
                        placeholder="Enter Your Fare (₹)"
                        className="w-full px-3 py-2 rounded-xl border-2 border-emerald-400 text-sm font-extrabold outline-none focus:border-green-600"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          disabled={quoteSendingBusy}
                          onClick={() =>
                            onSendRentalOffer?.(inq, Number(rentalDrafts[inq.id] ?? inq.fare ?? 0))
                          }
                          className="w-full py-2.5 px-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-[11px] sm:text-xs cursor-pointer disabled:opacity-60 text-center"
                        >
                          {quoteSendingBusy ? 'Sending...' : 'Send Quote'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectInquiry(inq.id)}
                          className="w-full py-2.5 px-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-[11px] sm:text-xs cursor-pointer text-center"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInquiryDetails(inq)}
                          className="w-full py-2.5 px-1.5 rounded-xl border border-slate-300 text-slate-800 font-extrabold text-[11px] sm:text-xs hover:bg-slate-50 cursor-pointer text-center"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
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

      {/* Segmented Tabs: New | Confirmed/Ongoing | Completed | Cancelled (Phase 4) */}
      <div className="grid grid-cols-4 bg-white p-1 rounded-2xl border border-slate-200 shadow-2xs">
        {[
          { id: 'available', label: `New (${state.activeTrip ? 0 : state.availableInquiries.length})` },
          { id: 'live', label: `Active (${state.activeTrip ? 1 : 0})` },
          { id: 'completed', label: `Done (${state.tripHistory.filter((h) => h.status === 'Completed').length})` },
          { id: 'cancelled', label: `Cancel (${state.tripHistory.filter((h) => h.status === 'Cancelled').length})` },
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
                {state.activeTrip.tripStarted
                  ? 'ONGOING • TRIP STARTED'
                  : state.activeTrip.otpVerified
                  ? 'OTP VERIFIED • SLIDE TO START'
                  : state.activeTrip.arrivedAtPickup
                  ? 'ARRIVED AT PICKUP'
                  : 'ACCEPTED • EN ROUTE TO PICKUP'}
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
              <div className="text-xs font-semibold text-slate-500">
                Total Distance: {state.activeTrip.distanceKm} km • Customer: {state.activeTrip.patientName}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenNavigation}
                className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
              >
                Open Active Trip &amp; Live Map
              </button>
              {onCancelTrip && (
                <button
                  type="button"
                  onClick={() => onOpenNavigation()}
                  className="w-full py-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-bold text-sm cursor-pointer"
                >
                  Cancel Booking (Reason)
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-slate-100 mx-auto flex items-center justify-center text-slate-400">
              <Ambulance className="w-8 h-8" />
            </div>
            <h3 className="font-display font-bold text-base text-slate-900">No Active Booking</h3>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              You are unlocked and available! New pending customer bookings will appear automatically.
            </p>
            <button
              type="button"
              onClick={() => setSubTab('available')}
              className="px-4 py-2 rounded-xl bg-green-600 text-white text-xs font-bold cursor-pointer"
            >
              Check Pending Bookings
            </button>
          </div>
        ))}

      {(subTab === 'available' || subTab === 'outstation') &&
        (state.activeTrip ? (
          <div className="bg-blue-50 rounded-2xl border border-blue-200 p-6 text-center space-y-2.5">
            <Lock className="w-8 h-8 text-blue-700 mx-auto" />
            <h3 className="font-display font-bold text-sm text-blue-950">
              Driver Account Locked on Active Booking ({state.activeTrip.id})
            </h3>
            <p className="text-xs text-blue-800 max-w-sm mx-auto">
              One Active Booking Per Driver is active. Other customer bookings are routed to next available drivers until this trip is Completed or Cancelled.
            </p>
            <button
              type="button"
              onClick={onOpenNavigation}
              className="px-4 py-2 rounded-xl bg-[#0B5ED7] text-white text-xs font-bold cursor-pointer"
            >
              Go to Active Booking
            </button>
          </div>
        ) : subTab === 'available' ? (
          renderInquiryList(state.availableInquiries)
        ) : (
          renderInquiryList(outstationInquiries)
        ))}

      {(subTab === 'history' || subTab === 'completed' || subTab === 'cancelled') && (() => {
        const filteredHist =
          subTab === 'completed'
            ? sortedHistory.filter((h) => h.status === 'Completed')
            : subTab === 'cancelled'
            ? sortedHistory.filter((h) => h.status === 'Cancelled')
            : sortedHistory
        return (
        <div className="space-y-3">
          {filteredHist.slice(0, visibleCount).map((trip) => (
            <div
              key={trip.id}
              onClick={() => setSelectedTrip(trip)}
              className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-green-400 transition cursor-pointer shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                    <span>{trip.dateLabel}</span>
                    {trip.istDate && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                        IST: {trip.istDate}
                      </span>
                    )}
                    {trip.bookingType === 'Outstation' && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        OUTSTATION
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{trip.routeShort}</div>
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                    <span>{trip.patientName || 'Customer'}</span>
                    <span>• {trip.serviceType}</span>
                    <span>• {trip.distanceKm} km</span>
                  </div>
                  {trip.cancelReason && (
                    <div className="mt-1 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-0.5 inline-block">
                      Reason: {trip.cancelReason}
                    </div>
                  )}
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
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        trip.status === 'Cancelled'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {trip.status}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}

          {filteredHist.length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
              No {subTab} trips found yet.
            </div>
          )}

          {visibleCount < filteredHist.length && (
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 4)}
              className="w-full py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Load More
            </button>
          )}
        </div>
        )
      })()}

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
