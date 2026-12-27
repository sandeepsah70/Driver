import React, { useMemo, useState } from 'react'
import {
  Ambulance,
  ArrowUpDown,
  Check,
  Clock,
  Crosshair,
  ShieldAlert,
  Siren,
  Truck,
  X,
} from 'lucide-react'
import { checkAreaAllowed } from '../admin/adminConfig'
import { AmbulanceIllustration } from '../components/BrandAssets'
import { GoogleLiveAmbulanceMap } from '../components/CityMap'
import { IndiaLocationInput } from '../components/IndiaLocationInput'
import {
  AMBULANCE_CATALOG,
  AMBULANCE_SIZE_VEHICLES,
  getVehicleMedicalSpecs,
} from '../customer/customerData'
import { calcRoadKm, parseOrLookupLocalCoords } from '../components/CityMap'
import { supabase, syncCustomerBooking } from '../lib/supabaseClient'

const HOSPITAL_VEHICLE_CATEGORIES = [
  { id: 'Micro', label: 'Micro Ambulance', icon: Ambulance },
  { id: 'Mini', label: 'Mini Ambulance', icon: Truck },
  { id: 'Big', label: 'Big Ambulance', icon: Siren },
  { id: 'Rental', label: 'Rental', icon: Clock },
]

/**
 * Customer-app parity Pickup/Drop + Live Google Map + Nearby Ambulances + All-Vehicle Selector
 * embedded directly inside the Hospital & Rehab Partner Portal.
 */
