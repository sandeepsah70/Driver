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
  AMBULANCE_SIZE_VEHICLES,
  getVehicleMedicalSpecs,
  HELPLINE_NUMBER,
  ICU_TWO_VEHICLES,
  SOS_NUMBER,
  SWARGATH_SPECIAL_VAN,
} from './customerData'
import { buildFilteredDemoDrivers } from './driverChoices'

export function BookAmbulanceScreen({
  state,
  adminConfig,
  bookedVehicleNames = [],
  showRouteMap = false,
  onBack,
  onUpdateField,
  onSelectVehicle,
  onToggleAddon,
  onChangeAddonField,
  onConfirmBooking,
}) {
  const [fareConfirmOpen, setFareConfirmOpen] = useState(false)
  const [selectedDriverOpt, setSelectedDriverOpt] = useState(null)
  const cat = state.selectedCategory || 'BLS'

  const areaCheck = checkAreaAllowed(state.pickupAddress, state.dropAddress, adminConfig, {
    pickupCoords: state.pickupCoords || null,
    dropCoords: state.dropCoords || null,
  })

  const fareOverrides = adminConfig?.vehicleFares || []
  const addonPricing = adminConfig?.addonAndSpecialPricing || {}
  const oxygenPrice = Number(addonPricing.oxygenPrice ?? 250)
  const shiftingBoyPrice = Number(addonPricing.shiftingBoyPrice ?? 300)
  const fridgeBoxPrice = Number(addonPricing.fridgeBoxPrice ?? 500)
  const deadBodySupportPrice = Number(addonPricing.deadBodySupportPrice ?? 600)
  const swargathPrice = Number(addonPricing.swargathSpecialVanPrice ?? 1800)
  const icuVentPrice = Number(addonPricing.icuVentilatorPrice ?? 3500)
  const nicuPrice = Number(addonPricing.nicuAmbulancePrice ?? 4200)
  const acPrice = Number(addonPricing.acPrice ?? 200)
  const rentalBaseFare = Number(addonPricing.rentalBaseFare ?? 1000)
  const rentalHourlyRate = Number(addonPricing.rentalHourlyRate ?? 500)

  const limits = adminConfig?.categoryDistanceLimits || {}
  const microMaxKm = Math.max(1, Number(limits.microMaxKm ?? 40))
  const miniMaxKm = Math.max(1, Number(limits.miniMaxKm ?? 50))
  const bigMaxKm = Math.max(1, Number(limits.bigMaxKm ?? 100))
  const outstationLimitKm = Math.max(1, Number(limits.outstationLimitKm ?? 40))
  const outstationRuleMode = limits.outstationRuleMode || 'outside'

  const hasPickup = Boolean(String(state.pickupAddress || '').trim()) || Boolean(state.pickupCoords?.lat)
  const hasDrop = Boolean(String(state.dropAddress || '').trim()) || Boolean(state.dropCoords?.lat)
  const pCoords =
    state.pickupCoords ||
    parseOrLookupLocalCoords(state.pickupAddress, { lat: 20.2961, lng: 85.8245 })
  const dCoords =
    state.dropCoords ||
    parseOrLookupLocalCoords(state.dropAddress, { lat: 20.2961, lng: 85.8245 })
  const rawRouteKm = hasPickup && hasDrop ? Math.max(1, Number(calcRoadKm(pCoords, dCoords) || 1)) : 0
  // Guard stale cross-city default ("Bombay Hospital, Indore" vs Bhubaneswar) from inflating fares to ₹40,250+
  const isStaleDefaultCrossCity =
    String(state.dropAddress || '').toLowerCase() === 'bombay hospital, indore' &&
    !state.dropCoords &&
    !String(state.pickupAddress || '').toLowerCase().includes('indore') &&
    rawRouteKm > 150
  const routeDistanceKm = isStaleDefaultCrossCity ? 0 : rawRouteKm
  const rentalKmVal = Math.max(1, Number(state.rentalKm || routeDistanceKm || 20))
  const tripDistanceKm = cat === 'Rental' ? rentalKmVal : routeDistanceKm

  const getMaxKmForSize = (sub) => {
    if (sub === 'Micro') return microMaxKm
    if (sub === 'Mini') return miniMaxKm
    if (sub === 'Big') return bigMaxKm
    return 0
  }

  // Shared price lookup so Normal Ambulance & Swargath have IDENTICAL pricing for Micro / Mini / Big (Point 5D!)
  const resolveSizeVehicle = (v) => {
    const ov = fareOverrides.find(
      (f) => f.id === v.id || f.vehicleName?.toLowerCase() === v.name.toLowerCase()
    )
    if (ov && ov.active === false) return null
    const base = ov ? Number(ov.baseFare || v.price) : Number(v.price)
    const perKm = ov ? Number(ov.perKm || v.perKmDefault) : Number(v.perKmDefault)
    const maxKm = getMaxKmForSize(v.subCategory)
    const withinLimit = true
    return {
      ...v,
      name: cat === 'Dead Body' && v.id === 'bls_omni' ? 'Omni' : v.name,
      price: base,
      perKmRate: perKm,
      maxKm,
      withinLimit,
    }
  }

  const sizePool = AMBULANCE_SIZE_VEHICLES.map(resolveSizeVehicle).filter(Boolean)

  let allModeVehicles = []
  if (cat === 'BLS' || cat === 'Rental') {
    allModeVehicles = sizePool
  } else if (cat === 'Outstation') {
    allModeVehicles = [
      ...sizePool,
      {
        ...SWARGATH_SPECIAL_VAN,
        price: swargathPrice,
        perKmRate: 30,
        maxKm: 0,
        withinLimit: true,
      },
      ...ICU_TWO_VEHICLES.map((v) => ({
        ...v,
        subCategory: 'Ventilator',
        price: v.icuKind === 'nicu' ? nicuPrice : icuVentPrice,
        perKmRate: v.perKmDefault,
        maxKm: 0,
        withinLimit: true,
      })),
    ]
  } else if (cat === 'Dead Body') {
    allModeVehicles = [
      ...sizePool,
      {
        ...SWARGATH_SPECIAL_VAN,
        price: swargathPrice,
        perKmRate: 30,
        maxKm: 0,
        withinLimit: true,
      },
    ]
  } else if (cat === 'ICU') {
    allModeVehicles = ICU_TWO_VEHICLES.map((v) => ({
      ...v,
      price: v.icuKind === 'nicu' ? nicuPrice : icuVentPrice,
      perKmRate: v.perKmDefault,
      maxKm: 0,
      withinLimit: true,
    }))
  }

  // Patient Age rule for Ventilator / ICU (works inside BOTH ICU and Outstation!)
  const ageStr = String(state.addons.patientAge ?? '').trim()
  const ageNum = ageStr === '' ? null : Number(ageStr)
  const ageRecommendedIcuId =
    (cat === 'ICU' || cat === 'Outstation') &&
    ageNum !== null &&
    Number.isFinite(ageNum) &&
    ageNum >= 0
      ? ageNum < 10
        ? 'nicu_amb'
        : 'icu_winger'
      : null

  const vehicles =
    cat === 'ICU'
      ? ageRecommendedIcuId
        ? allModeVehicles.filter((v) => v.id === ageRecommendedIcuId)
        : []
      : allModeVehicles

  const chosenVehicle =
    cat === 'ICU'
      ? ageRecommendedIcuId
        ? allModeVehicles.find((v) => v.id === ageRecommendedIcuId) || null
        : null
      : allModeVehicles.find((v) => v.id === state.selectedVehicleId) ||
        allModeVehicles[0]

  const getVehicleTotalPrice = (veh) => {
    if (!veh) return 0
    if (cat === 'Rental') {
      const hrFare = Math.max(
        rentalBaseFare,
        Number(veh.hourlyRate || rentalHourlyRate) * Number(state.rentalHours || 2)
      )
      return hrFare + Math.round(tripDistanceKm * Number(veh.perKmRate || 25))
    }
    const kmCharge = tripDistanceKm > 0 ? Math.round(tripDistanceKm * Number(veh.perKmRate || 25)) : 0
    return Number(veh.price || 500) + kmCharge
  }

  const basePrice = getVehicleTotalPrice(chosenVehicle)

  let addonsTotal = 0
  const oxygenQty = state.addons.oxygen ? Math.max(1, Number(state.addons.oxygenQty || 1)) : 0
  if ((cat === 'BLS' || cat === 'Rental' || cat === 'Outstation') && state.addons.oxygen) {
    addonsTotal += oxygenQty * oxygenPrice
  }
  if (cat !== 'ICU' && state.addons.ac) addonsTotal += acPrice
  if ((cat === 'Dead Body' || cat === 'Outstation') && state.addons.freezerBox) {
    addonsTotal += fridgeBoxPrice
  }
  if (cat === 'Outstation' && state.addons.deadBodySupport) {
    addonsTotal += deadBodySupportPrice
  }
  const shiftingCount = Number(state.addons.shiftingBoys || 0)
  addonsTotal += shiftingCount * shiftingBoyPrice

  const totalFare = basePrice + addonsTotal

  // Enforce Outstation distance rule (Point 7C: Inside vs Outside 40 KM)
  const outstationBlocked =
    cat === 'Outstation' &&
    ((outstationRuleMode === 'outside' && tripDistanceKm < outstationLimitKm) ||
      (outstationRuleMode === 'inside' && tripDistanceKm > outstationLimitKm))

  // Distance limit block removed temporarily so Micro / Mini / Big Ambulance bookings proceed freely
  const blsLimitBlocked = false

  const screenTitle =
    cat === 'Dead Body'
      ? 'Swargath (Dead Body)'
      : cat === 'ICU'
      ? 'Ventilator Ambulance (ICU)'
      : cat === 'Outstation'
      ? 'Outstation Ambulance'
      : cat === 'Rental'
      ? 'Rental Ambulance'
      : 'Normal Ambulance (BLS)'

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
            {screenTitle}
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

      {/* Step-by-Step Route Map (hide map above tabs on Rental/Outstation so 3 category buttons sit cleanly at the TOP!) */}
      {showRouteMap && cat !== 'Rental' && cat !== 'Outstation' && (
        <div className="space-y-2.5">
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

      {/* Mode-Specific Single Header Pill (NO unrelated tabs!) */}
      <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs">
        <div
          className={`w-full py-2.5 px-3 rounded-xl text-white text-center font-display font-extrabold text-sm shadow-xs ${
            cat === 'Dead Body'
              ? 'bg-indigo-700'
              : cat === 'ICU'
              ? 'bg-rose-600'
              : cat === 'Outstation'
              ? 'bg-blue-700'
              : 'bg-[#16A34A]'
          }`}
        >
          {cat === 'Dead Body'
            ? 'DEAD BODY — SWARGATH'
            : cat === 'ICU'
            ? 'ICU — VENTILATOR AMBULANCE'
            : cat === 'Outstation'
            ? 'OUTSTATION'
            : cat === 'Rental'
            ? 'RENTAL'
            : 'BLS'}
        </div>
      </div>

      {/* Ventilator Ambulance (ICU): Patient Age input -> AUTOMATIC selection (No manual choice forced!) */}
      {cat === 'ICU' && (
        <div className="space-y-2.5">
          <div className="bg-white rounded-2xl border-2 border-rose-300 p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                Patient Age (Years) *
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                Age &lt; 10 yrs → <strong>N-ICU Ambulance</strong> • Age 10+ yrs →{' '}
                <strong>ICU Ambulance with Ventilator</strong>
              </div>
            </div>
            <input
              type="number"
              min="0"
              max="120"
              value={state.addons.patientAge || ''}
              onChange={(e) => {
                const raw = e.target.value
                onChangeAddonField('patientAge', raw)
                const n = Number(raw)
                if (raw !== '' && Number.isFinite(n) && n >= 0) {
                  onSelectVehicle(n < 10 ? 'nicu_amb' : 'icu_winger')
                }
              }}
              placeholder="Age"
              className="w-24 px-3 py-2.5 rounded-xl border-2 border-rose-400 text-center text-base font-extrabold outline-none focus:border-rose-600"
            />
          </div>

          {ageRecommendedIcuId ? (
            <div className="rounded-xl bg-rose-50 border-2 border-rose-300 px-3.5 py-2.5 text-xs font-extrabold text-rose-900">
              Auto-selected for Age {ageNum} yrs:{' '}
              <span className="underline">
                {ageRecommendedIcuId === 'nicu_amb'
                  ? 'N-ICU Ambulance'
                  : 'ICU Ambulance with Ventilator'}
              </span>
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs font-bold text-amber-900">
              Please enter Patient Age above — system will automatically select N-ICU or ICU Ambulance with Ventilator.
            </div>
          )}
        </div>
      )}

      {/* Rental Hours & Total Kilometers Inputs */}
      {cat === 'Rental' && (
        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5 shadow-2xs">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                Total Hours
              </label>
              <input
                type="number"
                min="1"
                max="72"
                value={state.rentalHours || 2}
                onChange={(e) =>
                  onUpdateField('rentalHours', Math.max(1, parseInt(e.target.value || '1', 10)))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-extrabold outline-none focus:border-green-600"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                Total Kilometers (KM)
              </label>
              <input
                type="number"
                min="1"
                max="2000"
                value={state.rentalKm ?? Math.max(10, routeDistanceKm)}
                onChange={(e) =>
                  onUpdateField('rentalKm', Math.max(1, parseInt(e.target.value || '1', 10)))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-extrabold outline-none focus:border-green-600"
              />
            </div>
          </div>
        </div>
      )}

      {/* Blinkit / Ola-Style Stacked Category Sections with Individual Vehicle Selection Cards */}
      {cat === 'ICU' ? (
        vehicles.length > 0 && (
          <div className="space-y-2.5">
            {vehicles.map((veh) => {
              const selected = chosenVehicle?.id === veh.id
              const price = getVehicleTotalPrice(veh)
              const specs = getVehicleMedicalSpecs(veh)
              return (
                <div
                  key={veh.id}
                  onClick={() => onSelectVehicle(veh.id)}
                  className={`w-full rounded-2xl border-2 p-3.5 flex items-center justify-between gap-3 transition cursor-pointer shadow-xs ${
                    selected
                      ? 'border-rose-600 bg-rose-50/70'
                      : 'border-slate-200 bg-white hover:border-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-16 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                      <AmbulanceIllustration className="w-14 h-9" sirenOn />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-extrabold text-sm text-slate-900">
                        {veh.name}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                        {veh.acType || specs.acType} • {veh.desc}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display font-extrabold text-base text-slate-900">
                      ₹{price.toLocaleString('en-IN')}
                    </div>
                    <span className="inline-block mt-1 px-2.5 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold">
                      Selected
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : (
        /* Ultra-Clean One-Card-Per-Category UI (Zero clutter, exact requested titles/subtitles & fair price!) */
        <div className="space-y-2.5">
          {[
            {
              key: 'Micro',
              title: 'Micro Ambulance',
              subtitle: cat === 'Dead Body' ? 'Omni / Eco AC / Non-AC' : 'Omni Non-AC / Eeco Non-AC',
            },
            {
              key: 'Mini',
              title: 'Mini Ambulance',
              subtitle: 'Bolero / Tavera / Innova',
            },
            {
              key: 'Big',
              title: 'Big Ambulance',
              subtitle: 'Tempo Traveller / Winger',
            },
            ...(cat === 'Dead Body' || cat === 'Outstation'
              ? [
                  {
                    key: 'Swargath Special Van',
                    title: 'Swargath Special Van',
                    subtitle: 'Special Van for Dead Body',
                  },
                ]
              : []),
          ].map((section) => {
            const sectionVehicles = allModeVehicles.filter((v) => v.subCategory === section.key)
            if (sectionVehicles.length === 0) return null
            const primaryVeh = sectionVehicles[0]
            const isSectionSelected = sectionVehicles.some((v) => v.id === chosenVehicle?.id)
            const displayPrice = getVehicleTotalPrice(
              isSectionSelected ? chosenVehicle : primaryVeh
            )
            const accentBorder =
              cat === 'Dead Body'
                ? 'border-indigo-600 bg-indigo-50/60 shadow-sm'
                : cat === 'Outstation'
                ? 'border-blue-600 bg-blue-50/60 shadow-sm'
                : 'border-[#16A34A] bg-emerald-50/60 shadow-sm'
            const accentBtn =
              cat === 'Dead Body'
                ? 'bg-indigo-700 text-white'
                : cat === 'Outstation'
                ? 'bg-blue-700 text-white'
                : 'bg-[#16A34A] text-white'
            return (
              <button
                key={section.key}
                type="button"
                onClick={() => onSelectVehicle(primaryVeh.id)}
                className={`w-full rounded-2xl border-2 px-3.5 py-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                  isSectionSelected
                    ? accentBorder
                    : 'border-slate-200 bg-white hover:border-slate-300 shadow-2xs'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-14 h-11 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                    <AmbulanceIllustration className="w-13 h-8" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display font-extrabold text-[15px] text-slate-900 leading-tight">
                      {section.title}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500 mt-0.5 truncate">
                      {section.subtitle}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="font-display font-extrabold text-base text-slate-950 whitespace-nowrap leading-none">
                    ₹{displayPrice.toLocaleString('en-IN')}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-xl text-[10px] font-extrabold leading-none ${
                      isSectionSelected
                        ? accentBtn
                        : 'bg-slate-900 text-white'
                    }`}
                  >
                    {isSectionSelected ? 'Selected ✓' : 'Select'}
                  </span>
                </div>
              </button>
            )
          })}

          {/* Outstation: Ventilator Ambulance (Age < 10 -> N-ICU, Age 10+ -> ICU Ambulance with Ventilator) */}
          {cat === 'Outstation' && (() => {
            const icuAutoVeh = ageRecommendedIcuId
              ? allModeVehicles.find((v) => v.id === ageRecommendedIcuId)
              : null
            const isIcuSelected = icuAutoVeh && chosenVehicle?.id === icuAutoVeh.id
            const icuDisplayPrice = icuAutoVeh ? getVehicleTotalPrice(icuAutoVeh) : icuVentPrice
            return (
              <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display font-extrabold text-[15px] text-slate-900 leading-tight">
                      Ventilator Ambulance
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                      Age &lt; 10 → N-ICU • Age 10+ → ICU with Ventilator
                    </div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={state.addons.patientAge || ''}
                    onChange={(e) => {
                      const raw = e.target.value
                      onChangeAddonField('patientAge', raw)
                      const n = Number(raw)
                      if (raw !== '' && Number.isFinite(n) && n >= 0) {
                        onSelectVehicle(n < 10 ? 'nicu_amb' : 'icu_winger')
                      }
                    }}
                    placeholder="Age"
                    className="w-20 px-2.5 py-2 rounded-xl border-2 border-rose-300 bg-white text-center text-sm font-extrabold outline-none focus:border-rose-600 shrink-0"
                  />
                </div>

                {icuAutoVeh ? (
                  <button
                    type="button"
                    onClick={() => onSelectVehicle(icuAutoVeh.id)}
                    className={`w-full rounded-xl border-2 px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer transition ${
                      isIcuSelected
                        ? 'border-rose-600 bg-white shadow-xs'
                        : 'border-rose-200 bg-white/80 hover:border-rose-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-rose-900 truncate">
                        {icuAutoVeh.name}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        Auto-selected for Age {ageNum} yrs
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0 gap-1">
                      <span className="font-display font-extrabold text-sm text-slate-950 leading-none">
                        ₹{icuDisplayPrice.toLocaleString('en-IN')}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold ${
                          isIcuSelected ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
                        }`}
                      >
                        {isIcuSelected ? 'Selected ✓' : 'Select'}
                      </span>
                    </div>
                  </button>
                ) : (
                  <div className="text-[11px] font-semibold text-rose-800 bg-white/80 border border-rose-200 rounded-xl px-3 py-2">
                    Enter Patient Age above to auto-select N-ICU or ICU Ambulance with Ventilator.
                  </div>
                )}
              </div>
            )
          })()}
        </div>
      )}

      {/* Additional Options (Patient Shifting & Bed Shifting REMOVED per Points 3A & 5E!) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-sm text-slate-900">Additional Options</h3>

        <div className="divide-y divide-slate-100">
          {(cat === 'BLS' || cat === 'Rental' || cat === 'Outstation') && (
            <div className="py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-green-700 flex items-center justify-center">
                    <Wind className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900">Oxygen Support</div>
                    <div className="text-[11px] text-slate-500">
                      ₹{oxygenPrice} / cylinder
                      {state.addons.oxygen ? ` • ${oxygenQty} cyl (+₹${oxygenQty * oxygenPrice})` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const turningOn = !state.addons.oxygen
                    onToggleAddon('oxygen')
                    if (turningOn && !state.addons.oxygenQty) {
                      onChangeAddonField('oxygenQty', 1)
                    }
                  }}
                  className={`w-12 h-7 rounded-full p-1 transition flex items-center cursor-pointer ${
                    state.addons.oxygen ? 'bg-[#16A34A] justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow" />
                </button>
              </div>
              {state.addons.oxygen && (
                <div className="pl-11 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-emerald-800">
                    How many Oxygen Cylinders?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAddonField('oxygenQty', Math.max(1, oxygenQty - 1))
                      }
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-800 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-extrabold text-slate-900">
                      {oxygenQty}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAddonField('oxygenQty', Math.min(5, oxygenQty + 1))
                      }
                      className="w-7 h-7 rounded-lg bg-green-600 hover:bg-green-700 flex items-center justify-center text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {(cat === 'Dead Body' || cat === 'Outstation') && (
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                  <Box className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900">Freezer Box</div>
                  <div className="text-[11px] text-slate-500">+₹{fridgeBoxPrice}</div>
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

          {cat === 'Outstation' && (
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Box className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900">Dead Body</div>
                  <div className="text-[11px] text-slate-500">+₹{deadBodySupportPrice}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleAddon('deadBodySupport')}
                className={`w-12 h-7 rounded-full p-1 transition flex items-center cursor-pointer ${
                  state.addons.deadBodySupport
                    ? 'bg-indigo-700 justify-end'
                    : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </button>
            </div>
          )}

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

          <div className="py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-green-700 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-bold text-slate-900">
                  Shifting Boy (Helpers)
                </div>
                <div className="text-[11px] text-slate-500">₹{shiftingBoyPrice} per boy</div>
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

          {/* Customer Requirement Message Box (Point 3B) */}
          <div className="py-2.5 space-y-1.5">
            <label className="text-xs font-extrabold text-slate-800 block">
              Customer Requirement
            </label>
            <textarea
              rows={2}
              value={state.addons.customerNotes || ''}
              onChange={(e) => onChangeAddonField('customerNotes', e.target.value)}
              placeholder="Write your requirement for the driver..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:border-green-600 resize-none"
            />
          </div>
        </div>
      </div>

      {/* Distance Limit Alerts */}
      {outstationBlocked && (
        <div className="rounded-2xl bg-blue-50 border-2 border-blue-400 p-3 text-xs font-bold text-blue-950">
          Outstation booking rule: {outstationRuleMode === 'outside' ? `Minimum ${outstationLimitKm} KM required` : `Maximum ${outstationLimitKm} KM allowed`}.
        </div>
      )}
      {!areaCheck.allowed && (
        <div className="rounded-2xl bg-red-50 border-2 border-red-400 p-3.5 flex items-start gap-2.5 text-xs text-red-900">
          <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold text-red-700 text-sm">ORDER NOT SERVICE AVAILABLE</div>
            <div className="font-semibold mt-0.5">
              Both Pickup &amp; Drop must be inside {areaCheck.radiusKm || 20} km of{' '}
              {areaCheck.nearestCity || 'active Admin city'}.
            </div>
          </div>
        </div>
      )}

      {/* Clean Confirm CTA — Verbose Route/Base/Total-KM Breakdown REMOVED per Points 3C & 5E! */}
      <button
        type="button"
        disabled={blsLimitBlocked || outstationBlocked || (cat === 'ICU' && !chosenVehicle)}
        onClick={() => {
          if (blsLimitBlocked || outstationBlocked || (cat === 'ICU' && !chosenVehicle)) return
          if (!areaCheck.allowed) {
            onConfirmBooking(chosenVehicle, totalFare)
            return
          }
          setFareConfirmOpen(true)
        }}
        className={`w-full py-4 rounded-2xl font-display font-extrabold text-base shadow-md transition ${
          blsLimitBlocked || outstationBlocked || (cat === 'ICU' && !chosenVehicle)
            ? 'bg-slate-300 text-slate-600 cursor-not-allowed'
            : !areaCheck.allowed
            ? 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer'
            : cat === 'Dead Body'
            ? 'bg-indigo-700 hover:bg-indigo-800 text-white cursor-pointer'
            : cat === 'ICU'
            ? 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer'
            : 'bg-[#16A34A] hover:bg-[#15803D] text-white cursor-pointer'
        }`}
      >
        {!areaCheck.allowed
          ? 'ORDER NOT SERVICE AVAILABLE'
          : cat === 'ICU' && !chosenVehicle
          ? 'Enter Patient Age to Auto-Select'
          : `Confirm Booking • ₹${totalFare.toLocaleString('en-IN')}`}
      </button>

      {fareConfirmOpen && (() => {
        const driverOptions = buildFilteredDemoDrivers({
          vehicle: chosenVehicle,
          category: cat,
          acAddonEnabled: Boolean(state.addons.ac),
          baseTotalFare: totalFare,
        })
        const activeDriverOpt =
          driverOptions.find((d) => d.driverId === selectedDriverOpt?.driverId) || driverOptions[0]
        return (
          <div className="fixed inset-0 z-50 bg-black/65 flex items-end sm:items-center justify-center p-2.5 sm:p-4">
            <div className="bg-white rounded-3xl max-w-md w-full max-h-[92dvh] flex flex-col p-4 shadow-2xl space-y-3 overflow-hidden">
              <div className="flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="font-display font-extrabold text-base text-slate-900">
                    Select Driver &amp; Fare ({chosenVehicle?.name})
                  </h3>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {activeDriverOpt?.categoryLabel} • {activeDriverOpt?.acMode} Only • Choose your preferred driver
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFareConfirmOpen(false)}
                  className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto space-y-2 pr-0.5 flex-1">
                {driverOptions.map((d) => {
                  const picked = activeDriverOpt?.driverId === d.driverId
                  return (
                    <button
                      key={d.driverId}
                      type="button"
                      onClick={() => setSelectedDriverOpt(d)}
                      className={`w-full p-3 rounded-2xl border-2 text-left transition flex items-center justify-between gap-2.5 cursor-pointer ${
                        picked
                          ? 'border-[#16A34A] bg-emerald-50/70 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-emerald-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display font-extrabold text-sm text-slate-900">
                            {d.driverName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[9px] font-bold">
                            {d.acMode}
                          </span>
                          <span className="text-[10px] font-bold text-amber-600 inline-flex items-center gap-0.5">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> {d.rating}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600 mt-0.5 truncate">
                          {d.vehicleName} • <strong className="font-mono">{d.vehicleNumber}</strong>
                        </div>
                        <div className="text-[10px] text-slate-400 font-semibold">
                          {d.trips} trips • ~{d.etaMin} min away
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-display font-extrabold text-base text-green-700">
                          ₹{d.fare.toLocaleString('en-IN')}
                        </div>
                        <span
                          className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
                            picked ? 'bg-[#16A34A] text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {picked ? 'Selected' : 'Select'}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>

              {activeDriverOpt && (
                <div className="rounded-xl bg-slate-900 text-white px-3 py-2 text-[11px] font-semibold flex items-center justify-between gap-2 shrink-0">
                  <span className="truncate">
                    {activeDriverOpt.driverName} • {activeDriverOpt.vehicleNumber} ({activeDriverOpt.acMode})
                  </span>
                  <span className="text-lime-300 font-extrabold shrink-0">
                    ₹{activeDriverOpt.fare.toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setFareConfirmOpen(false)}
                  className="py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFareConfirmOpen(false)
                    onConfirmBooking(chosenVehicle, activeDriverOpt?.fare ?? totalFare, {
                      selectedDriver: activeDriverOpt || null,
                    })
                  }}
                  className="py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold cursor-pointer"
                >
                  Book ₹{(activeDriverOpt?.fare ?? totalFare).toLocaleString('en-IN')}
                </button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}

export function LiveTrackingScreen({
  booking,
  completedBooking,
  linkedBedRequest = null,
  customerName = 'Customer',
  onOpenLiveNav,
  onRespondRentalOffer,
  onSubmitRating,
  onCancelBooking,
  onCallDriver,
  onOpenSos,
  onDoneToHome,
}) {
  const [stars, setStars] = useState(5)
  const [ratingFeedback, setRatingFeedback] = useState('')
  const [billNotice, setBillNotice] = useState('')
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMsg, setChatMsg] = useState('')
  const [localSentMsgs, setLocalSentMsgs] = useState([])
  const [routeMetrics, setRouteMetrics] = useState(null)
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelError, setCancelError] = useState('')
  const [inlineRejectOffer, setInlineRejectOffer] = useState(null)
  const [inlineRejectReason, setInlineRejectReason] = useState('')
  const [inlineRejectError, setInlineRejectError] = useState('')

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
          <div className="text-sm font-bold text-slate-800">Rate your Driver (1–5 ★)</div>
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
          <input
            value={ratingFeedback}
            onChange={(e) => setRatingFeedback(e.target.value)}
            placeholder="Optional feedback about your driver..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-green-600"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            onSubmitRating(completedBooking.id, stars, ratingFeedback)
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
                Done / Approve
              </button>
              <button
                type="button"
                onClick={() => {
                  setInlineRejectOffer(booking.rentalFareOffer)
                  setInlineRejectReason('')
                  setInlineRejectError('')
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer"
              >
                REJECT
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

        {booking.driverAssigned && onOpenLiveNav && (
          <div className="px-3.5 py-2 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-emerald-900">
              ● Live Turn-by-Turn Driver Tracking
            </span>
            <button
              type="button"
              onClick={onOpenLiveNav}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
            >
              Open Full Live Map
            </button>
          </div>
        )}

        {/* Separate Pickup OTP & Drop OTP Banners */}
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
          <div className="bg-emerald-50 border-b border-emerald-200 divide-y divide-emerald-200">
            <div className="px-4 py-2 flex items-center justify-between text-xs font-extrabold text-emerald-800">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Pickup OTP Verified • Trip Ongoing
              </span>
              <span>
                Final Agreed Fare: ₹{Number(booking.agreedFare || booking.fare || 0).toLocaleString('en-IN')}
              </span>
            </div>
            {booking.dropOtp && (
              <div className="px-4 py-3 bg-blue-50/90 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
                  <KeyRound className="w-4 h-4 text-blue-600 shrink-0" />
                  <div>
                    <span>Your Drop Completion OTP (Separate)</span>
                    <span className="block text-[10px] font-semibold text-blue-700">
                      Share with Driver ONLY after reaching Drop Location
                    </span>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-lg bg-blue-900 text-lime-300 font-display font-extrabold tracking-widest text-sm">
                  {booking.dropOtp}
                </span>
              </div>
            )}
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
              onClick={() => {
                setCancelReason('')
                setCancelError('')
                setCancelModalOpen(true)
              }}
              className="w-full py-2.5 rounded-full border border-red-200 text-red-600 hover:bg-red-50 font-bold text-xs cursor-pointer"
            >
              Cancel Booking
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Customer Cancellation Reason Modal (Point 2) */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-red-500 space-y-3.5">
            <div>
              <h3 className="font-display text-lg font-extrabold text-slate-900">
                आप बुकिंग किस कारण से कैंसिल करना चाहते हैं?
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                बिना Reason लिखे Booking Cancel नहीं होगी। यह कारण Driver को भेजा जाएगा।
              </p>
            </div>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => {
                setCancelReason(e.target.value)
                setCancelError('')
              }}
              placeholder="कैंसिल करने का कारण लिखें (e.g. Emergency resolved / Plan changed / Delay)..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm outline-none focus:border-red-500 resize-none"
            />
            {cancelError && (
              <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-1.5">
                {cancelError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={() => {
                  const clean = cancelReason.trim()
                  if (clean.length < 3) {
                    setCancelError('कृपया कम से कम 3 अक्षर का कारण लिखें।')
                    return
                  }
                  setCancelModalOpen(false)
                  onCancelBooking(booking, clean)
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer"
              >
                Submit &amp; Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Inline Reject Offer Reason Modal (Point 7) */}
      {inlineRejectOffer && (
        <div className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-amber-500 space-y-3.5">
            <div>
              <h3 className="font-display text-lg font-extrabold text-slate-900">
                Offer Reject करने का कारण लिखें
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                {inlineRejectOffer.driverName} के ₹{inlineRejectOffer.offeredFare} ऑफर को Reject करने के लिए कारण अनिवार्य है।
              </p>
            </div>
            <textarea
              rows={3}
              value={inlineRejectReason}
              onChange={(e) => {
                setInlineRejectReason(e.target.value)
                setInlineRejectError('')
              }}
              placeholder="e.g. Price too high / Budget is ₹1,000..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm outline-none focus:border-amber-600 resize-none"
            />
            {inlineRejectError && (
              <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-1.5">
                {inlineRejectError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setInlineRejectOffer(null)}
                className="py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  const clean = inlineRejectReason.trim()
                  if (clean.length < 2) {
                    setInlineRejectError('Please enter a reject reason.')
                    return
                  }
                  const offerRef = inlineRejectOffer
                  setInlineRejectOffer(null)
                  onRespondRentalOffer('reject', offerRef, clean)
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer"
              >
                Submit Reject Reason
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
