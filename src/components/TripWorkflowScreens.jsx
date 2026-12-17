import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  MapPin,
  Navigation,
  Phone,
  PhoneCall,
  Siren,
  Star,
  User,
} from 'lucide-react'
import { AmbulanceIllustration } from './BrandAssets'
import { CityMap } from './CityMap'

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
        <span className="text-xs font-bold text-slate-500">{inquiry.id}</span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col items-center">
          <AmbulanceIllustration className="w-56 h-28" sirenOn />
          <span className="mt-2 px-4 py-1 rounded-full bg-[#16A34A] text-white text-xs font-bold">
            {inquiry.serviceType}
          </span>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-100">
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
          <button
            type="button"
            onClick={() => onCall(inquiry.virtualNumber, inquiry.patientName)}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5" />
            Call
          </button>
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
            Accept & Navigate
          </button>
        </div>
      </div>
    </div>
  )
}

export function ActiveNavigationScreen({
  trip,
  sirenActive,
  onToggleSiren,
  onEndTrip,
  onCall,
  onBackHome,
}) {
  const [viewMode, setViewMode] = useState('map') // 'map' | 'details'
  const [progress, setProgress] = useState(0.22)

  // Smooth simulated GPS movement along the route
  useEffect(() => {
    const timer = setInterval(() => {
      setProgress((p) => (p >= 0.96 ? 0.96 : +(p + 0.015).toFixed(3)))
    }, 900)
    return () => clearInterval(timer)
  }, [])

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

  return (
    <div className="space-y-3">
      {/* Top Ola Driver "ON TRIP" Pill + View Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#16A34A] text-white text-xs font-extrabold tracking-wide shadow-sm">
          <span className="w-2 h-2 rounded-full bg-lime-300 animate-ping" />
          ON TRIP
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

          {/* Route Progress Scrubber */}
          <div className="px-4 pt-3 pb-1 flex items-center gap-3 text-[11px] font-semibold text-slate-500">
            <span>GPS Route</span>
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

          {/* Exact Ola Driver Bottom Passenger/Patient Card */}
          <div className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 border border-slate-200">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-display font-bold text-base text-slate-900">
                    {trip.patientName}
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
            </div>

            <button
              type="button"
              onClick={() => onEndTrip(trip)}
              className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-base shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="w-3.5 h-3.5 rounded-xs bg-white inline-block" />
              End Ride / Complete Trip
            </button>
          </div>
        </div>
      ) : (
        /* Active Details Screen matching Image 2 */
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-green-600 animate-pulse" />
              On Trip In Progress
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

          <button
            type="button"
            onClick={() => onEndTrip(trip)}
            className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-sm cursor-pointer"
          >
            End Trip
          </button>
        </div>
      )}
    </div>
  )
}

export function TripCompletedScreen({ trip, onViewHistory, onBackHome }) {
  const [showReceipt, setShowReceipt] = useState(false)

  if (!trip) return null

  return (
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
      </div>

      {showReceipt && (
        <div className="text-left bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2 text-xs">
          <div className="flex justify-between font-semibold text-slate-700">
            <span>Trip ID</span>
            <span>{trip.id}</span>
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
            <span>Base & Distance Fare</span>
            <span>₹{trip.fare}</span>
          </div>
          <div className="flex justify-between font-bold text-green-700 pt-1.5 border-t border-slate-200">
            <span>Credited to Wallet</span>
            <span>+₹{trip.fare}</span>
          </div>
        </div>
      )}

      <div className="space-y-2.5 pt-2">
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
  )
}
