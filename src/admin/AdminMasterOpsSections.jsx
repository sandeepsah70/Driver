import React, { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  Check,
  Clock,
  FileText,
  MapPin,
  Search,
  Star,
  Wallet,
  X,
} from 'lucide-react'
import {
  evaluateWalletEligibility,
  formatDeadlineRemaining,
  isHospitalEligibleForBookings,
} from '../lib/masterRules'
import { formatINR } from './adminConfig'

export function AdminWalletDeadlinesSection({
  drivers = [],
  config,
  onSaveDriverDeadline,
  onAdjustDriverWallet,
  onSendWarningNotification,
}) {
  const globalMin = Number(config?.systemSettings?.wallet?.minDriverBalanceToAccept ?? 100)
  const [minDrafts, setMinDrafts] = useState({})
  const [customHoursDrafts, setCustomHoursDrafts] = useState({})
  const [rechargeDrafts, setRechargeDrafts] = useState({})

  const applyDeadline = (drv, hours) => {
    const h = Math.max(1, Number(hours || 24))
    const deadlineIso = new Date(Date.now() + h * 3600 * 1000).toISOString()
    const minReq = Number(minDrafts[drv.id] ?? drv.documents?._adminMeta?.minRequiredBalance ?? globalMin)
    onSaveDriverDeadline?.(drv, { minRequiredBalance: minReq, walletDeadlineIso: deadlineIso })
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Wallet className="w-5 h-5 text-blue-600" />
              Driver Wallet &amp; Payment Deadline Manager
            </h2>
            <p className="text-xs text-slate-500">
              Global minimum balance: <strong>{formatINR(globalMin)}</strong> • New bookings auto-stop ONLY after deadline expires (ongoing trips never interrupted) and auto-restore after recharge.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse min-w-[820px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2.5 px-3">Driver</th>
              <th className="py-2.5 px-3">Balance</th>
              <th className="py-2.5 px-3">Min Required (₹)</th>
              <th className="py-2.5 px-3">Eligibility &amp; Deadline</th>
              <th className="py-2.5 px-3">Set Deadline</th>
              <th className="py-2.5 px-3">Recharge / Warning</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {drivers.map((drv) => {
              const meta = drv.documents?._adminMeta || {}
              const minReq = Number(meta.minRequiredBalance ?? globalMin)
              const elig = evaluateWalletEligibility({
                balance: Number(drv.wallet_balance ?? 0),
                minRequiredBalance: minReq,
                deadlineIso: meta.walletDeadlineIso || '',
                isManuallyBlocked: String(drv.status || '').toLowerCase() === 'blocked',
              })
              return (
                <tr key={drv.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900">{drv.name}</div>
                    <div className="text-[10px] text-slate-400">{drv.id} • {drv.vehicle_number || '—'}</div>
                  </td>
                  <td className="py-3 px-3 font-extrabold text-sm">
                    <span className={Number(drv.wallet_balance ?? 0) >= minReq ? 'text-emerald-700' : 'text-rose-600'}>
                      {formatINR(drv.wallet_balance ?? 0)}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="number"
                      min="0"
                      value={minDrafts[drv.id] ?? String(minReq)}
                      onChange={(e) => setMinDrafts((p) => ({ ...p, [drv.id]: e.target.value }))}
                      className="w-20 px-2 py-1 rounded border border-slate-300 font-bold"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        !elig.eligible
                          ? 'bg-rose-100 text-rose-700'
                          : elig.warning
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {!elig.eligible
                        ? elig.blockedByDeadline
                          ? 'Auto-Stopped (Deadline)'
                          : 'Blocked'
                        : elig.warning
                        ? 'Low Balance Warning'
                        : 'Eligible'}
                    </span>
                    {meta.walletDeadlineIso && (
                      <div className="text-[10px] text-slate-500 mt-0.5 inline-flex items-center gap-1 ml-1">
                        <Clock className="w-3 h-3" />
                        {elig.remainingMs !== null ? formatDeadlineRemaining(elig.remainingMs) : ''}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1 flex-wrap">
                      {[12, 24, 48].map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => applyDeadline(drv, h)}
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-blue-600 hover:text-white font-bold text-[10px] cursor-pointer"
                        >
                          {h}h
                        </button>
                      ))}
                      <input
                        type="number"
                        min="1"
                        placeholder="hrs"
                        value={customHoursDrafts[drv.id] || ''}
                        onChange={(e) =>
                          setCustomHoursDrafts((p) => ({ ...p, [drv.id]: e.target.value }))
                        }
                        className="w-12 px-1.5 py-1 rounded border border-slate-300 text-[10px]"
                      />
                      <button
                        type="button"
                        onClick={() => applyDeadline(drv, customHoursDrafts[drv.id] || 24)}
                        className="px-2 py-1 rounded bg-blue-600 text-white font-bold text-[10px] cursor-pointer"
                      >
                        Set
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        placeholder="₹"
                        value={rechargeDrafts[drv.id] || ''}
                        onChange={(e) =>
                          setRechargeDrafts((p) => ({ ...p, [drv.id]: e.target.value }))
                        }
                        className="w-16 px-2 py-1 rounded border border-slate-300 text-[10px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const amt = Number(rechargeDrafts[drv.id] || 0)
                          if (amt > 0) {
                            onAdjustDriverWallet?.(drv, amt)
                            setRechargeDrafts((p) => ({ ...p, [drv.id]: '' }))
                          }
                        }}
                        className="px-2 py-1 rounded bg-emerald-600 text-white font-bold text-[10px] cursor-pointer"
                      >
                        +Add
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendWarningNotification?.(drv, minReq)}
                        className="px-2 py-1 rounded bg-amber-500 text-slate-950 font-bold text-[10px] inline-flex items-center gap-0.5 cursor-pointer"
                        title="Send low balance warning"
                      >
                        <AlertTriangle className="w-3 h-3" /> Warn
                      </button>
                    </div>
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

export function AdminVehicleMonitorSection({ drivers = [], config }) {
  const globalMin = Number(config?.systemSettings?.wallet?.minDriverBalanceToAccept ?? 100)
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
      <div>
        <h2 className="font-display font-bold text-base text-slate-900">
          Admin Vehicle Management (Real-Time Availability)
        </h2>
        <p className="text-xs text-slate-500">
          All registered drivers, assigned vehicles, live duty/online status, GPS coordinates, wallet balance &amp; booking eligibility.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2.5 px-3">Driver Name</th>
              <th className="py-2.5 px-3">Vehicle Number</th>
              <th className="py-2.5 px-3">Vehicle Type</th>
              <th className="py-2.5 px-3">Online / Duty</th>
              <th className="py-2.5 px-3">Current Location</th>
              <th className="py-2.5 px-3">Wallet</th>
              <th className="py-2.5 px-3">Booking Availability</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {drivers.map((drv) => {
              const meta = drv.documents?._adminMeta || {}
              const elig = evaluateWalletEligibility({
                balance: Number(drv.wallet_balance ?? 0),
                minRequiredBalance: Number(meta.minRequiredBalance ?? globalMin),
                deadlineIso: meta.walletDeadlineIso || '',
                isManuallyBlocked: String(drv.status || '').toLowerCase() === 'blocked',
              })
              const available = drv.is_online && elig.eligible && drv.status !== 'Disapproved'
              return (
                <tr key={drv.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900">{drv.name}</div>
                    <div className="text-[10px] text-slate-400">{drv.id} • {drv.mobile}</div>
                  </td>
                  <td className="py-3 px-3 font-mono font-bold text-slate-800">
                    {drv.vehicle_number || 'Unassigned'}
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-700">
                    {drv.vehicle_name || drv.vehicle_model || '—'}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        drv.is_online ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {drv.is_online ? 'Online' : 'Offline'} • {drv.duty_mode || 'OFF DUTY'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      {drv.go_to_address || meta.serviceLocation || 'GPS Active on Trip'}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-extrabold">{formatINR(drv.wallet_balance ?? 0)}</td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        available ? 'bg-green-100 text-green-800' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {available ? 'Available' : 'Unavailable'}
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

export function AdminCustomerManagementSection({
  customers = [],
  customerBookings = [],
  hospitalRequests = [],
  telemetryMap = {},
  transactions = [],
  onAdjustCustomerWallet,
}) {
  const [query, setQuery] = useState('')
  const [selectedCust, setSelectedCust] = useState(null)
  const [walletAmt, setWalletAmt] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return customers
    return customers.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.mobile || '').toLowerCase().includes(q)
    )
  }, [customers, query])

  if (selectedCust) {
    const cust = customers.find((c) => c.id === selectedCust.id) || selectedCust
    const bookings = customerBookings.filter((b) => b.customer_id === cust.id)
    const txns = transactions.filter((t) => t.owner_type === 'customer' && t.owner_id === cust.id)
    const completed = bookings.filter((b) => b.status === 'Completed')
    const cancelled = bookings.filter((b) => b.status === 'Cancelled')
    const bedReqs = hospitalRequests.filter(
      (r) =>
        String(r.customerProfile?.mobile || '').replace(/\D/g, '').slice(-10) ===
        String(cust.mobile || '').replace(/\D/g, '').slice(-10)
    )

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedCust(null)}
          className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
        >
          ← Back to Customer Management
        </button>

        <div className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="font-display font-extrabold text-base text-slate-900">{cust.name}</div>
            <div className="text-slate-600 font-semibold mt-0.5">{cust.mobile}</div>
            <div className="text-slate-500">{cust.email || '—'}</div>
            <div className="text-[11px] text-slate-400 mt-1">
              Registered: {cust.created_at ? new Date(cust.created_at).toLocaleString('en-IN') : '—'}
            </div>
          </div>
          <div className="space-y-1">
            <div>Total Bookings: <strong>{bookings.length}</strong></div>
            <div className="text-emerald-700">Completed: <strong>{completed.length}</strong></div>
            <div className="text-rose-700">Cancelled: <strong>{cancelled.length}</strong></div>
            <div className="text-blue-700">Hospital Bed Reqs: <strong>{bedReqs.length}</strong></div>
          </div>
          <div className="space-y-2">
            <div className="text-lg font-extrabold text-emerald-700">
              Wallet: {formatINR(cust.wallet_balance ?? 0)}
            </div>
            <div className="flex gap-1.5">
              <input
                type="number"
                value={walletAmt}
                onChange={(e) => setWalletAmt(e.target.value)}
                placeholder="₹ credit"
                className="w-24 px-2 py-1.5 rounded border border-slate-300"
              />
              <button
                type="button"
                onClick={() => {
                  const n = Number(walletAmt || 0)
                  if (n > 0) {
                    onAdjustCustomerWallet?.(cust, n)
                    setWalletAmt('')
                  }
                }}
                className="px-3 py-1.5 rounded bg-blue-600 text-white font-bold cursor-pointer"
              >
                Credit
              </button>
            </div>
          </div>
        </div>

        {/* Full Booking & Cancellation Reason History */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 overflow-x-auto space-y-2">
          <h3 className="font-display font-bold text-sm text-slate-900">
            Complete Booking History, Cancellation Reasons &amp; OTP Status ({bookings.length})
          </h3>
          <table className="w-full text-xs text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3">Booking ID</th>
                <th className="py-2 px-3">Type / Route</th>
                <th className="py-2 px-3">Driver / Hospital</th>
                <th className="py-2 px-3">Fare &amp; Status</th>
                <th className="py-2 px-3">Cancellation Reason</th>
                <th className="py-2 px-3">OTP Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bookings.map((b) => {
                const tel = telemetryMap[b.id] || {}
                const matchingBed = bedReqs.find((r) => r.id === b.id || r.bookingId === b.id)
                return (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold">{b.id}<div className="text-[10px] text-slate-400">{b.date_label}</div></td>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-slate-800">{b.category || b.kind}</span>
                      <div className="text-[10px] text-slate-500 truncate max-w-[200px]">{b.pickup} → {b.drop_location}</div>
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      <div>{b.driver_name || '—'}</div>
                      <div className="text-slate-400">{b.vehicle_number || ''}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-extrabold">{formatINR(b.fare)}</div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${b.status === 'Cancelled' ? 'bg-rose-100 text-rose-700' : b.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                        {b.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-rose-700 font-semibold max-w-[180px]">
                      {tel.cancelReason || '—'}
                      {tel.cancelledBy && <div className="text-[10px] text-slate-400">by {tel.cancelledBy}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      <div>Pickup: <strong>{tel.otpUsed ? 'Verified ✓' : 'Pending'}</strong></div>
                      <div>Drop: <strong>{tel.dropOtpUsed ? 'Verified ✓' : 'Pending'}</strong></div>
                      {matchingBed && (
                        <div className="text-blue-700">
                          Hospital OTP: <strong>{matchingBed.otpVerified ? 'Verified ✓' : 'Pending'}</strong>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Payment / Wallet History */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <h3 className="font-display font-bold text-sm text-slate-900">
            Payment &amp; Wallet History ({txns.length})
          </h3>
          {txns.length === 0 ? (
            <div className="text-xs text-slate-400">No wallet transactions recorded.</div>
          ) : (
            txns.map((tx) => (
              <div key={tx.id} className="flex justify-between text-xs py-1.5 border-b border-slate-100">
                <span><strong>{tx.id}</strong> — {tx.title}</span>
                <span className="font-bold">{tx.txn_type === 'credit' ? '+' : '-'}{formatINR(tx.amount)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-base text-slate-900">
            Customer Management ({filtered.length})
          </h2>
          <p className="text-xs text-slate-500">
            Complete profiles, registration details, booking history, cancellation reasons, payments &amp; OTP verification status.
          </p>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or mobile..."
            className="pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2.5 px-3">Customer Name</th>
              <th className="py-2.5 px-3">Mobile</th>
              <th className="py-2.5 px-3">Total / Done / Cancel</th>
              <th className="py-2.5 px-3">Wallet</th>
              <th className="py-2.5 px-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((c) => {
              const myBookings = customerBookings.filter((b) => b.customer_id === c.id)
              const done = myBookings.filter((b) => b.status === 'Completed').length
              const canc = myBookings.filter((b) => b.status === 'Cancelled').length
              return (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900">{c.name}</div>
                    <div className="text-[10px] text-slate-400">{c.id} • {c.email || '—'}</div>
                  </td>
                  <td className="py-3 px-3 font-semibold">{c.mobile}</td>
                  <td className="py-3 px-3">
                    <strong>{myBookings.length}</strong> / <span className="text-emerald-700">{done}</span> / <span className="text-rose-700">{canc}</span>
                  </td>
                  <td className="py-3 px-3 font-extrabold text-emerald-700">{formatINR(c.wallet_balance ?? 0)}</td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => setSelectedCust(c)}
                      className="px-3 py-1.5 rounded-lg bg-[#0B4DD8] text-white font-bold cursor-pointer"
                    >
                      View Full History
                    </button>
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

export function AdminHospitalDocsAndWalletSection({
  hospitals = [],
  hospitalRequests = [],
  onUpdateHospital,
  onApproveHospital,
  onRejectHospital,
}) {
  const [minDrafts, setMinDrafts] = useState({})
  const [previewHosp, setPreviewHosp] = useState(null)

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs overflow-x-auto space-y-3">
        <div>
          <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-blue-600" />
            Hospital Documents, Approval &amp; Wallet Deadlines ({hospitals.length})
          </h2>
          <p className="text-xs text-slate-500">
            Only Approved hospitals meeting minimum balance / deadline receive new bookings. Review uploaded logo, photos, certificates &amp; bank details.
          </p>
        </div>

        <table className="w-full text-xs text-left border-collapse min-w-[820px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2.5 px-3">Hospital</th>
              <th className="py-2.5 px-3">Approval</th>
              <th className="py-2.5 px-3">Wallet / Min Req</th>
              <th className="py-2.5 px-3">Deadline Control</th>
              <th className="py-2.5 px-3">Docs &amp; Photos</th>
              <th className="py-2.5 px-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {hospitals.map((h) => {
              const elig = isHospitalEligibleForBookings(h)
              const minReq = Number(h.minRequiredBalance ?? 0)
              return (
                <tr key={h.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900">{h.name}</div>
                    <div className="text-[10px] text-slate-400">{h.regNumber} • {h.mobile}</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${h.approvalStatus === 'Approved' ? 'bg-emerald-100 text-emerald-700' : h.approvalStatus === 'Disapproved' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                      {h.approvalStatus || 'Pending'}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-extrabold">{formatINR(h.walletBalance ?? 0)}</div>
                    <div className="flex items-center gap-1 mt-1">
                      <input
                        type="number"
                        min="0"
                        value={minDrafts[h.id] ?? String(minReq)}
                        onChange={(e) => setMinDrafts((p) => ({ ...p, [h.id]: e.target.value }))}
                        className="w-16 px-1.5 py-0.5 rounded border border-slate-300 text-[10px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateHospital?.({
                            ...h,
                            minRequiredBalance: Number(minDrafts[h.id] ?? minReq),
                          })
                        }
                        className="px-1.5 py-0.5 rounded bg-slate-800 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex gap-1 mb-1">
                      {[12, 24, 48].map((hrs) => (
                        <button
                          key={hrs}
                          type="button"
                          onClick={() =>
                            onUpdateHospital?.({
                              ...h,
                              walletDeadlineIso: new Date(Date.now() + hrs * 3600 * 1000).toISOString(),
                            })
                          }
                          className="px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-600 hover:text-white text-[10px] font-bold cursor-pointer"
                        >
                          {hrs}h
                        </button>
                      ))}
                    </div>
                    <span className={`text-[10px] font-bold ${elig.eligible ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {elig.eligible ? 'Eligible' : elig.reason}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => setPreviewHosp(h)}
                      className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> View Docs
                    </button>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex gap-1 flex-wrap">
                      {h.approvalStatus !== 'Approved' && (
                        <button
                          type="button"
                          onClick={() => onApproveHospital?.(h)}
                          className="px-2 py-1 rounded bg-emerald-600 text-white font-bold inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <Check className="w-3 h-3" /> Approve
                        </button>
                      )}
                      {h.approvalStatus !== 'Disapproved' && (
                        <button
                          type="button"
                          onClick={() => onRejectHospital?.(h, 'Documents incomplete')}
                          className="px-2 py-1 rounded bg-rose-600 text-white font-bold inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <X className="w-3 h-3" /> Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateHospital?.({ ...h, manuallyBlocked: !h.manuallyBlocked })
                        }
                        className="px-2 py-1 rounded bg-slate-900 text-white font-bold cursor-pointer"
                      >
                        {h.manuallyBlocked ? 'Unblock' : 'Block'}
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Phase 13: Hospital OTP Verification Log */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-2 overflow-x-auto">
        <h3 className="font-display font-bold text-sm text-slate-900">
          Hospital Customer OTP Verification &amp; Uploaded Patient Documents ({hospitalRequests.length})
        </h3>
        <table className="w-full text-xs text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 px-3">Request ID</th>
              <th className="py-2 px-3">Patient</th>
              <th className="py-2 px-3">Hospital</th>
              <th className="py-2 px-3">Document</th>
              <th className="py-2 px-3">OTP Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {hospitalRequests.slice(0, 20).map((r) => (
              <tr key={r.id}>
                <td className="py-2 px-3 font-bold">{r.id}</td>
                <td className="py-2 px-3">{r.patientName} ({r.disease})</td>
                <td className="py-2 px-3">{r.acceptedHospitalName || r.targetHospitalName}</td>
                <td className="py-2 px-3">
                  {r.docFileDataUrl ? (
                    <a
                      href={r.docFileDataUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-700 underline font-bold"
                    >
                      {r.docFileName || 'View Doc'}
                    </a>
                  ) : (
                    r.docFileName || 'None'
                  )}
                </td>
                <td className="py-2 px-3">
                  <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${r.otpVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                    {r.otpVerified ? 'Verified ✓' : 'Pending OTP'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {previewHosp && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                {previewHosp.name} — Documents &amp; Photos
              </h3>
              <button type="button" onClick={() => setPreviewHosp(null)} className="p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {previewHosp.logoDataUrl && (
              <div>
                <div className="text-xs font-bold text-slate-500 mb-1">Hospital Logo</div>
                <img src={previewHosp.logoDataUrl} alt="Logo" className="h-16 rounded-lg border" />
              </div>
            )}
            {Array.isArray(previewHosp.photos) && previewHosp.photos.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-500">Hospital Photos</div>
                <div className="grid grid-cols-3 gap-2">
                  {previewHosp.photos.map((p, i) => (
                    <img key={i} src={p.dataUrl} alt={p.name} className="h-24 w-full object-cover rounded-lg border" />
                  ))}
                </div>
              </div>
            )}
            <div className="text-xs space-y-1 bg-slate-50 p-3 rounded-xl border">
              <div>Reg No: <strong>{previewHosp.regNumber || '—'}</strong></div>
              <div>
                Reg Doc: {previewHosp.regDocDataUrl ? <a href={previewHosp.regDocDataUrl} target="_blank" rel="noreferrer" className="text-blue-700 underline font-bold">{previewHosp.regDocName}</a> : 'Not uploaded'}
              </div>
              <div>
                Certificate: {previewHosp.certDocDataUrl ? <a href={previewHosp.certDocDataUrl} target="_blank" rel="noreferrer" className="text-blue-700 underline font-bold">{previewHosp.certDocName}</a> : 'Not uploaded'}
              </div>
              <div>
                Bank: <strong>{previewHosp.bankDetails?.holderName || '—'}</strong> • {previewHosp.bankDetails?.accountNumber || '—'} • {previewHosp.bankDetails?.ifsc || '—'} • UPI: {previewHosp.bankDetails?.upiId || '—'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function AdminRatingsAuditSection({ customerBookings = [], telemetryMap = {} }) {
  const rows = customerBookings
    .filter((b) => {
      const tel = telemetryMap[b.id] || {}
      return tel.customerToDriverRating || tel.driverToCustomerRating || b.rating_given
    })
    .slice(0, 100)

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3 overflow-x-auto">
      <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
        <Star className="w-5 h-5 text-amber-500 fill-amber-400" />
        Customer &amp; Driver Dual Ratings Audit ({rows.length})
      </h2>
      <table className="w-full text-xs text-left border-collapse min-w-[680px]">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="py-2 px-3">Trip ID</th>
            <th className="py-2 px-3">Customer → Driver</th>
            <th className="py-2 px-3">Driver → Customer</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={3} className="py-6 text-center text-slate-400">
                No dual trip ratings recorded yet.
              </td>
            </tr>
          ) : (
            rows.map((b) => {
              const tel = telemetryMap[b.id] || {}
              const c2d = tel.customerToDriverRating || b.rating_given
              const d2c = tel.driverToCustomerRating
              return (
                <tr key={b.id}>
                  <td className="py-2.5 px-3 font-bold">
                    {b.id}
                    <div className="text-[10px] text-slate-400">{b.customer_name} • {b.driver_name}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    {c2d ? (
                      <div>
                        <span className="font-extrabold text-amber-600">{c2d} ★</span>
                        {tel.customerToDriverFeedback && (
                          <div className="text-[11px] text-slate-600">{tel.customerToDriverFeedback}</div>
                        )}
                      </div>
                    ) : '—'}
                  </td>
                  <td className="py-2.5 px-3">
                    {d2c ? (
                      <div>
                        <span className="font-extrabold text-blue-700">{d2c} ★</span>
                        {tel.driverToCustomerFeedback && (
                          <div className="text-[11px] text-slate-600">{tel.driverToCustomerFeedback}</div>
                        )}
                      </div>
                    ) : '—'}
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
