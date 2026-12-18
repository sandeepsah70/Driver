import React, { useEffect, useState } from 'react'
import {
  Activity,
  BedDouble,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  Lock,
  LogOut,
  Phone,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Star,
  Truck,
  User,
} from 'lucide-react'
import { DriverAvatar, SaiSevaLogo } from '../components/BrandAssets'
import { HELPLINE_NUMBER, INITIAL_CUSTOMER_STATE, SOS_NUMBER } from '../customer/customerData'
import { INITIAL_STATE } from '../data/initialData'

const DRIVER_STORAGE_KEY = 'ambulance_driver_ola_portal_v3'
const CUSTOMER_STORAGE_KEY = 'ambulance_customer_sai_seva_v2'
const ADMIN_PASS_KEY = 'sai_seva_admin_password_v1'
const ADMIN_SESSION_KEY = 'sai_seva_admin_auth_session'

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return { ...fallback, ...JSON.parse(raw) }
  } catch {
    // ignore
  }
  return fallback
}

export default function AdminApp() {
  const [adminPassword, setAdminPassword] = useState(() => {
    try {
      return localStorage.getItem(ADMIN_PASS_KEY) || 'SaiSeva@2026'
    } catch {
      return 'SaiSeva@2026'
    }
  })

  const [isAuthed, setIsAuthed] = useState(() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1'
    } catch {
      return false
    }
  })

  const [loginUser, setLoginUser] = useState('admin')
  const [loginPass, setLoginPass] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loginError, setLoginError] = useState('')

  const [activeTab, setActiveTab] = useState('overview') // 'overview' | 'customer' | 'driver' | 'beds' | 'settings'
  const [driverData, setDriverData] = useState(() => loadJson(DRIVER_STORAGE_KEY, INITIAL_STATE))
  const [customerData, setCustomerData] = useState(() =>
    loadJson(CUSTOMER_STORAGE_KEY, INITIAL_CUSTOMER_STATE)
  )
  const [toast, setToast] = useState(null)
  const [newAdminPass, setNewAdminPass] = useState('')

  const showToast = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2800 ? null : prev))
    }, 3000)
  }

  const refreshData = () => {
    setDriverData(loadJson(DRIVER_STORAGE_KEY, INITIAL_STATE))
    setCustomerData(loadJson(CUSTOMER_STORAGE_KEY, INITIAL_CUSTOMER_STATE))
    showToast('Synced live data from Customer & Driver portals', 'success')
  }

  useEffect(() => {
    const onStorage = () => {
      setDriverData(loadJson(DRIVER_STORAGE_KEY, INITIAL_STATE))
      setCustomerData(loadJson(CUSTOMER_STORAGE_KEY, INITIAL_CUSTOMER_STATE))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const handleLogin = (e) => {
    e.preventDefault()
    if (loginUser.trim().toLowerCase() !== 'admin') {
      setLoginError('Invalid Admin Username (use: admin)')
      return
    }
    if (loginPass !== adminPassword) {
      setLoginError('Incorrect Admin Password')
      return
    }
    setLoginError('')
    setIsAuthed(true)
    try {
      sessionStorage.setItem(ADMIN_SESSION_KEY, '1')
    } catch {
      // ignore
    }
    showToast('Signed in to Sai Seva Admin Panel', 'success')
  }

  const handleLogout = () => {
    setIsAuthed(false)
    setLoginPass('')
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY)
    } catch {
      // ignore
    }
  }

  const updateCustomerBookingStatus = (bookingId, nextStatus) => {
    const updated = {
      ...customerData,
      bookings: (customerData.bookings || []).map((b) =>
        b.id === bookingId ? { ...b, status: nextStatus } : b
      ),
    }
    setCustomerData(updated)
    try {
      localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(updated))
    } catch {
      // ignore
    }
    showToast(`Booking ${bookingId} marked as ${nextStatus}`, 'success')
  }

  const toggleDriverDutyFromAdmin = () => {
    const nextOnline = !driverData.isOnline
    const updated = {
      ...driverData,
      isOnline: nextOnline,
      dutyMode: nextOnline ? 'ON DUTY' : 'OFF DUTY',
    }
    setDriverData(updated)
    try {
      localStorage.setItem(DRIVER_STORAGE_KEY, JSON.stringify(updated))
    } catch {
      // ignore
    }
    showToast(
      `Driver ${driverData.driver?.name} set to ${nextOnline ? 'ON DUTY' : 'OFF DUTY'}`,
      'success'
    )
  }

  const dispatchBookingToDriver = (booking) => {
    const otp = booking.otp || String(Math.floor(1000 + Math.random() * 9000))
    const inquiry = {
      id: `INQ-${Math.floor(1000 + Math.random() * 9000)}`,
      bookingType: booking.category === 'Outstation' ? 'Outstation' : 'Local',
      serviceType: booking.vehicleName || 'Ambulance',
      patientName: booking.customerName || booking.patientName || 'Customer',
      rating: 4.9,
      pickup: booking.pickup,
      drop: booking.drop,
      distanceKm: booking.distanceKm || 4.5,
      etaMin: booking.etaMin || 12,
      fare: booking.fare || 1200,
      otp,
      virtualNumber: booking.customerPhone || '+91 98XXXXXX10',
      urgency: 'Admin Dispatched',
      createdAt: 'Just now',
    }
    const updatedDriver = {
      ...driverData,
      isOnline: true,
      dutyMode: 'ON DUTY',
      availableInquiries: [inquiry, ...(driverData.availableInquiries || [])],
    }
    setDriverData(updatedDriver)
    try {
      localStorage.setItem(DRIVER_STORAGE_KEY, JSON.stringify(updatedDriver))
    } catch {
      // ignore
    }
    updateCustomerBookingStatus(booking.id, 'Driver Assigned')
    showToast(`Dispatched ${booking.id} to Driver Portal (OTP: ${otp})`, 'success')
  }

  // Password Login Screen
  if (!isAuthed) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-[#0F291A] to-slate-950 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-7 shadow-2xl border border-slate-200 space-y-6">
          <div className="flex flex-col items-center text-center">
            <SaiSevaLogo size="lg" />
            <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-bold">
              <Lock className="w-3.5 h-3.5 text-green-700" />
              Admin Control Panel • Protected Access
            </div>
            <p className="text-xs text-slate-500 mt-2">
              Manage Customer Bookings, Hospital/Rehab Beds &amp; Driver Fleet
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Admin Username</label>
              <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 focus-within:border-green-600">
                <User className="w-4 h-4 text-slate-400" />
                <input
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="admin"
                  className="w-full text-sm font-semibold outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Admin Password</label>
              <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 focus-within:border-green-600">
                <KeyRound className="w-4 h-4 text-slate-400" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full text-sm font-semibold outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm shadow-md cursor-pointer"
            >
              Login to Admin Dashboard
            </button>
          </form>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs font-bold">
            <a href="../" className="text-green-700 hover:underline">
              ← Customer Website
            </a>
            <a href="../../" className="text-slate-600 hover:underline">
              Driver Portal →
            </a>
          </div>
        </div>
      </div>
    )
  }

  const allCustomerBookings = [
    ...(customerData.activeBooking ? [customerData.activeBooking] : []),
    ...(customerData.bookings || []),
  ]
  const bedBookings = allCustomerBookings.filter(
    (b) => b.kind && b.kind !== 'Ambulance'
  )
  const ambulanceBookings = allCustomerBookings.filter((b) => b.kind === 'Ambulance')
  const totalCustomerRevenue = ambulanceBookings
    .filter((b) => b.status !== 'Cancelled')
    .reduce((acc, b) => acc + Number(b.fare || 0), 0)

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'customer', label: `Customer Bookings (${allCustomerBookings.length})`, icon: ListChecks },
    { id: 'beds', label: `Bed & Rehab (${bedBookings.length})`, icon: BedDouble },
    { id: 'driver', label: 'Driver Portal Details', icon: Truck },
    { id: 'settings', label: 'Admin Settings', icon: Settings },
  ]

  return (
    <div className="min-h-screen bg-[#F3F5F7] text-slate-900 flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="p-5 border-b border-slate-100">
          <SaiSevaLogo size="sm" />
          <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900 text-lime-300 text-[10px] font-extrabold">
            ADMIN CONTROL PANEL
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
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

        <div className="p-4 border-t border-slate-100 space-y-2 text-xs font-bold">
          <a
            href="../"
            className="w-full py-2 px-3 rounded-xl bg-emerald-50 text-green-800 flex items-center justify-between hover:bg-emerald-100"
          >
            <span>Customer Website</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="../../"
            className="w-full py-2 px-3 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-between hover:bg-slate-200"
          >
            <span>Driver Website</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2.5 px-3 rounded-xl text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout Admin
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-72 flex flex-col min-h-screen">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <SaiSevaLogo size="sm" />
            </div>
            <h1 className="hidden lg:block font-display font-bold text-lg text-slate-900">
              Sai Seva Admin • Customer &amp; Driver Live Monitor
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshData}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-lime-300" />
              Sync Live
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold cursor-pointer"
            >
              Logout
            </button>
          </div>
        </header>

        {/* Mobile Tab Strip */}
        <div className="lg:hidden bg-white border-b border-slate-200 px-3 py-2 flex gap-1.5 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer ${
                activeTab === item.id ? 'bg-green-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* KPI Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-xs font-semibold text-slate-500">Customer Bookings</div>
              <div className="font-display text-2xl font-extrabold text-slate-900 mt-1">
                {allCustomerBookings.length}
              </div>
              <div className="text-[11px] font-bold text-green-700 mt-1">
                {ambulanceBookings.length} Ambulance • {bedBookings.length} Bed/Rehab
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-xs font-semibold text-slate-500">Driver Fleet Status</div>
              <div className="font-display text-2xl font-extrabold text-slate-900 mt-1">
                {driverData.isOnline ? 'ON DUTY' : 'OFF DUTY'}
              </div>
              <div className="text-[11px] font-bold text-slate-600 mt-1">
                {driverData.driver?.name} ({driverData.vehicle?.number})
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-xs font-semibold text-slate-500">Customer Billing</div>
              <div className="font-display text-2xl font-extrabold text-green-700 mt-1">
                ₹{totalCustomerRevenue.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] font-bold text-slate-500 mt-1">
                Driver Today: ₹{(driverData.todayEarnings || 0).toLocaleString('en-IN')}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-xs font-semibold text-slate-500">Helpline &amp; SOS</div>
              <div className="font-display text-lg font-extrabold text-slate-900 mt-1 flex items-center gap-1.5">
                <Phone className="w-4 h-4 text-green-600" />
                {HELPLINE_NUMBER}
              </div>
              <div className="text-[11px] font-bold text-red-600 mt-1 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" /> SOS Emergency: {SOS_NUMBER}
              </div>
            </div>
          </div>

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Customer Website Summary Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display font-bold text-base text-slate-900">
                      Customer Website Live Data
                    </h2>
                    <p className="text-xs text-slate-500">/Driver/customer/</p>
                  </div>
                  <a
                    href="../"
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 text-green-800 text-xs font-bold flex items-center gap-1"
                  >
                    Open <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                  <div className="font-bold text-slate-900">
                    Customer: {customerData.user?.name} ({customerData.user?.mobile})
                  </div>
                  <div className="text-slate-600">
                    Location: {customerData.pickupAddress || customerData.locationLabel}
                  </div>
                  <div className="text-slate-600">
                    Wallet: ₹{(customerData.walletBalance || 0).toLocaleString('en-IN')}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-500 uppercase">
                    Recent Customer Bookings
                  </div>
                  {allCustomerBookings.slice(0, 3).map((b) => (
                    <div
                      key={b.id}
                      className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {b.vehicleName} ({b.kind})
                        </div>
                        <div className="text-slate-500 truncate">
                          {b.pickup} → {b.drop}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-green-700 font-bold shrink-0">
                        {b.status || b.stage}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Driver Website Summary Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display font-bold text-base text-slate-900">
                      Driver Website Live Data
                    </h2>
                    <p className="text-xs text-slate-500">/Driver/</p>
                  </div>
                  <a
                    href="../../"
                    className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1"
                  >
                    Open <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <DriverAvatar name={driverData.driver?.name} size="sm" />
                    <div className="text-xs">
                      <div className="font-bold text-slate-900">
                        {driverData.driver?.name} ({driverData.driver?.driverId})
                      </div>
                      <div className="text-slate-500">
                        {driverData.vehicle?.name || driverData.vehicle?.type} •{' '}
                        {driverData.vehicle?.number}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleDriverDutyFromAdmin}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer ${
                      driverData.isOnline ? 'bg-green-600' : 'bg-slate-600'
                    }`}
                  >
                    {driverData.isOnline ? 'ON DUTY' : 'OFF DUTY'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                    <span className="text-emerald-700 block">Today</span>
                    <span className="font-extrabold text-sm text-emerald-900">
                      ₹{(driverData.todayEarnings || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Wallet</span>
                    <span className="font-extrabold text-sm text-slate-900">
                      ₹{(driverData.walletBalance || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Odometer</span>
                    <span className="font-extrabold text-sm text-slate-900">
                      {(driverData.vehicle?.odometerKm || 42142).toLocaleString('en-IN')} km
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* CUSTOMER BOOKINGS TAB */}
          {activeTab === 'customer' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <h2 className="font-display font-bold text-base text-slate-900">
                All Customer Bookings (Ambulance, Rental, Outstation &amp; Beds)
              </h2>
              <div className="space-y-3">
                {allCustomerBookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-4 rounded-2xl border border-slate-200 space-y-2.5 bg-slate-50/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                          {b.id}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-green-800 text-[10px] font-bold">
                          {b.kind}
                        </span>
                        {b.otp && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            OTP: {b.otp}
                          </span>
                        )}
                        {b.shiftingBoys > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                            Shifting Boys: {b.shiftingBoys}
                          </span>
                        )}
                        {b.patientAge && (
                          <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                            Age: {b.patientAge} yrs
                          </span>
                        )}
                      </div>
                      <span className="font-display font-extrabold text-base text-slate-900">
                        {b.fare > 0 ? `₹${b.fare.toLocaleString('en-IN')}` : b.paymentMode}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-slate-900">{b.vehicleName}</div>
                    <div className="text-xs text-slate-600">
                      Customer: <span className="font-semibold">{b.customerName || customerData.user?.name}</span>{' '}
                      ({b.customerPhone || customerData.user?.mobile}) • {b.pickup} → {b.drop}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                      <span className="text-xs font-bold text-slate-700">
                        Status: <span className="text-green-700">{b.status || b.stage}</span>
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => dispatchBookingToDriver(b)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Dispatch to Driver
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCustomerBookingStatus(b.id, 'Completed')}
                          className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Mark Completed
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCustomerBookingStatus(b.id, 'Cancelled')}
                          className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* BED & REHAB TAB */}
          {activeTab === 'beds' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <h2 className="font-display font-bold text-base text-slate-900">
                Hospital &amp; Rehab / Physiotherapy Bed Reservations
              </h2>
              {bedBookings.length === 0 ? (
                <p className="text-xs text-slate-500">No bed bookings yet.</p>
              ) : (
                <div className="space-y-3">
                  {bedBookings.map((b) => (
                    <div
                      key={b.id}
                      className="p-4 rounded-2xl border border-slate-200 space-y-2 bg-slate-50/40"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Activity className="w-4 h-4 text-indigo-600" />
                          <span className="font-bold text-sm text-slate-900">{b.vehicleName}</span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-bold">
                          {b.paymentScheme || b.paymentMode}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        Facility: <span className="font-semibold text-slate-900">{b.pickup}</span> •{' '}
                        {b.drop}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500">
                        <span>
                          Document:{' '}
                          <strong className="text-slate-800">
                            {b.docMode === 'with_document'
                              ? `Uploaded (${b.docFileName})`
                              : 'No Document'}
                          </strong>
                        </span>
                        <span>Status: {b.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* DRIVER PORTAL DETAILS TAB */}
          {activeTab === 'driver' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <DriverAvatar name={driverData.driver?.name} size="md" />
                    <div>
                      <h2 className="font-display font-bold text-lg text-slate-900">
                        {driverData.driver?.name} ({driverData.driver?.driverId})
                      </h2>
                      <div className="text-xs text-slate-500">
                        {driverData.driver?.mobile} • {driverData.vehicle?.name || driverData.vehicle?.type} ({driverData.vehicle?.number})
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleDriverDutyFromAdmin}
                    className={`px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer ${
                      driverData.isOnline ? 'bg-green-600' : 'bg-slate-700'
                    }`}
                  >
                    Toggle Duty ({driverData.isOnline ? 'ON DUTY' : 'OFF DUTY'})
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-400 block">Today Earnings</span>
                    <span className="font-extrabold text-base text-slate-900">
                      ₹{(driverData.todayEarnings || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-400 block">Wallet Balance</span>
                    <span className="font-extrabold text-base text-green-700">
                      ₹{(driverData.walletBalance || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-400 block">Odometer</span>
                    <span className="font-extrabold text-base text-slate-900">
                      {(driverData.vehicle?.odometerKm || 42142).toLocaleString('en-IN')} km
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-400 block">Package</span>
                    <span className="font-extrabold text-sm text-emerald-700">
                      ₹5,000 / Month
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900 mb-2">
                    Driver Trip History ({(driverData.tripHistory || []).length})
                  </h3>
                  <div className="space-y-2">
                    {(driverData.tripHistory || []).map((trp) => (
                      <div
                        key={trp.id}
                        className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900">{trp.routeShort}</div>
                          <div className="text-slate-500">
                            {trp.dateLabel} • {trp.serviceType} • Odo: {trp.startOdometer}→
                            {trp.endOdometer} km
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-green-700">₹{trp.fare}</div>
                          {trp.customerRatingGiven && (
                            <div className="text-[10px] text-amber-600 font-bold inline-flex items-center gap-0.5">
                              {trp.customerRatingGiven}{' '}
                              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ADMIN SETTINGS TAB */}
          {activeTab === 'settings' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs max-w-md space-y-4">
              <div className="flex items-center gap-2.5">
                <Lock className="w-5 h-5 text-green-700" />
                <h2 className="font-display font-bold text-base text-slate-900">
                  Admin Security &amp; Password Settings
                </h2>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">
                  Set New Admin Password
                </label>
                <input
                  type="password"
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder="Enter new admin password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-green-600"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  if (newAdminPass.trim().length < 4) {
                    showToast('Password must be at least 4 characters', 'error')
                    return
                  }
                  setAdminPassword(newAdminPass.trim())
                  try {
                    localStorage.setItem(ADMIN_PASS_KEY, newAdminPass.trim())
                  } catch {
                    // ignore
                  }
                  setNewAdminPass('')
                  showToast('Admin password updated!', 'success')
                }}
                className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
              >
                Update Admin Password
              </button>
            </div>
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed top-5 right-5 z-[60] max-w-xs">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2 ${
              toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-[#16A34A] text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  )
}
