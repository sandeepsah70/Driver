import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  ExternalLink,
  KeyRound,
  MessageCircle,
  Navigation,
  PhoneCall,
  ShieldAlert,
  Snowflake,
  Star,
  Users,
  Wind,
} from 'lucide-react'
import { AmbulanceIllustration, DriverAvatar } from '../components/BrandAssets'
import { CityMap } from '../components/CityMap'
import { ADDON_OPTIONS, AMBULANCE_CATALOG } from './customerData'

export function BookAmbulanceScreen({
  state,
  onBack,
  onUpdateField,
  onSelectCategory,
  onSelectVehicle,
  onToggleAddon,
  onConfirmBooking,
}) {
  const vehicles = AMBULANCE_CATALOG[state.selectedCategory] || AMBULANCE_CATALOG.BLS
  const chosenVehicle =
    vehicles.find((v) => v.id === state.selectedVehicleId) || vehicles[0]

  const addonsTotal = ADDON_OPTIONS.reduce(
    (sum, opt) => sum + (state.addons[opt.id] ? opt.price : 0),
    0
  )
  const totalFare = (chosenVehicle?.price || 1200) + addonsTotal

  const quickHospitals = [
    'AIIMS / MY Hospital, Indore',
    'Bombay Hospital, Indore',
    'Civil Hospital, Indore',
    'Railway Station, Indore',
  ]

  const addonIcons = {
    oxygen: Wind,
    ac: Snowflake,
    shiftingBoy: Users,
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-display font-bold text-lg text-slate-900">Book Ambulance</h2>
      </div>

      {/* Pickup & Drop Location Card (Ola Book Ride style) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5 relative">
        <div className="flex items-center gap-3">
          <span className="w-3 h-3 rounded-full bg-green-600 shrink-0" />
          <input
            value={state.pickupAddress}
            onChange={(e) => onUpdateField('pickupAddress', e.target.value)}
            placeholder="Pickup Location"
            className="w-full text-sm font-bold text-slate-900 outline-none border-b border-slate-100 pb-2"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="w-3 h-3 rounded-full bg-red-600 shrink-0" />
          <input
            value={state.dropAddress}
            onChange={(e) => onUpdateField('dropAddress', e.target.value)}
            placeholder="Where to? (Hospital / Destination)"
            className="w-full text-sm font-bold text-slate-900 outline-none pt-0.5"
          />
          <button
            type="button"
            onClick={() => {
              const p = state.pickupAddress
              onUpdateField('pickupAddress', state.dropAddress)
              onUpdateField('dropAddress', p)
            }}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
            title="Swap Pickup and Drop"
          >
            <ArrowUpDown className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {quickHospitals.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => onUpdateField('dropAddress', h)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                state.dropAddress === h
                  ? 'bg-green-600 text-white border-green-600'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {h.split(',')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Category Tabs: BLS | ICU | Dead Body | Outstation (Image 2) */}
      <div className="grid grid-cols-4 bg-white p-1 rounded-2xl border border-slate-200 shadow-2xs">
        {['BLS', 'ICU', 'Dead Body', 'Outstation'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onSelectCategory(cat)}
            className={`py-2.5 px-1 rounded-xl text-[11px] sm:text-xs font-bold transition cursor-pointer ${
              state.selectedCategory === cat
                ? 'bg-[#16A34A] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Vehicle Options List (Ola Ride Selector + Image 2 Vehicles) */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
        {vehicles.map((veh) => {
          const selected = chosenVehicle?.id === veh.id
          return (
            <button
              key={veh.id}
              type="button"
              onClick={() => onSelectVehicle(veh.id)}
              className={`w-full p-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                selected ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-16 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                  <AmbulanceIllustration className="w-16 h-10" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display font-bold text-sm text-slate-900">
                      {veh.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {veh.category}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {veh.etaMin} min • {veh.distanceKm} km • {veh.desc}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="font-display font-extrabold text-base text-slate-900">
                  ₹{veh.price.toLocaleString('en-IN')}
                </span>
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    selected ? 'border-green-600 bg-green-600' : 'border-slate-300'
                  }`}
                >
                  {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Additional Options Toggles (Oxygen Support, AC Facility, Shifting Boy) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-sm text-slate-900">Additional Options</h3>
        <div className="divide-y divide-slate-100">
          {ADDON_OPTIONS.map((opt) => {
            const Icon = addonIcons[opt.id] || Wind
            const active = !!state.addons[opt.id]
            return (
              <div key={opt.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-green-700 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900">{opt.label}</div>
                    <div className="text-[11px] text-slate-500">+₹{opt.price}</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleAddon(opt.id)}
                  className={`w-12 h-7 rounded-full p-1 transition flex items-center cursor-pointer ${
                    active ? 'bg-[#16A34A] justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow" />
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Confirm Book Ambulance CTA */}
      <button
        type="button"
        onClick={() => onConfirmBooking(chosenVehicle, totalFare)}
        className="w-full py-4 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-display font-extrabold text-base shadow-md transition cursor-pointer"
      >
        Book Ambulance • ₹{totalFare.toLocaleString('en-IN')}
      </button>
    </div>
  )
}

export function LiveTrackingScreen({
  booking,
  completedBooking,
  onAdvanceStage,
  onCompleteRide,
  onSubmitRating,
  onCancelBooking,
  onCallDriver,
  onOpenSos,
  onDoneToHome,
}) {
  const [stars, setStars] = useState(5)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMsg, setChatMsg] = useState('')
  const [chatLog, setChatLog] = useState([
    { from: 'driver', text: 'I am on the way to your pickup location with siren priority.' },
  ])

  // Auto-advance from 'searching' -> 'on_way' after 2.2s
  useEffect(() => {
    if (booking?.stage !== 'searching') return
    const timer = setTimeout(() => {
      onAdvanceStage('on_way')
    }, 2200)
    return () => clearTimeout(timer)
  }, [booking?.stage, onAdvanceStage])

  // Step 5: Ride Completed! (Exact Ola Screen 7)
  if (!booking && completedBooking) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 text-center shadow-sm space-y-5">
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-full bg-[#16A34A] text-white flex items-center justify-center shadow-lg">
            <Check className="w-11 h-11 stroke-[3]" />
          </div>
        </div>

        <div className="space-y-1">
          <h2 className="font-display text-2xl font-extrabold text-slate-900">
            Ride Completed!
          </h2>
          <div className="font-display text-4xl font-extrabold text-slate-950">
            ₹{completedBooking.fare.toLocaleString('en-IN')}
          </div>
          <div className="text-xs font-bold text-green-700">
            {completedBooking.paymentMode}
          </div>
        </div>

        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex items-center gap-3 text-left">
          <AmbulanceIllustration className="w-16 h-10 shrink-0" />
          <div>
            <div className="text-sm font-bold text-slate-900">{completedBooking.vehicleName}</div>
            <div className="text-xs text-slate-500">
              {completedBooking.distanceKm} km • {completedBooking.durationMin} min • Driver:{' '}
              {completedBooking.driverName}
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <div className="text-sm font-bold text-slate-800">Rate your ride</div>
          <div className="flex items-center justify-center gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setStars(n)}
                className="p-1 hover:scale-110 transition cursor-pointer"
              >
                <Star
                  className={`w-8 h-8 ${
                    n <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onSubmitRating(completedBooking.id, stars)
            onDoneToHome()
          }}
          className="w-full py-3.5 rounded-full bg-[#111827] hover:bg-black text-white font-bold text-base cursor-pointer"
        >
          Done
        </button>
      </div>
    )
  }

  if (!booking) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <p className="text-sm text-slate-600">No active ambulance booking right now.</p>
        <button
          type="button"
          onClick={onDoneToHome}
          className="px-5 py-2.5 rounded-xl bg-green-600 text-white text-xs font-bold cursor-pointer"
        >
          Go to Home
        </button>
      </div>
    )
  }

  const stage = booking.stage // 'searching' | 'on_way' | 'arrived' | 'in_trip'
  const mapProgress =
    stage === 'searching' ? 0.08 : stage === 'on_way' ? 0.52 : stage === 'arrived' ? 0.92 : 0.72

  const bannerTitle =
    stage === 'searching'
      ? 'Finding your ambulance...'
      : stage === 'on_way'
      ? 'Your ambulance is on the way'
      : stage === 'arrived'
      ? 'Driver has arrived'
      : 'En route to Hospital'

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    booking.pickup
  )}&destination=${encodeURIComponent(booking.drop)}&travelmode=driving`

  return (
    <div className="space-y-3">
      {/* Top Status Pill */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
          <span className="w-2.5 h-2.5 rounded-full bg-green-600 animate-pulse" />
          {bannerTitle}
        </div>
        <button
          type="button"
          onClick={onOpenSos}
          className="px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          SOS 108
        </button>
      </div>

      {/* Stepper from Image 2: Booked -> On The Way -> Arrived */}
      <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex items-center justify-between text-xs font-bold">
        {[
          { key: 'searching', label: 'Booked' },
          { key: 'on_way', label: 'On The Way' },
          { key: 'arrived', label: 'Arrived' },
          { key: 'in_trip', label: 'On Trip' },
        ].map((step, idx) => {
          const order = ['searching', 'on_way', 'arrived', 'in_trip']
          const done = order.indexOf(stage) >= idx
          return (
            <div key={step.key} className="flex items-center gap-1.5">
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                  done ? 'bg-green-600 text-white' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {done ? '✓' : idx + 1}
              </span>
              <span className={done ? 'text-slate-900' : 'text-slate-400'}>{step.label}</span>
            </div>
          )
        })}
      </div>

      {/* Interactive Live Map */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <CityMap
          mode={stage === 'searching' ? 'home' : 'navigation'}
          pickup={booking.pickup}
          drop={booking.drop}
          progress={mapProgress}
          sirenActive={stage !== 'searching'}
          heightClass="h-64 sm:h-72"
        />

        {/* ETA + Google Maps link */}
        <div className="px-4 py-2.5 bg-slate-50 border-y border-slate-100 flex items-center justify-between text-xs">
          <div className="font-bold text-slate-800">
            {stage === 'searching'
              ? 'Matching nearest ambulance...'
              : stage === 'on_way'
              ? `Arriving in ${booking.etaMin} min (${booking.distanceKm} km)`
              : stage === 'arrived'
              ? 'Ambulance is waiting at pickup point'
              : `Dropping at ${booking.drop}`}
          </div>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:underline font-bold inline-flex items-center gap-1"
          >
            Google Maps <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {/* Share OTP Bar */}
        <div className="px-4 py-3 bg-amber-50/80 border-b border-amber-100 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
            <KeyRound className="w-4 h-4 text-amber-600" />
            <span>Share OTP with Driver at Pickup</span>
          </div>
          <span className="px-3 py-1 rounded-lg bg-slate-900 text-lime-300 font-display font-extrabold tracking-widest text-sm">
            {booking.otp}
          </span>
        </div>

        {/* Driver Details Card (matching Ola & Image 2) */}
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <DriverAvatar name={booking.driverName} size="md" />
              <div>
                <div className="font-display font-bold text-base text-slate-900">
                  {booking.driverName}
                </div>
                <div className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>{booking.driverRating}</span>
                  <span className="text-slate-400">(124 Trips)</span>
                </div>
                <div className="text-[11px] font-bold text-slate-700 mt-0.5">
                  {booking.vehicleName} • {booking.vehicleNumber}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onCallDriver(booking.driverPhone, booking.driverName)}
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-green-50 text-slate-800 hover:text-green-700 flex items-center justify-center border border-slate-200 cursor-pointer"
                title="Call Driver"
              >
                <PhoneCall className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setChatOpen((v) => !v)}
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-700 flex items-center justify-center border border-slate-200 cursor-pointer"
                title="Message Driver"
              >
                <MessageCircle className="w-4 h-4" />
              </button>
            </div>
          </div>

          {chatOpen && (
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2">
              <div className="max-h-28 overflow-y-auto space-y-1.5 text-xs">
                {chatLog.map((m, idx) => (
                  <div
                    key={idx}
                    className={`px-2.5 py-1.5 rounded-lg max-w-[85%] ${
                      m.from === 'user'
                        ? 'bg-green-600 text-white ml-auto'
                        : 'bg-white border border-slate-200 text-slate-800'
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  value={chatMsg}
                  onChange={(e) => setChatMsg(e.target.value)}
                  placeholder="Message driver..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!chatMsg.trim()) return
                    setChatLog((prev) => [
                      ...prev,
                      { from: 'user', text: chatMsg.trim() },
                      { from: 'driver', text: 'Noted! Reaching in a couple of minutes.' },
                    ])
                    setChatMsg('')
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Send
                </button>
              </div>
            </div>
          )}

          {/* Step-by-Step Controls matching Ola Screens 4 -> 5 -> 6 -> 7 */}
          <div className="space-y-2">
            {stage === 'searching' && (
              <button
                type="button"
                onClick={() => onAdvanceStage('on_way')}
                className="w-full py-3 rounded-full bg-[#16A34A] text-white font-bold text-sm cursor-pointer"
              >
                Assign Driver Immediately →
              </button>
            )}

            {stage === 'on_way' && (
              <button
                type="button"
                onClick={() => onAdvanceStage('arrived')}
                className="w-full py-3.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
              >
                Driver Arrived at Pickup →
              </button>
            )}

            {stage === 'arrived' && (
              <button
                type="button"
                onClick={() => onAdvanceStage('in_trip')}
                className="w-full py-3.5 rounded-full bg-[#111827] hover:bg-black text-white font-bold text-sm cursor-pointer"
              >
                Start Ride (OTP {booking.otp} Verified)
              </button>
            )}

            {stage === 'in_trip' && (
              <button
                type="button"
                onClick={() => onCompleteRide(booking)}
                className="w-full py-3.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Navigation className="w-4 h-4" />
                Reached Hospital • Complete Ride (₹{booking.fare})
              </button>
            )}

            {stage !== 'in_trip' && (
              <button
                type="button"
                onClick={() => onCancelBooking(booking)}
                className="w-full py-2.5 rounded-full border border-red-200 text-red-600 hover:bg-red-50 font-bold text-xs cursor-pointer"
              >
                Cancel Booking
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
