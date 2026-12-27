import React, { useState } from 'react'
import {
  ArrowLeft,
  BedDouble,
  Box,
  Check,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  PhoneCall,
  Plus,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Star,
  Users,
  Wind,
} from 'lucide-react'
import { AmbulanceIllustration, DriverAvatar } from '../components/BrandAssets'
import { GoogleLiveAmbulanceMap, calcRoadKm, parseOrLookupLocalCoords } from '../components/CityMap'
import { maskPhoneToVirtual } from '../hospital/hospitalStore'
import {
  buildInvoiceText,
  buildTripInvoiceData,
  downloadTripInvoice,
  shareTripInvoice,
} from '../lib/invoiceUtils'
import { appendBookingChatMessage } from '../lib/supabaseClient'
import { checkAreaAllowed } from '../admin/adminConfig'
import {
  AMBULANCE_CATALOG,
  getVehicleMedicalSpecs,
  HELPLINE_NUMBER,
  SOS_NUMBER,
} from './customerData'

export function BookAmbulanceScreen({
  state,
  adminConfig,
  bookedVehicleNames = [],
  showRouteMap = false,
  onBack,
  onSelectVehicle,
  onToggleAddon,
  onChangeAddonField,
  onConfirmBooking,
}) {
  const [fareConfirmOpen, setFareConfirmOpen] = useState(false)
  const [blsSubFilter, setBlsSubFilter] = useState(() => {
    const picked = (AMBULANCE_CATALOG.BLS || []).find((v) => v.id === state.selectedVehicleId)
    return picked?.subCategory || 'Micro'
  }) // 'Micro' | 'Mini' | 'Big'
  const [deadBodySubFilter, setDeadBodySubFilter] = useState('All') // 'All' | 'Micro' | 'Mini' | 'Big Ambulance' | 'Swarguthaa Special Van'

  const areaCheck = checkAreaAllowed(state.pickupAddress, state.dropAddress, adminConfig, {
    pickupCoords: state.pickupCoords || null,
    dropCoords: state.dropCoords || null,
  })

  // Normalize category cleanly: ONLY Normal Ambulance ('BLS') or Dead Body / Swarguthaa ('Dead Body')
  const isDeadBodyFlow = state.selectedCategory === 'Dead Body'
  const cat = isDeadBodyFlow ? 'Dead Body' : 'BLS'

  const fareOverrides = adminConfig?.vehicleFares || []
  const addonPricing = adminConfig?.addonAndSpecialPricing || {}
  const oxygenPrice = Number(addonPricing.oxygenPrice ?? 250)
  const shiftingBoyPrice = Number(addonPricing.shiftingBoyPrice ?? 300)
  const fridgeBoxPrice = Number(addonPricing.fridgeBoxPrice ?? 500)
  const fridgeBoxAvailable = addonPricing.fridgeBoxAvailable !== false
  const swarguthaaPrice = Number(addonPricing.swarguthaaSpecialVanPrice ?? 1800)
  const swarguthaaAvailable = addonPricing.swarguthaaSpecialVanAvailable !== false
  const acPrice = Number(addonPricing.acPrice ?? 200)

  const distanceLimits = adminConfig?.categoryDistanceLimits || {}
  const microMaxKm = Math.max(1, Number(distanceLimits.microMaxKm ?? 40))
  const miniMaxKm = Math.max(1, Number(distanceLimits.miniMaxKm ?? 50))
  const bigMaxKm = Math.max(1, Number(distanceLimits.bigMaxKm ?? 100))

  const pCoords =
    state.pickupCoords ||
    parseOrLookupLocalCoords(state.pickupAddress, { lat: 22.7196, lng: 75.8577 })
  const dCoords =
    state.dropCoords ||
    parseOrLookupLocalCoords(state.dropAddress, { lat: 22.7533, lng: 75.8937 })
  const tripDistanceKm = Math.max(1, Number(calcRoadKm(pCoords, dCoords) || 1))

  // PART 1: Normal Ambulance BLS vehicles grouped strictly into Micro, Mini & Big
  const NORMAL_BLS_IDS = [
    'bls_omni',
    'bls_eeco',
    'bls_bolero',
    'bls_travello',
    'bls_innova',
    'bls_tempo',
    'bls_winger',
  ]
  const rawPool = isDeadBodyFlow
    ? AMBULANCE_CATALOG['Dead Body'] || []
    : (AMBULANCE_CATALOG.BLS || []).filter((v) => NORMAL_BLS_IDS.includes(v.id))

  const defaultPerKmByCat = { BLS: 25, 'Dead Body': 30 }

  const allMappedVehicles = rawPool
    .map((v) => {
      const ov = fareOverrides.find(
        (f) => f.id === v.id || f.vehicleName?.toLowerCase() === v.name.toLowerCase()
      )
      const isSwarguthaa = v.id === 'db_swargarath'
      const baseFromAdmin = isSwarguthaa
        ? swarguthaaPrice
        : ov
        ? Number(ov.baseFare || v.price)
        : Number(v.price)
      const hiddenByAdmin = isSwarguthaa
        ? !swarguthaaAvailable
        : ov
        ? ov.active === false
        : false
      return {
        ...v,
        price: baseFromAdmin,
        perKmRate: Number(ov?.perKm || defaultPerKmByCat[cat] || 25),
        hiddenByAdmin,
      }
    })
    .filter((v) => !v.hiddenByAdmin)

  const vehicles = isDeadBodyFlow
    ? deadBodySubFilter === 'All'
      ? allMappedVehicles
      : allMappedVehicles.filter((v) => v.subCategory === deadBodySubFilter)
    : allMappedVehicles.filter((v) => v.subCategory === blsSubFilter)

  const chosenVehicle =
    vehicles.find((v) => v.id === state.selectedVehicleId) ||
    allMappedVehicles.find((v) => v.id === state.selectedVehicleId) ||
    vehicles[0] ||
    allMappedVehicles[0]

  const getMaxKmForSubCat = (sub) => {
    const s = String(sub || '').toLowerCase()
    if (s === 'micro') return microMaxKm
    if (s === 'mini') return miniMaxKm
    if (s === 'big') return bigMaxKm
    return 0
  }

  const activeMaxKm = isDeadBodyFlow ? 0 : getMaxKmForSubCat(chosenVehicle?.subCategory || blsSubFilter)
  const exceedsDistanceLimit = !isDeadBodyFlow && activeMaxKm > 0 && tripDistanceKm > activeMaxKm

  const getVehiclePrice = (veh) => {
    const perKm = Number(veh?.perKmRate || defaultPerKmByCat[cat] || 25)
    return Number(veh?.price || 500) + Math.round(tripDistanceKm * perKm)
  }

  const basePrice = chosenVehicle ? getVehiclePrice(chosenVehicle) : 1200

  let addonsTotal = 0
  if (!isDeadBodyFlow && state.addons.oxygen) addonsTotal += oxygenPrice
  if (state.addons.ac) addonsTotal += acPrice
  if (isDeadBodyFlow && fridgeBoxAvailable && state.addons.freezerBox) addonsTotal += fridgeBoxPrice
  const shiftingCount = Number(state.addons.shiftingBoys || 0)
  addonsTotal += shiftingCount * shiftingBoyPrice

  const totalFare = basePrice + addonsTotal

  const BLS_SUB_TABS = [
    { key: 'Micro', label: 'Micro Ambulance', maxKm: microMaxKm, vehiclesHint: 'Omni, Eeco' },
    { key: 'Mini', label: 'Mini Ambulance', maxKm: miniMaxKm, vehiclesHint: 'Bolero, Travello, Innova' },
    { key: 'Big', label: 'Big Ambulance', maxKm: bigMaxKm, vehiclesHint: 'Tempo Traveller, Winger' },
  ]

  const DEAD_BODY_SUB_TABS = [
    { key: 'All', label: `All (${allMappedVehicles.length})` },
    { key: 'Micro', label: 'Micro' },
    { key: 'Mini', label: 'Mini' },
    { key: 'Big Ambulance', label: 'Big Ambulance' },
    { key: 'Swarguthaa Special Van', label: 'Swarguthaa Special Van' },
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
            {isDeadBodyFlow ? 'Swarguthaa / Dead Body Booking' : 'Normal Ambulance (BLS)'}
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

      {/* Step-by-Step Route Map with Moving Ambulance Photo */}
      {showRouteMap && (
        <div className="space-y-2.5">
          <div className="bg-white rounded-2xl border border-slate-200 px-3 py-2 grid grid-cols-3 gap-1 text-center text-[10px] sm:text-xs font-bold">
            <div className="text-green-700">1. Route Map ✓</div>
            <div className="text-slate-900">2. Select Vehicle</div>
            <div className="text-slate-400">3. Confirm &amp; Track</div>
          </div>

          <GoogleLiveAmbulanceMap
            pickup={state.pickupAddress}
            drop={state.dropAddress}
            fromCoordsOverride={state.pickupCoords}
            toCoordsOverride={state.dropCoords}
            animateLoop
            heightClass="h-52 sm:h-60"
          />
        </div>
      )}

      {/* PART 1: ONLY BLS Header + 3 Sub-Category Buttons (NO ICU / Dead Body / Rental!) */}
      {!isDeadBodyFlow ? (
        <div className="space-y-2.5">
          <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="w-full py-2.5 px-3 rounded-xl bg-[#16A34A] text-white text-center font-display font-extrabold text-sm shadow-xs">
              BLS — Normal Ambulance
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {BLS_SUB_TABS.map((sub) => {
              const active = blsSubFilter === sub.key
              return (
                <button
                  key={sub.key}
                  type="button"
                  onClick={() => {
                    setBlsSubFilter(sub.key)
                    const first = allMappedVehicles.find((v) => v.subCategory === sub.key)
                    if (first) onSelectVehicle(first.id)
                  }}
                  className={`p-2.5 rounded-2xl border-2 text-left transition cursor-pointer ${
                    active
                      ? 'border-[#16A34A] bg-emerald-50 text-emerald-950 shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                  }`}
                >
                  <div className="text-[11px] sm:text-xs font-extrabold leading-tight">
                    {sub.label}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500 mt-0.5 truncate">
                    {sub.vehiclesHint}
                  </div>
                  <div className="mt-1 inline-flex px-1.5 py-0.5 rounded bg-slate-900/5 text-[9px] font-extrabold text-emerald-800">
                    Max {sub.maxKm} km
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        /* PART 2: Dead Body / Swarguthaa — NO BLS or ICU! 4 Dedicated Category Buttons + All (>=5 vehicles) */
        <div className="space-y-2.5">
          <div className="bg-indigo-950 text-white px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2 text-xs font-extrabold">
            <span>Swarguthaa / Dead Body Vehicle Categories</span>
            <span className="px-2 py-0.5 rounded-full bg-white/15 text-lime-300 text-[10px]">
              {allMappedVehicles.length} Vehicles
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DEAD_BODY_SUB_TABS.map((sub) => {
              const active = deadBodySubFilter === sub.key
              return (
                <button
                  key={sub.key}
                  type="button"
                  onClick={() => {
                    setDeadBodySubFilter(sub.key)
                    const pool =
                      sub.key === 'All'
                        ? allMappedVehicles
                        : allMappedVehicles.filter((v) => v.subCategory === sub.key)
                    if (pool[0]) onSelectVehicle(pool[0].id)
                  }}
                  className={`px-3 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold border-2 transition cursor-pointer ${
                    active
                      ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {sub.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Clean Distance Summary Banner */}
      <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-bold text-emerald-950">
          Pickup → Drop Distance:{' '}
          <span className="text-green-700 font-extrabold">{tripDistanceKm} km</span>
        </div>
        {!isDeadBodyFlow && activeMaxKm > 0 && (
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              exceedsDistanceLimit
                ? 'bg-rose-600 text-white'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {blsSubFilter} Limit: Max {activeMaxKm} km
          </span>
        )}
      </div>

      {/* Vehicle Options List (Photo + Name + Admin Price clearly shown) */}
      <div className="w-full min-w-0 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
        {vehicles.length === 0 ? (
          <div className="p-5 text-center text-xs font-bold text-slate-500">
            No vehicles currently available in this category.
          </div>
        ) : (
          vehicles.map((veh) => {
            const selected = chosenVehicle?.id === veh.id
            const price = getVehiclePrice(veh)
            const specs = getVehicleMedicalSpecs(veh)
            const isBooked = bookedVehicleNames.includes(String(veh.name || '').toLowerCase())
            return (
              <button
                key={veh.id}
                type="button"
                onClick={() => onSelectVehicle(veh.id)}
                className={`w-full min-w-0 p-3 sm:p-3.5 flex flex-col gap-2 text-left transition cursor-pointer ${
                  selected
                    ? isDeadBodyFlow
                      ? 'bg-indigo-50/60'
                      : 'bg-emerald-50/60'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 sm:gap-3 w-full">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <div className="w-14 h-11 sm:w-16 sm:h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                      <AmbulanceIllustration className="w-14 h-9 sm:w-16 sm:h-10" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-display font-bold text-xs sm:text-sm text-slate-900">
                          {veh.name}
                        </span>
                        {veh.subCategory && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                              isDeadBodyFlow
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {veh.subCategory}
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                            isBooked
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isBooked ? 'Busy • Next Driver' : 'Available'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {veh.acType || specs.acType} • {tripDistanceKm} km • {veh.desc || specs.model}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-display font-extrabold text-sm sm:text-base text-slate-900 whitespace-nowrap">
                      ₹{price.toLocaleString('en-IN')}
                    </span>
                    <span
                      className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        selected
                          ? isDeadBodyFlow
                            ? 'border-indigo-700 bg-indigo-700'
                            : 'border-green-600 bg-green-600'
                          : 'border-slate-300'
                      }`}
                    >
                      {selected && <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white" />}
                    </span>
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>

      {/* Additional Options (Patient Shifting, Bed Shifting, Extra/Base Distance removed!) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-sm text-slate-900">Additional Options</h3>

        <div className="divide-y divide-slate-100">
          {/* Oxygen Support ONLY for Normal Ambulance (BLS) */}
          {!isDeadBodyFlow && (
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

          {/* Dead Body: Fridge Box (respects Admin availability & price!) */}
          {isDeadBodyFlow && fridgeBoxAvailable && (
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                  <Box className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900">Fridge Box</div>
                  <div className="text-[11px] text-slate-500">+₹{fridgeBoxPrice} • Ice-cooled dead body box</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleAddon('freezerBox')}
                className={`w-12 h-7 rounded-full p-1 transition flex items-center cursor-pointer ${
                  state.addons.freezerBox
                    ? 'bg-indigo-700 justify-end'
                    : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </button>
            </div>
          )}

          {/* AC Facility */}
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

          {/* Shifting Boy Count */}
          <div className="py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-green-700 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-bold text-slate-900">
                  Shifting Boy (Helpers)
                </div>
                <div className="text-[11px] text-slate-500">
                  ₹{shiftingBoyPrice} per boy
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

          {/* Customer Requirement Message Box (Sent directly to Driver!) */}
          <div className="py-2.5 space-y-1.5">
            <label className="text-xs font-extrabold text-slate-800 block">
              Customer Requirement (Message for Driver)
            </label>
            <textarea
              rows={2}
              value={state.addons.customerNotes || ''}
              onChange={(e) => onChangeAddonField('customerNotes', e.target.value)}
              placeholder="Apni requirement likhein (e.g. 2nd floor, wheelchair, oxygen mask, urgent)..."
              className="w-full px-3 py-2 rounded-xl border-2 border-slate-200 text-xs outline-none focus:border-green-600 resize-none"
            />
            <p className="text-[10px] font-semibold text-emerald-700">
              Ye message driver ke Accept button ke niche clearly show hoga.
            </p>
          </div>
        </div>
      </div>

      {/* Category Distance Limit Warning */}
      {exceedsDistanceLimit && (
        <div className="rounded-2xl bg-amber-50 border-2 border-amber-400 p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold text-amber-800 text-sm">
              Distance Limit Exceeded ({activeMaxKm} km Max)
            </div>
            <div className="font-semibold mt-0.5">
              Aapki route distance <strong>{tripDistanceKm} km</strong> hai, jo{' '}
              <strong>{chosenVehicle?.subCategory} Ambulance</strong> ke maximum limit (
              <strong>{activeMaxKm} km</strong>) se zyada hai. Kripya{' '}
              <strong>Mini</strong> ya <strong>Big Ambulance</strong> select karein.
            </div>
          </div>
        </div>
      )}

      {!areaCheck.allowed && (
        <div className="rounded-2xl bg-red-50 border-2 border-red-400 p-3.5 flex items-start gap-2.5 text-xs text-red-900">
          <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold text-red-700 text-sm">
              ORDER NOT SERVICE AVAILABLE
            </div>
            <div className="font-semibold mt-0.5">
              Both Pickup &amp; Drop must be inside the{' '}
              <strong>{areaCheck.radiusKm || 20} km</strong> service radius of{' '}
              {areaCheck.nearestCity || 'the active Admin city'}.
              {areaCheck.pickupDistKm != null && areaCheck.dropDistKm != null
                ? ` (Pickup: ${areaCheck.pickupDistKm} km, Drop: ${areaCheck.dropDistKm} km)`
                : ''}
            </div>
          </div>
        </div>
      )}

      {/* Clean Fare Summary Card (NO Base Distance Charge / Additional Total KM!) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 text-xs space-y-1.5">
        <div className="flex justify-between text-slate-600">
          <span>Selected Vehicle</span>
          <span className="font-bold text-slate-900">{chosenVehicle?.name || '-'}</span>
        </div>
        <div className="flex justify-between text-slate-600">
          <span>Total Distance</span>
          <span className="font-bold text-slate-900">{tripDistanceKm} km</span>
        </div>
        {addonsTotal > 0 && (
          <div className="flex justify-between text-slate-600">
            <span>Selected Add-ons</span>
            <span className="font-bold text-slate-900">₹{addonsTotal.toLocaleString('en-IN')}</span>
          </div>
        )}
        <div className="flex justify-between pt-1.5 border-t border-slate-100 text-sm font-extrabold text-green-800">
          <span>Total Fare</span>
          <span>₹{totalFare.toLocaleString('en-IN')}</span>
        </div>
      </div>

      <button
        type="button"
        disabled={exceedsDistanceLimit}
        onClick={() => {
          if (exceedsDistanceLimit) return
          if (!areaCheck.allowed) {
            onConfirmBooking(chosenVehicle, totalFare)
            return
          }
          setFareConfirmOpen(true)
        }}
        className={`w-full py-4 rounded-2xl font-display font-extrabold text-base shadow-md transition ${
          exceedsDistanceLimit
            ? 'bg-slate-300 text-slate-600 cursor-not-allowed'
            : !areaCheck.allowed
            ? 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer'
            : isDeadBodyFlow
            ? 'bg-indigo-700 hover:bg-indigo-800 text-white cursor-pointer'
            : 'bg-[#16A34A] hover:bg-[#15803D] text-white cursor-pointer'
        }`}
      >
        {!areaCheck.allowed
          ? 'ORDER NOT SERVICE AVAILABLE'
          : exceedsDistanceLimit
          ? `Exceeds ${activeMaxKm} km Limit`
          : `Confirm Booking • ₹${totalFare.toLocaleString('en-IN')}`}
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
  linkedBedRequest = null,
  customerName = 'Customer',
  onRespondRentalOffer,
  onSubmitRating,
  onCancelBooking,
  onCallDriver,
  onOpenSos,
  onDoneToHome,
}) {
  const [stars, setStars] = useState(5)
  const [billNotice, setBillNotice] = useState('')
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMsg, setChatMsg] = useState('')
  const [localSentMsgs, setLocalSentMsgs] = useState([])
  const [routeMetrics, setRouteMetrics] = useState(null)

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
                <span className="text-slate-500">Distance:</span>
                <span className="font-bold text-green-700">{inv.distanceKm} km</span>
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

  const stage = booking.stage || 'searching'
  const isDriverAssigned = Boolean(
    booking.driverAssigned ||
      (booking.driverId && booking.driverId !== 'PENDING') ||
      stage !== 'searching'
  )
  const mapProgress =
    stage === 'searching'
      ? 0.08
      : stage === 'on_way'
      ? 0.42
      : stage === 'arrived' || stage === 'otp_verified'
      ? 0.04
      : 0.72

  const currentStatusText =
    stage === 'searching'
      ? 'Searching Nearest Available Ambulance...'
      : stage === 'on_way'
      ? 'Driver Accepted Your Booking • Driver is Coming'
      : stage === 'arrived'
      ? 'Driver Reached Pickup Location'
      : stage === 'otp_verified'
      ? 'OTP Verified • Driver Starting Trip'
      : 'Trip Started (Ongoing to Destination)'

  const drvToPickupKm = routeMetrics?.driverToPickupKm ?? Number(booking.driverDistanceKm || 1.4)
  const drvEtaMin = routeMetrics?.driverToPickupEtaMin ?? Number(booking.etaMin || 5)
  const totalTripKm = routeMetrics?.pickupToDropKm ?? Number(booking.distanceKm || 3.5)

  const mergedChat = (() => {
    const map = new Map()
    for (const m of [...(booking.chatMessages || []), ...localSentMsgs]) {
      if (m?.id) map.set(m.id, m)
    }
    return Array.from(map.values()).sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0))
  })()

  const handleSendCustomerChat = async () => {
    if (!chatMsg.trim()) return
    const text = chatMsg.trim()
    setChatMsg('')
    const res = await appendBookingChatMessage(booking.id, {
      from: 'customer',
      senderName: customerName,
      text,
    })
    if (Array.isArray(res?.chatMessages)) {
      setLocalSentMsgs(res.chatMessages)
    }
  }

  const timelineSteps = [
    { key: 'assigned', label: 'Driver Assigned', done: isDriverAssigned },
    { key: 'accepted', label: 'Driver Accepted', done: isDriverAssigned },
    {
      key: 'coming',
      label: 'Driver is Coming',
      done: isDriverAssigned && ['on_way', 'arrived', 'otp_verified', 'in_trip'].includes(stage),
    },
    {
      key: 'arrived',
      label: 'Reached Pickup',
      done: ['arrived', 'otp_verified', 'in_trip'].includes(stage),
    },
    { key: 'started', label: 'Trip Started', done: stage === 'in_trip' },
    { key: 'completed', label: 'Trip Completed', done: stage === 'completed' },
  ]

  const bedStatusLabel = linkedBedRequest
    ? linkedBedRequest.otpVerified || linkedBedRequest.status === 'Admitted'
      ? 'Bed Confirmed'
      : linkedBedRequest.status === 'Accepted'
      ? 'Accepted'
      : linkedBedRequest.status === 'Rejected'
      ? 'Rejected'
      : 'Pending'
    : null

  return (
    <div className="space-y-3">
      {/* Top Status Pill + SOS */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
          <span className="w-2.5 h-2.5 rounded-full bg-green-600 animate-pulse" />
          <span>{currentStatusText}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-mono font-bold">
            {booking.id}
          </span>
          <button
            type="button"
            onClick={onOpenSos}
            className="px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            SOS {SOS_NUMBER}
          </button>
        </div>
      </div>

      {/* Real-Time Driver Price Quote Approval Card */}
      {booking.rentalFareOffer &&
        booking.rentalFareOffer.status === 'pending_customer_approval' &&
        onRespondRentalOffer && (
          <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 shadow-md space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                  Driver Price Quote (Approval Required)
                </div>
                <div className="font-display font-extrabold text-base text-slate-900">
                  {booking.rentalFareOffer.driverName} • {booking.rentalFareOffer.vehicleModel}
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  {booking.rentalFareOffer.vehicleNumber} • Distance: {totalTripKm} km
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-2xl font-extrabold text-green-700">
                  ₹{Number(booking.rentalFareOffer.offeredFare || 0).toLocaleString('en-IN')}
                </div>
                <div className="text-[10px] font-bold text-amber-700">Approval Required</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onRespondRentalOffer('accept', booking.rentalFareOffer)}
                className="py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xs cursor-pointer"
              >
                Accept Price &amp; Confirm
              </button>
              <button
                type="button"
                onClick={() => onRespondRentalOffer('reject', booking.rentalFareOffer)}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer"
              >
                Reject Price
              </button>
            </div>
          </div>
        )}

      {/* Linked Hospital Bed + Ambulance Dual Live Status Banner */}
      {linkedBedRequest && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <BedDouble className="w-4 h-4 text-blue-700 shrink-0" />
            <div className="min-w-0">
              <div className="font-extrabold text-blue-950 truncate">
                Linked Hospital Bed: {linkedBedRequest.acceptedHospitalName || linkedBedRequest.targetHospitalName}
              </div>
              <div className="text-[11px] text-blue-700">
                Bed ID: {linkedBedRequest.id} • Hospital OTP: <strong>{linkedBedRequest.admissionOtp}</strong>
              </div>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
              bedStatusLabel === 'Bed Confirmed' || bedStatusLabel === 'Accepted'
                ? 'bg-emerald-600 text-white'
                : bedStatusLabel === 'Rejected'
                ? 'bg-rose-600 text-white'
                : 'bg-amber-400 text-slate-950'
            }`}
          >
            Bed: {bedStatusLabel}
          </span>
        </div>
      )}

      {/* 6-Stage Ola/Uber Booking Status Timeline */}
      <div className="bg-white rounded-2xl border border-slate-200 px-3 py-3 grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-[10px] font-bold">
        {timelineSteps.map((step, idx) => (
          <div key={step.key} className="flex flex-col items-center gap-1">
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 ${
                step.done ? 'bg-green-600 text-white' : 'bg-slate-200 text-slate-500'
              }`}
            >
              {step.done ? '✓' : idx + 1}
            </span>
            <span className={`leading-tight ${step.done ? 'text-slate-900' : 'text-slate-400'}`}>
              {step.label}
            </span>
          </div>
        ))}
      </div>

      {/* Top Live Google Map + Below Driver Panel (Ola/Uber Layout) */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <GoogleLiveAmbulanceMap
          pickup={booking.pickup}
          drop={booking.drop}
          fromCoordsOverride={booking.pickupCoords}
          toCoordsOverride={booking.dropCoords}
          driverLiveCoords={booking.driverLiveCoords || null}
          showNearbySwarm={stage === 'searching'}
          onRouteMetrics={setRouteMetrics}
          animateLoop={stage === 'searching'}
          progress={mapProgress}
          heightClass="h-64 sm:h-76"
        />

        {/* Google Maps Distance & Live ETA Bar */}
        <div className="px-4 py-2.5 bg-slate-900 text-white grid grid-cols-3 gap-2 text-center text-[11px]">
          <div>
            <div className="text-slate-400 text-[10px]">Driver to Pickup</div>
            <div className="font-extrabold text-lime-300">
              {stage === 'in_trip' ? 'Picked Up' : `${drvToPickupKm} km`}
            </div>
          </div>
          <div className="border-x border-slate-700">
            <div className="text-slate-400 text-[10px]">Pickup → Destination</div>
            <div className="font-extrabold text-white">{totalTripKm} km</div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">Driver ETA</div>
            <div className="font-extrabold text-emerald-400">
              {stage === 'arrived' || stage === 'otp_verified'
                ? 'At Pickup'
                : stage === 'in_trip'
                ? `${Math.max(2, Math.round(totalTripKm * 2.2))} min to Drop`
                : `${drvEtaMin} min`}
            </div>
          </div>
        </div>

        {/* Customer-Only 4-Digit Pickup OTP Banner */}
        {stage !== 'in_trip' ? (
          <div className="px-4 py-3 bg-amber-50/90 border-b border-amber-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <KeyRound className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span>Your Pickup Start OTP</span>
                <span className="block text-[10px] font-semibold text-amber-700">
                  Share with Driver ONLY when ambulance reaches pickup
                </span>
              </div>
            </div>
            <span className="px-3 py-1 rounded-lg bg-slate-900 text-lime-300 font-display font-extrabold tracking-widest text-sm">
              {booking.otp}
            </span>
          </div>
        ) : (
          <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-xs font-extrabold text-emerald-800">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              OTP Verified • Trip Started (Ongoing)
            </span>
            <span>Fare: ₹{Number(booking.fare || 0).toLocaleString('en-IN')}</span>
          </div>
        )}

        {/* Bottom Professional Ola/Uber Driver Details Panel */}
        <div className="p-4 space-y-4">
          {isDriverAssigned ? (
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {booking.driverPhoto ? (
                  <img
                    src={booking.driverPhoto}
                    alt={booking.driverName}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-emerald-500 shrink-0"
                  />
                ) : (
                  <DriverAvatar name={booking.driverName} size="md" />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-display font-extrabold text-base text-slate-900 truncate">
                      {booking.driverName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                      Confirmed Driver
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mt-0.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{booking.driverRating || 4.9}</span>
                    <span className="text-slate-400">
                      • {booking.driverTripsCount || 128} Trips Completed
                    </span>
                  </div>
                  <div className="text-xs font-extrabold text-slate-800 mt-1">
                    {booking.vehicleModel || booking.vehicleName} •{' '}
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-slate-950 font-mono">
                      {booking.vehicleNumber}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-green-700 mt-1 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Virtual No: {maskPhoneToVirtual(booking.driverPhone || '8658941501')}
                  </div>
                  {booking.driverLiveCoords?.lat && (
                    <div className="text-[10px] font-semibold text-blue-700 mt-0.5">
                      Driver Live GPS: {booking.driverLiveCoords.lat.toFixed(4)},{' '}
                      {booking.driverLiveCoords.lng.toFixed(4)}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onCallDriver(
                      maskPhoneToVirtual(booking.driverPhone || '8658941501'),
                      `${booking.driverName} (Virtual Number)`
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title="Call Driver via Masked Virtual Number"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Call
                </button>
                <button
                  type="button"
                  onClick={() => setChatOpen((v) => !v)}
                  className="relative px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title="Live Chat with Driver"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Chat
                  {mergedChat.length > 0 && (
                    <span className="px-1.5 rounded-full bg-lime-300 text-slate-950 text-[10px] font-extrabold">
                      {mergedChat.length}
                    </span>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <div className="font-display font-bold text-sm text-slate-900">
                  Notifying Nearby Available Drivers...
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  As soon as a driver accepts, their photo, vehicle number, live GPS &amp; chat will appear here.
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold shrink-0">
                Pending
              </span>
            </div>
          )}

          {/* Pickup & Destination Summary (Synchronized with Driver App) */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2 text-xs">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Pickup Location
                </span>
                <span className="font-bold text-slate-900">{booking.pickup}</span>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Destination Location
                </span>
                <span className="font-bold text-slate-900">{booking.drop}</span>
              </div>
            </div>
          </div>

          {/* Real-Time Synchronized Live Chat Drawer */}
          {chatOpen && (
            <div className="bg-slate-50 rounded-2xl p-3.5 border border-blue-200 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-blue-950">
                <span>Live Chat with {isDriverAssigned ? booking.driverName : 'Driver Desk'}</span>
                <span className="text-[10px] text-blue-600">Synced • ID {booking.id}</span>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 text-xs">
                {mergedChat.length === 0 ? (
                  <div className="text-slate-400 text-[11px] py-2">
                    Send a message to coordinate pickup landmark or patient needs...
                  </div>
                ) : (
                  mergedChat.map((m) => (
                    <div
                      key={m.id}
                      className={`px-3 py-1.5 rounded-xl max-w-[85%] ${
                        m.from === 'customer'
                          ? 'bg-[#16A34A] text-white ml-auto'
                          : 'bg-white border border-slate-200 text-slate-800'
                      }`}
                    >
                      <div>{m.text}</div>
                      <div className="text-[9px] opacity-75 mt-0.5">
                        {m.senderName} • {m.time}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  value={chatMsg}
                  onChange={(e) => setChatMsg(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleSendCustomerChat()
                    }
                  }}
                  placeholder="Type live message to driver..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleSendCustomerChat}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </div>
            </div>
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
  )
}