export function HospitalAmbulanceDispatchPanel({
  currentHospital,
  adminConfig,
  sentOrders,
  onOrderDispatched,
  showToast,
}) {
  const defaultHospitalPickup = `${currentHospital.name}, ${currentHospital.area}`
  const [pickupAddress, setPickupAddress] = useState(defaultHospitalPickup)
  const [dropAddress, setDropAddress] = useState('')
  const [pickupCoords, setPickupCoords] = useState(null)
  const [dropCoords, setDropCoords] = useState(null)
  const [category, setCategory] = useState('Micro')
  const [selectedVehicleId, setSelectedVehicleId] = useState('bls_omni')
  const [rentalHours, setRentalHours] = useState(4)
  const [patientName, setPatientName] = useState('')
  const [patientPhone, setPatientPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [hospKmSaving, setHospKmSaving] = useState(false)
  const [hospGoogleLoc, setHospGoogleLoc] = useState(defaultHospitalPickup)
  const [hospGoogleCoords, setHospGoogleCoords] = useState(null)
  const [hospMicroKm, setHospMicroKm] = useState(
    Number(adminConfig?.categoryDistanceLimits?.microMaxKm ?? 40)
  )
  const [hospMiniKm, setHospMiniKm] = useState(
    Number(adminConfig?.categoryDistanceLimits?.miniMaxKm ?? 50)
  )
  const [hospBigKm, setHospBigKm] = useState(
    Number(adminConfig?.categoryDistanceLimits?.bigMaxKm ?? 100)
  )

  const areaCheck = checkAreaAllowed(pickupAddress, dropAddress, adminConfig, {
    pickupCoords,
    dropCoords,
  })
  const activeLocNames = (adminConfig?.serviceLocations || [])
    .filter((l) => l.status === 'Active' && !String(l.name || '').toLowerCase().includes('all regions'))
    .map((l) => l.name)
    .slice(0, 4)

  const vehicles = useMemo(() => {
    const raw =
      category === 'Rental'
        ? AMBULANCE_CATALOG.Rental || []
        : AMBULANCE_SIZE_VEHICLES.filter((v) => v.subCategory === category)
    const overrides = adminConfig?.vehicleFares || []
    const addonPricing = adminConfig?.addonAndSpecialPricing || {}
    const rentalBaseFare = Number(addonPricing.rentalBaseFare ?? 1000)
    const rentalHourlyRate = Number(addonPricing.rentalHourlyRate ?? 500)

    return raw
      .map((v) => {
        const lookupId = v.sourceVehicleId || v.id
        const ov = overrides.find(
          (f) => f.id === lookupId || f.vehicleName?.toLowerCase() === v.name.toLowerCase()
        )
        if (ov && ov.active === false) return null
        const base = ov ? Number(ov.baseFare || v.price) : Number(v.price || 1200)
        const hRate = ov?.hourlyRate > 0 ? Number(ov.hourlyRate) : Number(v.hourlyRate || rentalHourlyRate)
        const computedFare =
          category === 'Rental' ? Math.max(rentalBaseFare, hRate * rentalHours) : base
        return {
          ...v,
          price: computedFare,
          hourlyRate: hRate,
        }
      })
      .filter(Boolean)
  }, [category, adminConfig, rentalHours])

  const handleSaveHospitalLocationAndLimits = async () => {
    setHospKmSaving(true)
    try {
      const { data: row } = await supabase
        .from('admin_settings')
        .select('value')
        .eq('key', 'admin_panel_config')
        .maybeSingle()
      const current = row?.value
        ? typeof row.value === 'string'
          ? JSON.parse(row.value)
          : row.value
        : { ...(adminConfig || {}) }
      const nextLimits = {
        ...(current.categoryDistanceLimits || {}),
        microMaxKm: Math.max(1, Number(hospMicroKm || 40)),
        miniMaxKm: Math.max(1, Number(hospMiniKm || 50)),
        bigMaxKm: Math.max(1, Number(hospBigKm || 100)),
      }
      const locList = Array.isArray(current.serviceLocations) ? [...current.serviceLocations] : []
      const cleanLoc = String(hospGoogleLoc || '').trim()
      if (cleanLoc) {
        const coords =
          hospGoogleCoords || parseOrLookupLocalCoords(cleanLoc, { lat: 20.2961, lng: 85.8245 })
        const exists = locList.some((l) => String(l.name || '').toLowerCase() === cleanLoc.toLowerCase())
        if (!exists) {
          locList.push({
            id: `HOSP-LOC-${Math.floor(1000 + Math.random() * 9000)}`,
            name: cleanLoc,
            pincode: currentHospital.pincode || '',
            lat: coords.lat,
            lng: coords.lng,
            radiusKm: 20,
            timezone: 'Asia/Kolkata',
            status: 'Active',
          })
        }
      }
      await supabase.from('admin_settings').upsert({
        key: 'admin_panel_config',
        value: {
          ...current,
          categoryDistanceLimits: nextLimits,
          serviceLocations: locList,
        },
        updated_at: new Date().toISOString(),
      })
      showToast('Hospital Google Location & KM Limits saved & synced!', 'success')
    } catch {
      showToast('Could not save location & KM limits', 'error')
    } finally {
      setHospKmSaving(false)
    }
  }

  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0]

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      showToast('GPS browser me supported nahi hai — manually type karein', 'error')
      return
    }
    showToast('Hospital / Current GPS detect ho raha hai...', 'info')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        let readable = defaultHospitalPickup
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
          )
          if (res.ok) {
            const d = await res.json()
            if (d?.display_name) readable = d.display_name
          }
        } catch {
          // fallback cleanly
        }
        setPickupAddress(readable)
        setPickupCoords({ lat: latitude, lng: longitude })
        showToast(`GPS location set: ${readable.slice(0, 45)}`, 'success')
      },
      () => showToast('GPS permission denied — location manually enter karein', 'error'),
      { enableHighAccuracy: true, timeout: 7000 }
    )
  }

  const handleDispatchOrder = async () => {
    if (!pickupAddress.trim() || !dropAddress.trim()) {
      showToast('Kripya Pickup aur Drop dono locations select karein', 'error')
      return
    }
    if (!areaCheck.allowed) {
      showToast('ORDER NOT SERVICE AVAILABLE', 'error')
      return
    }
    if (!activeVehicle) {
      showToast('Koi ambulance category / vehicle select karein', 'error')
      return
    }
    setSubmitting(true)
    try {
      const orderId = `HAMB-${Math.floor(1000 + Math.random() * 9000)}`
      const otp = String(Math.floor(1000 + Math.random() * 9000))
      const cleanPatient = patientName.trim() || 'Hospital Patient'
      const cleanPhone = patientPhone.trim() || currentHospital.mobile
      const pCoords = pickupCoords || parseOrLookupLocalCoords(pickupAddress, { lat: 22.7196, lng: 75.8577 })
      const dCoords = dropCoords || parseOrLookupLocalCoords(dropAddress, { lat: 22.7533, lng: 75.8937 })
      const syncedKm = calcRoadKm(pCoords, dCoords)
      const effectiveCategory =
        category === 'Rental' ? 'Rental' : `${category} Ambulance`
      const bookingObj = {
        id: orderId,
        kind: 'Hospital Ambulance',
        category: effectiveCategory,
        vehicleName: activeVehicle.name,
        pickup: pickupAddress.trim(),
        drop: dropAddress.trim(),
        pickupCoords,
        dropCoords,
        customerName: `${cleanPatient} (via ${currentHospital.name})`,
        customerPhone: cleanPhone,
        patientName: cleanPatient,
        distanceKm: syncedKm,
        etaMin: activeVehicle.etaMin || 6,
        durationMin: effectiveCategory === 'Rental' ? rentalHours * 60 : Math.max(10, Math.round(syncedKm * 2.5)),
        rentalHours: effectiveCategory === 'Rental' ? rentalHours : null,
        fare: Number(activeVehicle.price || 1200),
        paymentMode: 'Hospital Desk',
        otp,
        status: 'Pending',
        stage: 'searching',
        driverId: 'PENDING',
        dateLabel: 'Today, Just now',
      }
      const syncRes = await syncCustomerBooking(
        {
          id: `HOSP-${currentHospital.id}`,
          name: currentHospital.name,
          mobile: cleanPhone,
        },
        bookingObj
      )
      if (syncRes && syncRes.ok === false) {
        showToast(syncRes.error || 'ORDER NOT SERVICE AVAILABLE', 'error')
        return
      }
      onOrderDispatched(bookingObj)
      setPatientName('')
      setPatientPhone('')
      setDropAddress('')
      setDropCoords(null)
      showToast(`Ambulance Order ${orderId} Drivers & Admin par bhej diya gaya! OTP: ${otp}`, 'success')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-blue-50 text-[#1E73BE] flex items-center justify-center shrink-0">
            <Siren className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
              Book / Dispatch Ambulance (Customer App UI)
            </h3>
            <p className="text-[11px] text-slate-500 truncate">
              Live Google Map + Nearby Ambulances + Sabhi Category &amp; Gadiyan
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setPickupAddress(defaultHospitalPickup)
            setPickupCoords(null)
          }}
          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 shrink-0 cursor-pointer"
        >
          Reset Hospital Pickup
        </button>
      </div>

      {/* Hospital Location & KM Limit Management (Point 7G) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display font-bold text-sm text-slate-900">
              Location &amp; Kilometer Management
            </h4>
            <p className="text-[11px] text-slate-500">
              Add Google Location &amp; set Micro / Mini / Big Ambulance KM Limits
            </p>
          </div>
          <button
            type="button"
            disabled={hospKmSaving}
            onClick={handleSaveHospitalLocationAndLimits}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
          >
            {hospKmSaving ? 'Saving...' : 'Save Location & KM Limits'}
          </button>
        </div>

        <div className="text-xs space-y-1">
          <label className="font-bold text-slate-700 block">Add Location (Google Location)</label>
          <div className="rounded-xl border border-slate-300 px-2.5 py-1.5 bg-white">
            <IndiaLocationInput
              value={hospGoogleLoc}
              onChange={(val) => {
                setHospGoogleLoc(val)
                setHospGoogleCoords(null)
              }}
              onSelectMeta={(item) => {
                if (item?.lat && item?.lng) {
                  setHospGoogleCoords({ lat: item.lat, lng: item.lng })
                }
              }}
              placeholder="Search city, hospital or Google location"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Micro Limit (KM)</label>
            <input
              type="number"
              min="1"
              value={hospMicroKm}
              onChange={(e) => setHospMicroKm(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Mini Limit (KM)</label>
            <input
              type="number"
              min="1"
              value={hospMiniKm}
              onChange={(e) => setHospMiniKm(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Big Limit (KM)</label>
            <input
              type="number"
              min="1"
              value={hospBigKm}
              onChange={(e) => setHospBigKm(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
            />
          </div>
        </div>
      </div>

      {/* Floating White Pickup (Red Dot) & Drop ("Where to...") Card - Same as Customer App */}
      <div className="w-full min-w-0 space-y-0">
        <div className="relative z-30 w-full min-w-0 bg-white rounded-2xl shadow-lg border border-slate-200 px-3 py-1 divide-y divide-slate-100">
          <div className="flex items-center gap-2.5 py-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0 ring-2 ring-red-100" />
            <div className="flex-1 min-w-0">
              <IndiaLocationInput
                value={pickupAddress}
                onChange={(val) => {
                  setPickupAddress(val)
                  setPickupCoords(null)
                }}
                onSelectMeta={(item) => {
                  if (item?.lat && item?.lng) {
                    setPickupCoords({ lat: item.lat, lng: item.lng })
                  }
                }}
                placeholder="Pickup area, hospital or city"
              />
            </div>
            {pickupAddress && (
              <button
                type="button"
                onClick={() => {
                  setPickupAddress('')
                  setPickupCoords(null)
                }}
                className="w-6 h-6 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
                title="Clear pickup"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleDetectGps}
              className="w-7 h-7 rounded-full bg-emerald-50 hover:bg-emerald-100 text-green-700 border border-emerald-200 flex items-center justify-center cursor-pointer shrink-0"
              title="Use Current GPS"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2.5 py-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-green-600 shrink-0 ring-2 ring-emerald-100" />
            <div className="flex-1 min-w-0">
              <IndiaLocationInput
                value={dropAddress}
                onChange={(val) => {
                  setDropAddress(val)
                  setDropCoords(null)
                }}
                onSelectMeta={(item) => {
                  if (item?.lat && item?.lng) {
                    setDropCoords({ lat: item.lat, lng: item.lng })
                  }
                }}
                placeholder="Where to... (Search Any Hospital / Area / City)"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const nextPick = dropAddress
                const nextDrop = pickupAddress
                setPickupAddress(nextPick)
                setDropAddress(nextDrop)
                setPickupCoords(dropCoords)
                setDropCoords(pickupCoords)
              }}
              className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer shrink-0"
              title="Swap Pickup and Drop"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Google Map with 7 Patrolling Nearby Ambulances + Route */}
        <div className="-mt-2 relative z-10">
          <GoogleLiveAmbulanceMap
            homeMode
            pickup={pickupAddress}
            drop={dropAddress}
            fromCoordsOverride={pickupCoords}
            toCoordsOverride={dropCoords}
            animateLoop
            heightClass="h-56 sm:h-64"
          />
        </div>

        {/* Bottom Sheet: All Vehicle Categories + Vehicles List + Patient Info + Book Now */}
        <div className="-mt-3 relative z-20 bg-white rounded-t-3xl rounded-b-2xl border border-slate-200 shadow-lg p-3.5 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {HOSPITAL_VEHICLE_CATEGORIES.map((catObj) => {
              const Icon = catObj.icon
              const active = category === catObj.id
              return (
                <button
                  key={catObj.id}
                  type="button"
                  onClick={() => {
                    setCategory(catObj.id)
                    const list =
                      catObj.id === 'Rental'
                        ? AMBULANCE_CATALOG.Rental || []
                        : AMBULANCE_SIZE_VEHICLES.filter((v) => v.subCategory === catObj.id)
                    if (list[0]) setSelectedVehicleId(list[0].id)
                  }}
                  className={`rounded-xl py-2.5 px-2 flex flex-col items-center justify-center gap-1 border text-center transition cursor-pointer min-w-0 ${
                    active
                      ? 'bg-[#1E73BE] border-[#1E73BE] text-white shadow-sm'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-blue-400'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[#1E73BE]'}`} />
                  <span className="text-[10px] font-bold leading-tight truncate w-full">
                    {catObj.label}
                  </span>
                </button>
              )
            })}
          </div>

          {category === 'Rental' && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs">
              <span className="font-bold text-emerald-900">Rental Hours:</span>
              <div className="flex gap-1.5">
                {[2, 4, 8, 12, 24].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setRentalHours(h)}
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                      rentalHours === h
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200'
                    }`}
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
            {vehicles.map((veh) => {
              const isSelected = activeVehicle?.id === veh.id
              const specs = getVehicleMedicalSpecs(veh)
              return (
                <button
                  key={veh.id}
                  type="button"
                  onClick={() => setSelectedVehicleId(veh.id)}
                  className={`w-full px-3 py-2.5 rounded-xl flex flex-col gap-1.5 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-2 border-[#1E73BE] bg-blue-50/35 shadow-2xs'
                      : 'border border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <AmbulanceIllustration className="w-11 h-7 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                          {veh.name}{' '}
                          <span className="text-emerald-700 font-bold">
                            ({veh.etaMin} min away)
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-slate-500 truncate">
                          Est. ₹{Number(veh.price).toLocaleString('en-IN')} • {specs.model} •{' '}
                          {specs.patientCapacity}
                        </div>
                      </div>
                    </div>
                    {isSelected ? (
                      <span className="w-5 h-5 rounded-full bg-[#1E73BE] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full border-2 border-slate-300 shrink-0" />
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1 text-[9px] font-bold">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      {specs.acType}
                    </span>
                    {specs.hasOxygen && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">Oxygen</span>
                    )}
                    {specs.hasICU && (
                      <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700">ICU</span>
                    )}
                    {specs.hasVentilator && (
                      <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">
                        Ventilator
                      </span>
                    )}
                    {specs.hasCardiacMonitor && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800">
                        Cardiac
                      </span>
                    )}
                    {specs.hasNICU && (
                      <span className="px-1.5 py-0.5 rounded bg-pink-50 text-pink-700">NICU</span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      Available
                    </span>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
            <input
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Patient Name (Optional)"
              className="px-3 py-2.5 rounded-xl border border-slate-300 outline-none focus:border-[#1E73BE]"
            />
            <input
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="Patient / Attendant Phone"
              className="px-3 py-2.5 rounded-xl border border-slate-300 outline-none focus:border-[#1E73BE]"
            />
          </div>

          {!areaCheck.allowed && (
            <div className="rounded-xl bg-red-50 border-2 border-red-400 p-3 flex items-start gap-2.5 text-xs text-red-900">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold text-red-700 text-sm">
                  ORDER NOT SERVICE AVAILABLE
                </div>
                <div className="font-semibold mt-0.5">
                  Both Pickup &amp; Drop must lie within{' '}
                  <strong>{areaCheck.radiusKm || 20} km</strong> of{' '}
                  {areaCheck.nearestCity ||
                    (activeLocNames.length > 0 ? activeLocNames.join(', ') : 'active Admin city')}
                  .
                  {areaCheck.pickupDistKm != null && areaCheck.dropDistKm != null
                    ? ` (Pickup: ${areaCheck.pickupDistKm} km, Drop: ${areaCheck.dropDistKm} km)`
                    : ''}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={handleDispatchOrder}
            className={`w-full py-3.5 rounded-xl font-display font-extrabold text-base shadow-md transition cursor-pointer ${
              areaCheck.allowed
                ? 'bg-[#1E73BE] hover:bg-[#175B96] text-white'
                : 'bg-rose-600 hover:bg-rose-700 text-white'
            }`}
          >
            {submitting
              ? 'Dispatching Ambulance...'
              : areaCheck.allowed
              ? `Book Now (${activeVehicle?.shortName || category}) • ₹${Number(activeVehicle?.price || 0).toLocaleString('en-IN')}`
              : 'ORDER NOT SERVICE AVAILABLE'}
          </button>
        </div>
      </div>

      {sentOrders.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
          <div className="text-xs font-extrabold text-slate-700">
            Dispatched by {currentHospital.name} ({sentOrders.length}):
          </div>
          {sentOrders.map((o) => (
            <div
              key={o.id}
              className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900">
                  {o.id} • {o.patientName} ({o.category} — {o.vehicleName})
                </div>
                <div className="text-slate-600 truncate">
                  {o.pickup} → {o.drop}
                </div>
              </div>
              <div className="font-extrabold text-emerald-700 shrink-0">
                ₹{Number(o.fare || 0).toLocaleString('en-IN')} • OTP: {o.otp}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
