import React, { useEffect, useState } from 'react'
import {
  Ambulance,
  BedDouble,
  Home,
  ListChecks,
  Menu,
  Phone,
  PhoneCall,
  PhoneOff,
  ShieldAlert,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { DriverAvatar, SaiSevaLogo } from '../components/BrandAssets'
import { reverseGeocodeIndia } from '../components/IndiaLocationInput'
import { saveGoogleMapsApiKey } from '../utils/googleMapsLoader'
import {
  CustomerAccountScreen,
  CustomerBookingsScreen,
  CustomerWalletScreen,
} from './CustomerAccountScreens'
import {
  BookAmbulanceScreen,
  LiveTrackingScreen,
} from './CustomerBookingAndTracking'
import {
  AMBULANCE_CATALOG,
  HELPLINE_NUMBER,
  INITIAL_CUSTOMER_STATE,
  SOS_NUMBER,
} from './customerData'
import {
  fetchLiveBookingById,
  getCustomerId,
  maskToVirtualPhone,
  supabase,
  syncCustomerBooking,
  syncCustomerProfile,
  syncWalletTransaction,
  updateBookingDispatchState,
} from '../lib/supabaseClient'
import {
  computeAutoForwardedRequests,
  DEFAULT_HOSPITALS,
  dispatchHospitalBedRequest,
  fetchHospitalAccounts,
  fetchHospitalRequests,
  saveHospitalRequests,
} from '../hospital/hospitalStore'
import {
  checkAreaAllowed,
  DEFAULT_ADMIN_CONFIG,
  mergeAdminConfig,
} from '../admin/adminConfig'
import {
  BedBookingScreen,
  CustomerAuthScreen,
  CustomerHomeScreen,
  CustomerSplashScreen,
} from './CustomerHomeAndAuth'

export const CUSTOMER_STORAGE_KEY = 'ambulance_customer_sai_seva_v2'

export default function CustomerApp() {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(CUSTOMER_STORAGE_KEY)
      if (saved) return { ...INITIAL_CUSTOMER_STATE, ...JSON.parse(saved) }
    } catch {
      // ignore storage errors
    }
    return INITIAL_CUSTOMER_STATE
  })

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const [activeCall, setActiveCall] = useState(null)
  const [hospitals, setHospitals] = useState(DEFAULT_HOSPITALS)
  const [hospitalRequests, setHospitalRequests] = useState([])
  const [adminConfig, setAdminConfig] = useState(DEFAULT_ADMIN_CONFIG)
  const [showBookRouteMap, setShowBookRouteMap] = useState(false)

  useEffect(() => {
    const refreshHospitalData = async () => {
      const [accts, reqs, cfgRes] = await Promise.all([
        fetchHospitalAccounts(),
        fetchHospitalRequests(),
        supabase.from('admin_settings').select('value').eq('key', 'admin_panel_config').maybeSingle(),
      ])
      if (cfgRes?.data?.value) {
        try {
          const parsed =
            typeof cfgRes.data.value === 'string'
              ? JSON.parse(cfgRes.data.value)
              : cfgRes.data.value
          const mergedCfg = mergeAdminConfig(parsed)
          setAdminConfig(mergedCfg)
          if (mergedCfg?.systemSettings?.mapFirebase?.googleMapsApiKey !== undefined) {
            saveGoogleMapsApiKey(mergedCfg.systemSettings.mapFirebase.googleMapsApiKey)
          }
        } catch {
          // ignore
        }
      }
      setHospitals(accts)
      const { next, changed, updatedBookingsToSync } = computeAutoForwardedRequests(reqs, accts)
      if (changed) {
        await saveHospitalRequests(next)
        for (const b of updatedBookingsToSync) {
          await supabase
            .from('customer_bookings')
            .update({
              status: b.status,
              driver_id: b.driver_id,
              driver_name: b.driver_name,
              driver_phone: b.driver_phone,
              updated_at: new Date().toISOString(),
            })
            .eq('id', b.id)
        }
        setHospitalRequests(next)
      } else {
        setHospitalRequests(reqs)
      }
    }
    refreshHospitalData()
    const timer = window.setInterval(refreshHospitalData, 3000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage errors
    }
    if (state.screen === 'app') {
      syncCustomerProfile(state)
    }
  }, [state])

  // Sync live driver acceptance / stage transitions back to Customer Tracking screen
  useEffect(() => {
    const activeId = state.activeBooking?.id
    if (!activeId) return

    const syncActive = async () => {
      const row = await fetchLiveBookingById(activeId)
      if (!row) return
      const mappedStage =
        row.stage === 'completed' || row.status === 'Completed'
          ? 'completed'
          : row.stage === 'in_trip' || row.status === 'On Trip'
          ? 'in_trip'
          : row.stage === 'arrived'
          ? 'arrived'
          : row.stage === 'on_way' || row.status === 'Driver Assigned'
          ? 'on_way'
          : null

      setState((prev) => {
        if (!prev.activeBooking || prev.activeBooking.id !== activeId) return prev
        if (mappedStage === 'completed') {
          const finished = {
            ...prev.activeBooking,
            driverName: row.driver_name || prev.activeBooking.driverName,
            driverPhone: maskToVirtualPhone(row.driver_phone || HELPLINE_NUMBER),
            vehicleNumber: row.vehicle_number || prev.activeBooking.vehicleNumber,
            fare: Number(row.fare || prev.activeBooking.fare),
            paymentMode: 'Paid via UPI',
            status: 'Completed',
            ratingGiven: null,
          }
          return {
            ...prev,
            activeBooking: null,
            lastCompletedBooking: finished,
            bookings: [finished, ...prev.bookings.filter((b) => b.id !== finished.id)],
          }
        }
        const nextDriverName =
          row.driver_name && row.driver_id !== 'PENDING'
            ? row.driver_name
            : prev.activeBooking.driverName
        const nextVehicleNo =
          row.vehicle_number && row.driver_id !== 'PENDING'
            ? row.vehicle_number
            : prev.activeBooking.vehicleNumber
        const nextStage = mappedStage || prev.activeBooking.stage
        const nextPhone = maskToVirtualPhone(row.driver_phone || HELPLINE_NUMBER)

        if (
          nextStage === prev.activeBooking.stage &&
          nextDriverName === prev.activeBooking.driverName &&
          nextVehicleNo === prev.activeBooking.vehicleNumber &&
          nextPhone === prev.activeBooking.driverPhone
        ) {
          return prev
        }
        return {
          ...prev,
          activeBooking: {
            ...prev.activeBooking,
            stage: nextStage,
            driverName: nextDriverName,
            vehicleNumber: nextVehicleNo,
            driverPhone: nextPhone,
          },
        }
      })
    }

    syncActive()
    const timer = window.setInterval(syncActive, 2500)
    const channel = supabase
      .channel(`cust-track-${activeId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'customer_bookings', filter: `id=eq.${activeId}` },
        () => syncActive()
      )
      .subscribe()

    let bc = null
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('sai_seva_orders_channel')
        bc.onmessage = () => syncActive()
      }
    } catch {
      // ignore
    }

    return () => {
      window.clearInterval(timer)
      supabase.removeChannel(channel)
      if (bc) bc.close()
    }
  }, [state.activeBooking?.id])

  // Upgrade any cached "GPS (lat, lng)" string cleanly to readable Location Name + Pincode
  useEffect(() => {
    const raw = String(state.pickupAddress || '')
    const m = raw.match(/^GPS\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/i)
    if (!m) return
    const lat = parseFloat(m[1])
    const lng = parseFloat(m[2])
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    reverseGeocodeIndia(lat, lng).then((resolved) => {
      setState((p) => ({
        ...p,
        pickupCoords: { lat, lng },
        locationLabel: resolved,
        pickupAddress: resolved,
      }))
    })
  }, [state.pickupAddress])

  // Request browser GPS location permission automatically when app opens
  useEffect(() => {
    if (state.screen !== 'app') return
    if (typeof navigator === 'undefined' || !navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        const readableName = await reverseGeocodeIndia(lat, lng)
        setState((p) => ({
          ...p,
          pickupCoords: { lat, lng },
          locationLabel: readableName,
          pickupAddress: readableName,
        }))
      },
      () => {},
      { enableHighAccuracy: true, timeout: 7000 }
    )
  }, [state.screen])

  const showToast = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2800 ? null : prev))
    }, 3000)
  }

  const navigate = (tab) => {
    setState((p) => ({ ...p, activeTab: tab }))
    setDrawerOpen(false)
    window.history.pushState({ screen: 'app', tab }, '')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Keep browser/mobile Back button inside the app instead of leaving the website
  useEffect(() => {
    if (!window.history.state?.saiseva) {
      window.history.replaceState({ saiseva: true, screen: state.screen, tab: state.activeTab }, '')
      window.history.pushState({ saiseva: true, screen: state.screen, tab: state.activeTab }, '')
    }
    const onPopState = (e) => {
      if (drawerOpen) {
        setDrawerOpen(false)
        window.history.pushState({ saiseva: true, screen: state.screen, tab: state.activeTab }, '')
        return
      }
      if (activeCall) {
        setActiveCall(null)
        window.history.pushState({ saiseva: true, screen: state.screen, tab: state.activeTab }, '')
        return
      }
      const targetTab = e.state?.tab
      const targetScreen = e.state?.screen
      setState((prev) => {
        if (prev.screen === 'auth') {
          return { ...prev, screen: 'splash' }
        }
        if (prev.screen === 'app' && prev.activeTab !== 'home') {
          return { ...prev, activeTab: targetTab && targetTab !== prev.activeTab ? targetTab : 'home' }
        }
        if (targetScreen && targetScreen !== prev.screen) {
          return { ...prev, screen: targetScreen }
        }
        return prev
      })
      window.history.pushState({ saiseva: true, screen: 'app', tab: 'home' }, '')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [drawerOpen, activeCall, state.screen, state.activeTab])

  const detectGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('GPS unavailable — type your city, area or pincode', 'info')
      return
    }
    showToast('Detecting your area & pincode...', 'info')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        const readableName = await reverseGeocodeIndia(lat, lng)
        setState((p) => ({
          ...p,
          pickupCoords: { lat, lng },
          locationLabel: readableName,
          pickupAddress: readableName,
        }))
        showToast(`Location detected: ${readableName}`, 'success')
      },
      () => {
        showToast('Location permission denied — type city or pincode manually', 'info')
      },
      { enableHighAccuracy: true, timeout: 7000 }
    )
  }

  if (state.screen === 'splash') {
    return (
      <>
        <CustomerSplashScreen
          onGetStarted={() => setState((p) => ({ ...p, screen: 'auth' }))}
          onQuickSkip={() => setState((p) => ({ ...p, screen: 'app', activeTab: 'home' }))}
        />
        <CustomerToast toast={toast} />
      </>
    )
  }

  if (state.screen === 'auth') {
    return (
      <>
        <CustomerAuthScreen
          initialUser={state.user}
          onBack={() => setState((p) => ({ ...p, screen: 'splash' }))}
          onLoginSuccess={(userPatch) =>
            setState((p) => ({
              ...p,
              screen: 'app',
              activeTab: 'home',
              user: { ...p.user, ...userPatch },
            }))
          }
          showToast={showToast}
        />
        <CustomerToast toast={toast} />
      </>
    )
  }

  const handleConfirmBooking = (vehicle, totalFare) => {
    const areaCheck = checkAreaAllowed(state.pickupAddress, state.dropAddress, adminConfig)
    if (!areaCheck.allowed) {
      showToast(
        'Service Not Available in this location! Bookings allowed only in Admin Service Areas.',
        'error'
      )
      return
    }
    const otp = String(Math.floor(1000 + Math.random() * 9000))
    const cat = state.selectedCategory || 'BLS'
    const bookingId = `AMB-${Math.floor(1000 + Math.random() * 9000)}`
    const booking = {
      id: bookingId,
      kind: 'Ambulance',
      category: cat,
      dateLabel: 'Today, Just now',
      vehicleName: vehicle.name,
      pickup: state.pickupAddress,
      drop: state.dropAddress,
      pickupCoords: state.pickupCoords || null,
      dropCoords: state.dropCoords || null,
      distanceKm: vehicle.distanceKm,
      etaMin: vehicle.etaMin,
      durationMin: cat === 'Rental' ? state.rentalHours * 60 : vehicle.etaMin + 6,
      rentalHours: cat === 'Rental' ? state.rentalHours : null,
      rentalStartTime: cat === 'Rental' ? state.rentalStartTime : null,
      shiftingBoys: Number(state.addons.shiftingBoys || 0),
      patientAge: cat === 'ICU' ? state.addons.patientAge : null,
      freezerBox: cat === 'Dead Body' ? state.addons.freezerBox : false,
      deadBodySupport: cat === 'Outstation' ? state.addons.deadBodySupport : false,
      customerName: state.user.name,
      customerPhone: state.user.mobile,
      fare: totalFare,
      otp,
      stage: 'searching',
      driverName: 'Matching Nearest Ambulance...',
      driverRating: 4.8,
      driverPhone: maskToVirtualPhone(HELPLINE_NUMBER),
      vehicleNumber: 'Assigning...',
    }
    setState((p) => ({
      ...p,
      activeBooking: booking,
      lastCompletedBooking: null,
      activeTab: 'tracking',
    }))
    syncCustomerBooking(state.user, booking).then(() => {
      // Notify matching/nearest Hospital Desk at /customer/admin/hosptial/ too
      const dropLower = String(state.dropAddress || '').toLowerCase()
      const matchedHospital =
        hospitals.find(
          (h) =>
            h.name &&
            (dropLower.includes(h.name.toLowerCase().split(' ')[0]) ||
              dropLower.includes((h.area || '').toLowerCase().split(',')[0]))
        ) || hospitals[0]
      if (matchedHospital) {
        dispatchHospitalBedRequest({
          booking: {
            ...booking,
            kind: 'Ambulance Order',
            bedType: `${cat} Emergency Arrival (${vehicle.shortName || vehicle.name})`,
            patientName: state.user.name,
            disease: `${cat} • Drop: ${state.dropAddress}`,
            paymentScheme: 'Cash / UPI',
          },
          selectedHospital: matchedHospital,
          customerUser: { ...state.user, location: state.pickupAddress },
          allHospitals: hospitals,
        }).then((newReq) => {
          if (newReq?.id) {
            setHospitalRequests((prev) => [newReq, ...prev.filter((r) => r.id !== newReq.id)])
          }
        })
      }
    })
    showToast(`Order sent to Driver & Hospital Desk! OTP: ${otp}`, 'success')
  }

  const handleConfirmBed = ({
    hospital,
    bedType,
    patientName,
    disease,
    docMode,
    docFileName,
    docFileDataUrl,
    docFileType,
    paymentScheme,
    goToAmbulance,
  }) => {
    const admissionOtp = String(Math.floor(1000 + Math.random() * 9000))
    const bedRecord = {
      id: `BED-${Math.floor(1000 + Math.random() * 9000)}`,
      kind: hospital.kind || 'Hospital Bed',
      dateLabel: 'Today, Just now',
      vehicleName: `${bedType} • ${patientName}`,
      pickup: hospital.name,
      drop: `Disease: ${disease} • ${paymentScheme}`,
      patientName,
      disease,
      docMode,
      docFileName: docFileName || 'None',
      docFileDataUrl: docFileDataUrl || '',
      docFileType: docFileType || '',
      paymentScheme,
      otp: admissionOtp,
      customerName: state.user.name,
      customerPhone: state.user.mobile,
      distanceKm: hospital.distanceKm,
      durationMin: 10,
      fare: 0,
      paymentMode: paymentScheme,
      status: 'Reserved',
      driverName: 'Facility Desk',
      driverRating: hospital.rating,
      vehicleNumber: 'BED-RES',
      ratingGiven: null,
    }
    setState((p) => ({
      ...p,
      bookings: [bedRecord, ...p.bookings],
      dropAddress: `${hospital.name}, ${hospital.area}`,
      activeTab: goToAmbulance ? 'book' : 'bookings',
    }))
    window.history.pushState({ saiseva: true, screen: 'app', tab: goToAmbulance ? 'book' : 'bookings' }, '')
    syncCustomerBooking(state.user, bedRecord).then(() => {
      dispatchHospitalBedRequest({
        booking: bedRecord,
        selectedHospital: hospital,
        customerUser: { ...state.user, location: state.locationLabel },
        allHospitals: hospitals,
      }).then((newReq) => {
        if (newReq?.id) {
          setHospitalRequests((prev) => [newReq, ...prev])
          showToast(
            goToAmbulance
              ? `Bed request sent to ${hospital.name}! Hospital OTP: ${admissionOtp} • Select ambulance now.`
              : `Bed request sent to ${hospital.name}! Hospital Admission OTP: ${admissionOtp}`,
            'success'
          )
        } else if (newReq?.error) {
          showToast(newReq.error, 'error')
        }
      })
    })
  }

  const sidebarItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'book', label: 'Book Ambulance', icon: Ambulance },
    { id: 'beds', label: 'Bed & Rehab Booking', icon: BedDouble },
    { id: 'bookings', label: 'My Bookings', icon: ListChecks },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'account', label: 'Account', icon: User },
  ]

  const bottomTabs = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'bookings', label: 'Bookings', icon: ListChecks },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'account', label: 'Account', icon: User },
  ]

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-clip bg-[#F3F5F7] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <SaiSevaLogo size="sm" />
        </div>

        <div
          onClick={() => navigate('account')}
          className="m-4 p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3 cursor-pointer hover:border-green-500"
        >
          <DriverAvatar name={state.user.name} size="sm" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">{state.user.name}</div>
            <div className="text-[11px] text-slate-500 truncate">{state.user.mobile}</div>
          </div>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon
            const active = state.activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition cursor-pointer ${
                  active ? 'bg-[#16A34A] text-white shadow-xs' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          <button
            type="button"
            onClick={() =>
              setActiveCall({ number: HELPLINE_NUMBER, name: 'Sai Seva Helpline' })
            }
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Phone className="w-4 h-4 text-lime-300" />
            CALL {HELPLINE_NUMBER}
          </button>
          <button
            type="button"
            onClick={() => setActiveCall({ number: SOS_NUMBER, name: 'Emergency SOS 112' })}
            className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            SOS EMERGENCY ({SOS_NUMBER})
          </button>
          <div className="flex items-center justify-between pt-1 text-[11px] font-bold">
            <a href="../" className="text-slate-500 hover:text-slate-900">
              Driver Portal
            </a>
            <a href="./admin/hospital/" className="text-blue-700 hover:text-blue-800">
              Hospital Panel
            </a>
            <a href="./admin/" className="text-green-700 hover:text-green-800">
              Admin →
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 w-full max-w-full overflow-x-clip lg:pl-72 flex flex-col min-h-[100dvh]">
        <header className="sticky top-0 z-20 w-full bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <SaiSevaLogo size="sm" />
            </div>
            <h1 className="hidden lg:block font-display font-bold text-lg text-slate-900">
              Sai Seva Ambulance Service
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Dedicated Call Icon Button (8658941501) */}
            <button
              type="button"
              onClick={() =>
                setActiveCall({ number: HELPLINE_NUMBER, name: 'Sai Seva Helpline' })
              }
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              title={`Call ${HELPLINE_NUMBER}`}
            >
              <Phone className="w-3.5 h-3.5 text-lime-300" />
              <span className="hidden sm:inline">{HELPLINE_NUMBER}</span>
            </button>

            {/* SOS 112 Button */}
            <button
              type="button"
              onClick={() => setActiveCall({ number: SOS_NUMBER, name: 'Emergency SOS 112' })}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              SOS {SOS_NUMBER}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-2xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 lg:pb-10">
          {state.activeTab === 'home' && (
            <CustomerHomeScreen
              state={state}
              adminConfig={adminConfig}
              onBookSelection={(cat, vehicleId) => {
                const areaCheck = checkAreaAllowed(state.pickupAddress, state.dropAddress, adminConfig)
                if (!areaCheck.allowed) {
                  showToast(
                    'Service Not Available in this location! Choose a Pickup or Drop inside active Service Area.',
                    'error'
                  )
                  return
                }
                const list = AMBULANCE_CATALOG[cat] || AMBULANCE_CATALOG.BLS
                setShowBookRouteMap(true)
                setState((p) => ({
                  ...p,
                  selectedCategory: cat,
                  selectedVehicleId: vehicleId || list[0].id,
                  activeTab: 'book',
                }))
                window.history.pushState({ saiseva: true, screen: 'app', tab: 'book' }, '')
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onOpenBedBooking={() => navigate('beds')}
              onDetectGps={detectGps}
              onUpdateLocations={(patch) => {
                setState((p) => ({ ...p, ...patch }))
              }}
            />
          )}

          {state.activeTab === 'book' && (
            <BookAmbulanceScreen
              state={state}
              adminConfig={adminConfig}
              showRouteMap={showBookRouteMap}
              onBack={() => navigate('home')}
              onUpdateField={(field, val) => setState((p) => ({ ...p, [field]: val }))}
              onSelectCategory={(cat) => {
                const list = AMBULANCE_CATALOG[cat] || AMBULANCE_CATALOG.BLS
                setState((p) => ({
                  ...p,
                  selectedCategory: cat,
                  selectedVehicleId: list[0].id,
                }))
              }}
              onSelectVehicle={(id) => setState((p) => ({ ...p, selectedVehicleId: id }))}
              onToggleAddon={(id) =>
                setState((p) => ({
                  ...p,
                  addons: { ...p.addons, [id]: !p.addons[id] },
                }))
              }
              onChangeAddonField={(field, val) =>
                setState((p) => ({
                  ...p,
                  addons: { ...p.addons, [field]: val },
                }))
              }
              onConfirmBooking={handleConfirmBooking}
            />
          )}

          {state.activeTab === 'beds' && (
            <BedBookingScreen
              onBack={() => navigate('home')}
              onConfirmBed={handleConfirmBed}
              showToast={showToast}
              dynamicHospitals={hospitals}
            />
          )}

          {state.activeTab === 'tracking' && (
            <LiveTrackingScreen
              booking={state.activeBooking}
              completedBooking={state.lastCompletedBooking}
              onAdvanceStage={(nextStage) =>
                setState((p) => ({
                  ...p,
                  activeBooking: p.activeBooking
                    ? {
                        ...p.activeBooking,
                        stage: nextStage,
                        driverName:
                          p.activeBooking.driverName === 'Matching Nearest Ambulance...'
                            ? 'Rohit Kumar'
                            : p.activeBooking.driverName,
                        vehicleNumber:
                          p.activeBooking.vehicleNumber === 'Assigning...'
                            ? 'MP09AB1234'
                            : p.activeBooking.vehicleNumber,
                      }
                    : null,
                }))
              }
              onCompleteRide={(booking) => {
                const finished = {
                  ...booking,
                  dateLabel: 'Today, Just now',
                  paymentMode: 'Paid via UPI',
                  status: 'Completed',
                  ratingGiven: null,
                }
                setState((p) => ({
                  ...p,
                  activeBooking: null,
                  lastCompletedBooking: finished,
                  bookings: [finished, ...p.bookings],
                }))
                syncCustomerBooking(state.user, finished)
                showToast(`Ride completed! ₹${booking.fare} paid via UPI.`, 'success')
              }}
              onSubmitRating={(bookingId, stars) => {
                setState((p) => {
                  const rated = p.bookings.find((b) => b.id === bookingId)
                  if (rated) syncCustomerBooking(p.user, { ...rated, ratingGiven: stars })
                  return {
                    ...p,
                    bookings: p.bookings.map((b) =>
                      b.id === bookingId ? { ...b, ratingGiven: stars } : b
                    ),
                  }
                })
                showToast(`Thank you for rating ${stars} ★!`, 'success')
              }}
              onCancelBooking={(booking) => {
                const cancelled = {
                  ...booking,
                  dateLabel: 'Today, Just now',
                  paymentMode: 'Cancelled by user',
                  status: 'Cancelled',
                  stage: 'cancelled',
                  ratingGiven: null,
                }
                setState((p) => ({
                  ...p,
                  activeBooking: null,
                  lastCompletedBooking: null,
                  bookings: [cancelled, ...p.bookings],
                  activeTab: 'bookings',
                }))
                updateBookingDispatchState(booking.id, { status: 'Cancelled', stage: 'cancelled' })
                syncCustomerBooking(state.user, cancelled)
                // Also cancel any matching Waiting hospital request so auto-forward stops
                const nextReqs = hospitalRequests.map((r) =>
                  r.id === booking.id || r.bookingId === booking.id
                    ? { ...r, status: 'Cancelled', updatedAt: Date.now() }
                    : r
                )
                setHospitalRequests(nextReqs)
                saveHospitalRequests(nextReqs)
                showToast('Booking cancelled', 'info')
              }}
              onCallDriver={(number, name) => setActiveCall({ number, name })}
              onOpenSos={() => setActiveCall({ number: SOS_NUMBER, name: 'Emergency SOS 112' })}
              onDoneToHome={() =>
                setState((p) => ({ ...p, lastCompletedBooking: null, activeTab: 'home' }))
              }
            />
          )}

          {state.activeTab === 'bookings' && (
            <CustomerBookingsScreen
              state={state}
              hospitalRequests={hospitalRequests}
              onCallVirtual={(callInfo) => setActiveCall(callInfo)}
              onOpenBook={() => navigate('book')}
              onShowPassToast={() =>
                showToast('Sai Seva Care Pass activated — 15% Priority Discount!', 'success')
              }
            />
          )}

          {state.activeTab === 'wallet' && (
            <CustomerWalletScreen
              state={state}
              onAddMoney={(amt) => {
                const txn = {
                  id: `CTX-${Math.floor(100 + Math.random() * 900)}`,
                  date: 'Today',
                  title: 'Added Money via UPI',
                  type: 'credit',
                  amount: amt,
                }
                setState((p) => ({
                  ...p,
                  walletBalance: p.walletBalance + amt,
                  transactions: [txn, ...p.transactions],
                }))
                syncWalletTransaction('customer', getCustomerId(state.user), txn)
                showToast(`₹${amt} added to wallet!`, 'success')
              }}
            />
          )}

          {state.activeTab === 'account' && (
            <CustomerAccountScreen
              state={state}
              onUpdateEmergencyContact={(num) => {
                setState((p) => ({ ...p, user: { ...p.user, emergencyContact: num } }))
                showToast('Emergency contact saved!', 'success')
              }}
              onUpdateProfile={(profileForm) => {
                setState((p) => ({
                  ...p,
                  user: { ...p.user, ...profileForm },
                }))
                showToast('Profile updated!', 'success')
              }}
              onSelectSavedPlace={(addr) => {
                setState((p) => ({ ...p, dropAddress: addr, activeTab: 'home' }))
                showToast(`Drop set to ${addr}`, 'success')
              }}
              onNavigate={navigate}
              onCallSupport={() =>
                setActiveCall({ number: HELPLINE_NUMBER, name: 'Sai Seva Helpline' })
              }
              onLogout={() => {
                setState((p) => ({ ...p, screen: 'splash' }))
                showToast('Logged out', 'info')
              }}
            />
          )}
        </main>

        {/* Bottom 4-Tab Nav */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-slate-200 px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] grid grid-cols-4 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
          {bottomTabs.map((tab) => {
            const Icon = tab.icon
            const active = state.activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`py-1 flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer ${
                  active ? 'text-[#16A34A]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold">{tab.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <SaiSevaLogo size="sm" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>
            <div className="flex-1 p-3 space-y-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon
                const active = state.activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm font-semibold cursor-pointer ${
                      active ? 'bg-[#16A34A] text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                )
              })}
            </div>
            <div className="p-4 border-t border-slate-100 flex justify-between text-xs font-bold">
              <a href="../" className="text-slate-600">
                Driver Portal
              </a>
              <a href="./admin/" className="text-green-700">
                Admin Panel →
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Call Overlay */}
      {activeCall && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 text-white rounded-3xl max-w-xs w-full p-6 text-center space-y-5 border border-slate-700 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-green-600 mx-auto flex items-center justify-center animate-pulse-ring">
              <PhoneCall className="w-8 h-8" />
            </div>
            <div>
              <div className="text-xs font-semibold text-lime-300 uppercase tracking-wider">
                {String(activeCall.number || '').includes('XX')
                  ? 'Virtual Masked Bridge Call'
                  : 'Connecting Call'}
              </div>
              <div className="font-display text-xl font-bold mt-1">{activeCall.name}</div>
              <div className="text-base font-extrabold text-white mt-0.5 font-mono">
                {activeCall.number}
              </div>
              {String(activeCall.number || '').includes('XX') && (
                <div className="text-[10px] text-slate-300 mt-1">
                  Personal phone numbers hidden • Connecting via Helpline Bridge
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <a
                href={`tel:${
                  String(activeCall.number || '').includes('XX') ? HELPLINE_NUMBER : activeCall.number
                }`}
                className="flex-1 py-3 rounded-2xl bg-green-600 hover:bg-green-700 text-white font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4" />
                Dial Now
              </a>
              <button
                type="button"
                onClick={() => setActiveCall(null)}
                className="flex-1 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                End
              </button>
            </div>
          </div>
        </div>
      )}

      <CustomerToast toast={toast} />
    </div>
  )
}

function CustomerToast({ toast }) {
  if (!toast) return null
  const styles =
    toast.type === 'error'
      ? 'bg-red-600 text-white'
      : toast.type === 'info'
      ? 'bg-slate-900 text-white'
      : 'bg-[#16A34A] text-white'

  return (
    <div className="fixed top-5 right-5 z-[60] max-w-xs">
      <div className={`px-4 py-3 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2 ${styles}`}>
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>{toast.message}</span>
      </div>
    </div>
  )
}
