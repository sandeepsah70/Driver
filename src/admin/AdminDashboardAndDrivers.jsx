import React, { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Ban,
  BarChart3,
  Car,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  FileText,
  Filter,
  Inbox,
  MapPin,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Wallet,
  X,
  XCircle,
} from 'lucide-react'
import { DriverAvatar } from '../components/BrandAssets'
import { CityMap } from '../components/CityMap'
import {
  formatINR,
  getDriverApprovalStatus,
  getDriverDocEntries,
  getDriverMeta,
} from './adminConfig'

function SimpleLineChart({ labels, series, color = '#6366F1', height = 170 }) {
  const maxVal = Math.max(1, ...series)
  const w = 440
  const h = height
  const padX = 32
  const padY = 20
  const innerW = w - padX * 2
  const innerH = h - padY * 2

  const points = series.map((val, i) => {
    const x = padX + (series.length <= 1 ? innerW / 2 : (i / (series.length - 1)) * innerW)
    const y = padY + innerH - (val / maxVal) * innerH
    return { x, y, val }
  })

  const pathD = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')
  const areaD =
    points.length > 0
      ? `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${padY + innerH} L ${points[0].x.toFixed(1)} ${padY + innerH} Z`
      : ''

  return (
    <svg viewBox={`0 0 ${w} ${h + 24}`} className="w-full h-auto overflow-visible">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padY + innerH * (1 - t)
        return (
          <g key={t}>
            <line x1={padX} y1={y} x2={w - padX} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
            <text x={padX - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#94A3B8">
              {Math.round(maxVal * t)}
            </text>
          </g>
        )
      })}
      {areaD && <path d={areaD} fill={color} fillOpacity="0.10" />}
      {pathD && <path d={pathD} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" />}
      {points.map((p, idx) => (
        <g key={idx}>
          <circle cx={p.x} cy={p.y} r="4" fill="#FFFFFF" stroke={color} strokeWidth="2.2" />
          <text x={p.x} y={h + 10} textAnchor="middle" fontSize="9" fill="#64748B">
            {labels[idx]}
          </text>
        </g>
      ))}
    </svg>
  )
}

function matchesPeriod(record, period, fromDate, toDate) {
  if (period === 'all') return true
  const rawDate = record?.created_at || record?.updated_at
  const dt = rawDate ? new Date(rawDate) : new Date()
  const now = new Date()
  const label = String(record?.date_label || '').toLowerCase()

  if (period === 'today') {
    if (label.includes('today')) return true
    return (
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate()
    )
  }
  if (period === 'tomorrow') {
    if (label.includes('tomorrow') || label.includes('schedule')) return true
    const st = String(record?.status || '').toLowerCase()
    return st !== 'completed' && st !== 'cancelled'
  }
  if (period === 'this_month') {
    return dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth()
  }
  if (period === 'last_month') {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    return dt.getFullYear() === prev.getFullYear() && dt.getMonth() === prev.getMonth()
  }
  if (period === 'custom') {
    if (fromDate) {
      const f = new Date(fromDate)
      f.setHours(0, 0, 0, 0)
      if (dt < f) return false
    }
    if (toDate) {
      const t = new Date(toDate)
      t.setHours(23, 59, 59, 999)
      if (dt > t) return false
    }
    return true
  }
  return true
}

