import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  Gauge,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  PhoneCall,
  Route,
  Share2,
  ShieldAlert,
  Siren,
  Star,
  User,
  X,
} from 'lucide-react'
import { AmbulanceIllustration } from './BrandAssets'
import { CityMap } from './CityMap'
import { buildInvoiceText, downloadTripInvoice, shareTripInvoice } from '../lib/invoiceUtils'

function buildGoogleMapsUrl(pickup, drop) {
  const origin = encodeURIComponent(pickup || '')
  const dest = encodeURIComponent(drop || '')
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}&travelmode=driving`
}

export function InquiryDetailsScreen({
  inquiry,
  onBack,
  onAccept,
  onReject,
  onCall,
}) {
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
          <ArrowLeft className="w-4 h-4" /> Inquiry Details
        </button>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1">
            <KeyRound className="w-3 h-3" /> OTP: {inquiry.otp}
          </span>
          <span className="text-xs font-bold text-slate-500">{inquiry.id}</span>
        </div>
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
              {Number(inquiry.rentalHours || 0) > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                  {inquiry.rentalHours}h Rental
                </span>
              )}
              {inquiry.patientAge && (
                <span className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold">
                  Age {inquiry.patientAge} {inquiry.disease ? `• ${inquiry.disease}` : ''}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-slate-400">Pickup</div>
              <div className="text-sm font-bold text-slate-900">{inquiry.pickup}</div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-slate-400">Drop</div>
              <div className="text-sm font-bold text-slate-900">{inquiry.drop}</div>
            </div>
          </div>

          <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700">
            <span>Distance: {inquiry.distanceKm} km</span>
            <span>Est. Time: {inquiry.etaMin} min</span>
            <span className="text-green-700 text-sm">₹{inquiry.fare}</span>
          </div>
        </div>

        {/* Virtual Number Box */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-400">Virtual Number</div>
            <div className="text-sm font-bold text-slate-900">{inquiry.virtualNumber}</div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={buildGoogleMapsUrl(inquiry.pickup, inquiry.drop)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Google Maps
            </a>
            <button
              type="button"
              onClick={() => onCall(inquiry.virtualNumber, inquiry.patientName)}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5" />
              Call
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => onReject(inquiry.id)}
            className="py-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-sm border border-red-200 cursor-pointer"
          >
            Reject
          </button>
          <button
            type="button"
            onClick={() => onAccept(inquiry)}
            className="py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Navigation className="w-4 h-4" />
            Accept & Verify OTP
          </button>
        </div>
      </div>
    </div>
  )
}

export function ActiveNavigationScreen({
  trip,
  vehicleOdometer,
  sirenActive,
  onToggleSiren,
  onVerifyStartTrip,
  onEndTrip,
  onCall,
  onOpenSos,
  onBackHome,
  showToast,
}) {
  const [viewMode, setViewMode] = useState('map') // 'map' | 'details'
  const [progress, setProgress] = useState(0.18)
  const [otpInput, setOtpInput] = useState('')
  const [startOdoInput, setStartOdoInput] = useState(String(vehicleOdometer || 42142))
  const [endOdoModal, setEndOdoModal] = useState(false)
  const [endOdoInput, setEndOdoInput] = useState('')

  // Smooth simulated GPS movement along the route once OTP is verified
  useEffect(() => {
    if (!trip?.otpVerified) return
    const timer = setInterval(() => {
      setProgress((p) => (p >= 0.96 ? 0.96 : +(p + 0.015).toFixed(3)))
    }, 900)
    return () => clearInterval(timer)
  }, [trip?.otpVerified])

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

  const remainingKm = Math.max(0.1, trip.distanceKm * (1 - progress)).toFixed(1)
  const remainingMin = Math.max(1, Math.round(trip.etaMin * (1 - progress)))

  const handleVerifySubmit = (e) => {
    e.preventDefault()
    if (otpInput.trim() !== String(trip.otp)) {
      showToast(`Invalid OTP! Please enter patient OTP (${trip.otp})`, 'error')
      return
    }
    const startOdo = parseInt(startOdoInput, 10)
    if (!startOdo || startOdo <= 0) {
      showToast('Please enter valid Start Odometer reading (km)', 'error')
      return
    }
    onVerifyStartTrip(startOdo)
  }

  const openEndTripModal = () => {
    const startOdo = trip.startOdometer || vehicleOdometer || 42142
    const suggestedEnd = Math.max(startOdo + 1, Math.round(startOdo + Number(trip.distanceKm || 2)))
    setEndOdoInput(String(suggestedEnd))
    setEndOdoModal(true)
  }

  const confirmEndTrip = (e) => {
    e.preventDefault()
    const startOdo = trip.startOdometer || vehicleOdometer || 42142
    const endOdo = parseInt(endOdoInput, 10)
    if (!endOdo || endOdo < startOdo) {
      showToast(`End odometer must be at least ${startOdo} km`, 'error')
      return
    }
    setEndOdoModal(false)
    onEndTrip(trip, endOdo)
  }

  return (
    <div className="space-y-3">
      {/* Top Status + SOS + View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#16A34A] text-white text-xs font-extrabold tracking-wide shadow-sm">
            <span className="w-2 h-2 rounded-full bg-lime-300 animate-ping" />
            {trip.otpVerified ? 'ON TRIP' : 'PICKUP & OTP'}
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
            Map Navigation
          </button>
          <button
            type="button"
            onClick={() => setViewMode('details')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              viewMode === 'details' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Active Details
          </button>
        </div>
      </div>

      {/* OTP + Start Odometer Verification Gate before Trip Starts */}
      {!trip.otpVerified && (
        <form
          onSubmit={handleVerifySubmit}
          className="bg-white rounded-2xl border-2 border-amber-400 p-4 sm:p-5 shadow-md space-y-3.5"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-sm text-slate-900">
                  Verify Start OTP & Odometer
                </h3>
                <p className="text-[11px] text-slate-500">
                  Ask {trip.patientName} for the 4-digit pickup OTP to begin trip
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOtpInput(String(trip.otp))}
              className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
            >
              Demo OTP: {trip.otp} (Auto-fill)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                4-Digit Start OTP *
              </label>
              <input
                type="text"
                maxLength={4}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                placeholder="Enter 4-digit OTP"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-center tracking-[0.4em] font-extrabold text-base text-slate-900 outline-none focus:border-green-600"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mb-1">
                <Gauge className="w-3.5 h-3.5 text-green-600" />
                Start Odometer (km) *
              </label>
              <input
                type="number"
                value={startOdoInput}
                onChange={(e) => setStartOdoInput(e.target.value)}
                placeholder="e.g. 42142"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-base text-slate-900 outline-none focus:border-green-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm shadow-xs cursor-pointer"
            >
              Verify OTP & Start Trip
            </button>
            <a
              href={buildGoogleMapsUrl('Current Location', trip.pickup)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              Pickup on Google Maps
            </a>
          </div>
        </form>
      )}

      {viewMode === 'map' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <CityMap
            mode="navigation"
            pickup={trip.pickup}
            drop={trip.drop}
            progress={progress}
            sirenActive={sirenActive}
            onToggleSiren={onToggleSiren}
            heightClass="h-72 sm:h-80"
          />

          {/* Google Maps External Launch Bar + Route Progress */}
          <div className="px-4 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100">
            <div className="flex items-center gap-2 flex-1 min-w-[180px] text-[11px] font-semibold text-slate-500">
              <span>Route</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={progress}
                onChange={(e) => setProgress(parseFloat(e.target.value))}
                className="flex-1 accent-green-600 cursor-pointer"
              />
              <span className="text-green-700 font-bold">{remainingKm} km left</span>
            </div>

            <a
              href={buildGoogleMapsUrl(trip.pickup, trip.drop)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-2xs"
            >
              <Navigation className="w-3.5 h-3.5" />
              Navigate on Google Maps
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* Bottom Patient / Trip Card */}
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 border border-slate-200">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                    <span>{trip.patientName}</span>
                    {trip.bookingType === 'Outstation' && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        OUTSTATION
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <span>{trip.rating}</span>
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span className="text-slate-400">• {trip.serviceType}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onCall(trip.virtualNumber, trip.patientName)}
                className="w-11 h-11 rounded-full bg-slate-100 hover:bg-green-50 text-slate-800 hover:text-green-700 flex items-center justify-center border border-slate-200 cursor-pointer"
                title="Call patient contact"
              >
                <PhoneCall className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 space-y-2 border border-slate-100">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-800">
                <span className="w-2.5 h-2.5 rounded-full bg-green-600 shrink-0" />
                <span>Pickup: {trip.pickup}</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-800">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 shrink-0" />
                <span>Drop: {trip.drop}</span>
              </div>
              {trip.startOdometer && (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 pt-1 border-t border-slate-200/70">
                  <Gauge className="w-4 h-4" />
                  <span>Start Odometer: {trip.startOdometer.toLocaleString('en-IN')} km</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={openEndTripModal}
              disabled={!trip.otpVerified}
              className={`w-full py-3.5 rounded-xl font-bold text-base shadow-sm flex items-center justify-center gap-2 ${
                trip.otpVerified
                  ? 'bg-[#16A34A] hover:bg-[#15803D] text-white cursor-pointer'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
            >
              <span className="w-3.5 h-3.5 rounded-xs bg-current inline-block" />
              {trip.otpVerified ? 'End Ride / Complete Trip' : 'Verify Start OTP First'}
            </button>
          </div>
        </div>
      ) : (
        /* Active Details View */
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-green-600 animate-pulse" />
              {trip.otpVerified ? 'On Trip In Progress' : 'Waiting for OTP Verification'}
            </span>
          </div>

          <div className="flex justify-center">
            <AmbulanceIllustration className="w-60 h-32" sirenOn={sirenActive} />
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-3">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-slate-800 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Pickup: {remainingKm} km ({remainingMin} min)
                </div>
                <div className="text-xs text-slate-500">{trip.pickup}</div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-slate-900">Drop: {trip.drop}</div>
                <div className="text-xs text-slate-500">
                  Fare: ₹{trip.fare} • {trip.serviceType}
                </div>
              </div>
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
              Call Patient
            </button>
          </div>

          <a
            href={buildGoogleMapsUrl(trip.pickup, trip.drop)}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2"
          >
            <Navigation className="w-4 h-4" />
            Open Turn-by-Turn in Google Maps
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            type="button"
            onClick={openEndTripModal}
            disabled={!trip.otpVerified}
            className={`w-full py-3.5 rounded-xl font-bold text-sm shadow-sm ${
              trip.otpVerified
                ? 'bg-red-600 hover:bg-red-700 text-white cursor-pointer'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          >
            {trip.otpVerified ? 'End Trip (Enter End Odometer)' : 'Verify Start OTP First'}
          </button>
        </div>
      )}

      {/* End Odometer Modal */}
      {endOdoModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={confirmEndTrip}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gauge className="w-5 h-5 text-green-600" />
                <h3 className="font-display font-bold text-lg text-slate-900">
                  End Odometer Reading
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEndOdoModal(false)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex justify-between">
              <span className="text-slate-500">Start Odometer:</span>
              <span className="font-bold text-slate-900">
                {(trip.startOdometer || vehicleOdometer || 42142).toLocaleString('en-IN')} km
              </span>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">
                Enter Final Odometer (km) *
              </label>
              <input
                type="number"
                value={endOdoInput}
                onChange={(e) => setEndOdoInput(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-lg font-extrabold text-slate-900 outline-none focus:border-green-600"
              />
              {endOdoInput && Number(endOdoInput) >= (trip.startOdometer || vehicleOdometer || 42142) && (
                <div className="mt-1.5 text-xs font-bold text-green-700">
                  Total Distance Driven:{' '}
                  {Number(endOdoInput) - (trip.startOdometer || vehicleOdometer || 42142)} km
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
            >
              Confirm & Complete Trip
            </button>
          </form>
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
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center shadow-sm space-y-5">
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-full bg-green-600 text-white flex items-center justify-center shadow-lg">
            <Check className="w-11 h-11 stroke-[3]" />
          </div>
        </div>

        <div className="space-y-1">
          <h2 className="font-display text-2xl font-extrabold text-slate-900">
            Trip Completed!
          </h2>
          <p className="text-sm text-slate-500">
            Your Trip has been successfully completed & credited to your wallet.
          </p>
        </div>

        <div className="py-4 px-6 rounded-2xl bg-emerald-50 border border-emerald-200 inline-block">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            Trip Earnings
          </div>
          <div className="font-display text-4xl font-extrabold text-green-700 mt-1">
            ₹{trip.fare}
          </div>
          {trip.startOdometer != null && trip.endOdometer != null && (
            <div className="text-xs font-bold text-emerald-800 mt-1.5">
              Odometer: {trip.startOdometer} → {trip.endOdometer} km ({trip.endOdometer - trip.startOdometer} km driven)
            </div>
          )}
        </div>

        {showReceipt && (
          <div className="text-left bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2 text-xs">
            <div className="flex justify-between font-semibold text-slate-700">
              <span>Trip ID</span>
              <span>{trip.id}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Booking Type</span>
              <span className="font-bold text-slate-900">{trip.bookingType || 'Local'}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Route</span>
              <span className="font-medium text-slate-900">{trip.routeShort}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Service Type</span>
              <span>{trip.serviceType}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Verified OTP</span>
              <span>{trip.otp}</span>
            </div>
            <div className="flex justify-between font-bold text-green-700 pt-1.5 border-t border-slate-200">
              <span>Credited to Wallet</span>
              <span>+₹{trip.fare}</span>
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
              className="py-3 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-black cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
