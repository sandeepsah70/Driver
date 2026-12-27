import React, { useState } from 'react'
import { Check, Plus, Trash2, Trophy, X } from 'lucide-react'
import { computeDriverIncentiveProgress } from '../lib/incentiveUtils'
import { formatINR } from './adminConfig'

export function AdminIncentivesSection({
  drivers = [],
  driverTrips = [],
  customerBookings = [],
  config,
  onSaveConfig,
  onApproveClaim,
  onRejectClaim,
}) {
  const campaigns = config?.incentiveCampaigns || []
  const claims = config?.driverIncentiveClaims || []

  const [title, setTitle] = useState('')
  const [targetBookings, setTargetBookings] = useState('5')
  const [bonusAmount, setBonusAmount] = useState('500')
  const [startDate, setStartDate] = useState('2026-12-01')
  const [endDate, setEndDate] = useState('2027-01-31')
  const [rejectModalClaim, setRejectModalClaim] = useState(null)
  const [rejectNote, setRejectNote] = useState('')

  // Merge driver_trips & customer_bookings into one deduplicated list for progress tracking
  const allTrips = (() => {
    const map = new Map()
    for (const t of driverTrips || []) {
      if (t?.id) map.set(String(t.id), { ...t, driver_id: t.driver_id })
    }
    for (const b of customerBookings || []) {
      if (!b?.id) continue
      const key = String(b.id)
      if (!map.has(key)) {
        map.set(key, {
          id: b.id,
          driver_id: b.driver_id,
          status: b.status,
          created_at: b.created_at || b.updated_at,
          updated_at: b.updated_at,
        })
      }
    }
    return Array.from(map.values())
  })()

  const handleCreateCampaign = (e) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    const target = Math.max(1, parseInt(targetBookings || '5', 10))
    const bonus = Math.max(1, parseInt(bonusAmount || '500', 10))
    if (!cleanTitle) return
    const nextCamp = {
      id: `CMP-${Date.now().toString().slice(-5)}`,
      title: cleanTitle,
      targetBookings: target,
      bonusAmount: bonus,
      startDate,
      endDate,
      status: 'Active',
    }
    onSaveConfig(
      { ...config, incentiveCampaigns: [nextCamp, ...campaigns] },
      `Incentive campaign "${cleanTitle}" created!`
    )
    setTitle('')
  }

  const toggleCampaignStatus = (campId) => {
    const next = campaigns.map((c) =>
      c.id === campId ? { ...c, status: c.status === 'Active' ? 'Paused' : 'Active' } : c
    )
    onSaveConfig({ ...config, incentiveCampaigns: next }, 'Campaign status updated')
  }

  const deleteCampaign = (campId) => {
    const next = campaigns.filter((c) => c.id !== campId)
    onSaveConfig({ ...config, incentiveCampaigns: next }, 'Campaign deleted')
  }

  const totalPaid = claims
    .filter((c) => c.status === 'Approved' || c.status === 'Paid')
    .reduce((sum, c) => sum + Number(c.bonusAmount || 0), 0)
  const totalPending = claims
    .filter((c) => c.status === 'Pending')
    .reduce((sum, c) => sum + Number(c.bonusAmount || 0), 0)

  return (
    <div className="space-y-4">
      {/* KPI Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">Active Campaigns</div>
          <div className="font-display text-2xl font-extrabold text-slate-900 mt-0.5">
            {campaigns.filter((c) => c.status === 'Active').length}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">Total Drivers Tracked</div>
          <div className="font-display text-2xl font-extrabold text-blue-700 mt-0.5">
            {drivers.length}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-4">
          <div className="text-xs font-semibold text-emerald-700">Incentives Paid / Approved</div>
          <div className="font-display text-2xl font-extrabold text-emerald-700 mt-0.5">
            {formatINR(totalPaid)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-amber-200 p-4">
          <div className="text-xs font-semibold text-amber-700">Pending Approvals</div>
          <div className="font-display text-2xl font-extrabold text-amber-700 mt-0.5">
            {formatINR(totalPending)}
          </div>
        </div>
      </div>

      {/* Create New Campaign Form */}
      <form
        onSubmit={handleCreateCampaign}
        className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-500" />
          <h2 className="font-display font-bold text-base text-slate-900">
            Create New Incentive Campaign
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          Only <strong>Completed</strong> bookings count (Cancelled bookings excluded, zero double counting).
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Campaign Name (e.g. 5 Trips = ₹500)"
            required
            className="sm:col-span-2 lg:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold outline-none focus:border-blue-600"
          />
          <input
            type="number"
            min="1"
            value={targetBookings}
            onChange={(e) => setTargetBookings(e.target.value)}
            placeholder="Target Trips"
            required
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold outline-none focus:border-blue-600"
          />
          <input
            type="number"
            min="1"
            value={bonusAmount}
            onChange={(e) => setBonusAmount(e.target.value)}
            placeholder="Bonus (₹)"
            required
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold outline-none focus:border-blue-600"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Create Campaign
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 max-w-md">
          <div>
            <label className="text-[11px] font-bold text-slate-500 block">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-0.5 w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 block">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-0.5 w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
            />
          </div>
        </div>
      </form>

      {/* Campaigns Table */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">
          Incentive Campaigns ({campaigns.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3">Campaign</th>
                <th className="py-2 px-3">Target</th>
                <th className="py-2 px-3">Bonus</th>
                <th className="py-2 px-3">Dates</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campaigns.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-bold text-slate-900">
                    {c.title}
                    <div className="text-[10px] text-slate-400">{c.id}</div>
                  </td>
                  <td className="py-2.5 px-3 font-semibold">{c.targetBookings} Completed</td>
                  <td className="py-2.5 px-3 font-extrabold text-emerald-700">{formatINR(c.bonusAmount)}</td>
                  <td className="py-2.5 px-3 text-slate-500">
                    {c.startDate} → {c.endDate}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        c.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleCampaignStatus(c.id)}
                        className="px-2.5 py-1 rounded bg-slate-900 text-white font-bold cursor-pointer"
                      >
                        {c.status === 'Active' ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCampaign(c.id)}
                        className="p-1.5 rounded bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        title="Delete campaign"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Driver Live Progress Table */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">
          All Drivers&apos; Incentive Progress
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3">Driver</th>
                <th className="py-2 px-3">Completed Trips</th>
                <th className="py-2 px-3">Campaign Progress</th>
                <th className="py-2 px-3">Total Earned</th>
                <th className="py-2 px-3">Received / Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {drivers.map((drv) => {
                const prog = computeDriverIncentiveProgress({
                  driverId: drv.id,
                  trips: allTrips,
                  campaigns,
                  claims,
                })
                return (
                  <tr key={drv.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{drv.name}</div>
                      <div className="text-[10px] text-slate-400">{drv.id}</div>
                    </td>
                    <td className="py-2.5 px-3 font-extrabold text-slate-900">
                      {prog.totalCompletedUnique}
                    </td>
                    <td className="py-2.5 px-3 space-y-1.5 min-w-[200px]">
                      {prog.campaignResults.slice(0, 3).map((cr) => (
                        <div key={cr.id}>
                          <div className="flex justify-between text-[10px] font-bold">
                            <span className="truncate max-w-[130px]">{cr.title}</span>
                            <span>
                              {cr.completedCount}/{cr.targetBookings}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${cr.reached ? 'bg-emerald-600' : 'bg-blue-600'}`}
                              style={{ width: `${cr.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </td>
                    <td className="py-2.5 px-3 font-extrabold text-emerald-700">
                      {formatINR(prog.totalBonusEarned)}
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      <div className="font-bold text-emerald-700">
                        Paid: {formatINR(prog.receivedIncentive)}
                      </div>
                      <div className="font-bold text-amber-700">
                        Pending: {formatINR(prog.pendingIncentive)}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Incentive Claims / Payment Records */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">
          Incentive Payment Records &amp; Approvals ({claims.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3">Claim ID</th>
                <th className="py-2 px-3">Driver</th>
                <th className="py-2 px-3">Campaign</th>
                <th className="py-2 px-3">Bonus</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {claims.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No incentive claims recorded yet. Claims appear automatically when drivers hit campaign milestones!
                  </td>
                </tr>
              ) : (
                claims.map((cl) => (
                  <tr key={cl.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold">{cl.id}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{cl.driverName}</div>
                      <div className="text-[10px] text-slate-400">{cl.driverId} • {cl.earnedAt}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      {cl.campaignTitle}
                      <div className="text-[10px] text-slate-500">
                        {cl.completedCount}/{cl.targetBookings} completed trips
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-extrabold text-emerald-700">
                      {formatINR(cl.bonusAmount)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          cl.status === 'Approved' || cl.status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-700'
                            : cl.status === 'Rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {cl.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex gap-1.5">
                        {cl.status !== 'Approved' && (
                          <button
                            type="button"
                            onClick={() => onApproveClaim?.(cl)}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Approve
                          </button>
                        )}
                        {cl.status !== 'Rejected' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRejectModalClaim(cl)
                              setRejectNote('')
                            }}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" /> Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {rejectModalClaim && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 shadow-xl">
            <h3 className="font-display font-bold text-base text-slate-900">
              Reject Incentive Claim ({rejectModalClaim.id})
            </h3>
            <textarea
              rows={3}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Enter reason for rejecting this incentive claim..."
              className="w-full p-3 rounded-lg border border-slate-300 text-xs outline-none focus:border-rose-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalClaim(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onRejectClaim?.(rejectModalClaim, rejectNote.trim() || 'Rejected by Admin')
                  setRejectModalClaim(null)
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Reject Claim
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
