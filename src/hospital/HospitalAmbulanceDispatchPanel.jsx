import React, { useEffect, useState } from 'react'
import { Building2, CheckCircle2, Clock } from 'lucide-react'
import { checkAreaAllowed } from '../admin/adminConfig'
import { calcRoadKm, parseOrLookupLocalCoords } from '../components/CityMap'
import { reverseGeocodeIndia } from '../components/IndiaLocationInput'
import { BookAmbulanceScreen } from '../customer/CustomerBookingAndTracking'
import { AMBULANCE_CATALOG, HELPLINE_NUMBER } from '../customer/customerData'
import { CustomerHomeScreen } from '../customer/CustomerHomeAndAuth'
import {
  maskToVirtualPhone,
  supabase,
  syncCustomerBooking,
} from '../lib/supabaseClient'

/**
 * Hospital Panel → Dispatch Ambulance Order:
 * REUSES the EXACT Customer App booking flow (`CustomerHomeScreen` -> `BookAmbulanceScreen`),
 * identical categories (BLS / Swargath / ICU / Rental / Outstation / Micro / Mini / Big),
 * identical add-ons (Oxygen qty, Shifting Boys, Freezer Box, Dead Body, Patient Age, Customer Notes),
 * identical `Select Driver & Fare` modal, and identical `syncCustomerBooking` backend so
 * Driver App displays the EXACT SAME popup, sound, offer box & lifecycle status flow!
 */
export function HospitalAmbulanceDispatchPanel({
  currentHospital,
  adminConfig,
  sentOrders = [],
  onOrderDispatched,
  showToast,
}) {
  const defaultPickup = [currentHospital?.name, currentHospital?.area].filter(Boolean).join(', ')
  const [step, setStep] = useState('home') // 'home' | 'book'
  const [liveStatuses, setLiveStatuses] = useState({})

  const [bookingState, setBookingState] = useState({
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
  })

  // Live status sync for orders dispatched by this Hospital (zero duplicates)
  useEffect(() => {
    const ids = (sentOrders || []).map((o) => o?.id).filter(Boolean)
    if (!ids.length) return
    let active = true
    const syncStatuses = async () => {
      try {
        const { data } = await supabase
          .from('customer_bookings')
          .select('id,status,stage,driver_name,vehicle_number,fare')
          .in('id', ids)
        if (!active || !Array.isArray(data)) return
        const map = {}
        data.forEach((r) => {
          map[r.id] = r
        })
        setLiveStatuses(map)
      } catch {
        // ignore offline
      }
    }
    syncStatuses()
    const timer = window.setInterval(syncStatuses, 4000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [sentOrders])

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
      // Use identical kind: 'Ambulance' so Driver App renders the EXACT SAME booking popup & sound!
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
    setStep('home')
    setBookingState((p) => ({
      ...p,
      dropAddress: '',
      dropCoords: null,
      patientName: '',
      addons: { ...p.addons, customerNotes: '' },
    }))
    showToast?.(
      `Ambulance Order ${booking.id} dispatched! Sent to Driver App & Admin Panel (Pickup OTP: ${otp}).`,
      'success'
    )
  }

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {/* Compact Hospital Dispatch Context Bar */}
      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-blue-950">
            <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
            <span>Dispatch Source: {currentHospital.name}</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
            Same Customer App Flow
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            value={bookingState.patientName}
            onChange={(e) => setBookingState((p) => ({ ...p, patientName: e.target.value }))}
            placeholder="Patient Name (optional)"
            className="px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs font-semibold outline-none focus:border-blue-600"
          />
          <input
            value={bookingState.patientMobile}
            onChange={(e) => setBookingState((p) => ({ ...p, patientMobile: e.target.value }))}
            placeholder="Contact Mobile"
            className="px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs font-semibold outline-none focus:border-blue-600"
          />
        </div>
      </div>

      {/* Exact Customer App UI & Flow: Home (Ambulance | Rental | Outstation) -> BookAmbulanceScreen */}
      {step === 'home' ? (
        <CustomerHomeScreen
          state={bookingState}
          adminConfig={adminConfig}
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
          onOpenBedBooking={() =>
            showToast?.('Use "Incoming Requests" tab in Hospital Panel to manage Bed Bookings.', 'info')
          }
          onDetectGps={detectGps}
          onUpdateLocations={(patch) => setBookingState((p) => ({ ...p, ...patch }))}
        />
      ) : (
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

      {/* Live Dispatched Orders Status Tracker */}
      {sentOrders.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-2xs">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-slate-900">
              Dispatched Ambulance Orders ({sentOrders.length})
            </h3>
            <span className="text-[10px] font-bold text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Synced Live
            </span>
          </div>
          <div className="space-y-2">
            {sentOrders.slice(0, 10).map((ord) => {
              const live = liveStatuses[ord.id] || {}
              const st = live.status || ord.status || 'Pending Fare Offer'
              const drvName = live.driver_name || ord.driverName || 'Searching Driver...'
              const fareVal = live.fare ?? ord.fare
              return (
                <div
                  key={ord.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      <span>{ord.id}</span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px]">
                        {ord.category}
                      </span>
                      <span className="text-slate-600">{ord.vehicleName}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate max-w-md">
                      {ord.pickup} → {ord.drop}
                    </div>
                    <div className="text-[10px] text-slate-600 font-semibold mt-0.5">
                      Driver: {drvName} • Pickup OTP: <strong>{ord.otp}</strong>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-extrabold text-emerald-700">
                      ₹{Number(fareVal || 0).toLocaleString('en-IN')}
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                      <Clock className="w-3 h-3" /> {st}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
