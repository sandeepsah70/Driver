import React, { useState } from 'react'
import {
  ArrowLeft,
  ArrowUpDown,
  Box,
  Check,
  Clock,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  MessageCircle,
  Minus,
  Navigation,
  Phone,
  PhoneCall,
  Plus,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Star,
  User,
  Users,
  Wind,
} from 'lucide-react'
import { AmbulanceIllustration, DriverAvatar } from '../components/BrandAssets'
import { CityMap, GoogleMapRouteMap } from '../components/CityMap'
import { IndiaLocationInput } from '../components/IndiaLocationInput'
import { maskPhoneToVirtual } from '../hospital/hospitalStore'
import {
  buildInvoiceText,
  buildTripInvoiceData,
  downloadTripInvoice,
  shareTripInvoice,
} from '../lib/invoiceUtils'
import {
  AMBULANCE_CATALOG,
  HELPLINE_NUMBER,
  RENTAL_TIME_SLOTS,
  SOS_NUMBER,
} from './customerData'

export function BookAmbulanceScreen({
  state,
  adminConfig,
  onBack,
  onUpdateField,
  onSelectCategory,
  onSelectVehicle,
  onToggleAddon,
  onChangeAddonField,
  onConfirmBooking,
}) {
  const [fareConfirmOpen, setFareConfirmOpen] = useState(false)
  const cat = state.selectedCategory || 'BLS'
  const rawVehicles = AMBULANCE_CATALOG[cat] || AMBULANCE_CATALOG.BLS
  const fareOverrides = adminConfig?.vehicleFares || []
  const vehicles = rawVehicles
    .map((v) => {
      const ov = fareOverrides.find(
        (f) => f.id === v.id || f.vehicleName?.toLowerCase() === v.name.toLowerCase()
      )
      if (!ov) return v
      return {
        ...v,
        price: Number(ov.baseFare || v.price),
        hourlyRate: ov.hourlyRate > 0 ? Number(ov.hourlyRate) : v.hourlyRate,
        hiddenByAdmin: ov.active === false,
      }
    })
    .filter((v) => !v.hiddenByAdmin)
  const chosenVehicle =
    vehicles.find((v) => v.id === state.selectedVehicleId) || vehicles[0] || rawVehicles[0]

  const addonPricing = adminConfig?.addonAndSpecialPricing || {}
  const oxygenPrice = Number(addonPricing.oxygenPrice ?? 250)
  const shiftingBoyPrice = Number(addonPricing.shiftingBoyPrice ?? 300)
  const fridgeBoxPrice = Number(addonPricing.fridgeBoxPrice ?? 500)
  const acPrice = Number(addonPricing.acPrice ?? 200)
  const deadBodySupportPrice = Number(addonPricing.deadBodySupportPrice ?? 600)
  const rentalBaseFare = Number(addonPricing.rentalBaseFare ?? 1000)
  const rentalHourlyRate = Number(addonPricing.rentalHourlyRate ?? 500)
  const outstationBaseFare = Number(addonPricing.outstationBaseFare ?? 2400)

  const getVehiclePrice = (veh) => {
    const ov = fareOverrides.find(
      (f) => f.id === veh.id || f.vehicleName?.toLowerCase() === veh.name.toLowerCase()
    )
    if (cat === 'Rental') {
      if (ov && Number(ov.hourlyRate) > 0) {
        return Number(ov.hourlyRate) * (state.rentalHours || 2)
      }
      if (rentalHourlyRate > 0) {
        return Math.max(rentalBaseFare, rentalHourlyRate * (state.rentalHours || 2))
      }
      if (veh.hourlyRate) {
        return veh.hourlyRate * (state.rentalHours || 2)
      }
    }
    if (cat === 'Outstation' && !ov && outstationBaseFare > 0) {
      return Math.max(Number(veh.price || 0), outstationBaseFare)
    }
    return veh.price
  }

  const basePrice = chosenVehicle ? getVehiclePrice(chosenVehicle) : 1200

  let addonsTotal = 0
  if ((cat === 'BLS' || cat === 'Outstation' || cat === 'Rental') && state.addons.oxygen) {
    addonsTotal += oxygenPrice
  }
  if (cat !== 'ICU' && state.addons.ac) {
    addonsTotal += acPrice
  }
  if (cat === 'Dead Body' && state.addons.freezerBox) {
    addonsTotal += fridgeBoxPrice
  }
  if (cat === 'Outstation' && state.addons.deadBodySupport) {
    addonsTotal += deadBodySupportPrice
  }
  const shiftingCount = Number(state.addons.shiftingBoys || 0)
  addonsTotal += shiftingCount * shiftingBoyPrice

  const totalFare = basePrice + addonsTotal

  const quickHospitals = [
    'Bombay Hospital, Indore',
    'Apollo / CHL Hospital, Indore',
    'Civil Hospital, Indore',
    'Sai Rehab & Physiotherapy Center',
  ]

  return (
    <div className="space-y-3.5 w-full max-w-full min-w-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-700 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 truncate">
            Book Ambulance
          </h2>
        </div>
        <a
          href={`tel:${HELPLINE_NUMBER}`}
          className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          <Phone className="w-3.5 h-3.5 text-lime-300 shrink-0" />
          <span>{HELPLINE_NUMBER}</span>
        </a>
      </div>

      {/* Editable Pickup & Drop Location Card (All India Pincode & Area Search) */}
      <div className="w-full min-w-0 bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-2xs space-y-2.5">
        <div className="min-w-0">
          <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
            Pickup Location (All India City / Area / Pincode)
          </label>
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2 min-w-0">
            <span className="w-3 h-3 rounded-full bg-green-600 shrink-0" />
            <div className="flex-1 min-w-0">
              <IndiaLocationInput
                value={state.pickupAddress}
                onChange={(val) => onUpdateField('pickupAddress', val)}
                placeholder="Search pickup city, area or pincode"
              />
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
            Drop Location (All India City / Area / Pincode)
          </label>
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-full bg-red-600 shrink-0" />
            <div className="flex-1 min-w-0">
              <IndiaLocationInput
                value={state.dropAddress}
                onChange={(val) => onUpdateField('dropAddress', val)}
                placeholder="Search drop city, area or pincode"
              />
            </div>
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
          <a
            href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
              state.pickupAddress || ''
            )}&destination=${encodeURIComponent(state.dropAddress || '')}&travelmode=driving`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 inline-flex items-center gap-1"
          >
            Route on Google Maps <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* 5 Category Tabs: BLS | ICU | Dead Body | Outstation | Rental */}
      <div className="flex flex-wrap sm:grid sm:grid-cols-5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs gap-1">
        {['BLS', 'ICU', 'Dead Body', 'Outstation', 'Rental'].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => onSelectCategory(tab)}
            className={`flex-1 min-w-[30%] sm:min-w-0 py-2 px-2 sm:px-1 rounded-xl text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              cat === tab
                ? 'bg-[#16A34A] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50 bg-slate-50/70 sm:bg-transparent'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Rental Time & Duration Selector */}
      {cat === 'Rental' && (
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-green-700" />
              <h3 className="font-display font-bold text-sm text-slate-900">
                Select Rental Time Package
              </h3>
            </div>
            <span className="text-xs font-bold text-green-700">
              {state.rentalHours} Hours Selected
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {RENTAL_TIME_SLOTS.map((slot) => (
              <button
                key={slot.hours}
                type="button"
                onClick={() => onUpdateField('rentalHours', slot.hours)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  state.rentalHours === slot.hours
                    ? 'bg-[#16A34A] text-white border-green-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {slot.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                Custom Hours
              </label>
              <input
                type="number"
                min="1"
                max="72"
                value={state.rentalHours}
                onChange={(e) =>
                  onUpdateField('rentalHours', Math.max(1, parseInt(e.target.value || '1', 10)))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold outline-none focus:border-green-600"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                Pickup Time
              </label>
              <input
                type="text"
                value={state.rentalStartTime}
                onChange={(e) => onUpdateField('rentalStartTime', e.target.value)}
                placeholder="e.g. Immediate or 04:00 PM"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold outline-none focus:border-green-600"
              />
            </div>
          </div>
        </div>
      )}

      {/* Vehicle Options List */}
      <div className="w-full min-w-0 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
        {vehicles.map((veh) => {
          const selected = chosenVehicle?.id === veh.id
          const price = getVehiclePrice(veh)
          return (
            <button
              key={veh.id}
              type="button"
              onClick={() => onSelectVehicle(veh.id)}
              className={`w-full min-w-0 p-3 sm:p-3.5 flex items-center justify-between gap-2 sm:gap-3 text-left transition cursor-pointer ${
                selected ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <div className="w-12 h-10 sm:w-16 sm:h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                  <AmbulanceIllustration className="w-12 h-8 sm:w-16 sm:h-10" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-display font-bold text-xs sm:text-sm text-slate-900 truncate max-w-full">
                      {veh.name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[9px] sm:text-[10px] font-bold shrink-0">
                      {veh.category}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    {cat === 'Rental'
                      ? `${state.rentalHours} hrs (${state.rentalHours * 10} km) • ${veh.desc}`
                      : `${veh.etaMin} min • ${veh.distanceKm} km • ${veh.desc}`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-display font-extrabold text-sm sm:text-base text-slate-900 whitespace-nowrap">
                  ₹{price.toLocaleString('en-IN')}
                </span>
                <span
                  className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    selected ? 'border-green-600 bg-green-600' : 'border-slate-300'
                  }`}
                >
                  {selected && <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white" />}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Category-Aware Additional Options */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-sm text-slate-900">Additional Options</h3>

        <div className="divide-y divide-slate-100">
          {/* Oxygen Support ONLY for BLS, Outstation, Rental (Removed from ICU & Dead Body) */}
          {(cat === 'BLS' || cat === 'Outstation' || cat === 'Rental') && (
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-green-700 flex items-center justify-center">
                  <Wind className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900">Oxygen Support</div>
                  <div className="text-[11px] text-slate-500">+₹{oxygenPrice}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleAddon('oxygen')}
                className={`w-12 h-7 rounded-full p-1 transition flex items-center cursor-pointer ${
                  state.addons.oxygen ? 'bg-[#16A34A] justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </button>
            </div>
          )}

          {/* ICU: Patient Age Input (instead of Oxygen Support) */}
          {cat === 'ICU' && (
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900">
                    Patient Age (Years)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Required for ICU Ventilator setup
                  </div>
                </div>
              </div>
              <input
                type="number"
                min="0"
                max="120"
                value={state.addons.patientAge || ''}
                onChange={(e) => onChangeAddonField('patientAge', e.target.value)}
                placeholder="Age"
                className="w-24 px-3 py-2 rounded-xl border border-slate-300 text-center text-sm font-bold outline-none focus:border-green-600"
              />
            </div>
          )}

          {/* Dead Body: Freezer Box Option (instead of Oxygen Support) */}
          {cat === 'Dead Body' && (
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                  <Box className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900">Freezer Box</div>
                  <div className="text-[11px] text-slate-500">+₹{fridgeBoxPrice} • Ice-cooled dead body box</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleAddon('freezerBox')}
                className={`w-12 h-7 rounded-full p-1 transition flex items-center cursor-pointer ${
                  state.addons.freezerBox
                    ? 'bg-[#16A34A] justify-end'
                    : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </button>
            </div>
          )}

          {/* Outstation: Dead Body Support Option */}
          {cat === 'Outstation' && (
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <Box className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900">
                    Dead Body Transfer / Box
                  </div>
                  <div className="text-[11px] text-slate-500">+₹{deadBodySupportPrice} • Outstation body carrier</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleAddon('deadBodySupport')}
                className={`w-12 h-7 rounded-full p-1 transition flex items-center cursor-pointer ${
                  state.addons.deadBodySupport
                    ? 'bg-[#16A34A] justify-end'
                    : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </button>
            </div>
          )}

          {/* AC Facility (Removed for ICU category) */}
          {cat !== 'ICU' && (
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-green-700 flex items-center justify-center">
                  <Snowflake className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900">AC Facility</div>
                  <div className="text-[11px] text-slate-500">+₹{acPrice}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleAddon('ac')}
                className={`w-12 h-7 rounded-full p-1 transition flex items-center cursor-pointer ${
                  state.addons.ac ? 'bg-[#16A34A] justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </button>
            </div>
          )}

          {/* Shifting Boy Number / Quantity Input (Across all categories) */}
          <div className="py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-green-700 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-bold text-slate-900">
                  Shifting Boy (Number of Helpers)
                </div>
                <div className="text-[11px] text-slate-500">
                  ₹{shiftingBoyPrice} per boy • Enter count needed
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeAddonField('shiftingBoys', Math.max(0, shiftingCount - 1))
                }
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-800 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min="0"
                max="10"
                value={shiftingCount}
                onChange={(e) =>
                  onChangeAddonField(
                    'shiftingBoys',
                    Math.max(0, Math.min(10, parseInt(e.target.value || '0', 10)))
                  )
                }
                className="w-12 py-1.5 rounded-xl border border-slate-300 text-center text-sm font-extrabold text-slate-900 outline-none focus:border-green-600"
              />
              <button
                type="button"
                onClick={() =>
                  onChangeAddonField('shiftingBoys', Math.min(10, shiftingCount + 1))
                }
                className="w-8 h-8 rounded-xl bg-green-600 hover:bg-green-700 flex items-center justify-center text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirm Book Ambulance CTA */}
      <button
        type="button"
        onClick={() => setFareConfirmOpen(true)}
        className="w-full py-4 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-display font-extrabold text-base shadow-md transition cursor-pointer"
      >
        Book Ambulance • ₹{totalFare.toLocaleString('en-IN')}
      </button>

      {/* Dynamic Fare Notice Popup */}
      {fareConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </span>
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">
                  Fare &amp; Booking Notice
                </h3>
                <p className="text-[11px] text-slate-500">Estimated Total: ₹{totalFare.toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-950 leading-relaxed">
              Fare will be changed based on actual time and distance. This amount is not fixed and may change according to travel time or distance.
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setFareConfirmOpen(false)}
                className="py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setFareConfirmOpen(false)
                  onConfirmBooking(chosenVehicle, totalFare)
                }}
                className="py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
              >
                OK, Confirm Booking
              </button>
            </div>
          </div>
        </div>
      )}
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
  const [mapView, setMapView] = useState('live') // 'live' | 'google'
  const [billNotice, setBillNotice] = useState('')
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMsg, setChatMsg] = useState('')
  const [chatLog, setChatLog] = useState([
    { from: 'driver', text: 'I am on the way to your pickup location with siren priority.' },
  ])

  if (!booking && completedBooking) {
    const inv = buildTripInvoiceData(completedBooking)
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 text-center shadow-sm space-y-5">
        <div className="flex justify-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#16A34A] text-white flex items-center justify-center shadow-lg">
            <Check className="w-9 h-9 sm:w-11 sm:h-11 stroke-[3]" />
          </div>
        </div>

        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-green-700">
            <FileText className="w-3.5 h-3.5" /> Official Trip Bill Generated
          </span>
          <h2 className="font-display text-2xl font-extrabold text-slate-900">
            Ride Completed!
          </h2>
          <div className="font-display text-3xl sm:text-4xl font-extrabold text-slate-950">
            ₹{completedBooking.fare.toLocaleString('en-IN')}
          </div>
          <div className="text-xs font-bold text-green-700">{completedBooking.paymentMode}</div>
        </div>

        {/* Auto-Generated Itemized Bill Card */}
        {inv && (
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-left space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div>
                <div className="font-display font-extrabold text-sm text-slate-900">
                  Sai Seva Tax Invoice
                </div>
                <div className="text-[11px] text-slate-500">
                  {inv.invoiceNo} • {inv.dateLabel}
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                PAID
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Ambulance:</span>
                <span className="font-bold text-slate-900 text-right">
                  {inv.vehicleName} ({inv.vehicleNumber})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Driver (Virtual No):</span>
                <span className="font-bold text-slate-900 text-right">
                  {inv.driverName} • {inv.driverVirtual}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Pickup:</span>
                <span className="font-semibold text-slate-800 text-right truncate max-w-[65%]">
                  {inv.pickup}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Drop:</span>
                <span className="font-semibold text-slate-800 text-right truncate max-w-[65%]">
                  {inv.drop}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Base &amp; Support Fare:</span>
                <span className="font-bold text-slate-900">
                  ₹{inv.baseEstimate.toLocaleString('en-IN')}
                </span>
              </div>
              {inv.shiftingCount > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Shifting Helpers ({inv.shiftingCount}):</span>
                  <span className="font-bold text-slate-900">
                    ₹{inv.shiftingCost.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 text-sm font-extrabold text-green-800">
                <span>Total Amount Paid</span>
                <span>₹{inv.totalFare.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="pt-1 text-[10px] text-slate-500 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-green-600 shrink-0" />
              Personal mobile numbers are masked via Sai Seva Virtual Bridge.
            </div>
          </div>
        )}

        {/* Download & Share Bill Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={async () => {
              await downloadTripInvoice(completedBooking)
              setBillNotice(`Bill ${inv?.invoiceNo || ''} downloaded!`)
              setTimeout(() => setBillNotice(''), 3000)
            }}
            className="py-3 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Download className="w-4 h-4 text-lime-300" />
            Download Bill
          </button>
          <button
            type="button"
            onClick={async () => {
              const res = await shareTripInvoice(completedBooking)
              if (res === 'copied') {
                setBillNotice('Bill summary copied to clipboard!')
                setTimeout(() => setBillNotice(''), 3000)
              } else if (res === 'whatsapp') {
                window.open(
                  `https://wa.me/?text=${encodeURIComponent(buildInvoiceText(completedBooking))}`,
                  '_blank',
                  'noopener,noreferrer'
                )
              }
            }}
            className="py-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-green-800 border border-emerald-300 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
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
          className="w-full py-3.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-base cursor-pointer"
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

  const stage = booking.stage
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
          SOS {SOS_NUMBER}
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 px-2.5 sm:px-4 py-3 grid grid-cols-4 gap-1 text-center text-[10px] sm:text-xs font-bold">
        {[
          { key: 'searching', label: 'Booked' },
          { key: 'on_way', label: 'On Way' },
          { key: 'arrived', label: 'Arrived' },
          { key: 'in_trip', label: 'On Trip' },
        ].map((step, idx) => {
          const order = ['searching', 'on_way', 'arrived', 'in_trip']
          const done = order.indexOf(stage) >= idx
          return (
            <div key={step.key} className="flex flex-col sm:flex-row items-center justify-center gap-1">
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 ${
                  done ? 'bg-green-600 text-white' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {done ? '✓' : idx + 1}
              </span>
              <span className={`truncate max-w-full ${done ? 'text-slate-900' : 'text-slate-400'}`}>
                {step.label}
              </span>
            </div>
          )
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-3 py-2 bg-slate-100 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-600">Route Map View</span>
          <div className="flex gap-1 bg-white p-0.5 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setMapView('google')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                mapView === 'google' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              Google Map
            </button>
            <button
              type="button"
              onClick={() => setMapView('live')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                mapView === 'live' ? 'bg-[#16A34A] text-white' : 'text-slate-600'
              }`}
            >
              Live GPS
            </button>
          </div>
        </div>

        {mapView === 'google' ? (
          <GoogleMapRouteMap
            pickup={booking.pickup}
            drop={booking.drop}
            heightClass="h-60 sm:h-72"
            title="Live Google Maps Pickup → Drop"
          />
        ) : (
          <CityMap
            mode={stage === 'searching' ? 'home' : 'navigation'}
            pickup={booking.pickup}
            drop={booking.drop}
            progress={mapProgress}
            sirenActive={stage !== 'searching'}
            heightClass="h-64 sm:h-72"
          />
        )}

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

        <div className="px-4 py-3 bg-amber-50/80 border-b border-amber-100 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
            <KeyRound className="w-4 h-4 text-amber-600" />
            <span>Share OTP with Driver at Pickup</span>
          </div>
          <span className="px-3 py-1 rounded-lg bg-slate-900 text-lime-300 font-display font-extrabold tracking-widest text-sm">
            {booking.otp}
          </span>
        </div>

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
                <div className="text-[11px] font-bold text-green-700 mt-0.5 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Virtual No: {maskPhoneToVirtual(booking.driverPhone || '8658941501')} (Personal Private)
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onCallDriver(
                    maskPhoneToVirtual(booking.driverPhone || '8658941501'),
                    `${booking.driverName} (Virtual Bridge)`
                  )
                }
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-green-50 text-slate-800 hover:text-green-700 flex items-center justify-center border border-slate-200 cursor-pointer"
                title="Call Driver via Masked Virtual Number"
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
