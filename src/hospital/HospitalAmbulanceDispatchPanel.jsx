import React, { useEffect, useRef, useState } from 'react'
import { Building2, Check, CheckCircle2, Clock, Navigation, ShieldCheck, X } from 'lucide-react'
import { checkAreaAllowed } from '../admin/adminConfig'
import { calcRoadKm, GoogleLiveAmbulanceMap, parseOrLookupLocalCoords } from '../components/CityMap'
import { reverseGeocodeIndia } from '../components/IndiaLocationInput'
import { BookAmbulanceScreen } from '../customer/CustomerBookingAndTracking'
import { AMBULANCE_CATALOG, HELPLINE_NUMBER } from '../customer/customerData'
import { CustomerHomeScreen } from '../customer/CustomerHomeAndAuth'
import { playAlertTone } from '../lib/bookingSettlement'
import {
  fetchBookingTelemetryMap,
  maskToVirtualPhone,
  respondToRentalFareOffer,
  supabase,
  syncCustomerBooking,
  triggerBrowserNotification,
} from '../lib/supabaseClient'

/**
 * Hospital Panel → Dispatch Ambulance Order:
 * - Reuses EXACT Customer App Ambulance/Rental/Outstation UI (`CustomerHomeScreen` -> `BookAmbulanceScreen`)
 * - Hides `Bed Booking` & `Time Rental` bottom cards inside Hospital Panel
 * - Real-time Driver Offer Amount Popup + Normal Single-Ring Sound + Accept/Reject (with mandatory reason)
 * - Displays complete confirmed Driver Details after Hospital accepts offer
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
  const [liveTelemetry, setLiveTelemetry] = useState({})
  const [offerBusy, setOfferBusy] = useState(false)
  const [rejectOfferMode, setRejectOfferMode] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectError, setRejectError] = useState('')
  const [dismissedOfferIds, setDismissedOfferIds] = useState([])
  const [persistedOrders, setPersistedOrders] = useState([])
  const [routeMetricsById, setRouteMetricsById] = useState({})
  const playedOfferIdsRef = useRef(new Set())

  // Merge newly dispatched orders with persisted Supabase orders (survives page refresh!)
  const mergedOrders = (() => {
    const map = new Map()
    for (const o of [...(sentOrders || []), ...(persistedOrders || [])]) {
      if (o?.id && !map.has(o.id)) map.set(o.id, o)
    }
    return Array.from(map.values())
  })()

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

  // Real-time sync of ALL Hospital-dispatched orders + Driver Offers + Live GPS (survives page refresh!)
  useEffect(() => {
    if (!currentHospital?.id) return
    let active = true
    const syncStatuses = async () => {
      try {
        const [{ data }, telMap] = await Promise.all([
          supabase
            .from('customer_bookings')
            .select('id,status,stage,category,driver_id,driver_name,driver_phone,vehicle_name,vehicle_number,pickup,drop_location,distance_km,fare,otp,updated_at')
            .ilike('id', 'HAMB-%')
            .order('updated_at', { ascending: false })
            .limit(30),
          fetchBookingTelemetryMap(),
        ])
        if (!active) return
        if (telMap && typeof telMap === 'object') {
          setLiveTelemetry(telMap)
        }
        if (Array.isArray(data)) {
          const map = {}
          const myOrders = []
          for (const r of data) {
            map[r.id] = r
            const tel = telMap?.[r.id]
            const linkedId = tel?.linkedHospitalId
            const localMatch = (sentOrders || []).some((s) => s.id === r.id)
            if (linkedId === currentHospital.id || localMatch) {
              myOrders.push({
                id: r.id,
                category: r.category || 'BLS',
                vehicleName: r.vehicle_name || 'Ambulance',
                pickup: r.pickup,
                drop: r.drop_location,
                distanceKm: Number(r.distance_km || 0),
                fare: Number(tel?.agreedFare ?? r.fare ?? 0),
                otp: r.otp,
                status: r.status,
                stage: r.stage,
                driverName: r.driver_name,
                vehicleNumber: r.vehicle_number,
              })
            }
          }
          setLiveStatuses(map)
          setPersistedOrders(myOrders)

          if (telMap && typeof telMap === 'object') {
            for (const o of myOrders) {
              const offer = telMap[o.id]?.rentalFareOffer || telMap[o.id]?.priceQuote
              if (
                offer?.status === 'pending_customer_approval' &&
                offer?.offerId &&
                !playedOfferIdsRef.current.has(offer.offerId)
              ) {
                playedOfferIdsRef.current.add(offer.offerId)
                playAlertTone('quote_received')
                triggerBrowserNotification(
                  `Driver Offer Received (₹${offer.offeredFare})`,
                  `${offer.driverName} offered ₹${offer.offeredFare} for ${o.id} (${offer.vehicleModel || 'Ambulance'})`
                )
                showToast?.(
                  `Driver ${offer.driverName} offered ₹${offer.offeredFare} for ${o.id}!`,
                  'info'
                )
              }
            }
          }
        }
      } catch {
        // ignore offline
      }
    }
    syncStatuses()
    const timer = window.setInterval(syncStatuses, 2500)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [currentHospital?.id, sentOrders, showToast])

  // Find active pending Driver Offer popup awaiting Hospital Accept/Reject
  const activeOfferEntry = (() => {
    for (const ord of mergedOrders) {
      const offer = liveTelemetry[ord.id]?.rentalFareOffer || liveTelemetry[ord.id]?.priceQuote
      if (
        offer?.status === 'pending_customer_approval' &&
        offer?.offerId &&
        !dismissedOfferIds.includes(offer.offerId)
      ) {
        return { order: ord, offer }
      }
    }
    return null
  })()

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
            <span>Ambulance Booking • Source: {currentHospital.name}</span>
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

      {/* Exact Customer App UI (Bed Booking & Time Rental cards hidden in Hospital Panel) */}
      {step === 'home' ? (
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

      {/* Live Dispatched Orders & Confirmed Driver Details + Real-Time Map Tracking */}
      {mergedOrders.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-slate-900">
              Dispatched Ambulance Orders ({mergedOrders.length})
            </h3>
            <span className="text-[10px] font-bold text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Live Synced
            </span>
          </div>
          <div className="space-y-3">
            {mergedOrders.slice(0, 10).map((ord) => {
              const live = liveStatuses[ord.id] || {}
              const tel = liveTelemetry[ord.id] || {}
              const st = live.status || ord.status || 'Pending Fare Offer'
              const stg = String(live.stage || ord.stage || 'searching').toLowerCase()
              const isClosed = st === 'Completed' || st === 'Cancelled' || stg === 'completed' || stg === 'cancelled'
              const isConfirmed = Boolean(
                (live.driver_id && live.driver_id !== 'PENDING' && !String(live.driver_id).startsWith('DEMO-DRV-')) ||
                  tel.rentalOfferStatus === 'accepted'
              )
              const fareVal = tel.agreedFare ?? live.fare ?? ord.fare
              const drvName = tel.driverName || live.driver_name || ord.driverName || 'Searching Driver...'
              const drvMobile = tel.driverVirtualPhone || live.driver_phone || maskToVirtualPhone(HELPLINE_NUMBER)
              const vehNum = tel.vehicleNumber || live.vehicle_number || ord.vehicleNumber || 'Assigning...'
              const vehModel = tel.vehicleModel || live.vehicle_name || ord.vehicleName
              const metrics = routeMetricsById[ord.id]
              const etaMin = metrics?.driverToPickupEtaMin ?? Math.max(3, Math.round((ord.distanceKm || 3) * 2.2))

              const stageSteps = [
                { key: 'confirmed', label: 'Booking Confirmed', done: isConfirmed },
                { key: 'arrived', label: 'Arrived at Hospital', done: ['arrived', 'otp_verified', 'in_trip', 'completed'].includes(stg) || st === 'Arrived' || st === 'Ongoing' || st === 'Completed' },
                { key: 'onway', label: 'On the Way', done: ['in_trip', 'completed'].includes(stg) || st === 'Ongoing' || st === 'Completed' },
                { key: 'done', label: 'Trip Completed', done: stg === 'completed' || st === 'Completed' },
              ]

              return (
                <div
                  key={ord.id}
                  className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                    isConfirmed && !isClosed
                      ? 'bg-emerald-50/60 border-emerald-400 shadow-xs'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <span>{ord.id}</span>
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px]">
                          {ord.category}
                        </span>
                        <span className="text-slate-600">{vehModel}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-md">
                        {ord.pickup} → {ord.drop}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-extrabold text-emerald-700 text-sm">
                        ₹{Number(fareVal || 0).toLocaleString('en-IN')}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          st === 'Cancelled'
                            ? 'bg-rose-600 text-white'
                            : isConfirmed
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        <Clock className="w-3 h-3" /> {st === 'Accepted' ? 'Booking Confirmed' : st}
                      </span>
                    </div>
                  </div>

                  {isConfirmed && (
                    <>
                      {/* 4-Step Live Status Progress */}
                      <div className="grid grid-cols-4 gap-1 text-center text-[10px] font-bold pt-1">
                        {stageSteps.map((s) => (
                          <div key={s.key} className={`px-1 py-1 rounded-lg border ${s.done ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-400 border-slate-200'}`}>
                            {s.label}
                          </div>
                        ))}
                      </div>

                      {/* Driver Live Tracking Map (Stops automatically on Completed or Cancelled!) */}
                      {!isClosed ? (
                        <div className="rounded-xl overflow-hidden border border-emerald-300 bg-white">
                          <GoogleLiveAmbulanceMap
                            pickup={ord.pickup}
                            drop={ord.drop}
                            driverLiveCoords={tel.driverCoords || null}
                            showNearbySwarm={false}
                            animateLoop={false}
                            progress={stg === 'in_trip' ? 0.65 : stg === 'arrived' ? 0.04 : 0.25}
                            onRouteMetrics={(m) =>
                              setRouteMetricsById((prev) => ({ ...prev, [ord.id]: m }))
                            }
                            heightClass="h-48 sm:h-56"
                          />
                          <div className="px-3 py-2 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                            <span>
                              {tel.driverCoords?.lat
                                ? `Driver Live GPS: ${Number(tel.driverCoords.lat).toFixed(4)}, ${Number(tel.driverCoords.lng).toFixed(4)}`
                                : 'Waiting for Driver live GPS...'}
                            </span>
                            <span className="text-lime-300">ETA: ~{etaMin} min</span>
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(tel.driverCoords?.lat ? `${tel.driverCoords.lat},${tel.driverCoords.lng}` : ord.pickup)}&destination=${encodeURIComponent(ord.drop)}&travelmode=driving`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600 text-white"
                            >
                              <Navigation className="w-3 h-3" /> Track Map
                            </a>
                          </div>
                        </div>
                      ) : (
                        <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600">
                          Tracking stopped — Trip {st}.
                        </div>
                      )}

                      <div className="rounded-lg bg-white border border-emerald-200 p-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
                        <div>
                          <span className="text-slate-400 block">Driver Name</span>
                          <strong className="text-slate-900">{drvName}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Driver Contact</span>
                          <strong className="text-emerald-700 font-mono">{drvMobile}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Ambulance Reg No.</span>
                          <strong className="font-mono text-slate-900">{vehNum}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Ambulance Type</span>
                          <strong className="text-slate-900">{vehModel}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Driver Rating &amp; Trips</span>
                          <strong className="text-amber-600">
                            {tel.driverRating || 4.9} ★ • {tel.driverTripsCount || 128} trips
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Final Accepted Amount</span>
                          <strong className="text-emerald-700">₹{Number(fareVal || 0).toLocaleString('en-IN')}</strong>
                        </div>
                      </div>
                    </>
                  )}

                  {!isConfirmed && (
                    <div className="text-[10px] text-slate-600 font-semibold">
                      Driver: {drvName} • Pickup OTP: <strong>{ord.otp}</strong>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Driver Offer Amount Approval Popup (Hospital Panel) */}
      {activeOfferEntry && (
        <div className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-emerald-500 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                  <ShieldCheck className="w-3.5 h-3.5" /> Driver Offer Received
                </span>
                <h3 className="font-display text-xl font-extrabold text-slate-900 mt-1">
                  Approve Ambulance Fare
                </h3>
                <p className="text-xs text-slate-500">
                  Booking ID: <strong>{activeOfferEntry.order.id}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDismissedOfferIds((p) => [...p, activeOfferEntry.offer.offerId])
                }
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-1">
              <div className="text-xs font-bold text-slate-700">
                {activeOfferEntry.offer.driverName} • {activeOfferEntry.offer.vehicleModel}
              </div>
              <div className="text-[11px] font-mono font-bold text-slate-600">
                {activeOfferEntry.offer.vehicleNumber}
              </div>
              <div className="font-display text-4xl font-extrabold text-emerald-700 pt-1">
                ₹{Number(activeOfferEntry.offer.offeredFare || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-slate-500">
                Distance: {activeOfferEntry.offer.distanceKm || activeOfferEntry.order.distanceKm} km
              </div>
            </div>

            {!rejectOfferMode ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={offerBusy}
                  onClick={async () => {
                    if (offerBusy) return
                    setOfferBusy(true)
                    try {
                      const res = await respondToRentalFareOffer(
                        activeOfferEntry.order.id,
                        'accept',
                        activeOfferEntry.offer
                      )
                      if (!res.ok) {
                        showToast?.(res.error || 'Could not accept driver offer', 'error')
                        return
                      }
                      playAlertTone('booking_confirmed')
                      setLiveTelemetry((prev) => ({
                        ...prev,
                        [activeOfferEntry.order.id]: {
                          ...(prev[activeOfferEntry.order.id] || {}),
                          rentalOfferStatus: 'accepted',
                          agreedFare: res.fare,
                          driverName: activeOfferEntry.offer.driverName,
                          vehicleNumber: activeOfferEntry.offer.vehicleNumber,
                          vehicleModel: activeOfferEntry.offer.vehicleModel,
                        },
                      }))
                      showToast?.(
                        `Offer Accepted (₹${res.fare})! Driver ${activeOfferEntry.offer.driverName} confirmed.`,
                        'success'
                      )
                    } finally {
                      setOfferBusy(false)
                    }
                  }}
                  className="py-3 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  {offerBusy ? 'Confirming...' : 'Accept Offer'}
                </button>
                <button
                  type="button"
                  disabled={offerBusy}
                  onClick={() => {
                    setRejectReason('')
                    setRejectError('')
                    setRejectOfferMode(true)
                  }}
                  className="py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  <X className="w-4 h-4" />
                  Reject Offer
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-xs font-extrabold text-slate-800 block">
                  Reject Reason (Required) *
                </label>
                <textarea
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => {
                    setRejectReason(e.target.value)
                    setRejectError('')
                  }}
                  placeholder="e.g. Price too high / Budget is lower..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:border-red-500 resize-none"
                />
                {rejectError && (
                  <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
                    {rejectError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectOfferMode(false)}
                    className="py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={offerBusy}
                    onClick={async () => {
                      const clean = rejectReason.trim()
                      if (clean.length < 2) {
                        setRejectError('Please enter a reject reason.')
                        return
                      }
                      setOfferBusy(true)
                      try {
                        const res = await respondToRentalFareOffer(
                          activeOfferEntry.order.id,
                          'reject',
                          activeOfferEntry.offer,
                          clean
                        )
                        if (!res.ok) {
                          showToast?.(res.error || 'Could not reject offer', 'error')
                          return
                        }
                        setRejectOfferMode(false)
                        setDismissedOfferIds((p) => [...p, activeOfferEntry.offer.offerId])
                        showToast?.('Offer rejected & Driver notified.', 'info')
                      } finally {
                        setOfferBusy(false)
                      }
                    }}
                    className="py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Submit Reject
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
