import React, { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  BadgeCheck,
  BedDouble,
  Bot,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Gauge,
  KeyRound,
  Landmark,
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
  Users,
  Wallet,
} from 'lucide-react'
import { DriverAvatar, SaiSevaLogo } from '../components/BrandAssets'
import { HELPLINE_NUMBER, SOS_NUMBER } from '../customer/customerData'
import { supabase } from '../lib/supabaseClient'

const ADMIN_SESSION_KEY = 'sai_seva_admin_auth_session'

export default function AdminApp() {
  const [adminPassword, setAdminPassword] = useState('SaiSeva@2026')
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

  const [activeTab, setActiveTab] = useState('overview') // 'overview' | 'customer' | 'beds' | 'driver' | 'customers_dir' | 'settings'
  const [drivers, setDrivers] = useState([])
  const [customers, setCustomers] = useState([])
  const [customerBookings, setCustomerBookings] = useState([])
  const [driverTrips, setDriverTrips] = useState([])
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(false)
  const [toast, setToast] = useState(null)
  const [newAdminPass, setNewAdminPass] = useState('')

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2800 ? null : prev))
    }, 3000)
  }, [])

  const fetchAllSupabaseData = useCallback(async (quiet = false) => {
    try {
      const [drvRes, custRes, bookRes, tripRes, txnRes, cfgRes] = await Promise.all([
        supabase.from('drivers').select('*').order('updated_at', { ascending: false }),
        supabase.from('customers').select('*').order('updated_at', { ascending: false }),
        supabase.from('customer_bookings').select('*').order('created_at', { ascending: false }),
        supabase.from('driver_trips').select('*').order('created_at', { ascending: false }),
        supabase.from('wallet_transactions').select('*').order('created_at', { ascending: false }),
        supabase.from('admin_settings').select('*').eq('key', 'admin_password').maybeSingle(),
      ])

      if (drvRes.data) setDrivers(drvRes.data)
      if (custRes.data) setCustomers(custRes.data)
      if (bookRes.data) setCustomerBookings(bookRes.data)
      if (tripRes.data) setDriverTrips(tripRes.data)
      if (txnRes.data) setTransactions(txnRes.data)
      if (cfgRes.data?.value) setAdminPassword(cfgRes.data.value)

      if (!quiet) {
        showToast('Synced live data from Supabase', 'success')
      }
    } catch {
      if (!quiet) {
        showToast('Failed to fetch Supabase data', 'error')
      }
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    // Load admin password & initial records
    fetchAllSupabaseData(true)

    const channel = supabase
      .channel('admin-realtime-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'drivers' }, () => {
        fetchAllSupabaseData(true)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, () => {
        fetchAllSupabaseData(true)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_bookings' }, () => {
        fetchAllSupabaseData(true)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'driver_trips' }, () => {
        fetchAllSupabaseData(true)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchAllSupabaseData])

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
    fetchAllSupabaseData(true)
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

  const updateBookingStatus = async (bookingId, nextStatus) => {
    const { error } = await supabase
      .from('customer_bookings')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', bookingId)
    if (error) {
      showToast('Failed to update booking status', 'error')
      return
    }
    setCustomerBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, status: nextStatus } : b))
    )
    showToast(`Booking ${bookingId} updated to ${nextStatus}`, 'success')
  }

  const toggleDriverDuty = async (driver) => {
    const nextOnline = !driver.is_online
    const nextMode = nextOnline ? 'ON DUTY' : 'OFF DUTY'
    const { error } = await supabase
      .from('drivers')
      .update({
        is_online: nextOnline,
        duty_mode: nextMode,
        updated_at: new Date().toISOString(),
      })
      .eq('id', driver.id)
    if (error) {
      showToast('Failed to update driver duty', 'error')
      return
    }
    setDrivers((prev) =>
      prev.map((d) =>
        d.id === driver.id ? { ...d, is_online: nextOnline, duty_mode: nextMode } : d
      )
    )
    showToast(`Driver ${driver.name} set to ${nextMode}`, 'success')
  }

  const toggleDriverVerification = async (driver) => {
    const nextStatus = driver.status === 'Verified' ? 'Pending Review' : 'Verified'
    const { error } = await supabase
      .from('drivers')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', driver.id)
    if (error) {
      showToast('Failed to update driver status', 'error')
      return
    }
    setDrivers((prev) =>
      prev.map((d) => (d.id === driver.id ? { ...d, status: nextStatus } : d))
    )
    showToast(`Driver ${driver.name} marked ${nextStatus}`, 'success')
  }

  // Password Login Screen (No Customer/Driver links shown)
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
              Sign in with Admin credentials to manage Drivers, Customers &amp; Bookings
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
        </div>
      </div>
    )
  }

  const bedBookings = customerBookings.filter((b) => b.kind && b.kind !== 'Ambulance')
  const ambulanceBookings = customerBookings.filter((b) => b.kind === 'Ambulance')
  const totalCustomerRevenue = ambulanceBookings
    .filter((b) => b.status !== 'Cancelled')
    .reduce((acc, b) => acc + Number(b.fare || 0), 0)
  const onlineDriversCount = drivers.filter((d) => d.is_online).length

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'driver', label: `Drivers & Fleet (${drivers.length})`, icon: Truck },
    { id: 'customer', label: `Bookings (${customerBookings.length})`, icon: ListChecks },
    { id: 'beds', label: `Bed & Rehab (${bedBookings.length})`, icon: BedDouble },
    { id: 'customers_dir', label: `Customers (${customers.length})`, icon: Users },
    { id: 'settings', label: 'Admin Settings', icon: Settings },
  ]

  return (
    <div className="min-h-screen bg-[#F3F5F7] text-slate-900 flex">
      {/* Sidebar (No Customer Website / Driver Website links) */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="p-5 border-b border-slate-100">
          <SaiSevaLogo size="sm" />
          <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900 text-lime-300 text-[10px] font-extrabold">
            SUPABASE LIVE ADMIN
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

        <div className="p-4 border-t border-slate-100">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2.5 px-3 rounded-xl text-red-600 hover:bg-red-50 flex items-center gap-2 text-xs font-bold cursor-pointer"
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
              Sai Seva Admin Panel • Supabase Live Database
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLoading(true)
                fetchAllSupabaseData(false)
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-lime-300 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Syncing...' : 'Refresh Data'}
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

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* KPI Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-xs font-semibold text-slate-500">Total Bookings</div>
              <div className="font-display text-2xl font-extrabold text-slate-900 mt-1">
                {customerBookings.length}
              </div>
              <div className="text-[11px] font-bold text-green-700 mt-1">
                {ambulanceBookings.length} Ambulance • {bedBookings.length} Bed/Rehab
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-xs font-semibold text-slate-500">Registered Drivers</div>
              <div className="font-display text-2xl font-extrabold text-slate-900 mt-1">
                {drivers.length} ({onlineDriversCount} Online)
              </div>
              <div className="text-[11px] font-bold text-slate-600 mt-1">
                {driverTrips.length} Completed Trips
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-xs font-semibold text-slate-500">Total Billing</div>
              <div className="font-display text-2xl font-extrabold text-green-700 mt-1">
                ₹{totalCustomerRevenue.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] font-bold text-slate-500 mt-1">
                {customers.length} Customers Registered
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
              {/* All Drivers Snapshot */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Registered Drivers ({drivers.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('driver')}
                    className="text-xs font-bold text-green-700 hover:underline cursor-pointer"
                  >
                    View Full Details →
                  </button>
                </div>

                {drivers.map((d) => (
                  <div
                    key={d.id}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <DriverAvatar name={d.name} size="sm" />
                        <div className="text-xs">
                          <div className="font-bold text-slate-900">
                            {d.name} ({d.id})
                          </div>
                          <div className="text-slate-500">
                            {d.mobile} • {d.vehicle_name} ({d.vehicle_number})
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                          d.is_online
                            ? 'bg-green-100 text-green-700'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {d.is_online ? 'ON DUTY' : 'OFF DUTY'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
                      <div className="bg-white rounded-lg p-2 border border-slate-100">
                        <span className="text-slate-400 block">Today</span>
                        <span className="font-bold text-slate-900">₹{d.today_earnings}</span>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-slate-100">
                        <span className="text-slate-400 block">Wallet</span>
                        <span className="font-bold text-green-700">₹{d.wallet_balance}</span>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-slate-100">
                        <span className="text-slate-400 block">Odometer</span>
                        <span className="font-bold text-slate-900">{d.odometer_km} km</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Recent Customer Bookings */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Recent Bookings ({customerBookings.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('customer')}
                    className="text-xs font-bold text-green-700 hover:underline cursor-pointer"
                  >
                    Manage All →
                  </button>
                </div>

                <div className="space-y-2.5">
                  {customerBookings.slice(0, 5).map((b) => (
                    <div
                      key={b.id}
                      className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {b.vehicle_name} ({b.kind})
                        </div>
                        <div className="text-slate-500 truncate">
                          {b.customer_name} • {b.pickup} → {b.drop_location}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-slate-900">
                          {b.fare > 0 ? `₹${b.fare}` : b.payment_mode}
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-green-700 text-[10px] font-bold">
                          {b.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* DRIVERS & FLEET FULL DETAILS TAB */}
          {activeTab === 'driver' && (
            <div className="space-y-5">
              {drivers.map((d) => {
                const servicesObj = d.enabled_services || {}
                const docsObj = d.documents || {}
                const bank = d.bank_details || {}
                const myTrips = driverTrips.filter((t) => t.driver_id === d.id)
                const myTxns = transactions.filter(
                  (tx) => tx.owner_type === 'driver' && tx.owner_id === d.id
                )

                return (
                  <div
                    key={d.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5"
                  >
                    {/* Header Profile + Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                      <div className="flex items-center gap-3.5">
                        <DriverAvatar name={d.name} size="md" />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="font-display font-extrabold text-lg text-slate-900">
                              {d.name}
                            </h2>
                            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 text-xs font-bold">
                              {d.id}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1 ${
                                d.status === 'Verified'
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              <BadgeCheck className="w-3.5 h-3.5" />
                              {d.status}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Mobile: <strong className="text-slate-800">{d.mobile}</strong> • Email:{' '}
                            {d.email} • DOB: {d.dob} • Gender: {d.gender} • ★ {d.rating}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => toggleDriverDuty(d)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer ${
                            d.is_online ? 'bg-green-600' : 'bg-slate-700'
                          }`}
                        >
                          {d.is_online ? 'ON DUTY' : 'OFF DUTY'} ({d.duty_mode})
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleDriverVerification(d)}
                          className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
                        >
                          {d.status === 'Verified' ? 'Mark Pending' : 'Verify Driver'}
                        </button>
                      </div>
                    </div>

                    {/* Vehicle, Odometer & Earnings */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Car className="w-3.5 h-3.5" /> Vehicle Name &amp; No
                        </span>
                        <span className="font-extrabold text-sm text-slate-900 block mt-0.5">
                          {d.vehicle_name}
                        </span>
                        <span className="text-[11px] font-bold text-slate-600">
                          {d.vehicle_number} ({d.vehicle_brand} {d.vehicle_model})
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Gauge className="w-3.5 h-3.5" /> Odometer &amp; Go-To
                        </span>
                        <span className="font-extrabold text-sm text-slate-900 block mt-0.5">
                          {Number(d.odometer_km || 0).toLocaleString('en-IN')} km
                        </span>
                        <span className="text-[11px] text-slate-500 truncate block">
                          Go-To: {d.go_to_address || '—'}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                        <span className="text-emerald-700 flex items-center gap-1">
                          <Wallet className="w-3.5 h-3.5" /> Earnings &amp; Wallet
                        </span>
                        <span className="font-extrabold text-sm text-emerald-900 block mt-0.5">
                          Wallet: ₹{Number(d.wallet_balance || 0).toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-800">
                          Today: ₹{d.today_earnings} • Incentives: ₹{d.total_incentives}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Landmark className="w-3.5 h-3.5" /> Bank &amp; Package
                        </span>
                        <span className="font-bold text-slate-900 block mt-0.5">
                          {bank.bankName || '—'} ({bank.ifsc || '—'})
                        </span>
                        <span className="text-[11px] text-slate-500 block">
                          {bank.upiId} • Plan: ₹{d.subscription_price}/mo ({d.subscription_valid_till})
                        </span>
                      </div>
                    </div>

                    {/* Enabled Services + Documents */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                          <span>Enabled Services &amp; Categories</span>
                          {d.outstation_automator && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] inline-flex items-center gap-1">
                              <Bot className="w-3 h-3" /> Outstation Automator ON
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {Object.entries(servicesObj).map(([k, v]) => (
                            <span
                              key={k}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                v
                                  ? 'bg-green-50 text-green-800 border-green-200'
                                  : 'bg-white text-slate-400 border-slate-200'
                              }`}
                            >
                              {k.replace(/_/g, ' ')}: {v ? 'ON' : 'OFF'}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <FileCheck2 className="w-4 h-4 text-green-600" />
                          Uploaded Documents
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {Object.entries(docsObj).map(([k, doc]) => (
                            <div
                              key={k}
                              className="px-3 py-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between text-xs"
                            >
                              <span className="font-semibold text-slate-800">{doc.label}</span>
                              <CheckCircle2
                                className={`w-4 h-4 ${
                                  doc.uploaded ? 'text-green-600' : 'text-slate-300'
                                }`}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Driver Trip History + Wallet Transactions */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-slate-700">
                          Driver Trip History ({myTrips.length})
                        </div>
                        <div className="space-y-2 max-h-56 overflow-y-auto">
                          {myTrips.map((trp) => (
                            <div
                              key={trp.id}
                              className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-bold text-slate-900">
                                  {trp.route_short || `${trp.pickup} → ${trp.drop_location}`}
                                </div>
                                <div className="text-slate-500">
                                  {trp.date_label} • {trp.service_type} • Odo: {trp.start_odometer}→
                                  {trp.end_odometer} km
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="font-bold text-green-700">₹{trp.fare}</div>
                                {trp.customer_rating_given && (
                                  <span className="text-[10px] font-bold text-amber-600 inline-flex items-center gap-0.5">
                                    {trp.customer_rating_given}{' '}
                                    <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold text-slate-700">
                          Driver Wallet Transactions ({myTxns.length})
                        </div>
                        <div className="space-y-2 max-h-56 overflow-y-auto">
                          {myTxns.map((tx) => (
                            <div
                              key={tx.id}
                              className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-bold text-slate-900">{tx.title}</div>
                                <div className="text-slate-400">
                                  {tx.txn_date} • {tx.id}
                                </div>
                              </div>
                              <span
                                className={`font-bold ${
                                  tx.txn_type === 'credit' ? 'text-green-600' : 'text-red-600'
                                }`}
                              >
                                {tx.txn_type === 'credit' ? '+' : '-'}₹{tx.amount}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* CUSTOMER BOOKINGS TAB */}
          {activeTab === 'customer' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <h2 className="font-display font-bold text-base text-slate-900">
                All Customer Bookings (Ambulance, Rental, Outstation, Hospital &amp; Rehab)
              </h2>
              <div className="space-y-3">
                {customerBookings.map((b) => (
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
                          {b.kind} {b.category ? `• ${b.category}` : ''}
                        </span>
                        {b.otp && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            OTP: {b.otp}
                          </span>
                        )}
                        {b.shifting_boys > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                            Shifting Boys: {b.shifting_boys}
                          </span>
                        )}
                        {b.patient_age && (
                          <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                            Patient Age: {b.patient_age} yrs
                          </span>
                        )}
                        {b.freezer_box && (
                          <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                            Freezer Box
                          </span>
                        )}
                        {b.rental_hours && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                            Rental: {b.rental_hours} hrs ({b.rental_start_time})
                          </span>
                        )}
                      </div>
                      <span className="font-display font-extrabold text-base text-slate-900">
                        {b.fare > 0 ? `₹${Number(b.fare).toLocaleString('en-IN')}` : b.payment_mode}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-slate-900">{b.vehicle_name}</div>
                    <div className="text-xs text-slate-600">
                      Customer: <strong className="text-slate-900">{b.customer_name}</strong> (
                      {b.customer_phone}) • {b.pickup} → {b.drop_location}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                      <span className="text-xs font-bold text-slate-700">
                        Status: <span className="text-green-700">{b.status}</span> • Driver:{' '}
                        {b.driver_name}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateBookingStatus(b.id, 'Driver Assigned')}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Assign Driver
                        </button>
                        <button
                          type="button"
                          onClick={() => updateBookingStatus(b.id, 'Completed')}
                          className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Mark Completed
                        </button>
                        <button
                          type="button"
                          onClick={() => updateBookingStatus(b.id, 'Cancelled')}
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
                Hospital &amp; Rehab / Physiotherapy Bed Reservations ({bedBookings.length})
              </h2>
              <div className="space-y-3">
                {bedBookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-4 rounded-2xl border border-slate-200 space-y-2 bg-slate-50/40"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-indigo-600" />
                        <span className="font-bold text-sm text-slate-900">{b.vehicle_name}</span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-bold">
                        {b.payment_scheme || b.payment_mode}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Customer: <strong>{b.customer_name}</strong> ({b.customer_phone}) •{' '}
                      Facility: <strong className="text-slate-900">{b.pickup}</strong> •{' '}
                      {b.drop_location}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                      <span>
                        Document:{' '}
                        <strong className="text-slate-800">
                          {b.doc_mode === 'with_document'
                            ? `Uploaded (${b.doc_file_name})`
                            : 'No Document'}
                        </strong>{' '}
                        • Status: <strong className="text-green-700">{b.status}</strong>
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateBookingStatus(b.id, 'Confirmed')}
                          className="px-2.5 py-1 rounded-lg bg-green-600 text-white font-bold cursor-pointer"
                        >
                          Confirm Bed
                        </button>
                        <button
                          type="button"
                          onClick={() => updateBookingStatus(b.id, 'Completed')}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                        >
                          Complete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CUSTOMERS DIRECTORY TAB */}
          {activeTab === 'customers_dir' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <h2 className="font-display font-bold text-base text-slate-900">
                Registered Customers ({customers.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {customers.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-sm text-slate-900">{c.name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-green-800 font-bold">
                        Wallet: ₹{Number(c.wallet_balance || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="text-slate-600">Phone: {c.mobile}</div>
                    <div className="text-slate-600">Emergency SOS: {c.emergency_contact || '—'}</div>
                    <div className="text-slate-500">Pickup: {c.pickup_address}</div>
                    <div className="text-slate-500">Drop: {c.drop_address}</div>
                  </div>
                ))}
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
                  Set New Admin Password (Saved in Supabase)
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
                onClick={async () => {
                  if (newAdminPass.trim().length < 4) {
                    showToast('Password must be at least 4 characters', 'error')
                    return
                  }
                  const { error } = await supabase.from('admin_settings').upsert({
                    key: 'admin_password',
                    value: newAdminPass.trim(),
                    updated_at: new Date().toISOString(),
                  })
                  if (error) {
                    showToast('Failed to update password in Supabase', 'error')
                    return
                  }
                  setAdminPassword(newAdminPass.trim())
                  setNewAdminPass('')
                  showToast('Admin password updated in Supabase!', 'success')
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
