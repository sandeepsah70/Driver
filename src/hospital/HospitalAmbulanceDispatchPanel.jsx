import React, { useState } from 'react'
import { ArrowLeft, ArrowRight, Building2, Crosshair, MapPin } from 'lucide-react'
import { checkAreaAllowed } from '../admin/adminConfig'
import { calcRoadKm, parseOrLookupLocalCoords } from '../components/CityMap'
import { IndiaLocationInput, reverseGeocodeIndia } from '../components/IndiaLocationInput'
import { BookAmbulanceScreen } from '../customer/CustomerBookingAndTracking'
import { AMBULANCE_CATALOG, HELPLINE_NUMBER } from '../customer/customerData'
import { CustomerHomeScreen } from '../customer/CustomerHomeAndAuth'
import { maskToVirtualPhone, syncCustomerBooking } from '../lib/supabaseClient'

/**
 * Hospital Panel → Dispatch Ambulance (Clean 3-Step Flow):
 * - Step 1 ('location'): Fill Pickup & Drop locations first (plus optional Patient Name/Phone)
 * - Step 2 ('home'): Choose Ambulance Type (Customer App parity)
 * - Step 3 ('book'): Add-ons, Driver Selection & Dispatch (`HAMB-*`)
 */
export function HospitalAmbulanceDispatchPanel({
  currentHospital,
  adminConfig,
  onOrderDispatched,
  showToast,
}) {
  const defaultPickup = [currentHospital?.name, currentHospital?.area].filter(Boolean).join(', ')
  const [step, setStep] = useState('location') // 'location' | 'home' | 'book'

  const [bookingState, setBookingState] = useState(() => ({
    pickupAddress: defaultPickup,
    dropAddress: '',
    pickupCoords: null,
    dropCoords: null,
    locationLabel: defaultPickup,
    selectedCategory: 'BLS',
    selectedVehicleId: 'bls_eeco',
    rentalHours: 4,
    rentalKm: 40,
    rentalStartTime: new Date(Date.now() + 30 * 60 * 1000).toTimeString().slice(0, 5),
    patientName: '',
    patientMobile: currentHospital?.mobile || HELPLINE_NUMBER,
    addons: {
      oxygen: false,
      oxygenQty: 1,
      ac: false,
      shiftingBoys: 0,
      patientShifting: false,
      bedShifting: false,
      freezerBox: false,
      deadBodySupport: false,
      patientAge: '',
      customerNotes: '',
    },
  }))

  const detectGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast?.('GPS unavailable — type location manually', 'info')
      return
    }
    showToast?.('Detecting hospital GPS location...', 'info')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        const readableName = await reverseGeocodeIndia(lat, lng)
        setBookingState((p) => ({
          ...p,
          pickupCoords: { lat, lng },
          locationLabel: readableName,
          pickupAddress: readableName,
        }))
        showToast?.(`Location set: ${readableName}`, 'success')
      },
      () => showToast?.('Location permission denied — enter manually', 'info'),
      { enableHighAccuracy: true, timeout: 7000 }
    )
  }

  const handleConfirmBooking = async (vehicle, totalFare, opts = {}) => {
    const pickupAddr = opts.pickupOverride || bookingState.pickupAddress || defaultPickup
    const dropAddr = opts.dropOverride || bookingState.dropAddress
    if (!String(dropAddr || '').trim()) {
      showToast?.('Please enter Destination / Drop location first.', 'error')
      return
    }
    const areaCheck = checkAreaAllowed(pickupAddr, dropAddr, adminConfig, {
      pickupCoords: bookingState.pickupCoords || null,
      dropCoords: bookingState.dropCoords || null,
    })
    if (!areaCheck.allowed) {
      showToast?.('ORDER NOT SERVICE AVAILABLE', 'error')
      return
    }

    const cat = opts.categoryOverride || bookingState.selectedCategory || 'BLS'
    const bookingId = `HAMB-${Math.floor(1000 + Math.random() * 9000)}`
    const otp = String(Math.floor(1000 + Math.random() * 9000))
    const pCoords =
      bookingState.pickupCoords ||
      parseOrLookupLocalCoords(pickupAddr, { lat: 20.2961, lng: 85.8245 })
    const dCoords =
      bookingState.dropCoords ||
      parseOrLookupLocalCoords(dropAddr, { lat: 20.3055, lng: 85.8316 })
    const routeDistanceKm = Math.max(1, Number(calcRoadKm(pCoords, dCoords) || 1))
    const syncedDistanceKm =
      cat === 'Rental' && Number(bookingState.rentalKm || 0) > 0
        ? Math.max(1, Number(bookingState.rentalKm))
        : routeDistanceKm
    const syncedEtaMin = Math.max(4, Math.round(syncedDistanceKm * 2.4))

    const hospNotePrefix = `Hospital: ${currentHospital.name} (${currentHospital.area || ''})`
    const rawNotes = String(bookingState.addons.customerNotes || '').trim()
    const combinedNotes = rawNotes ? `${hospNotePrefix} • ${rawNotes}` : hospNotePrefix

    const booking = {
      id: bookingId,
      kind: 'Ambulance',
      source: 'hospital',
      isHospitalBooking: true,
      linkedHospitalId: currentHospital.id,
      linkedHospitalName: currentHospital.name,
      hospitalDetails: {
        id: currentHospital.id,
        name: currentHospital.name,
        area: currentHospital.area || '',
        mobile: currentHospital.mobile || '',
        regNumber: currentHospital.regNumber || '',
      },
      category: cat,
      dateLabel: 'Today, Just now',
      vehicleName: vehicle.name,
      vehicleModel: vehicle.model || vehicle.name,
      pickup: pickupAddr,
      drop: dropAddr,
      pickupCoords: bookingState.pickupCoords || null,
      dropCoords: bookingState.dropCoords || null,
      distanceKm: syncedDistanceKm,
      etaMin: vehicle.etaMin || syncedEtaMin,
      durationMin: cat === 'Rental' ? bookingState.rentalHours * 60 : syncedEtaMin + 6,
      rentalHours: cat === 'Rental' ? bookingState.rentalHours : null,
      rentalStartTime: cat === 'Rental' ? bookingState.rentalStartTime : null,
      oxygen: Boolean(bookingState.addons.oxygen),
      oxygenQty: bookingState.addons.oxygen
        ? Math.max(1, Number(bookingState.addons.oxygenQty || 1))
        : 0,
      ac: Boolean(bookingState.addons.ac),
      shiftingBoys: Number(bookingState.addons.shiftingBoys || 0),
      patientShifting: false,
      bedShifting: false,
      patientAge:
        cat === 'ICU' || cat === 'Outstation' ? bookingState.addons.patientAge : null,
      freezerBox:
        cat === 'Dead Body' || cat === 'Outstation'
          ? Boolean(bookingState.addons.freezerBox)
          : false,
      deadBodySupport:
        cat === 'Outstation' ? Boolean(bookingState.addons.deadBodySupport) : false,
      customerNotes: combinedNotes,
      addons: {
        oxygen: Boolean(bookingState.addons.oxygen),
        oxygenQty: bookingState.addons.oxygen
          ? Math.max(1, Number(bookingState.addons.oxygenQty || 1))
          : 0,
        ac: Boolean(bookingState.addons.ac),
        shiftingBoys: Number(bookingState.addons.shiftingBoys || 0),
        freezerBox:
          cat === 'Dead Body' || cat === 'Outstation'
            ? Boolean(bookingState.addons.freezerBox)
            : false,
        deadBodySupport:
          cat === 'Outstation' ? Boolean(bookingState.addons.deadBodySupport) : false,
        patientAge:
          cat === 'ICU' || cat === 'Outstation' ? bookingState.addons.patientAge : null,
        customerNotes: combinedNotes,
      },
      customerName: bookingState.patientName.trim() || `Patient (${currentHospital.name})`,
      customerPhone: bookingState.patientMobile.trim() || currentHospital.mobile || HELPLINE_NUMBER,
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
    }

    const syncRes = await syncCustomerBooking(
      {
        name: booking.customerName,
        mobile: booking.customerPhone,
        email: currentHospital.email || '',
      },
      booking
    )

    if (syncRes && syncRes.ok === false) {
      showToast?.(syncRes.error || 'ORDER NOT SERVICE AVAILABLE', 'error')
      return
    }

    onOrderDispatched?.(booking)
    setStep('location')
    setBookingState((p) => ({
      ...p,
      dropAddress: '',
      dropCoords: null,
      patientName: '',
      addons: { ...p.addons, customerNotes: '' },
    }))
    showToast?.(
      `Ambulance Order ${booking.id} dispatched to Driver App! (Pickup OTP: ${otp})`,
      'success'
    )
  }

  const canProceedLocation =
    String(bookingState.pickupAddress || '').trim().length >= 3 &&
    String(bookingState.dropAddress || '').trim().length >= 3

  const previewKm = canProceedLocation
    ? calcRoadKm(
        bookingState.pickupCoords ||
          parseOrLookupLocalCoords(bookingState.pickupAddress, { lat: 20.2961, lng: 85.8245 }),
        bookingState.dropCoords ||
          parseOrLookupLocalCoords(bookingState.dropAddress, { lat: 20.3055, lng: 85.8316 })
      )
    : null

  const stepNum = step === 'location' ? 1 : step === 'home' ? 2 : 3

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {/* Clean 3-Step Progress Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-slate-900 min-w-0">
            <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
            <span className="truncate">Dispatch Ambulance • {currentHospital.name}</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold shrink-0">
            Step {stepNum}/3
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-[10px] font-extrabold text-center">
          {[
            { n: 1, label: '1. Pickup & Drop' },
            { n: 2, label: '2. Ambulance' },
            { n: 3, label: '3. Book & Send' },
          ].map((s) => (
            <div
              key={s.n}
              className={`py-1.5 px-1 rounded-lg transition ${
                stepNum === s.n
                  ? 'bg-emerald-600 text-white'
                  : stepNum > s.n
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>
      </div>

      {/* STEP 1: Pickup & Drop Location (Must be filled before proceeding!) */}
      {step === 'location' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="space-y-0.5">
            <h3 className="font-display font-extrabold text-base text-slate-900">
              Pickup &amp; Drop Location bharein
            </h3>
            <p className="text-xs text-slate-500">
              Dono locations fill karne ke baad hi aage Ambulance select hogi.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  Pickup Location *
                </label>
                <button
                  type="button"
                  onClick={detectGps}
                  className="text-[11px] font-bold text-blue-700 inline-flex items-center gap-1 cursor-pointer hover:underline"
                >
                  <Crosshair className="w-3.5 h-3.5" /> Use GPS
                </button>
              </div>
              <IndiaLocationInput
                value={bookingState.pickupAddress}
                onChange={(val) =>
                  setBookingState((p) => ({ ...p, pickupAddress: val, pickupCoords: null }))
                }
                onSelectPlace={(place) =>
                  setBookingState((p) => ({
                    ...p,
                    pickupAddress: place.address || place.name || p.pickupAddress,
                    pickupCoords:
                      place.lat && place.lng ? { lat: place.lat, lng: place.lng } : null,
                  }))
                }
                placeholder="Enter Pickup location (e.g. Hospital Gate)"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-1">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                Drop / Destination Location *
              </label>
              <IndiaLocationInput
                value={bookingState.dropAddress}
                onChange={(val) =>
                  setBookingState((p) => ({ ...p, dropAddress: val, dropCoords: null }))
                }
                onSelectPlace={(place) =>
                  setBookingState((p) => ({
                    ...p,
                    dropAddress: place.address || place.name || p.dropAddress,
                    dropCoords:
                      place.lat && place.lng ? { lat: place.lat, lng: place.lng } : null,
                  }))
                }
                placeholder="Enter Destination Hospital / Address"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Patient Name (Optional)
                </label>
                <input
                  value={bookingState.patientName}
                  onChange={(e) => setBookingState((p) => ({ ...p, patientName: e.target.value }))}
                  placeholder="Patient Name"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Contact Mobile
                </label>
                <input
                  type="tel"
                  value={bookingState.patientMobile}
                  onChange={(e) => setBookingState((p) => ({ ...p, patientMobile: e.target.value }))}
                  placeholder="10-digit Mobile"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          {previewKm != null && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-700" />
                Estimated Distance
              </span>
              <span className="font-extrabold">{previewKm} km</span>
            </div>
          )}

          <button
            type="button"
            disabled={!canProceedLocation}
            onClick={() => {
              if (!canProceedLocation) {
                showToast?.('Kripya Pickup aur Drop dono location fill karein.', 'error')
                return
              }
              setStep('home')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="w-full py-3.5 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] disabled:bg-slate-300 disabled:text-slate-500 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed"
          >
            Next: Select Ambulance
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 2: Choose Ambulance Type (Customer App Parity) */}
      {step === 'home' && (
        <div className="space-y-3">
          <div className="bg-blue-50 border border-blue-200 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-bold text-blue-950 truncate">
                {bookingState.pickupAddress} → {bookingState.dropAddress}
              </div>
              {previewKm != null && (
                <div className="text-[11px] font-semibold text-blue-700">
                  Distance: ~{previewKm} km
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setStep('location')}
              className="px-2.5 py-1 rounded-lg bg-white border border-blue-300 text-blue-800 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Change Location
            </button>
          </div>
          <CustomerHomeScreen
            state={bookingState}
            adminConfig={adminConfig}
            hideBedAndRentalCards
            onBookSelection={(cat, vehicleId) => {
              if (cat !== 'Rental' && cat !== 'Outstation') {
                const areaCheck = checkAreaAllowed(
                  bookingState.pickupAddress,
                  bookingState.dropAddress,
                  adminConfig,
                  {
                    pickupCoords: bookingState.pickupCoords || null,
                    dropCoords: bookingState.dropCoords || null,
                  }
                )
                if (!areaCheck.allowed) {
                  showToast?.('ORDER NOT SERVICE AVAILABLE', 'error')
                  return
                }
              }
              const list = AMBULANCE_CATALOG[cat] || AMBULANCE_CATALOG.BLS
              setBookingState((p) => ({
                ...p,
                selectedCategory: cat,
                selectedVehicleId: vehicleId || list[0].id,
              }))
              setStep('book')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            onOpenBedBooking={() => {}}
            onDetectGps={detectGps}
            onUpdateLocations={(patch) => setBookingState((p) => ({ ...p, ...patch }))}
          />
        </div>
      )}

      {/* STEP 3: Add-ons, Driver Selection & Dispatch */}
      {step === 'book' && (
        <BookAmbulanceScreen
          state={bookingState}
          adminConfig={adminConfig}
          showRouteMap
          onBack={() => setStep('home')}
          onUpdateField={(field, val) => setBookingState((p) => ({ ...p, [field]: val }))}
          onSelectCategory={(cat) => {
            const list = AMBULANCE_CATALOG[cat] || AMBULANCE_CATALOG.BLS
            setBookingState((p) => ({
              ...p,
              selectedCategory: cat,
              selectedVehicleId: list[0].id,
            }))
          }}
          onSelectVehicle={(id) => setBookingState((p) => ({ ...p, selectedVehicleId: id }))}
          onToggleAddon={(id) =>
            setBookingState((p) => ({
              ...p,
              addons: { ...p.addons, [id]: !p.addons[id] },
            }))
          }
          onChangeAddonField={(field, val) =>
            setBookingState((p) => ({
              ...p,
              addons: { ...p.addons, [field]: val },
            }))
          }
          onConfirmBooking={handleConfirmBooking}
        />
      )}
    </div>
  )
}