export function AdminDashboardView({
  drivers,
  customers,
  customerBookings,
  driverTrips,
  hospitals = [],
  hospitalRequests = [],
  config,
  onNavigate,
  onResolveSos,
  onUpdateBookingStatus,
  onApproveDriver,
}) {
  const [tripPeriod, setTripPeriod] = useState('today') // 'today' | 'tomorrow' | 'this_month' | 'last_month' | 'custom' | 'all'
  const [tripFromDate, setTripFromDate] = useState('')
  const [tripToDate, setTripToDate] = useState('')
  const [selectedCustomerId, setSelectedCustomerId] = useState('all')

  const [cancelPeriod, setCancelPeriod] = useState('this_month')
  const [cancelFromDate, setCancelFromDate] = useState('')
  const [cancelToDate, setCancelToDate] = useState('')

  const approvedDrivers = drivers.filter((d) => getDriverApprovalStatus(d) === 'Approved')
  const pendingDrivers = drivers.filter((d) => getDriverApprovalStatus(d) === 'Pending')
  const disapprovedDrivers = drivers.filter((d) => getDriverApprovalStatus(d) === 'Disapproved')

  const approvedPct = drivers.length ? ((approvedDrivers.length / drivers.length) * 100).toFixed(2) : '0.00'
  const pendingPct = drivers.length ? ((pendingDrivers.length / drivers.length) * 100).toFixed(2) : '0.00'

  const commissionPct = config.pricingRules?.[0]?.adminCommissionPct ?? 10
  const hospitalCommissionPct = config.systemSettings?.app?.hospitalCommissionPct ?? 5

  const filteredPeriodBookings = useMemo(() => {
    return customerBookings.filter((b) => {
      if (selectedCustomerId !== 'all' && b.customer_id !== selectedCustomerId) return false
      return matchesPeriod(b, tripPeriod, tripFromDate, tripToDate)
    })
  }, [customerBookings, selectedCustomerId, tripPeriod, tripFromDate, tripToDate])

  const activeBookings = customerBookings.filter((b) => b.status !== 'Cancelled')
  const periodActiveBookings = filteredPeriodBookings.filter((b) => b.status !== 'Cancelled')
  const periodCompleted = filteredPeriodBookings.filter((b) => b.status === 'Completed')
  const periodCancelled = filteredPeriodBookings.filter((b) => b.status === 'Cancelled')
  const periodScheduled = filteredPeriodBookings.filter(
    (b) => b.status !== 'Completed' && b.status !== 'Cancelled'
  )

  const cancelledBookingsAll = customerBookings.filter((b) => b.status === 'Cancelled')
  const cancelledBookings = useMemo(() => {
    return cancelledBookingsAll.filter((b) =>
      matchesPeriod(b, cancelPeriod, cancelFromDate, cancelToDate)
    )
  }, [cancelledBookingsAll, cancelPeriod, cancelFromDate, cancelToDate])

  const scheduledBookings = customerBookings.filter(
    (b) => b.status !== 'Completed' && b.status !== 'Cancelled'
  )

  const sumByMode = (list) => {
    let total = 0
    let cash = 0
    let wallet = 0
    let online = 0
    list.forEach((b) => {
      const fare = Number(b.fare || 0)
      total += fare
      const m = String(b.payment_mode || b.payment_scheme || 'Cash').toLowerCase()
      if (m.includes('wallet')) wallet += fare
      else if (m.includes('upi') || m.includes('card') || m.includes('online') || m.includes('razor'))
        online += fare
      else cash += fare
    })
    return { total, cash, wallet, online }
  }

  const todayFin = sumByMode(periodActiveBookings)
  const overallBookingFin = sumByMode(activeBookings)
  const driverTripsSum = driverTrips.reduce((s, t) => s + Number(t.fare || 0), 0)
  const overallTotal = Math.max(overallBookingFin.total, driverTripsSum)
  const adminCommissionTotal = Math.round((overallTotal * commissionPct) / 100)
  const hospitalCommissionTotal = Math.round((overallTotal * hospitalCommissionPct) / 100)
  const driverEarningsTotal = Math.max(0, overallTotal - adminCommissionTotal - hospitalCommissionTotal)

  const todayCommission = Math.round((todayFin.total * commissionPct) / 100)
  const todayHospitalCommission = Math.round((todayFin.total * hospitalCommissionPct) / 100)
  const todayDriverNet = Math.max(0, todayFin.total - todayCommission - todayHospitalCommission)

  const activeSos = (config.sosAlerts || []).filter((s) => s.status !== 'Resolved')

  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul']
  const earningsSeries = useMemo(() => {
    const base = Math.max(0, Math.round(overallTotal / 7))
    return [
      Math.round(base * 0.4),
      Math.round(base * 0.6),
      Math.round(base * 0.75),
      Math.round(base * 0.85),
      Math.round(base * 1.1),
      Math.round(base * 1.3),
      overallTotal,
    ]
  }, [overallTotal])

  const cancelSeries = [0, 0, 0, 0, 0, Math.max(0, cancelledBookings.length - 1), cancelledBookings.length]

  const cancelledByUser = cancelledBookings.filter((b) =>
    String(b.driver_name || '').toLowerCase().includes('customer') || !b.driver_id
  ).length
  const cancelledByDriver = Math.max(0, cancelledBookings.length - cancelledByUser)

  return (
    <div className="space-y-5">
      {/* Top 4 KPI Cards (Video Style) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="relative overflow-hidden bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-emerald-100/50" />
          <div className="text-xs font-semibold text-slate-600">Drivers Registered</div>
          <div className="text-3xl font-extrabold text-amber-500 mt-2">{drivers.length}</div>
          <button
            type="button"
            onClick={() => onNavigate('drivers_all')}
            className="mt-3 text-xs font-bold text-slate-600 hover:text-blue-700 cursor-pointer inline-flex items-center gap-1"
          >
            See All ›
          </button>
        </div>

        <div className="relative overflow-hidden bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-cyan-100/60" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Drivers Approved</span>
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-extrabold">
              {approvedPct}%
            </span>
          </div>
          <div className="text-3xl font-extrabold text-cyan-500 mt-2">{approvedDrivers.length}</div>
          <button
            type="button"
            onClick={() => onNavigate('drivers_approved')}
            className="mt-3 text-xs font-bold text-slate-600 hover:text-blue-700 cursor-pointer inline-flex items-center gap-1"
          >
            See All ›
          </button>
        </div>

        <div className="relative overflow-hidden bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-sky-100/60" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Drivers Waiting For Approval</span>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold">
              {pendingPct}%
            </span>
          </div>
          <div className="text-3xl font-extrabold text-amber-500 mt-2">
            {pendingDrivers.length}
            {disapprovedDrivers.length > 0 && (
              <span className="ml-2 text-xs font-bold text-rose-600">
                ({disapprovedDrivers.length} Disapproved)
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('drivers_pending')}
            className="mt-3 text-xs font-bold text-slate-600 hover:text-blue-700 cursor-pointer inline-flex items-center gap-1"
          >
            See All ›
          </button>
        </div>

        <div className="relative overflow-hidden bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-rose-100/50" />
          <div className="text-xs font-semibold text-slate-600">Users Registered</div>
          <div className="text-3xl font-extrabold text-rose-500 mt-2">{customers.length}</div>
          <button
            type="button"
            onClick={() => onNavigate('users_list')}
            className="mt-3 text-xs font-bold text-slate-600 hover:text-blue-700 cursor-pointer inline-flex items-center gap-1"
          >
            See All ›
          </button>
        </div>
      </div>

      {/* Live Real-Time Bed Applications, Ambulance Fleet & Driver Booking Assignment Control */}
      {(() => {
        const bedOnlyReqs = (hospitalRequests || []).filter((r) => r.kind !== 'Ambulance Order')
        const pendingBeds = bedOnlyReqs.filter((r) => r.status === 'Waiting' || r.status === 'Pending')
        const acceptedBeds = bedOnlyReqs.filter(
          (r) =>
            r.status === 'Accepted' ||
            r.status === 'Admitted' ||
            r.status === 'Bed Confirmed' ||
            r.otpVerified
        )
        const rejectedBeds = bedOnlyReqs.filter((r) => r.status === 'Rejected')

        const ambulanceBookings = (customerBookings || []).filter(
          (b) => !b.kind || b.kind === 'Ambulance' || b.kind === 'Hospital Ambulance'
        )
        const activeAssignedBookings = ambulanceBookings.filter((b) => {
          const st = String(b.status || '').trim()
          const stg = String(b.stage || '').trim()
          return (
            b.driver_id &&
            b.driver_id !== 'PENDING' &&
            !['Completed', 'Cancelled', 'Rejected'].includes(st) &&
            !['completed', 'cancelled'].includes(stg)
          )
        })
        const bookedDriverIds = new Set(activeAssignedBookings.map((b) => String(b.driver_id)))
        const bookedVehSet = new Set(
          activeAssignedBookings
            .map((b) => String(b.vehicle_number || b.vehicle_name || '').toLowerCase())
            .filter(Boolean)
        )
        const fleetPool =
          drivers.length > 0
            ? drivers.map((d) => ({
                id: d.id,
                driverName: d.name,
                vehicleName: d.vehicle_name || 'Ambulance',
                vehicleNumber: d.vehicle_number || d.id,
                isBooked:
                  bookedDriverIds.has(String(d.id)) ||
                  (d.vehicle_number && bookedVehSet.has(String(d.vehicle_number).toLowerCase())),
              }))
            : (config.fleetVehicles || []).slice(0, 12).map((fv) => ({
                id: fv.id,
                driverName: fv.assignedDriver || 'Fleet Partner',
                vehicleName: fv.vehicleName,
                vehicleNumber: fv.vehicleNumber,
                isBooked: bookedVehSet.has(String(fv.vehicleNumber).toLowerCase()),
              }))
        const availableVehicles = fleetPool.filter((v) => !v.isBooked)
        const bookedVehicles = fleetPool.filter((v) => v.isBooked)

        return (
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base text-slate-900">
                  Real-Time Hospital Bed &amp; Ambulance Live Control
                </h2>
                <p className="text-xs text-slate-500">
                  Live Bed Applications, Available/Booked Vehicles, Hospital Beds &amp; Active Driver Locks
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold">
                Real-Time Sync Active
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <div className="text-[10px] font-bold text-blue-700">Bed Applications</div>
                <div className="text-xl font-extrabold text-blue-950 mt-0.5">{bedOnlyReqs.length}</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-[10px] font-bold text-amber-700">Beds Pending</div>
                <div className="text-xl font-extrabold text-amber-900 mt-0.5">{pendingBeds.length}</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-[10px] font-bold text-emerald-700">Beds Accepted</div>
                <div className="text-xl font-extrabold text-emerald-900 mt-0.5">{acceptedBeds.length}</div>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <div className="text-[10px] font-bold text-rose-700">Beds Rejected</div>
                <div className="text-xl font-extrabold text-rose-900 mt-0.5">{rejectedBeds.length}</div>
              </div>
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                <div className="text-[10px] font-bold text-indigo-700">Ambulance Bookings</div>
                <div className="text-xl font-extrabold text-indigo-950 mt-0.5">{ambulanceBookings.length}</div>
              </div>
              <div className="p-3 rounded-xl bg-teal-50 border border-teal-200">
                <div className="text-[10px] font-bold text-teal-700">Vehicles Available</div>
                <div className="text-xl font-extrabold text-teal-900 mt-0.5">{availableVehicles.length}</div>
              </div>
              <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                <div className="text-[10px] font-bold text-purple-700">Vehicles Booked</div>
                <div className="text-xl font-extrabold text-purple-900 mt-0.5">{bookedVehicles.length}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
              {/* Available vs Booked Vehicles */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                <div className="font-extrabold text-slate-800 flex items-center justify-between">
                  <span>Live Vehicles Availability</span>
                  <span className="text-[10px] text-emerald-700">
                    {availableVehicles.length} Free / {bookedVehicles.length} Booked
                  </span>
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                  {fleetPool.slice(0, 10).map((v) => (
                    <div key={v.id} className="py-1.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{v.vehicleName}</div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {v.vehicleNumber} • {v.driverName}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                          v.isBooked
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {v.isBooked ? 'Booked' : 'Available'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hospital-Wise Available Beds */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                <div className="font-extrabold text-slate-800 flex items-center justify-between">
                  <span>Hospital Bed Availability</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('hospitals_manage')}
                    className="text-[10px] text-blue-700 hover:underline cursor-pointer"
                  >
                    Manage →
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                  {(hospitals || []).slice(0, 8).map((h) => {
                    const totalBeds =
                      Number(h.icuBeds || 0) +
                      Number(h.oxygenBeds || 0) +
                      Number(h.generalBeds || 0)
                    return (
                      <div key={h.id} className="py-1.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{h.name}</div>
                          <div className="text-[10px] text-slate-500">
                            ICU: {h.icuBeds} • O₂: {h.oxygenBeds} • Gen: {h.generalBeds}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[10px] font-extrabold shrink-0">
                          {totalBeds} Beds
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Active Driver -> Booking Assignment */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                <div className="font-extrabold text-slate-800 flex items-center justify-between">
                  <span>Driver → Active Booking Lock</span>
                  <span className="text-[10px] text-purple-700">
                    {activeAssignedBookings.length} Active
                  </span>
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                  {activeAssignedBookings.length === 0 ? (
                    <div className="py-6 text-center text-slate-400 text-[11px]">
                      All online drivers are currently free &amp; available.
                    </div>
                  ) : (
                    activeAssignedBookings.map((b) => (
                      <div key={b.id} className="py-1.5 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 truncate">
                            {b.driver_name} ({b.vehicle_number || b.driver_id})
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                            {b.status}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {b.id}: {b.pickup} → {b.drop_location}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Drivers Waiting For Approval Quick Queue on Overview */}
      {pendingDrivers.length > 0 && (
        <div className="bg-white rounded-xl border-2 border-amber-300 p-5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Drivers Waiting For Approval ({pendingDrivers.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('drivers_pending')}
              className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
            >
              Open Full Approval Queue →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingDrivers.slice(0, 4).map((d) => (
              <div
                key={d.id}
                className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {d.name} ({d.vehicle_name || 'Ambulance'})
                  </div>
                  <div className="text-slate-600">
                    {d.mobile} • {d.vehicle_number || d.id}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {onApproveDriver && (
                    <button
                      type="button"
                      onClick={() => onApproveDriver(d)}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Approve
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('drivers_docs')}
                    className="px-2.5 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                  >
                    Docs
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Notified SOS Card */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-base text-slate-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600" />
            Notified SOS
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('emergency_sos')}
            className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
          >
            Manage SOS Numbers →
          </button>
        </div>

        {activeSos.length === 0 ? (
          <div className="py-8 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
              <Inbox className="w-8 h-8" />
            </div>
            <div className="text-sm font-semibold text-slate-600">No Data Found</div>
            <div className="text-xs text-slate-400 mt-0.5">
              Active emergency SOS alerts from drivers or patients will appear here immediately.
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeSos.map((alert) => (
              <div
                key={alert.id}
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="text-xs">
                  <div className="font-extrabold text-red-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    {alert.senderName} ({alert.senderType}) • {alert.phone}
                  </div>
                  <div className="text-red-700 mt-0.5">
                    Location: {alert.location} • {alert.time}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onResolveSos(alert.id)}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  Mark Resolved
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Today / Period Trips + Financials (Today, Tomorrow, Last Month, This Month, Custom Date, Customer Filter) */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-bold text-base text-slate-800">
            Trips &amp; Earnings Overview
          </h2>
          <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 rounded-xs bg-indigo-500 inline-block" /> Completed ({periodCompleted.length})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 rounded-xs bg-rose-500 inline-block" /> Cancelled ({periodCancelled.length})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 rounded-xs bg-cyan-500 inline-block" /> Scheduled ({periodScheduled.length})
            </span>
          </div>
        </div>

        {/* Period & Customer Filter Bar */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
          {[
            { id: 'today', label: 'Today' },
            { id: 'tomorrow', label: 'Tomorrow / Scheduled' },
            { id: 'this_month', label: 'This Month' },
            { id: 'last_month', label: 'Last Month' },
            { id: 'all', label: 'All Time' },
            { id: 'custom', label: 'Custom Date' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTripPeriod(opt.id)}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                tripPeriod === opt.id
                  ? 'bg-[#0B4DD8] text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}

          {tripPeriod === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={tripFromDate}
                onChange={(e) => setTripFromDate(e.target.value)}
                className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
              />
              <span>to</span>
              <input
                type="date"
                value={tripToDate}
                onChange={(e) => setTripToDate(e.target.value)}
                className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
              />
            </div>
          )}

          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="ml-auto px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700"
          >
            <option value="all">All Customers ({customers.length})</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                Customer: {c.name} ({c.mobile})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5">
            <SimpleLineChart
              labels={['Completed', 'Scheduled', 'Cancelled', 'Total']}
              series={[
                periodCompleted.length,
                periodScheduled.length,
                periodCancelled.length,
                filteredPeriodBookings.length,
              ]}
              color="#6366F1"
              height={150}
            />
          </div>
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Period Earnings', val: formatINR(todayFin.total), bg: 'bg-indigo-600' },
              { label: 'By Cash', val: formatINR(todayFin.cash), bg: 'bg-rose-500' },
              { label: 'By Wallet', val: formatINR(todayFin.wallet), bg: 'bg-cyan-500' },
              { label: 'By Card/Online', val: formatINR(todayFin.online), bg: 'bg-violet-600' },
              { label: 'Driver Earnings', val: formatINR(todayDriverNet), bg: 'bg-teal-500' },
              { label: `Admin Comm. (${commissionPct}%)`, val: formatINR(todayCommission), bg: 'bg-pink-600' },
              { label: `Hospital Comm. (${hospitalCommissionPct}%)`, val: formatINR(todayHospitalCommission), bg: 'bg-amber-500' },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center gap-3"
              >
                <div className={`w-10 h-10 rounded-lg ${item.bg} text-white flex items-center justify-center shrink-0`}>
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 truncate">{item.val}</div>
                  <div className="text-[11px] font-semibold text-slate-500 truncate">{item.label}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Overall Earnings */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
        <h2 className="font-display font-bold text-base text-slate-800">Overall Earnings</h2>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-6">
            <SimpleLineChart labels={monthLabels} series={earningsSeries} color="#6366F1" height={170} />
          </div>
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-slate-900">{formatINR(overallTotal)}</div>
                <div className="text-[11px] text-slate-500 font-semibold">Overall Earnings</div>
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-600">By Cash</span>
                <span className="text-indigo-700">{formatINR(overallBookingFin.cash)}</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-indigo-500" style={{ width: '65%' }} />
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-600">By Wallet</span>
                <span className="text-cyan-700">{formatINR(overallBookingFin.wallet)}</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-cyan-500" style={{ width: '25%' }} />
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-600">By Card/Online</span>
                <span className="text-violet-700">{formatINR(overallBookingFin.online)}</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-violet-500" style={{ width: '30%' }} />
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-500 text-white flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-slate-900">{formatINR(adminCommissionTotal)}</div>
                <div className="text-[11px] text-slate-500 font-semibold">Admin Commission ({commissionPct}%)</div>
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-teal-500 text-white flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-slate-900">{formatINR(driverEarningsTotal)}</div>
                <div className="text-[11px] text-slate-500 font-semibold">Driver Earnings</div>
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center gap-3 sm:col-span-2">
              <div className="w-10 h-10 rounded-lg bg-amber-500 text-white flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  {formatINR(hospitalCommissionTotal)}
                </div>
                <div className="text-[11px] text-slate-500 font-semibold">
                  Hospital Commission ({hospitalCommissionPct}%)
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Cancellation Chart (with Today / Month / Custom Date + Customer vs Driver Details) */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-base text-slate-800">
            Cancellation Chart &amp; Who Cancelled
          </h2>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {[
              { id: 'today', label: 'Today' },
              { id: 'this_month', label: 'Full Month' },
              { id: 'last_month', label: 'Last Month' },
              { id: 'all', label: 'All' },
              { id: 'custom', label: 'Custom Date' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCancelPeriod(p.id)}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                  cancelPeriod === p.id
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
            {cancelPeriod === 'custom' && (
              <div className="flex items-center gap-1">
                <input
                  type="date"
                  value={cancelFromDate}
                  onChange={(e) => setCancelFromDate(e.target.value)}
                  className="px-2 py-1 rounded border border-slate-300 text-xs"
                />
                <span>-</span>
                <input
                  type="date"
                  value={cancelToDate}
                  onChange={(e) => setCancelToDate(e.target.value)}
                  className="px-2 py-1 rounded border border-slate-300 text-xs"
                />
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-6">
            <SimpleLineChart labels={monthLabels} series={cancelSeries} color="#F43F5E" height={160} />
          </div>
          <div className="lg:col-span-6 grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-indigo-500 text-white">
              <div className="text-2xl font-extrabold">{cancelledBookings.length}</div>
              <div className="text-xs font-semibold opacity-90 mt-1">Total Request Cancelled</div>
            </div>
            <div className="p-4 rounded-xl bg-blue-600 text-white">
              <div className="text-2xl font-extrabold">0</div>
              <div className="text-xs font-semibold opacity-90 mt-1">Cancelled Due To No Drivers</div>
            </div>
            <div className="p-4 rounded-xl bg-cyan-500 text-white">
              <div className="text-2xl font-extrabold">{cancelledByUser}</div>
              <div className="text-xs font-semibold opacity-90 mt-1">Cancelled By User</div>
            </div>
            <div className="p-4 rounded-xl bg-rose-500 text-white">
              <div className="text-2xl font-extrabold">{cancelledByDriver}</div>
              <div className="text-xs font-semibold opacity-90 mt-1">Cancelled By Driver</div>
            </div>
          </div>
        </div>

        {/* Who Cancelled List (Customer vs Driver) */}
        <div className="overflow-x-auto pt-2">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3">Booking ID</th>
                <th className="py-2 px-3">Cancelled By</th>
                <th className="py-2 px-3">Customer</th>
                <th className="py-2 px-3">Driver</th>
                <th className="py-2 px-3">Reason / Note</th>
                <th className="py-2 px-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cancelledBookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-5 text-center text-slate-400">
                    No cancelled bookings in selected date range
                  </td>
                </tr>
              ) : (
                cancelledBookings.map((b) => {
                  const byDriver =
                    b.driver_id && !String(b.payment_mode || '').toLowerCase().includes('user')
                  return (
                    <tr key={b.id}>
                      <td className="py-2.5 px-3 font-bold">{b.id}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            byDriver
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-cyan-100 text-cyan-800'
                          }`}
                        >
                          {byDriver ? 'Driver' : 'Customer / User'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold">{b.customer_name}</td>
                      <td className="py-2.5 px-3">{b.driver_name || '—'}</td>
                      <td className="py-2.5 px-3 text-slate-500">{b.payment_mode || 'Cancelled'}</td>
                      <td className="py-2.5 px-3 text-slate-500">{b.date_label || 'Today'}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ongoing Trip Info */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-slate-800">Ongoing Trip Info</h2>
          <button
            type="button"
            onClick={() => onNavigate('trips_all')}
            className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
          >
            View All Trip Requests →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#3f4756] text-white">
                <th className="px-4 py-2.5 font-bold rounded-l-md">Vehicle No / Type</th>
                <th className="px-4 py-2.5 font-bold">Pickup Details</th>
                <th className="px-4 py-2.5 font-bold">Drop Details</th>
                <th className="px-4 py-2.5 font-bold">Trip Status</th>
                <th className="px-4 py-2.5 font-bold rounded-r-md">Trip Request</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scheduledBookings.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400 font-semibold">
                    No ongoing trip requests right now
                  </td>
                </tr>
              ) : (
                scheduledBookings.slice(0, 6).map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-slate-800">
                      {b.vehicle_number || 'Pending Assign'} • {b.vehicle_name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{b.pickup}</td>
                    <td className="px-4 py-3 text-slate-600">{b.drop_location}</td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                        {b.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateBookingStatus(b.id, 'Driver Assigned')}
                        className="px-2.5 py-1 rounded bg-blue-600 text-white font-bold cursor-pointer"
                      >
                        Assign
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateBookingStatus(b.id, 'Completed')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        Complete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export function AdminDriversSection({
  subView, // 'drivers_all' | 'drivers_approved' | 'drivers_pending' | 'drivers_disapproved' | 'drivers_blocked' | 'drivers_docs' | 'drivers_ratings' | 'drivers_withdrawals' | 'drivers_negative'
  drivers,
  driverTrips,
  customerBookings = [],
  transactions,
  config,
  portalAuthAccounts = { drivers: {}, customers: {} },
  onNavigate,
  onApproveDriver,
  onDisapproveDriver,
  onMarkPendingDriver,
  onUpdateDriverDocStatus,
  onToggleDriverDuty,
  onAddDriver,
  onAssignDriverVehicle,
  onBlockDriverForRecharge,
  onUnblockAndRechargeDriver,
  onAdjustDriverWallet,
  onDeleteDriver,
  onHandleWithdrawal,
  onVerifyDriverBank,
}) {
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [openMenuId, setOpenMenuId] = useState(null)
  const [docModalDriver, setDocModalDriver] = useState(null)
  const [disapproveTarget, setDisapproveTarget] = useState(null)
  const [declineReasonInput, setDeclineReasonInput] = useState('')
  const [profileDriverId, setProfileDriverId] = useState(null)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [walletModalDriver, setWalletModalDriver] = useState(null)
  const [walletDelta, setWalletDelta] = useState('')
  const [walletMode, setWalletMode] = useState('credit')
  const [withdrawalDeclineItem, setWithdrawalDeclineItem] = useState(null)
  const [withdrawalReason, setWithdrawalReason] = useState('')
  const [vehicleModalDriver, setVehicleModalDriver] = useState(null)
  const [vehicleDraft, setVehicleDraft] = useState({
    vehicleName: 'Mini / BLS Ambulance',
    vehicleNumber: '',
    vehicleBrand: 'Maruti Suzuki',
    vehicleModel: 'Eeco Ambulance',
    commissionMode: 'both',
    commissionFixed: 50,
    commissionPct: 10,
    enabledServices: { mini_ambulance: true },
  })
  const [blockModalDriver, setBlockModalDriver] = useState(null)
  const [blockReason, setBlockReason] = useState('Monthly recharge pending — please recharge to continue')

  const openVehicleModal = (drv) => {
    const meta = getDriverMeta(drv)
    setVehicleModalDriver(drv)
    setVehicleDraft({
      vehicleName: drv.vehicle_name || 'Mini / BLS Ambulance',
      vehicleNumber: drv.vehicle_number || '',
      vehicleBrand: drv.vehicle_brand || 'Maruti Suzuki',
      vehicleModel: drv.vehicle_model || 'Eeco Ambulance',
      commissionMode: meta.commissionMode || 'both',
      commissionFixed: Number(meta.commissionFixed ?? 50),
      commissionPct: Number(meta.commissionPct ?? 10),
      enabledServices: drv.enabled_services || { mini_ambulance: true },
    })
  }

  const [newDrv, setNewDrv] = useState({
    name: '',
    mobile: '',
    email: '',
    vehicleName: 'Eeco BLS Ambulance',
    vehicleNumber: '',
    vehicleBrand: 'Maruti Suzuki',
    vehicleModel: 'Eeco Ambulance',
    serviceLocation: 'India (All Regions)',
    initialStatus: 'Pending Review',
  })

  // Profile View Mode (matching f_064 + Cancelled Trips, Ratings & Withdrawals)
  const profileDriver = drivers.find((d) => d.id === profileDriverId)
  if (profileDriver) {
    const myTrips = driverTrips.filter((t) => t.driver_id === profileDriver.id)
    const myBookings = customerBookings.filter((b) => b.driver_id === profileDriver.id)
    const myCancelledCount =
      myTrips.filter((t) => String(t.status || '').toLowerCase() === 'cancelled').length +
      myBookings.filter((b) => b.status === 'Cancelled').length
    const myTxns = transactions.filter(
      (tx) => tx.owner_type === 'driver' && tx.owner_id === profileDriver.id
    )
    const myWithdrawals = (config.withdrawalRequests || []).filter(
      (w) => w.driverId === profileDriver.id || w.driverName === profileDriver.name
    )
    const totalEarnings = Math.max(
      myTrips.reduce((s, t) => s + Number(t.fare || 0), 0),
      Number(profileDriver.today_earnings || 0)
    )
    const todayTripsCount = myTrips.filter((t) =>
      String(t.date_label || '').toLowerCase().includes('today')
    ).length
    const appStatus = getDriverApprovalStatus(profileDriver)
    const meta = getDriverMeta(profileDriver)
    const docEntries = getDriverDocEntries(profileDriver)

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setProfileDriverId(null)}
            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Drivers List
          </button>

          <div className="flex flex-wrap gap-2">
            {appStatus !== 'Approved' && (
              <button
                type="button"
                onClick={() => onApproveDriver(profileDriver)}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" /> Approve Driver
              </button>
            )}
            {appStatus !== 'Disapproved' && (
              <button
                type="button"
                onClick={() => {
                  setDisapproveTarget(profileDriver)
                  setDeclineReasonInput(meta.declinedReason || '')
                }}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserX className="w-4 h-4" /> Disapprove Driver
              </button>
            )}
            <button
              type="button"
              onClick={() => openVehicleModal(profileDriver)}
              className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Car className="w-4 h-4" /> Assign Gadi / Vehicle
            </button>
            {appStatus === 'Blocked' ? (
              <button
                type="button"
                onClick={() => onUnblockAndRechargeDriver && onUnblockAndRechargeDriver(profileDriver)}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" /> Mark Recharged &amp; Unblock
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setBlockModalDriver(profileDriver)
                  setBlockReason('Monthly recharge pending — please recharge to continue')
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Ban className="w-4 h-4 text-rose-400" /> Block (No Recharge)
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleDriverDuty(profileDriver)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold text-white cursor-pointer ${
                profileDriver.is_online ? 'bg-slate-800' : 'bg-blue-600'
              }`}
            >
              {profileDriver.is_online ? 'Set OFF DUTY' : 'Set ON DUTY'}
            </button>
          </div>
        </div>

        {/* Driver Header Card (Video Profile Style) */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div className="flex items-center gap-4">
            <DriverAvatar name={profileDriver.name} size="lg" />
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-extrabold text-xl text-slate-900">
                  {profileDriver.name}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    profileDriver.is_online
                      ? 'bg-teal-500 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {profileDriver.is_online ? 'Online' : 'Offline'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    appStatus === 'Approved'
                      ? 'bg-emerald-100 text-emerald-700'
                      : appStatus === 'Disapproved'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {appStatus}
                </span>
              </div>
              <div className="flex items-center gap-1 text-amber-400">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`w-3.5 h-3.5 ${
                      s <= Math.round(Number(profileDriver.rating || 5)) ? 'fill-amber-400' : 'text-slate-300'
                    }`}
                  />
                ))}
                <span className="text-xs font-bold text-slate-600 ml-1">{profileDriver.rating || 4.8}</span>
              </div>
              <div className="text-xs text-slate-500">{profileDriver.email || '—'}</div>
              <div className="text-xs font-semibold text-slate-700">{profileDriver.mobile}</div>
              {meta.declinedReason && appStatus === 'Disapproved' && (
                <div className="text-xs font-bold text-rose-600">
                  Declined Reason: {meta.declinedReason}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-6">
            <div className="w-24 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-blue-600 shrink-0">
              <Car className="w-9 h-9" />
            </div>
            <div className="space-y-0.5 text-xs">
              <div className="font-display font-bold text-base text-slate-900">
                {profileDriver.vehicle_brand || 'Ambulance'}
              </div>
              <div className="text-slate-600">
                {profileDriver.vehicle_name} ({profileDriver.vehicle_model || 'Standard'})
              </div>
              <div className="font-bold text-slate-800">{profileDriver.vehicle_number || '—'}</div>
              <div className="text-slate-500">
                Location: {meta.serviceLocation || 'India (All Regions)'}
              </div>
            </div>
          </div>
        </div>

        {/* Driver Stats Grid (Today Trips, Today Earnings, Total Trips, Cancelled, Total Income, Wallet) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Today Trips</div>
            <div className="text-2xl font-extrabold text-amber-500 mt-1">{todayTripsCount}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Today Earnings</div>
            <div className="text-2xl font-extrabold text-cyan-500 mt-1">
              {formatINR(profileDriver.today_earnings)}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Completed Trips</div>
            <div className="text-2xl font-extrabold text-indigo-600 mt-1">{myTrips.length}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Cancelled Trips</div>
            <div className="text-2xl font-extrabold text-rose-600 mt-1">{myCancelledCount}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Total Income</div>
            <div className="text-2xl font-extrabold text-rose-500 mt-1">{formatINR(totalEarnings)}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Wallet Amount</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-1">
              {formatINR(profileDriver.wallet_balance)}
            </div>
          </div>
        </div>

        {/* Driver Live Location Map + Documents */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-blue-600" />
              Driver Location: {profileDriver.go_to_address || meta.serviceLocation || 'Active City GPS'}
            </div>
            <CityMap mode="home" heightClass="h-56" />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="text-sm font-bold text-slate-800 flex items-center justify-between">
              <span>Documents &amp; Verification</span>
              <button
                type="button"
                onClick={() => setDocModalDriver(profileDriver)}
                className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Inspect &amp; Verify All →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {docEntries.map(([k, doc]) => (
                <div
                  key={k}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-800">{doc.label || k}</div>
                    <div className="text-[11px] text-slate-500">
                      {doc.declined ? `Declined: ${doc.reason || 'Rejected'}` : doc.verified ? 'Approved' : doc.uploaded ? 'Uploaded • Pending' : 'Missing'}
                    </div>
                  </div>
                  {doc.declined ? (
                    <XCircle className="w-4 h-4 text-rose-600" />
                  ) : doc.verified ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-500" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Driver Ratings & Withdrawal Requests */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="font-bold text-sm text-slate-800">
              Customer Ratings Received (Avg ★ {Number(profileDriver.rating || 4.8).toFixed(1)})
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {myTrips.filter((t) => t.customer_rating_given).length === 0 ? (
                <div className="text-xs text-slate-400 py-4 text-center">
                  Overall Driver Rating: {Number(profileDriver.rating || 4.8).toFixed(1)} ★
                </div>
              ) : (
                myTrips
                  .filter((t) => t.customer_rating_given)
                  .map((t) => (
                    <div
                      key={t.id}
                      className="p-2.5 rounded-lg border border-slate-100 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-800">{t.patient_name || 'Customer'}</div>
                        <div className="text-[11px] text-slate-500">
                          {t.route_short || `${t.pickup} → ${t.drop_location}`} ({t.date_label})
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold inline-flex items-center gap-1">
                        {t.customer_rating_given} <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="font-bold text-sm text-slate-800">
              Driver Withdrawal Requests ({myWithdrawals.length})
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {myWithdrawals.length === 0 ? (
                <div className="text-xs text-slate-400 py-4 text-center">
                  No withdrawal requests placed by this driver.
                </div>
              ) : (
                myWithdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="p-2.5 rounded-lg border border-slate-100 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">
                        {formatINR(w.amount)} • {w.bankOrUpi}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {w.requestedAt} • Status: <strong>{w.status}</strong>
                      </div>
                    </div>
                    {w.status === 'Pending' && (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => onHandleWithdrawal(w.id, 'Approved', '')}
                          className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onHandleWithdrawal(w.id, 'Disapproved', 'Declined by Admin')}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Trips & Wallet History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="font-bold text-sm text-slate-800">Trip History ({myTrips.length})</h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {myTrips.length === 0 ? (
                <div className="text-xs text-slate-400 py-4 text-center">No trips recorded</div>
              ) : (
                myTrips.map((tr) => (
                  <div key={tr.id} className="p-3 rounded-lg border border-slate-100 flex justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-800">
                        {tr.route_short || `${tr.pickup} → ${tr.drop_location}`}
                      </div>
                      <div className="text-slate-500">
                        {tr.date_label} • {tr.service_type}
                      </div>
                    </div>
                    <div className="font-extrabold text-emerald-700">{formatINR(tr.fare)}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="font-bold text-sm text-slate-800">Wallet History ({myTxns.length})</h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {myTxns.length === 0 ? (
                <div className="text-xs text-slate-400 py-4 text-center">No wallet transactions</div>
              ) : (
                myTxns.map((tx) => (
                  <div key={tx.id} className="p-3 rounded-lg border border-slate-100 flex justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-800">{tx.title}</div>
                      <div className="text-slate-400">{tx.txn_date} • {tx.id}</div>
                    </div>
                    <span className={`font-bold ${tx.txn_type === 'credit' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {tx.txn_type === 'credit' ? '+' : '-'}{formatINR(tx.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Dedicated Driver Documents Verification Queue
  if (subView === 'drivers_docs') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base text-slate-800">
              Driver Uploaded Documents Queue ({drivers.length})
            </h2>
            <p className="text-xs text-slate-500">
              Inspect every driver&apos;s uploaded KYC &amp; vehicle documents separately, then Approve or Reject
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {drivers.map((d) => {
            const docEntries = getDriverDocEntries(d)
            const appStatus = getDriverApprovalStatus(d)
            return (
              <div
                key={d.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <div className="font-bold text-sm text-slate-900">
                      {d.name} ({d.id}) • {d.mobile}
                    </div>
                    <div className="text-slate-500">
                      Vehicle: {d.vehicle_name} ({d.vehicle_number}) • Status:{' '}
                      <strong>{appStatus}</strong>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {appStatus !== 'Approved' && (
                      <button
                        type="button"
                        onClick={() => onApproveDriver(d)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Approve Driver
                      </button>
                    )}
                    {appStatus !== 'Disapproved' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDisapproveTarget(d)
                          setDeclineReasonInput(getDriverMeta(d).declinedReason || '')
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Reject Driver
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {docEntries.map(([k, doc]) => (
                    <div
                      key={k}
                      className="p-3 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{doc.label || k}</div>
                        <div className="text-[11px] text-slate-500">
                          {doc.declined
                            ? `Rejected: ${doc.reason || 'Invalid'}`
                            : doc.verified
                            ? 'Approved'
                            : doc.uploaded
                            ? 'Uploaded • Waiting Review'
                            : 'Not Uploaded'}
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => onUpdateDriverDocStatus(d, k, true, '')}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDriverDocStatus(d, k, false, 'Rejected during doc review')
                          }
                          className="px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // Driver Ratings View
  if (subView === 'drivers_ratings') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-base text-slate-800">Driver Ratings &amp; Reviews</h2>
          <span className="text-xs font-semibold text-slate-500">Total Drivers: {drivers.length}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">S.No</th>
                <th className="py-2.5 px-3">Driver Name</th>
                <th className="py-2.5 px-3">Mobile</th>
                <th className="py-2.5 px-3">Completed Trips</th>
                <th className="py-2.5 px-3">Rating</th>
                <th className="py-2.5 px-3">Approval Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {drivers.map((d, idx) => {
                const count = driverTrips.filter((t) => t.driver_id === d.id).length
                const st = getDriverApprovalStatus(d)
                return (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3">{idx + 1}</td>
                    <td className="py-3 px-3 font-bold text-slate-900">{d.name}</td>
                    <td className="py-3 px-3">{d.mobile}</td>
                    <td className="py-3 px-3 font-semibold">{count}</td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-1 text-amber-500 font-bold">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        {Number(d.rating || 4.8).toFixed(1)}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${
                          st === 'Approved'
                            ? 'bg-teal-500 text-white'
                            : st === 'Disapproved'
                            ? 'bg-rose-500 text-white'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {st}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // Withdrawal Requests View
  if (subView === 'drivers_withdrawals') {
    const requests = config.withdrawalRequests || []
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base text-slate-800">
              Driver &amp; Customer Withdrawal Requests
            </h2>
            <p className="text-xs text-slate-500">
              Minimum withdrawal configured: {formatINR(config.systemSettings.wallet.minWithdrawAmount)}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">Request ID</th>
                <th className="py-2.5 px-3">Requester</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">Bank / UPI Details</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Reason</th>
                <th className="py-2.5 px-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No withdrawal requests found
                  </td>
                </tr>
              ) : (
                requests.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-bold">{w.id}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900">{w.driverName || w.requesterName}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            w.requesterType === 'Customer'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {w.requesterType || 'Driver'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">{w.requestedAt}</div>
                    </td>
                    <td className="py-3 px-3 font-extrabold text-slate-900">{formatINR(w.amount)}</td>
                    <td className="py-3 px-3 text-slate-600">
                      <div>{w.bankOrUpi}</div>
                      {(w.requesterType || 'Driver') === 'Driver' && onVerifyDriverBank && (() => {
                        const drvObj = drivers.find((d) => d.id === w.driverId)
                        const isVerified = drvObj?.bank_details?.verificationStatus === 'Verified' || w.bankVerified
                        return (
                          <button
                            type="button"
                            disabled={isVerified}
                            onClick={() => onVerifyDriverBank(w.driverId, w.bankDetails)}
                            className={`mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                              isVerified
                                ? 'bg-emerald-100 text-emerald-700 cursor-default'
                                : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 cursor-pointer'
                            }`}
                          >
                            {isVerified ? '✓ Bank Verified' : 'Verify Bank Account'}
                          </button>
                        )
                      })()}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${
                          w.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-700'
                            : w.status === 'Disapproved'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {w.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-500">{w.reason || '--'}</td>
                    <td className="py-3 px-3">
                      {w.status === 'Pending' ? (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => onHandleWithdrawal(w.id, 'Approved', '')}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setWithdrawalDeclineItem(w)
                              setWithdrawalReason('')
                            }}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold cursor-pointer"
                          >
                            Disapprove
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-semibold">Processed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {withdrawalDeclineItem && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
              <h3 className="font-display font-bold text-base text-slate-900">
                Disapprove Withdrawal ({withdrawalDeclineItem.id})
              </h3>
              <textarea
                rows={3}
                value={withdrawalReason}
                onChange={(e) => setWithdrawalReason(e.target.value)}
                placeholder="Enter reason (e.g., Bank IFSC mismatch)"
                className="w-full p-3 rounded-lg border border-slate-300 text-sm outline-none focus:border-blue-600"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWithdrawalDeclineItem(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onHandleWithdrawal(
                      withdrawalDeclineItem.id,
                      'Disapproved',
                      withdrawalReason.trim() || 'Declined by Admin'
                    )
                    setWithdrawalDeclineItem(null)
                  }}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  Confirm Disapprove
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // Negative Balance Drivers View
  if (subView === 'drivers_negative') {
    const minBal = Number(config.systemSettings.wallet.minDriverBalanceToAccept || 0)
    const negDrivers = drivers.filter((d) => Number(d.wallet_balance || 0) < minBal)
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div>
          <h2 className="font-display font-bold text-base text-slate-800">
            Negative / Low Balance Drivers
          </h2>
          <p className="text-xs text-slate-500">
            Drivers below minimum required wallet balance ({formatINR(minBal)})
          </p>
        </div>
        {negDrivers.length === 0 ? (
          <div className="py-10 text-center text-slate-400 text-xs font-semibold">
            All drivers have healthy wallet balances above {formatINR(minBal)}.
          </div>
        ) : (
          <div className="space-y-2.5">
            {negDrivers.map((d) => (
              <div
                key={d.id}
                className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/50 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {d.name} ({d.id}) • {d.mobile}
                  </div>
                  <div className="text-rose-700 font-bold">
                    Current Wallet: {formatINR(d.wallet_balance)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWalletModalDriver(d)
                    setWalletMode('credit')
                    setWalletDelta('500')
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  + Add Wallet Balance
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  // Blocked / Unrecharged Drivers View
  if (subView === 'drivers_blocked') {
    const blockedOrExpired = drivers.filter(
      (d) => getDriverApprovalStatus(d) === 'Blocked' || d.subscription_active === false
    )
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base text-slate-800">
              Recharge Pending &amp; Blocked Drivers ({blockedOrExpired.length})
            </h2>
            <p className="text-xs text-slate-500">
              Block drivers who have not recharged their subscription/wallet, or unblock after recharge
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('drivers_all')}
            className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
          >
            View All Drivers
          </button>
        </div>

        <div className="space-y-2.5">
          {drivers.map((d) => {
            const isBlk = getDriverApprovalStatus(d) === 'Blocked'
            const recharged = d.subscription_active !== false
            const meta = getDriverMeta(d)
            return (
              <div
                key={d.id}
                className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                  isBlk ? 'bg-rose-50/70 border-rose-200' : 'bg-slate-50/60 border-slate-200'
                }`}
              >
                <div>
                  <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    {d.name} ({d.id})
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isBlk
                          ? 'bg-rose-600 text-white'
                          : recharged
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {isBlk ? 'BLOCKED' : recharged ? 'Recharged / Active' : 'Recharge Due'}
                    </span>
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    {d.mobile} • Plan: {d.subscription_plan || 'Monthly'} (₹{d.subscription_price || 5000}) • Valid Till: {d.subscription_valid_till || '—'} • Wallet: {formatINR(d.wallet_balance)}
                  </div>
                  {isBlk && meta.blockReason && (
                    <div className="text-rose-700 font-semibold mt-0.5">Reason: {meta.blockReason}</div>
                  )}
                </div>

                <div className="flex gap-2">
                  {isBlk || !recharged ? (
                    <button
                      type="button"
                      onClick={() => onUnblockAndRechargeDriver && onUnblockAndRechargeDriver(d)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Mark Recharged &amp; Unblock
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setBlockModalDriver(d)
                        setBlockReason('Monthly recharge pending — please recharge to continue')
                      }}
                      className="px-3.5 py-2 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                    >
                      Block (No Recharge)
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // Main Drivers List (Approved / Pending / Disapproved / Blocked / All) - matching Video Frame f_058!
  const effectiveFilter =
    subView === 'drivers_approved'
      ? 'Approved'
      : subView === 'drivers_pending'
      ? 'Pending'
      : subView === 'drivers_disapproved'
      ? 'Disapproved'
      : statusFilter

  const filteredDrivers = drivers.filter((d) => {
    const appStatus = getDriverApprovalStatus(d)
    if (effectiveFilter !== 'all' && appStatus !== effectiveFilter) return false
    if (!keyword.trim()) return true
    const q = keyword.toLowerCase()
    return (
      String(d.name || '').toLowerCase().includes(q) ||
      String(d.mobile || '').toLowerCase().includes(q) ||
      String(d.email || '').toLowerCase().includes(q) ||
      String(d.vehicle_number || '').toLowerCase().includes(q) ||
      String(d.id || '').toLowerCase().includes(q)
    )
  })

  const viewTitle =
    subView === 'drivers_approved'
      ? 'Approved Drivers'
      : subView === 'drivers_pending'
      ? 'Approval Pending Drivers'
      : subView === 'drivers_disapproved'
      ? 'Disapproved / Declined Drivers'
      : 'All Drivers & Approval Control'

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-slate-800">{viewTitle}</h2>
            <p className="text-xs text-slate-500">
              Approve, disapprove (with reason), inspect uploaded KYC documents, or manage duty status
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'drivers_all', label: `All (${drivers.length})` },
              {
                id: 'drivers_approved',
                label: `Approved (${drivers.filter((d) => getDriverApprovalStatus(d) === 'Approved').length})`,
              },
              {
                id: 'drivers_pending',
                label: `Pending (${drivers.filter((d) => getDriverApprovalStatus(d) === 'Pending').length})`,
              },
              {
                id: 'drivers_disapproved',
                label: `Disapproved (${drivers.filter((d) => getDriverApprovalStatus(d) === 'Disapproved').length})`,
              },
              {
                id: 'drivers_blocked',
                label: `Blocked / Recharge (${drivers.filter((d) => getDriverApprovalStatus(d) === 'Blocked').length})`,
              },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setStatusFilter('all')
                  onNavigate(pill.id)
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  subView === pill.id
                    ? 'bg-[#0B4DD8] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search + Filter + Add Driver Bar (Video Style) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Search Name, Phone, Gadi No (e.g. 035r51)"
                className="pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs outline-none focus:border-blue-600 w-64"
              />
            </div>
            {subView === 'drivers_all' && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-600 text-xs font-semibold">
                <Filter className="w-3.5 h-3.5" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="outline-none bg-transparent text-xs font-bold cursor-pointer"
                >
                  <option value="all">Filter drivers: All</option>
                  <option value="Approved">Approved Only</option>
                  <option value="Pending">Pending Approval</option>
                  <option value="Disapproved">Disapproved Only</option>
                  <option value="Blocked">Blocked (No Recharge)</option>
                </select>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="px-4 py-2 rounded-lg bg-[#6366F1] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add Driver
          </button>
        </div>

        {/* Drivers Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 font-bold">
                <th className="py-3 px-3">S.No</th>
                <th className="py-3 px-3">Name</th>
                <th className="py-3 px-3">Service-Location</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Mobile</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Document View</th>
                <th className="py-3 px-3">Approval Status</th>
                <th className="py-3 px-3">Declined Reason</th>
                <th className="py-3 px-3">Rating</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDrivers.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center">
                      <Inbox className="w-10 h-10 mb-2 opacity-60" />
                      <span className="font-semibold text-sm">No Data Found</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredDrivers.map((d, idx) => {
                  const appStatus = getDriverApprovalStatus(d)
                  const meta = getDriverMeta(d)
                  const menuOpen = openMenuId === d.id
                  const phone10 = String(d.mobile || '').replace(/\D/g, '').slice(-10)
                  const driverPassword =
                    meta._auth?.password || portalAuthAccounts?.drivers?.[phone10]?.password || ''
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-3 font-semibold text-slate-600">{idx + 1}</td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => setProfileDriverId(d.id)}
                          className="font-bold text-slate-900 hover:text-blue-700 text-left cursor-pointer block"
                        >
                          {d.name}
                        </button>
                        <div className="text-[10px] text-slate-400 font-semibold">
                          {d.id} •{' '}
                          <span className={d.is_online ? 'text-emerald-600' : 'text-slate-500'}>
                            {d.is_online ? 'ON DUTY' : 'OFF DUTY'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-600">
                        {meta.serviceLocation || 'India'}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600">{d.email || '—'}</td>
                      <td className="py-3.5 px-3 font-semibold text-slate-700">
                        <div>{d.mobile}</div>
                        {driverPassword && (
                          <div className="text-[10px] text-indigo-700 font-bold mt-0.5">
                            Pass: {driverPassword}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600">
                        <div className="font-semibold text-slate-800">{d.vehicle_name || 'Ambulance'}</div>
                        <div className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                          No: {d.vehicle_number || 'Not Set'}
                        </div>
                        {(meta.commissionFixed !== undefined || meta.commissionPct !== undefined) && (
                          <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                            Comm:{' '}
                            {meta.commissionMode === 'fixed'
                              ? `₹${meta.commissionFixed ?? 50}`
                              : meta.commissionMode === 'percent'
                              ? `${meta.commissionPct ?? 10}%`
                              : `₹${meta.commissionFixed ?? 50} + ${meta.commissionPct ?? 10}%`}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => openVehicleModal(d)}
                          className="mt-1 block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold hover:bg-indigo-100 cursor-pointer"
                        >
                          Assign Gadi / Category
                        </button>
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => setDocModalDriver(d)}
                          className="w-9 h-9 rounded-lg bg-[#1e3a5f] hover:bg-blue-900 text-white inline-flex items-center justify-center cursor-pointer"
                          title="View & Verify Driver Documents"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`px-2.5 py-1 rounded text-[11px] font-bold inline-block ${
                            appStatus === 'Approved'
                              ? 'bg-[#2dd4bf] text-white'
                              : appStatus === 'Blocked'
                              ? 'bg-slate-900 text-rose-300'
                              : appStatus === 'Disapproved'
                              ? 'bg-rose-500 text-white'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {appStatus}
                        </span>
                        <div className="text-[10px] mt-0.5 font-semibold text-slate-500">
                          {d.subscription_active === false ? 'Recharge Due' : 'Recharged'}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-500 max-w-[160px]">
                        {appStatus === 'Blocked' && meta.blockReason ? (
                          <span className="text-rose-700 font-semibold">{meta.blockReason}</span>
                        ) : appStatus === 'Disapproved' && meta.declinedReason ? (
                          <span className="text-rose-600 font-semibold">{meta.declinedReason}</span>
                        ) : (
                          '--'
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-0.5 text-amber-400">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3 h-3 ${
                                s <= Math.round(Number(d.rating || 5)) ? 'fill-amber-400' : 'text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right relative">
                        <div className="inline-flex items-center gap-1.5">
                          {appStatus !== 'Approved' && (
                            <button
                              type="button"
                              onClick={() => onApproveDriver(d)}
                              className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                              title="Quick Approve"
                            >
                              Approve
                            </button>
                          )}
                          {appStatus !== 'Disapproved' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDisapproveTarget(d)
                                setDeclineReasonInput(meta.declinedReason || '')
                              }}
                              className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                              title="Reject / Disapprove with reason"
                            >
                              Reject
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setOpenMenuId(menuOpen ? null : d.id)}
                            className="px-3 py-1.5 rounded bg-[#0B4DD8] hover:bg-blue-800 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            Action <ChevronDown className="w-3 h-3" />
                          </button>
                        </div>

                        {menuOpen && (
                          <div className="absolute right-3 mt-1 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-30 text-left">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                setProfileDriverId(d.id)
                              }}
                              className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-semibold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-blue-600" /> View Profile
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                setDocModalDriver(d)
                              }}
                              className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-semibold cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 text-indigo-600" /> Document View
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                onApproveDriver(d)
                              }}
                              className="w-full px-3.5 py-2 hover:bg-emerald-50 flex items-center gap-2 text-emerald-700 font-bold cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" /> Approve Driver
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                setDisapproveTarget(d)
                                setDeclineReasonInput(meta.declinedReason || '')
                              }}
                              className="w-full px-3.5 py-2 hover:bg-rose-50 flex items-center gap-2 text-rose-700 font-bold cursor-pointer"
                            >
                              <UserX className="w-3.5 h-3.5" /> Disapprove (Decline)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                onMarkPendingDriver(d)
                              }}
                              className="w-full px-3.5 py-2 hover:bg-amber-50 flex items-center gap-2 text-amber-700 font-semibold cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5" /> Move to Pending
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                openVehicleModal(d)
                              }}
                              className="w-full px-3.5 py-2 hover:bg-indigo-50 flex items-center gap-2 text-indigo-700 font-bold cursor-pointer"
                            >
                              <Car className="w-3.5 h-3.5" /> Assign Gadi / Vehicle
                            </button>
                            {appStatus === 'Blocked' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null)
                                  onUnblockAndRechargeDriver && onUnblockAndRechargeDriver(d)
                                }}
                                className="w-full px-3.5 py-2 hover:bg-emerald-50 flex items-center gap-2 text-emerald-700 font-bold cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" /> Mark Recharged &amp; Unblock
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null)
                                  setBlockModalDriver(d)
                                  setBlockReason('Monthly recharge pending — please recharge to continue')
                                }}
                                className="w-full px-3.5 py-2 hover:bg-rose-50 flex items-center gap-2 text-rose-700 font-bold cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" /> Block (No Recharge)
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                onToggleDriverDuty(d)
                              }}
                              className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-semibold cursor-pointer"
                            >
                              <BadgeCheck className="w-3.5 h-3.5 text-emerald-600" />{' '}
                              {d.is_online ? 'Set OFF Duty' : 'Set ON Duty'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                setWalletModalDriver(d)
                                setWalletDelta('500')
                              }}
                              className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-semibold cursor-pointer"
                            >
                              <Wallet className="w-3.5 h-3.5 text-teal-600" /> Credit / Debit Wallet
                            </button>
                            <div className="border-t border-slate-100 my-1" />
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                onDeleteDriver(d)
                              }}
                              className="w-full px-3.5 py-2 hover:bg-rose-50 flex items-center gap-2 text-rose-600 font-bold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete Driver
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Document View & Approval Modal */}
      {docModalDriver && (() => {
        const latestDriver = drivers.find((x) => x.id === docModalDriver.id) || docModalDriver
        const docEntries = getDriverDocEntries(latestDriver)
        const appStatus = getDriverApprovalStatus(latestDriver)
        return (
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-display font-bold text-lg text-slate-900">
                    Document Verification — {latestDriver.name} ({latestDriver.id})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Current Approval Status:{' '}
                    <strong className="text-slate-800">{appStatus}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDocModalDriver(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>

              <div className="space-y-2.5">
                {docEntries.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">No documents uploaded yet.</div>
                ) : (
                  docEntries.map(([key, doc]) => (
                    <div
                      key={key}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="text-xs">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          {doc.label || key}
                          {doc.declined ? (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                              Declined
                            </span>
                          ) : doc.verified ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                              Approved
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              {doc.uploaded ? 'Pending Review' : 'Not Uploaded'}
                            </span>
                          )}
                        </div>
                        {doc.reason && (
                          <div className="text-[11px] text-rose-600 mt-0.5">Reason: {doc.reason}</div>
                        )}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateDriverDocStatus(latestDriver, key, true, '')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Approve Doc
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDriverDocStatus(
                              latestDriver,
                              key,
                              false,
                              'Document unclear or expired'
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Decline Doc
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    onApproveDriver(latestDriver)
                    setDocModalDriver(null)
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" /> Approve Entire Driver
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocModalDriver(null)
                    setDisapproveTarget(latestDriver)
                    setDeclineReasonInput(getDriverMeta(latestDriver).declinedReason || '')
                  }}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Ban className="w-4 h-4" /> Disapprove Driver
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Disapprove Driver Modal (Declined Reason) */}
      {disapproveTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Disapprove Driver — {disapproveTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setDisapproveTarget(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Please specify the Declined Reason. This will be saved in Supabase and displayed in the Declined Reason column.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Driving Licence expired / invalid',
                'RC Book or Insurance missing',
                'Unclear KYC photo',
                'Vehicle verification failed',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDeclineReasonInput(preset)}
                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={declineReasonInput}
              onChange={(e) => setDeclineReasonInput(e.target.value)}
              placeholder="Enter declined reason..."
              className="w-full p-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-rose-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisapproveTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDisapproveDriver(
                    disapproveTarget,
                    declineReasonInput.trim() || 'Documents rejected by Admin'
                  )
                  setDisapproveTarget(null)
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Disapprove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wallet Credit / Debit Modal */}
      {walletModalDriver && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <h3 className="font-display font-bold text-base text-slate-900">
              Adjust Driver Wallet — {walletModalDriver.name}
            </h3>
            <div className="text-xs text-slate-600">
              Current Balance: <strong>{formatINR(walletModalDriver.wallet_balance)}</strong>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWalletMode('credit')}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  walletMode === 'credit'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                + Credit (Add)
              </button>
              <button
                type="button"
                onClick={() => setWalletMode('debit')}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  walletMode === 'debit'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                - Debit (Deduct)
              </button>
            </div>
            <input
              type="number"
              value={walletDelta}
              onChange={(e) => setWalletDelta(e.target.value)}
              placeholder="Enter amount (INR)"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-blue-600"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWalletModalDriver(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const amt = Number(walletDelta || 0)
                  if (amt <= 0) return
                  onAdjustDriverWallet(walletModalDriver, walletMode === 'credit' ? amt : -amt)
                  setWalletModalDriver(null)
                }}
                className="px-4 py-2 rounded-lg bg-[#0B4DD8] text-white text-xs font-bold cursor-pointer"
              >
                Update Wallet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Gadi / Vehicle & Services Modal */}
      {vehicleModalDriver && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Assign Gadi / Vehicle — {vehicleModalDriver.name}
              </h3>
              <button
                type="button"
                onClick={() => setVehicleModalDriver(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-600 block mb-1">Select Vehicle / Gadi</label>
                <select
                  value={vehicleDraft.vehicleName}
                  onChange={(e) => setVehicleDraft((p) => ({ ...p, vehicleName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                >
                  {(config.vehicleFares || []).map((vf) => (
                    <option key={vf.id} value={vf.vehicleName}>
                      {vf.vehicleName} ({vf.category})
                    </option>
                  ))}
                  {(config.vehicleTypes || []).map((vt) => (
                    <option key={vt.id} value={vt.name}>
                      {vt.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Gadi / Vehicle Number *</label>
                <input
                  value={vehicleDraft.vehicleNumber}
                  onChange={(e) => setVehicleDraft((p) => ({ ...p, vehicleNumber: e.target.value }))}
                  placeholder="e.g. 035r51 or OD02AB1234"
                  className="w-full px-3 py-2 rounded-lg border border-blue-500 font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Gadi Brand</label>
                <input
                  value={vehicleDraft.vehicleBrand}
                  onChange={(e) => setVehicleDraft((p) => ({ ...p, vehicleBrand: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Vehicle Model</label>
                <input
                  value={vehicleDraft.vehicleModel}
                  onChange={(e) => setVehicleDraft((p) => ({ ...p, vehicleModel: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>

            {/* Fixed Amount (₹) & Percentage (%) Commission System for This Driver / Gadi */}
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-emerald-950">
                  Driver Commission System (Fixed ₹ &amp; Percentage %)
                </span>
                <div className="flex gap-1">
                  {[
                    ['fixed', 'Fixed (₹)'],
                    ['percent', 'Percent (%)'],
                    ['both', 'Fixed + %'],
                  ].map(([mKey, mLbl]) => (
                    <button
                      key={mKey}
                      type="button"
                      onClick={() => setVehicleDraft((p) => ({ ...p, commissionMode: mKey }))}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        vehicleDraft.commissionMode === mKey
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white text-slate-700 border border-slate-200'
                      }`}
                    >
                      {mLbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {vehicleDraft.commissionMode !== 'percent' && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Fixed Commission Amount (₹ per Ride)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={vehicleDraft.commissionFixed ?? 50}
                      onChange={(e) =>
                        setVehicleDraft((p) => ({
                          ...p,
                          commissionFixed: Number(e.target.value || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white font-bold"
                    />
                  </div>
                )}
                {vehicleDraft.commissionMode !== 'fixed' && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Commission Percentage (% per Ride)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={vehicleDraft.commissionPct ?? 10}
                      onChange={(e) =>
                        setVehicleDraft((p) => ({
                          ...p,
                          commissionPct: Number(e.target.value || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white font-bold"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="font-bold text-slate-700">Allowed Ride Categories for This Driver</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  ['micro_ambulance', 'Micro Ambulance'],
                  ['mini_ambulance', 'Mini / BLS'],
                  ['mini_non_ac', 'Mini Non-AC'],
                  ['big_ambulance', 'Big Traveller'],
                  ['icu_ambulance', 'ICU Ventilator'],
                  ['dead_body_van', 'Dead Body Van'],
                  ['swargarath', 'Swargarath'],
                  ['outstation_rental', 'Outstation'],
                  ['local_rental', 'Local Rental'],
                ].map(([k, lbl]) => {
                  const checked = !!vehicleDraft.enabledServices?.[k]
                  return (
                    <label
                      key={k}
                      className={`p-2 rounded-lg border cursor-pointer flex items-center gap-1.5 font-semibold ${
                        checked ? 'bg-blue-50 border-blue-400 text-blue-900' : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setVehicleDraft((p) => ({
                            ...p,
                            enabledServices: { ...p.enabledServices, [k]: e.target.checked },
                          }))
                        }
                      />
                      {lbl}
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVehicleModalDriver(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onAssignDriverVehicle && onAssignDriverVehicle(vehicleModalDriver, vehicleDraft)
                  setVehicleModalDriver(null)
                }}
                className="px-4 py-2 rounded-lg bg-[#0B4DD8] text-white text-xs font-bold cursor-pointer"
              >
                Save Assigned Vehicle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Block Driver For Unpaid Recharge Modal */}
      {blockModalDriver && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h3 className="font-display font-bold text-base text-slate-900">
              Block Driver (No Recharge) — {blockModalDriver.name}
            </h3>
            <p className="text-xs text-slate-500">
              Blocking will set this driver OFF DUTY and prevent them from taking trips until they recharge and are unblocked.
            </p>
            <textarea
              rows={3}
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBlockModalDriver(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onBlockDriverForRecharge && onBlockDriverForRecharge(blockModalDriver, blockReason)
                  setBlockModalDriver(null)
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Block Driver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Driver Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-600" />
                Add New Driver
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-600 block mb-1">Full Name *</label>
                <input
                  value={newDrv.name}
                  onChange={(e) => setNewDrv((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Driver Name"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Mobile *</label>
                <input
                  value={newDrv.mobile}
                  onChange={(e) => setNewDrv((p) => ({ ...p, mobile: e.target.value }))}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Email</label>
                <input
                  value={newDrv.email}
                  onChange={(e) => setNewDrv((p) => ({ ...p, email: e.target.value }))}
                  placeholder="driver@saiseva.in"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Service Location</label>
                <select
                  value={newDrv.serviceLocation}
                  onChange={(e) => setNewDrv((p) => ({ ...p, serviceLocation: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-blue-600"
                >
                  {(config.serviceLocations || []).map((loc) => (
                    <option key={loc.id} value={loc.name}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Vehicle Category</label>
                <select
                  value={newDrv.vehicleName}
                  onChange={(e) => setNewDrv((p) => ({ ...p, vehicleName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-blue-600"
                >
                  {(config.vehicleTypes || []).map((vt) => (
                    <option key={vt.id} value={vt.name}>
                      {vt.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Vehicle Number</label>
                <input
                  value={newDrv.vehicleNumber}
                  onChange={(e) => setNewDrv((p) => ({ ...p, vehicleNumber: e.target.value }))}
                  placeholder="MP09 AB 2026"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-blue-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-600 block mb-1">Initial Approval Status</label>
                <select
                  value={newDrv.initialStatus}
                  onChange={(e) => setNewDrv((p) => ({ ...p, initialStatus: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-blue-600"
                >
                  <option value="Pending Review">Pending Approval</option>
                  <option value="Verified">Approved Immediately</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!newDrv.name.trim() || !newDrv.mobile.trim()) return
                  onAddDriver(newDrv)
                  setAddModalOpen(false)
                  setNewDrv({
                    name: '',
                    mobile: '',
                    email: '',
                    vehicleName: 'Eeco BLS Ambulance',
                    vehicleNumber: '',
                    vehicleBrand: 'Maruti Suzuki',
                    vehicleModel: 'Eeco Ambulance',
                    serviceLocation: 'India (All Regions)',
                    initialStatus: 'Pending Review',
                  })
                }}
                className="px-4 py-2 rounded-lg bg-[#0B4DD8] text-white text-xs font-bold cursor-pointer"
              >
                Save Driver
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
