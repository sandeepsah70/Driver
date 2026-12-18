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

export function AdminDashboardView({
  drivers,
  customers,
  customerBookings,
  driverTrips,
  config,
  onNavigate,
  onResolveSos,
  onUpdateBookingStatus,
}) {
  const approvedDrivers = drivers.filter((d) => getDriverApprovalStatus(d) === 'Approved')
  const pendingDrivers = drivers.filter((d) => getDriverApprovalStatus(d) === 'Pending')
  const disapprovedDrivers = drivers.filter((d) => getDriverApprovalStatus(d) === 'Disapproved')

  const approvedPct = drivers.length ? ((approvedDrivers.length / drivers.length) * 100).toFixed(2) : '0.00'
  const pendingPct = drivers.length ? ((pendingDrivers.length / drivers.length) * 100).toFixed(2) : '0.00'

  const commissionPct = config.pricingRules?.[0]?.adminCommissionPct ?? 10

  const activeBookings = customerBookings.filter((b) => b.status !== 'Cancelled')
  const cancelledBookings = customerBookings.filter((b) => b.status === 'Cancelled')
  const completedBookings = customerBookings.filter((b) => b.status === 'Completed')
  const scheduledBookings = customerBookings.filter(
    (b) => b.status !== 'Completed' && b.status !== 'Cancelled'
  )

  const todayBookings = activeBookings.filter((b) =>
    String(b.date_label || 'Today').toLowerCase().includes('today')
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

  const todayFin = sumByMode(todayBookings)
  const overallBookingFin = sumByMode(activeBookings)
  const driverTripsSum = driverTrips.reduce((s, t) => s + Number(t.fare || 0), 0)
  const overallTotal = Math.max(overallBookingFin.total, driverTripsSum)
  const adminCommissionTotal = Math.round((overallTotal * commissionPct) / 100)
  const driverEarningsTotal = Math.max(0, overallTotal - adminCommissionTotal)
  const todayCommission = Math.round((todayFin.total * commissionPct) / 100)
  const todayDriverNet = Math.max(0, todayFin.total - todayCommission)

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

      {/* Today Trips + Financials */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-base text-slate-800">Today Trips</h2>
          <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 rounded-xs bg-indigo-500 inline-block" /> Completed ({completedBookings.length})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 rounded-xs bg-rose-500 inline-block" /> Cancelled ({cancelledBookings.length})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 rounded-xs bg-cyan-500 inline-block" /> Scheduled ({scheduledBookings.length})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5">
            <SimpleLineChart
              labels={['Completed', 'Scheduled', 'Cancelled', 'Total']}
              series={[
                completedBookings.length,
                scheduledBookings.length,
                cancelledBookings.length,
                customerBookings.length,
              ]}
              color="#6366F1"
              height={150}
            />
          </div>
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Today Earnings', val: formatINR(todayFin.total), bg: 'bg-indigo-600' },
              { label: 'By Cash', val: formatINR(todayFin.cash), bg: 'bg-rose-500' },
              { label: 'By Wallet', val: formatINR(todayFin.wallet), bg: 'bg-cyan-500' },
              { label: 'By Card/Online', val: formatINR(todayFin.online), bg: 'bg-violet-600' },
              { label: 'Admin Commission', val: formatINR(todayCommission), bg: 'bg-pink-600' },
              { label: 'Driver Earnings', val: formatINR(todayDriverNet), bg: 'bg-teal-500' },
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
          </div>
        </div>
      </div>

      {/* Cancellation Chart */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
        <h2 className="font-display font-bold text-base text-slate-800">Cancellation Chart</h2>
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
  subView, // 'drivers_all' | 'drivers_approved' | 'drivers_pending' | 'drivers_disapproved' | 'drivers_ratings' | 'drivers_withdrawals' | 'drivers_negative'
  drivers,
  driverTrips,
  transactions,
  config,
  onNavigate,
  onApproveDriver,
  onDisapproveDriver,
  onMarkPendingDriver,
  onUpdateDriverDocStatus,
  onToggleDriverDuty,
  onAddDriver,
  onAdjustDriverWallet,
  onDeleteDriver,
  onHandleWithdrawal,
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

  // Profile View Mode (matching f_064)
  const profileDriver = drivers.find((d) => d.id === profileDriverId)
  if (profileDriver) {
    const myTrips = driverTrips.filter((t) => t.driver_id === profileDriver.id)
    const myTxns = transactions.filter(
      (tx) => tx.owner_type === 'driver' && tx.owner_id === profileDriver.id
    )
    const totalEarnings = myTrips.reduce((s, t) => s + Number(t.fare || 0), 0)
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

        {/* Driver Stats Grid (Today Trips, Today Earnings, Total Trips, Total Earnings, Wallet Amount) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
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
            <div className="text-xs text-slate-500 font-semibold">Total Trips</div>
            <div className="text-2xl font-extrabold text-amber-500 mt-1">{myTrips.length}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Total Earnings</div>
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
            <h2 className="font-display font-bold text-base text-slate-800">Driver Withdrawal Requests</h2>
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
                <th className="py-2.5 px-3">Driver</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">UPI / Bank</th>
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
                      <div className="font-bold text-slate-900">{w.driverName}</div>
                      <div className="text-[11px] text-slate-400">{w.requestedAt}</div>
                    </td>
                    <td className="py-3 px-3 font-extrabold text-slate-900">{formatINR(w.amount)}</td>
                    <td className="py-3 px-3 text-slate-600">{w.bankOrUpi}</td>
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

  // Main Drivers List (Approved / Pending / Disapproved / All) - matching Video Frame f_058!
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
                placeholder="Enter Keyword"
                className="pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs outline-none focus:border-blue-600 w-56"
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
                      <td className="py-3.5 px-3 font-semibold text-slate-700">{d.mobile}</td>
                      <td className="py-3.5 px-3 text-slate-600">
                        <div className="font-semibold text-slate-800">{d.vehicle_name || 'Ambulance'}</div>
                        <div className="text-[10px] text-slate-400">{d.vehicle_number || '—'}</div>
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
                              : appStatus === 'Disapproved'
                              ? 'bg-rose-500 text-white'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {appStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-slate-500 max-w-[160px]">
                        {appStatus === 'Disapproved' && meta.declinedReason ? (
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
                              title="Disapprove with reason"
                            >
                              Disapprove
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
