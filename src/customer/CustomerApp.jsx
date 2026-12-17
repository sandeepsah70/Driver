import React, { useEffect, useState } from 'react'
import {
  Ambulance,
  BedDouble,
  Bell,
  Home,
  ListChecks,
  Menu,
  PhoneCall,
  PhoneOff,
  ShieldAlert,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { BrandLogo, DriverAvatar } from '../components/BrandAssets'
import {
  CustomerAccountScreen,
  CustomerBookingsScreen,
  CustomerWalletScreen,
} from './CustomerAccountScreens'
import {
  BookAmbulanceScreen,
  LiveTrackingScreen,
} from './CustomerBookingAndTracking'
import { AMBULANCE_CATALOG, INITIAL_CUSTOMER_STATE } from './customerData'
import {
  BedBookingScreen,
  CustomerAuthScreen,
  CustomerHomeScreen,
  CustomerSplashScreen,
} from './CustomerHomeAndAuth'

const CUSTOMER_STORAGE_KEY = 'ambulance_customer_ola_v1'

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

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage errors
    }
  }, [state])

  const showToast = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2800 ? null : prev))
    }, 3000)
  }

  const navigate = (tab) => {
    setState((p) => ({ ...p, activeTab: tab }))
    setDrawerOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const detectGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('GPS location set to Indore, MP', 'info')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const label = `GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        setState((p) => ({
          ...p,
          locationLabel: label,
          pickupAddress: label,
        }))
        showToast('Live GPS location detected!', 'success')
      },
      () => {
        showToast('Using Indore, MP (Enable browser GPS for exact coordinates)', 'info')
      },
      { timeout: 6000 }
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
    const otp = String(Math.floor(1000 + Math.random() * 9000))
    const booking = {
      id: `AMB-${Math.floor(1000 + Math.random() * 9000)}`,
      kind: 'Ambulance',
      vehicleName: vehicle.name,
      pickup: state.pickupAddress,
      drop: state.dropAddress,
      distanceKm: vehicle.distanceKm,
      etaMin: vehicle.etaMin,
      durationMin: vehicle.etaMin + 6,
      fare: totalFare,
      otp,
      stage: 'searching',
      driverName: 'Rohit Kumar',
      driverRating: 4.8,
      driverPhone: '+91 98XXXXXX10',
      vehicleNumber: 'MP09AB1234',
    }
    setState((p) => ({
      ...p,
      activeBooking: booking,
      lastCompletedBooking: null,
      activeTab: 'tracking',
    }))
    showToast(`Booking confirmed! Share OTP ${otp} with driver.`, 'success')
  }

  const handleConfirmBed = ({ hospital, bedType, patientName, bookAmbulanceAlso }) => {
    const bedRecord = {
      id: `BED-${Math.floor(1000 + Math.random() * 9000)}`,
      kind: 'Hospital Bed',
      dateLabel: 'Today, Just now',
      vehicleName: `${bedType} • ${patientName}`,
      pickup: hospital.name,
      drop: hospital.area,
      distanceKm: hospital.distanceKm,
      durationMin: 10,
      fare: hospital.bedFee,
      paymentMode: 'Paid via Wallet',
      status: 'Completed',
      driverName: 'Hospital Desk',
      driverRating: hospital.rating,
      vehicleNumber: 'BED-RES',
      ratingGiven: 5,
    }
    setState((p) => ({
      ...p,
      bookings: [bedRecord, ...p.bookings],
      dropAddress: `${hospital.name}, ${hospital.area}`,
      activeTab: bookAmbulanceAlso ? 'book' : 'bookings',
    }))
    showToast(
      bookAmbulanceAlso
        ? `${bedType} reserved at ${hospital.name}! Select ambulance now.`
        : `${bedType} reserved at ${hospital.name}!`,
      'success'
    )
  }

  const sidebarItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'book', label: 'Book Ambulance', icon: Ambulance },
    { id: 'beds', label: 'Bed Booking', icon: BedDouble },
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
    <div className="min-h-screen bg-[#F3F5F7] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <BrandLogo size="sm" showSub={false} />
          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-green-700 text-[10px] font-extrabold">
            CUSTOMER
          </span>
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
            onClick={() => setActiveCall({ number: '108', name: 'Emergency Ambulance 108' })}
            className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            SOS EMERGENCY (108)
          </button>
          <a
            href="../"
            className="block text-center py-2 text-xs font-bold text-slate-500 hover:text-slate-900"
          >
            Switch to Driver Portal →
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-72 flex flex-col min-h-screen">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo size="sm" showSub={false} />
            </div>
            <h1 className="hidden lg:block font-display font-bold text-lg text-slate-900">
              Ambulance Connect • Customer Portal
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveCall({ number: '108', name: 'Emergency Ambulance (108)' })}
              className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              SOS 108
            </button>
            <button
              type="button"
              onClick={() => navigate('bookings')}
              className="w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10">
          {state.activeTab === 'home' && (
            <CustomerHomeScreen
              state={state}
              onSelectCategoryAndBook={(cat) => {
                const list = AMBULANCE_CATALOG[cat] || AMBULANCE_CATALOG.BLS
                setState((p) => ({
                  ...p,
                  selectedCategory: cat,
                  selectedVehicleId: list[0].id,
                  activeTab: 'book',
                }))
              }}
              onOpenBedBooking={() => navigate('beds')}
              onSelectPopularPlace={(placeName) =>
                setState((p) => ({
                  ...p,
                  dropAddress: `${placeName}, Indore`,
                  activeTab: 'book',
                }))
              }
              onCallEmergency={() =>
                setActiveCall({ number: '108', name: 'Emergency Ambulance Control' })
              }
              onDetectGps={detectGps}
              onNavigate={navigate}
            />
          )}

          {state.activeTab === 'book' && (
            <BookAmbulanceScreen
              state={state}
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
              onConfirmBooking={handleConfirmBooking}
            />
          )}

          {state.activeTab === 'beds' && (
            <BedBookingScreen
              onBack={() => navigate('home')}
              onConfirmBed={handleConfirmBed}
            />
          )}

          {state.activeTab === 'tracking' && (
            <LiveTrackingScreen
              booking={state.activeBooking}
              completedBooking={state.lastCompletedBooking}
              onAdvanceStage={(nextStage) =>
                setState((p) => ({
                  ...p,
                  activeBooking: p.activeBooking ? { ...p.activeBooking, stage: nextStage } : null,
                }))
              }
              onCompleteRide={(booking) => {
                const finished = {
                  id: booking.id,
                  kind: 'Ambulance',
                  dateLabel: 'Today, Just now',
                  vehicleName: booking.vehicleName,
                  pickup: booking.pickup,
                  drop: booking.drop,
                  distanceKm: booking.distanceKm,
                  durationMin: booking.durationMin,
                  fare: booking.fare,
                  paymentMode: 'Paid via UPI',
                  status: 'Completed',
                  driverName: booking.driverName,
                  driverRating: booking.driverRating,
                  vehicleNumber: booking.vehicleNumber,
                  ratingGiven: null,
                }
                setState((p) => ({
                  ...p,
                  activeBooking: null,
                  lastCompletedBooking: finished,
                  bookings: [finished, ...p.bookings],
                }))
                showToast(`Ride completed! ₹${booking.fare} paid via UPI.`, 'success')
              }}
              onSubmitRating={(bookingId, stars) => {
                setState((p) => ({
                  ...p,
                  bookings: p.bookings.map((b) =>
                    b.id === bookingId ? { ...b, ratingGiven: stars } : b
                  ),
                }))
                showToast(`Thank you for rating ${stars} ★!`, 'success')
              }}
              onCancelBooking={(booking) => {
                const cancelled = {
                  id: booking.id,
                  kind: 'Ambulance',
                  dateLabel: 'Today, Just now',
                  vehicleName: booking.vehicleName,
                  pickup: booking.pickup,
                  drop: booking.drop,
                  distanceKm: booking.distanceKm,
                  durationMin: booking.durationMin,
                  fare: booking.fare,
                  paymentMode: 'Cancelled by user',
                  status: 'Cancelled',
                  driverName: booking.driverName,
                  driverRating: booking.driverRating,
                  vehicleNumber: booking.vehicleNumber,
                  ratingGiven: null,
                }
                setState((p) => ({
                  ...p,
                  activeBooking: null,
                  lastCompletedBooking: null,
                  bookings: [cancelled, ...p.bookings],
                  activeTab: 'bookings',
                }))
                showToast('Booking cancelled', 'info')
              }}
              onCallDriver={(number, name) => setActiveCall({ number, name })}
              onOpenSos={() => setActiveCall({ number: '108', name: 'SOS Emergency (108)' })}
              onDoneToHome={() =>
                setState((p) => ({ ...p, lastCompletedBooking: null, activeTab: 'home' }))
              }
            />
          )}

          {state.activeTab === 'bookings' && (
            <CustomerBookingsScreen
              state={state}
              onOpenBook={() => navigate('book')}
              onShowPassToast={() =>
                showToast('Ambulance Care Pass activated — 15% Priority Discount!', 'success')
              }
            />
          )}

          {state.activeTab === 'wallet' && (
            <CustomerWalletScreen
              state={state}
              onAddMoney={(amt) => {
                setState((p) => ({
                  ...p,
                  walletBalance: p.walletBalance + amt,
                  transactions: [
                    {
                      id: `CTX-${Math.floor(100 + Math.random() * 900)}`,
                      date: 'Today',
                      title: 'Added Money via UPI',
                      type: 'credit',
                      amount: amt,
                    },
                    ...p.transactions,
                  ],
                }))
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
              onNavigate={navigate}
              onCallSupport={() =>
                setActiveCall({ number: '108', name: '24×7 Ambulance Helpline' })
              }
              onLogout={() => {
                setState((p) => ({ ...p, screen: 'splash' }))
                showToast('Logged out', 'info')
              }}
            />
          )}
        </main>

        {/* Bottom 4-Tab Nav (exact Ola Customer Home / Bookings / Wallet / Account) */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 px-2 py-1.5 grid grid-cols-4">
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
              <BrandLogo size="sm" showSub={false} />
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
                Connecting Call
              </div>
              <div className="font-display text-xl font-bold mt-1">{activeCall.name}</div>
              <div className="text-sm text-slate-300 mt-0.5">{activeCall.number}</div>
            </div>
            <button
              type="button"
              onClick={() => setActiveCall(null)}
              className="w-full py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              End Call
            </button>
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
