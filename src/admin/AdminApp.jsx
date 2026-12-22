import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Ban,
  Bell,
  Building2,
  Car,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Cog,
  Database,
  FileText,
  Gauge,
  GitBranch,
  Globe,
  Headphones,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  Map,
  MapPin,
  Menu,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Truck,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { SaiSevaLogo } from '../components/BrandAssets'
import { fetchPortalAuthAccounts, supabase } from '../lib/supabaseClient'
import {
  ADMIN_CONFIG_LOCAL_KEY,
  DEFAULT_ADMIN_CONFIG,
  getDriverApprovalStatus,
  mergeAdminConfig,
} from './adminConfig'
import { AdminDashboardView, AdminDriversSection } from './AdminDashboardAndDrivers'
import {
  DEFAULT_HOSPITALS,
  fetchHospitalAccounts,
  fetchHospitalRequests,
  saveHospitalAccounts,
} from '../hospital/hospitalStore'
import {
  AdminConfigurationsSection,
  AdminMasterDataSection,
  AdminTripsAndUsersSection,
} from './AdminManagementSections'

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

  const [config, setConfig] = useState(() => {
    try {
      const saved = localStorage.getItem(ADMIN_CONFIG_LOCAL_KEY)
      if (saved) return mergeAdminConfig(JSON.parse(saved))
    } catch {
      // ignore
    }
    return DEFAULT_ADMIN_CONFIG
  })

  const [activeView, setActiveView] = useState('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [expandedGroup, setExpandedGroup] = useState('drivers')
  const [adminLang, setAdminLang] = useState('en')

  const [drivers, setDrivers] = useState([])
  const [customers, setCustomers] = useState([])
  const [customerBookings, setCustomerBookings] = useState([])
  const [driverTrips, setDriverTrips] = useState([])
  const [transactions, setTransactions] = useState([])
  const [hospitals, setHospitals] = useState(DEFAULT_HOSPITALS)
  const [hospitalRequests, setHospitalRequests] = useState([])
  const [portalAuthAccounts, setPortalAuthAccounts] = useState({ drivers: {}, customers: {} })
  const [loading, setLoading] = useState(false)
  const [toast, setToast] = useState(null)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2800 ? null : prev))
    }, 3000)
  }, [])

  const fetchAllSupabaseData = useCallback(
    async (quiet = false) => {
      try {
        const [drvRes, custRes, bookRes, tripRes, txnRes, cfgRes] = await Promise.all([
          supabase.from('drivers').select('*').order('updated_at', { ascending: false }),
          supabase.from('customers').select('*').order('updated_at', { ascending: false }),
          supabase.from('customer_bookings').select('*').order('created_at', { ascending: false }),
          supabase.from('driver_trips').select('*').order('created_at', { ascending: false }),
          supabase.from('wallet_transactions').select('*').order('created_at', { ascending: false }),
          supabase.from('admin_settings').select('*'),
        ])

        if (drvRes.data) setDrivers(drvRes.data)
        if (custRes.data) setCustomers(custRes.data)
        if (bookRes.data) setCustomerBookings(bookRes.data)
        if (tripRes.data) setDriverTrips(tripRes.data)
        if (txnRes.data) setTransactions(txnRes.data)

        const [hospAccts, hospReqs, authAccts] = await Promise.all([
          fetchHospitalAccounts(),
          fetchHospitalRequests(),
          fetchPortalAuthAccounts(),
        ])
        setHospitals(hospAccts)
        setHospitalRequests(hospReqs)
        setPortalAuthAccounts(authAccts || { drivers: {}, customers: {} })

        if (cfgRes.data && Array.isArray(cfgRes.data)) {
          const passRow = cfgRes.data.find((r) => r.key === 'admin_password')
          if (passRow?.value) setAdminPassword(passRow.value)

          const panelRow = cfgRes.data.find((r) => r.key === 'admin_panel_config')
          if (panelRow?.value) {
            try {
              const parsed =
                typeof panelRow.value === 'string' ? JSON.parse(panelRow.value) : panelRow.value
              const merged = mergeAdminConfig(parsed)
              setConfig(merged)
              localStorage.setItem(ADMIN_CONFIG_LOCAL_KEY, JSON.stringify(merged))
            } catch {
              // ignore malformed JSON
            }
          }
        }

        if (!quiet) showToast('Synced live data from Supabase', 'success')
      } catch {
        if (!quiet) showToast('Failed to fetch Supabase data', 'error')
      } finally {
        setLoading(false)
      }
    },
    [showToast]
  )

  useEffect(() => {
    fetchAllSupabaseData(true)

    const channel = supabase
      .channel('admin-realtime-sync-v2')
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wallet_transactions' }, () => {
        fetchAllSupabaseData(true)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchAllSupabaseData])

  const saveAdminConfig = useCallback(
    async (nextConfig, message = 'Settings saved') => {
      const merged = mergeAdminConfig(nextConfig)
      setConfig(merged)
      try {
        localStorage.setItem(ADMIN_CONFIG_LOCAL_KEY, JSON.stringify(merged))
      } catch {
        // ignore
      }
      const { error } = await supabase.from('admin_settings').upsert({
        key: 'admin_panel_config',
        value: JSON.stringify(merged),
        updated_at: new Date().toISOString(),
      })
      if (error) {
        showToast('Saved locally (Supabase sync failed)', 'error')
      } else if (message) {
        showToast(message, 'success')
      }
    },
    [showToast]
  )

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

  // Driver Approval / Disapproval / Docs Handlers
  const handleApproveDriver = async (driver) => {
    const existingDocs = driver.documents || {}
    const updatedDocs = { ...existingDocs }
    Object.keys(updatedDocs).forEach((k) => {
      if (k !== '_adminMeta' && updatedDocs[k] && typeof updatedDocs[k] === 'object') {
        updatedDocs[k] = {
          ...updatedDocs[k],
          verified: true,
          declined: false,
          reason: '',
        }
      }
    })
    updatedDocs._adminMeta = {
      ...(existingDocs._adminMeta || {}),
      declinedReason: '',
      approvedAt: new Date().toISOString(),
    }

    const { error } = await supabase
      .from('drivers')
      .update({
        status: 'Verified',
        documents: updatedDocs,
        updated_at: new Date().toISOString(),
      })
      .eq('id', driver.id)

    if (error) {
      showToast('Failed to approve driver', 'error')
      return
    }
    setDrivers((prev) =>
      prev.map((d) =>
        d.id === driver.id ? { ...d, status: 'Verified', documents: updatedDocs } : d
      )
    )
    showToast(`Driver ${driver.name} Approved!`, 'success')
  }

  const handleDisapproveDriver = async (driver, reason) => {
    const existingDocs = driver.documents || {}
    const updatedDocs = {
      ...existingDocs,
      _adminMeta: {
        ...(existingDocs._adminMeta || {}),
        declinedReason: reason,
        disapprovedAt: new Date().toISOString(),
      },
    }

    const { error } = await supabase
      .from('drivers')
      .update({
        status: 'Disapproved',
        is_online: false,
        duty_mode: 'OFF DUTY',
        documents: updatedDocs,
        updated_at: new Date().toISOString(),
      })
      .eq('id', driver.id)

    if (error) {
      showToast('Failed to disapprove driver', 'error')
      return
    }
    setDrivers((prev) =>
      prev.map((d) =>
        d.id === driver.id
          ? {
              ...d,
              status: 'Disapproved',
              is_online: false,
              duty_mode: 'OFF DUTY',
              documents: updatedDocs,
            }
          : d
      )
    )
    showToast(`Driver ${driver.name} Disapproved`, 'error')
  }

  const handleMarkPendingDriver = async (driver) => {
    const { error } = await supabase
      .from('drivers')
      .update({ status: 'Pending Review', updated_at: new Date().toISOString() })
      .eq('id', driver.id)
    if (error) {
      showToast('Failed to update driver status', 'error')
      return
    }
    setDrivers((prev) =>
      prev.map((d) => (d.id === driver.id ? { ...d, status: 'Pending Review' } : d))
    )
    showToast(`Driver ${driver.name} moved to Pending Approval`, 'success')
  }

  const handleUpdateDriverDocStatus = async (driver, docKey, approved, reason) => {
    const existingDocs = driver.documents || {}
    const targetDoc = existingDocs[docKey] || { label: docKey, uploaded: true }
    const updatedDocs = {
      ...existingDocs,
      [docKey]: {
        ...targetDoc,
        uploaded: true,
        verified: approved,
        declined: !approved,
        reason: approved ? '' : reason,
      },
    }
    const { error } = await supabase
      .from('drivers')
      .update({ documents: updatedDocs, updated_at: new Date().toISOString() })
      .eq('id', driver.id)
    if (error) {
      showToast('Failed to update document status', 'error')
      return
    }
    setDrivers((prev) =>
      prev.map((d) => (d.id === driver.id ? { ...d, documents: updatedDocs } : d))
    )
    showToast(
      `${targetDoc.label || docKey} ${approved ? 'Approved' : 'Declined'}`,
      approved ? 'success' : 'error'
    )
  }

  const handleToggleDriverDuty = async (driver) => {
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

  const handleAddDriver = async (form) => {
    const id = `DRV${Date.now().toString().slice(-4)}`
    const isApproved = form.initialStatus === 'Verified'
    const record = {
      id,
      name: form.name.trim(),
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      dob: '01-01-1994',
      gender: 'Male',
      rating: 5.0,
      status: form.initialStatus,
      is_online: false,
      duty_mode: 'OFF DUTY',
      go_to_address: form.serviceLocation,
      vehicle_name: form.vehicleName,
      vehicle_number: form.vehicleNumber.trim() || 'MP09 NEW 108',
      vehicle_brand: form.vehicleBrand,
      vehicle_model: form.vehicleModel,
      odometer_km: 0,
      today_earnings: 0,
      wallet_balance: 500,
      total_incentives: 0,
      weekly_trips_count: 0,
      subscription_plan: 'Monthly Package',
      subscription_price: 5000,
      subscription_active: true,
      subscription_valid_till: '31 Dec 2026',
      outstation_automator: false,
      enabled_services: { mini_ambulance: true },
      documents: {
        drivingLicence: { label: 'Driving Licence', uploaded: true, verified: isApproved },
        rcBook: { label: 'RC Book', uploaded: true, verified: isApproved },
        insurance: { label: 'Insurance', uploaded: true, verified: isApproved },
        profilePhoto: { label: 'Profile Photo', uploaded: true, verified: isApproved },
        _adminMeta: { serviceLocation: form.serviceLocation, declinedReason: '' },
      },
      bank_details: {},
      updated_at: new Date().toISOString(),
    }

    const { error } = await supabase.from('drivers').upsert(record)
    if (error) {
      showToast('Failed to save driver in Supabase', 'error')
      return
    }
    setDrivers((prev) => [record, ...prev])
    showToast(`Driver ${record.name} added (${record.status})`, 'success')
  }

  const handleDeleteDriver = async (driver) => {
    const { error } = await supabase.from('drivers').delete().eq('id', driver.id)
    if (error) {
      showToast('Failed to delete driver', 'error')
      return
    }
    setDrivers((prev) => prev.filter((d) => d.id !== driver.id))
    showToast(`Driver ${driver.name} removed`, 'success')
  }

  const handleAssignDriverVehicle = async (driver, draft) => {
    const patch = {
      vehicle_name: draft.vehicleName,
      vehicle_number: draft.vehicleNumber.trim() || driver.vehicle_number,
      vehicle_brand: draft.vehicleBrand,
      vehicle_model: draft.vehicleModel,
      enabled_services: draft.enabledServices || {},
      updated_at: new Date().toISOString(),
    }
    setDrivers((prev) => prev.map((d) => (d.id === driver.id ? { ...d, ...patch } : d)))
    showToast(`Assigned ${patch.vehicle_name} (${patch.vehicle_number}) to ${driver.name}`, 'success')
    const { error } = await supabase.from('drivers').update(patch).eq('id', driver.id)
    if (error) {
      showToast('Saved locally (Supabase sync delayed)', 'info')
    }
  }

  const handleBlockDriverForRecharge = async (driver, reason) => {
    const existingDocs = driver.documents || {}
    const updatedDocs = {
      ...existingDocs,
      _adminMeta: {
        ...(existingDocs._adminMeta || {}),
        blocked: true,
        blockReason: reason || 'Monthly recharge pending',
        blockedAt: new Date().toISOString(),
      },
    }
    const patch = {
      status: 'Blocked',
      subscription_active: false,
      is_online: false,
      duty_mode: 'BLOCKED',
      documents: updatedDocs,
      updated_at: new Date().toISOString(),
    }
    const { error } = await supabase.from('drivers').update(patch).eq('id', driver.id)
    if (error) {
      showToast('Failed to block driver', 'error')
      return
    }
    setDrivers((prev) => prev.map((d) => (d.id === driver.id ? { ...d, ...patch } : d)))
    showToast(`Driver ${driver.name} blocked (No Recharge)`, 'error')
  }

  const handleUnblockAndRechargeDriver = async (driver) => {
    const existingDocs = driver.documents || {}
    const updatedDocs = {
      ...existingDocs,
      _adminMeta: {
        ...(existingDocs._adminMeta || {}),
        blocked: false,
        blockReason: '',
      },
    }
    const nextValid = new Date(Date.now() + 30 * 86400000).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    const patch = {
      status: 'Verified',
      subscription_active: true,
      subscription_valid_till: nextValid,
      duty_mode: 'OFF DUTY',
      documents: updatedDocs,
      updated_at: new Date().toISOString(),
    }
    const { error } = await supabase.from('drivers').update(patch).eq('id', driver.id)
    if (error) {
      showToast('Failed to unblock driver', 'error')
      return
    }
    setDrivers((prev) => prev.map((d) => (d.id === driver.id ? { ...d, ...patch } : d)))
    showToast(`Driver ${driver.name} marked Recharged & Unblocked!`, 'success')
  }

  const handleAdjustDriverWallet = async (driver, delta) => {
    const nextBalance = Number(driver.wallet_balance || 0) + Number(delta)
    const { error } = await supabase
      .from('drivers')
      .update({ wallet_balance: nextBalance, updated_at: new Date().toISOString() })
      .eq('id', driver.id)
    if (error) {
      showToast('Failed to update wallet', 'error')
      return
    }
    const txn = {
      id: `TXN-${Date.now().toString().slice(-5)}`,
      owner_type: 'driver',
      owner_id: driver.id,
      title: delta >= 0 ? 'Admin Wallet Credit' : 'Admin Wallet Deduction',
      txn_type: delta >= 0 ? 'credit' : 'debit',
      amount: Math.abs(delta),
      txn_date: 'Today',
    }
    await supabase.from('wallet_transactions').upsert(txn)
    setDrivers((prev) =>
      prev.map((d) => (d.id === driver.id ? { ...d, wallet_balance: nextBalance } : d))
    )
    setTransactions((prev) => [txn, ...prev])
    showToast(`Driver wallet updated to ₹${nextBalance}`, 'success')
  }

  const handleHandleWithdrawal = async (reqId, nextStatus, reason) => {
    const reqItem = (config.withdrawalRequests || []).find((w) => w.id === reqId)
    const nextRequests = (config.withdrawalRequests || []).map((w) =>
      w.id === reqId ? { ...w, status: nextStatus, reason } : w
    )
    await saveAdminConfig(
      { ...config, withdrawalRequests: nextRequests },
      `Withdrawal ${reqId} ${nextStatus}`
    )
    if (nextStatus === 'Approved' && reqItem) {
      const drv = drivers.find((d) => d.id === reqItem.driverId)
      if (drv) {
        await handleAdjustDriverWallet(drv, -Number(reqItem.amount || 0))
      }
    }
  }

  // Bookings & Customers Handlers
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

  const handleAssignDriverToBooking = async (bookingId, drv) => {
    const { error } = await supabase
      .from('customer_bookings')
      .update({
        driver_id: drv.id,
        driver_name: drv.name,
        driver_phone: drv.mobile,
        vehicle_number: drv.vehicle_number,
        status: 'Driver Assigned',
        updated_at: new Date().toISOString(),
      })
      .eq('id', bookingId)
    if (error) {
      showToast('Failed to assign driver', 'error')
      return
    }
    setCustomerBookings((prev) =>
      prev.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              driver_id: drv.id,
              driver_name: drv.name,
              driver_phone: drv.mobile,
              vehicle_number: drv.vehicle_number,
              status: 'Driver Assigned',
            }
          : b
      )
    )
    showToast(`Assigned ${drv.name} to booking ${bookingId}`, 'success')
  }

  const handleAdjustCustomerWallet = async (customer, amount) => {
    const nextBal = Number(customer.wallet_balance || 0) + Number(amount)
    const { error } = await supabase
      .from('customers')
      .update({ wallet_balance: nextBal, updated_at: new Date().toISOString() })
      .eq('id', customer.id)
    if (error) {
      showToast('Failed to credit customer wallet', 'error')
      return
    }
    const txn = {
      id: `TXN-${Date.now().toString().slice(-5)}`,
      owner_type: 'customer',
      owner_id: customer.id,
      title: 'Admin Wallet Top-Up',
      txn_type: 'credit',
      amount: Number(amount),
      txn_date: 'Today',
    }
    await supabase.from('wallet_transactions').upsert(txn)
    setCustomers((prev) =>
      prev.map((c) => (c.id === customer.id ? { ...c, wallet_balance: nextBal } : c))
    )
    setTransactions((prev) => [txn, ...prev])
    showToast(`Credited ₹${amount} to ${customer.name}`, 'success')
  }

  const handleAddCustomer = async (form) => {
    const digits = form.mobile.replace(/\D/g, '').slice(-10) || Date.now().toString().slice(-10)
    const record = {
      id: `CUST-${digits}`,
      name: form.name.trim(),
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      emergency_contact: '',
      location_label: form.address || 'Indore',
      pickup_address: form.address || '',
      drop_address: '',
      wallet_balance: 0,
      updated_at: new Date().toISOString(),
    }
    const { error } = await supabase.from('customers').upsert(record)
    if (error) {
      showToast('Failed to add customer', 'error')
      return
    }
    setCustomers((prev) => [record, ...prev])
    showToast(`Customer ${record.name} added`, 'success')
  }

  const handleUpdateAdminPassword = async (nextPass) => {
    const { error } = await supabase.from('admin_settings').upsert({
      key: 'admin_password',
      value: nextPass,
      updated_at: new Date().toISOString(),
    })
    if (error) {
      showToast('Failed to update password in Supabase', 'error')
      return
    }
    setAdminPassword(nextPass)
    showToast('Admin password updated in Supabase!', 'success')
  }

  const navGroups = useMemo(() => {
    const pendingDriversCount = drivers.filter((d) => getDriverApprovalStatus(d) === 'Pending').length
    const disapprovedDriversCount = drivers.filter(
      (d) => getDriverApprovalStatus(d) === 'Disapproved'
    ).length
    const bedCount = customerBookings.filter((b) => b.kind && b.kind !== 'Ambulance').length

    return [
      { id: 'dashboard', label: adminLang === 'hi' ? 'डैशबोर्ड' : 'Dashboard', icon: LayoutDashboard },
      {
        id: 'configurations',
        label: 'Configurations',
        icon: Cog,
        children: [
          { id: 'config_privileges', label: 'Privileges (Roles)' },
          { id: 'config_settings', label: 'System Settings' },
          { id: 'config_translations', label: 'Translations' },
        ],
      },
      {
        id: 'master_data',
        label: 'Master Data',
        icon: GitBranch,
        children: [
          { id: 'master_makes', label: 'Vehicle Make' },
          { id: 'master_models', label: 'Vehicle Model' },
          { id: 'master_countries', label: 'Country' },
          { id: 'master_driver_docs', label: 'Driver Needed Documents' },
          { id: 'master_owner_docs', label: 'Owner Needed Documents' },
          { id: 'master_fleet_docs', label: 'Fleet Needed Documents' },
          { id: 'master_rental_packages', label: 'Rental Package Type' },
          { id: 'master_banners', label: 'Banner Image' },
        ],
      },
      { id: 'service_locations', label: 'Service Locations', icon: MapPin },
      { id: 'hospitals_manage', label: `Hospitals & Rehab (${hospitals.length})`, icon: Building2 },
      {
        id: 'owners',
        label: 'Manage Owners',
        icon: Building2,
        children: [
          { id: 'owners_approved', label: 'Approved Owners' },
          { id: 'owners_pending', label: 'Pending / Disapproved' },
        ],
      },
      { id: 'manage_fleet', label: 'Manage Fleet', icon: Truck },
      { id: 'admins_list', label: 'Admins', icon: User },
      {
        id: 'trips',
        label: `Trip Requests (${customerBookings.length})`,
        icon: Map,
        children: [
          { id: 'trips_all', label: 'All / Ongoing Rides' },
          { id: 'trips_completed', label: 'Completed Rides' },
          { id: 'trips_scheduled', label: 'Scheduled Rides' },
          { id: 'trips_cancelled', label: 'Cancellation Rides' },
          { id: 'trips_beds', label: `Bed & Rehab (${bedCount})` },
        ],
      },
      { id: 'live_locations', label: 'Live Locations (Map)', icon: MapPin },
      { id: 'vehicle_types', label: 'Vehicle Types', icon: Car },
      { id: 'geofencing', label: 'Area / Zone Orders', icon: Globe },
      { id: 'fare_manager', label: 'Fare (All Vehicles)', icon: Landmark },
      { id: 'set_price', label: 'Set Price Rules', icon: Landmark },
      {
        id: 'drivers',
        label: `Drivers (${drivers.length})`,
        icon: UserCheck,
        badge: pendingDriversCount > 0 ? pendingDriversCount : null,
        children: [
          { id: 'drivers_approved', label: 'Approved Drivers' },
          {
            id: 'drivers_pending',
            label: `Approval Pending (${pendingDriversCount})`,
          },
          {
            id: 'drivers_disapproved',
            label: `Disapproved (${disapprovedDriversCount})`,
          },
          { id: 'drivers_blocked', label: 'Blocked / Recharge Due' },
          { id: 'drivers_docs', label: 'Driver Documents Queue' },
          { id: 'drivers_all', label: 'All Drivers List' },
          { id: 'drivers_ratings', label: 'Driver Ratings' },
          { id: 'drivers_withdrawals', label: 'Withdrawal Requests' },
          { id: 'drivers_negative', label: 'Negative Balance Drivers' },
        ],
      },
      { id: 'fleet_drivers', label: 'Fleet Drivers', icon: Gauge },
      {
        id: 'users',
        label: `User (${customers.length})`,
        icon: Users,
        children: [{ id: 'users_list', label: 'User Details' }],
      },
      { id: 'emergency_sos', label: 'Emergency Number', icon: PhoneCall },
      { id: 'chat', label: 'Chat', icon: MessageSquare },
      { id: 'promo_code', label: 'Promo Code', icon: Tag },
      { id: 'custom_notifications', label: 'Custom Notification', icon: Bell },
      { id: 'cancellation', label: 'Cancellation', icon: Ban },
      { id: 'complaints', label: 'Complaints', icon: Headphones },
      { id: 'reports', label: 'Report', icon: FileText },
    ]
  }, [adminLang, customerBookings, customers.length, drivers, hospitals.length])

  const selectNavView = (viewId, parentGroupId) => {
    setActiveView(viewId)
    if (parentGroupId) setExpandedGroup(parentGroupId)
    setMobileMenuOpen(false)
  }

  // Protected Login Screen
  if (!isAuthed) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-[#0B2559] to-slate-950 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-7 shadow-2xl border border-slate-200 space-y-6">
          <div className="flex flex-col items-center text-center">
            <SaiSevaLogo size="lg" />
            <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-800 text-xs font-bold">
              <Lock className="w-3.5 h-3.5 text-[#0B4DD8]" />
              Admin Control Panel • Protected Access
            </div>
            <p className="text-xs text-slate-500 mt-2">
              Sign in to manage Driver Approvals, Disapprovals, Bookings, Pricing &amp; Live Fleet
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Admin Username</label>
              <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 focus-within:border-[#0B4DD8]">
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
              <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 focus-within:border-[#0B4DD8]">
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
                  className="text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  {showPass ? 'Hide' : 'Show'}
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
              className="w-full py-3.5 rounded-xl bg-[#0B4DD8] hover:bg-blue-800 text-white font-bold text-sm shadow-md cursor-pointer"
            >
              Login to Admin Dashboard
            </button>
          </form>
        </div>
      </div>
    )
  }

  const appTheme = config.systemSettings.app
  const navBarBg = appTheme.navBarColor || '#0B4DD8'
  const sideBarBg = appTheme.sideBarColor || '#2a3042'
  const sideBarText = appTheme.sideBarTextColor || '#a2a5af'

  const activeSosCount = (config.sosAlerts || []).filter((s) => s.status !== 'Resolved').length
  const pendingDriversCount = drivers.filter((d) => getDriverApprovalStatus(d) === 'Pending').length

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto">
        {navGroups.map((group) => {
          const Icon = group.icon
          const hasChildren = Array.isArray(group.children) && group.children.length > 0
          const isGroupActive =
            activeView === group.id ||
            (hasChildren && group.children.some((c) => c.id === activeView))
          const isExpanded = expandedGroup === group.id

          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() => {
                  if (hasChildren) {
                    setExpandedGroup(isExpanded ? '' : group.id)
                  } else {
                    selectNavView(group.id)
                  }
                }}
                style={{
                  backgroundColor: isGroupActive && !hasChildren ? navBarBg : isExpanded ? navBarBg : 'transparent',
                  color: isGroupActive || isExpanded ? '#FFFFFF' : sideBarText,
                }}
                className="w-full px-3 py-2.5 rounded-md flex items-center justify-between text-[13px] font-medium transition hover:text-white cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{group.label}</span>}
                </span>
                {!sidebarCollapsed && (
                  <span className="flex items-center gap-1.5">
                    {group.badge && (
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                        {group.badge}
                      </span>
                    )}
                    {hasChildren &&
                      (isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 opacity-80" />
                      ))}
                  </span>
                )}
              </button>

              {hasChildren && isExpanded && !sidebarCollapsed && (
                <div className="bg-black/20 rounded-md my-1 py-1 space-y-0.5">
                  {group.children.map((child) => {
                    const childActive = activeView === child.id
                    return (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => selectNavView(child.id, group.id)}
                        className={`w-full pl-8 pr-3 py-2 text-left text-[12px] flex items-center gap-2 transition cursor-pointer ${
                          childActive
                            ? 'text-white font-bold bg-white/10'
                            : 'text-slate-300/80 hover:text-white'
                        }`}
                      >
                        <CircleDot className="w-2.5 h-2.5 shrink-0 opacity-75" />
                        <span className="truncate">{child.label}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      <div className="p-3 border-t border-white/10">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-2 px-3 rounded-lg text-rose-300 hover:bg-rose-500/20 flex items-center gap-2 text-xs font-bold cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!sidebarCollapsed && <span>Logout Admin</span>}
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900 flex flex-col">
      {/* Top Royal Blue Header Bar (Video Style) */}
      <header
        style={{ backgroundColor: navBarBg }}
        className="sticky top-0 z-40 h-14 text-white flex items-center justify-between px-2.5 sm:px-5 gap-1.5 shadow-md"
      >
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 1024) setMobileMenuOpen((v) => !v)
              else setSidebarCollapsed((v) => !v)
            }}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer shrink-0"
            title="Toggle Navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/15 flex items-center justify-center font-extrabold text-lime-300 text-xs shrink-0">
              SS
            </div>
            <span className="font-display font-bold text-xs sm:text-base tracking-tight truncate max-w-[110px] sm:max-w-xs">
              {appTheme.appName}
            </span>
          </div>

          <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold">
            <Database className="w-3 h-3 text-lime-300" />
            SUPABASE LIVE
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              fetchAllSupabaseData(false)
            }}
            className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{loading ? 'Syncing...' : 'Sync'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              selectNavView(pendingDriversCount > 0 ? 'drivers_pending' : 'custom_notifications', 'drivers')
            }
            className="relative p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
            title="Pending Approvals & Notifications"
          >
            <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            {pendingDriversCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold flex items-center justify-center">
                {pendingDriversCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => selectNavView('emergency_sos')}
            className="px-2 sm:px-3 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] sm:text-xs font-extrabold shadow-xs cursor-pointer inline-flex items-center gap-1"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>
              SOS<span className="hidden sm:inline"> Request</span>
              {activeSosCount > 0 ? ` (${activeSosCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAdminLang((l) => (l === 'en' ? 'hi' : 'en'))}
            className="hidden min-[380px]:inline-block px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
            title="Switch Language"
          >
            {adminLang.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={() => selectNavView('admins_list')}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer shrink-0"
            title="Admin Profile & Password"
          >
            <User className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Desktop Dark Sidebar */}
        <aside
          style={{ backgroundColor: sideBarBg }}
          className={`hidden lg:flex lg:flex-col shrink-0 transition-all duration-200 ${
            sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          {renderSidebarContent()}
        </aside>

        {/* Mobile Slide-Over Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside
              style={{ backgroundColor: sideBarBg }}
              className="relative w-64 max-w-[80vw] h-full flex flex-col z-10 shadow-2xl"
            >
              <div className="p-3 border-b border-white/10 flex items-center justify-between text-white">
                <span className="font-bold text-sm">{appTheme.appName}</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 rounded hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Main Workspace Area */}
        <main className="flex-1 min-w-0 p-3 sm:p-6 overflow-x-clip">
          <div className="max-w-7xl mx-auto space-y-5">
            {activeView === 'dashboard' && (
              <AdminDashboardView
                drivers={drivers}
                customers={customers}
                customerBookings={customerBookings}
                driverTrips={driverTrips}
                config={config}
                onNavigate={(viewId) => {
                  const group = navGroups.find((g) =>
                    g.children?.some((c) => c.id === viewId)
                  )
                  selectNavView(viewId, group?.id)
                }}
                onResolveSos={(alertId) =>
                  saveAdminConfig(
                    {
                      ...config,
                      sosAlerts: (config.sosAlerts || []).map((a) =>
                        a.id === alertId ? { ...a, status: 'Resolved' } : a
                      ),
                    },
                    'SOS alert resolved'
                  )
                }
                onUpdateBookingStatus={updateBookingStatus}
                onApproveDriver={handleApproveDriver}
              />
            )}

            {activeView.startsWith('drivers_') && (
              <AdminDriversSection
                subView={activeView}
                drivers={drivers}
                driverTrips={driverTrips}
                customerBookings={customerBookings}
                transactions={transactions}
                config={config}
                portalAuthAccounts={portalAuthAccounts}
                onNavigate={(viewId) => selectNavView(viewId, 'drivers')}
                onApproveDriver={handleApproveDriver}
                onDisapproveDriver={handleDisapproveDriver}
                onMarkPendingDriver={handleMarkPendingDriver}
                onUpdateDriverDocStatus={handleUpdateDriverDocStatus}
                onToggleDriverDuty={handleToggleDriverDuty}
                onAddDriver={handleAddDriver}
                onAssignDriverVehicle={handleAssignDriverVehicle}
                onBlockDriverForRecharge={handleBlockDriverForRecharge}
                onUnblockAndRechargeDriver={handleUnblockAndRechargeDriver}
                onAdjustDriverWallet={handleAdjustDriverWallet}
                onDeleteDriver={handleDeleteDriver}
                onHandleWithdrawal={handleHandleWithdrawal}
              />
            )}

            {activeView.startsWith('config_') && (
              <AdminConfigurationsSection
                subView={activeView}
                config={config}
                onSaveConfig={saveAdminConfig}
                showToast={showToast}
              />
            )}

            {activeView.startsWith('master_') && (
              <AdminMasterDataSection
                subView={activeView}
                config={config}
                onSaveConfig={saveAdminConfig}
              />
            )}

            {!activeView.startsWith('dashboard') &&
              !activeView.startsWith('drivers_') &&
              !activeView.startsWith('config_') &&
              !activeView.startsWith('master_') && (
                <AdminTripsAndUsersSection
                  subView={activeView}
                  drivers={drivers}
                  customers={customers}
                  customerBookings={customerBookings}
                  transactions={transactions}
                  portalAuthAccounts={portalAuthAccounts}
                  config={{
                    ...config,
                    __runtimeHospitals: {
                      hospitals,
                      hospitalRequests,
                      onApproveHospital: async (h) => {
                        const updated = await saveHospitalAccounts(
                          hospitals.map((x) =>
                            x.id === h.id
                              ? { ...x, approvalStatus: 'Approved', declinedReason: '' }
                              : x
                          )
                        )
                        setHospitals(updated)
                        showToast(`Hospital ${h.name} Approved!`, 'success')
                      },
                      onDisapproveHospital: async (h, reason) => {
                        const updated = await saveHospitalAccounts(
                          hospitals.map((x) =>
                            x.id === h.id
                              ? { ...x, approvalStatus: 'Disapproved', declinedReason: reason }
                              : x
                          )
                        )
                        setHospitals(updated)
                        showToast(`Hospital ${h.name} Disapproved`, 'error')
                      },
                      onUpdateHospital: async (updatedHosp) => {
                        const updated = await saveHospitalAccounts(
                          hospitals.map((x) => (x.id === updatedHosp.id ? { ...x, ...updatedHosp } : x))
                        )
                        setHospitals(updated)
                        showToast(
                          `Updated ${updatedHosp.name} (Comm: ${updatedHosp.commissionPct ?? 0}% + ₹${updatedHosp.commissionFixed ?? 0} Fixed)`,
                          'success'
                        )
                      },
                    },
                  }}
                  onSaveConfig={saveAdminConfig}
                  onUpdateBookingStatus={updateBookingStatus}
                  onAssignDriverToBooking={handleAssignDriverToBooking}
                  onAdjustCustomerWallet={handleAdjustCustomerWallet}
                  onAddCustomer={handleAddCustomer}
                  onAddAdmin={(adm) =>
                    saveAdminConfig(
                      {
                        ...config,
                        subAdmins: [
                          ...(config.subAdmins || []),
                          {
                            id: `ADM-${Date.now().toString().slice(-3)}`,
                            ...adm,
                            location: 'All India',
                            status: 'Active',
                          },
                        ],
                      },
                      `Admin ${adm.name} added`
                    )
                  }
                  adminPassword={adminPassword}
                  onUpdateAdminPassword={handleUpdateAdminPassword}
                  showToast={showToast}
                />
              )}
          </div>
        </main>
      </div>

      {toast && (
        <div className="fixed top-16 right-5 z-[60] max-w-xs">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2 ${
              toast.type === 'error' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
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
