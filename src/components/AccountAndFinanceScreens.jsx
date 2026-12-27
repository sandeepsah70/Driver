import React, { useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BadgeCheck,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Edit3,
  FileCheck2,
  Globe,
  Headphones,
  History,
  Info,
  Landmark,
  Lock,
  LogOut,
  MessageCircle,
  PhoneCall,
  Plus,
  Send,
  Settings,
  SlidersHorizontal,
  Star,
  Trophy,
  Wallet,
  X,
} from 'lucide-react'
import { AmbulanceIllustration, DriverAvatar } from './BrandAssets'
import { computeDriverIncentiveProgress } from '../lib/incentiveUtils'
import { computeDriverIncomeStats } from '../lib/masterRules'

export function IncentivesScreen({ state, campaigns = [], claims = [] }) {
  const driverId = state.driver?.driverId || 'DRV2026'
  const progress = computeDriverIncentiveProgress({
    driverId,
    trips: state.tripHistory || [],
    campaigns,
    claims,
  })
  const activeCampaigns = progress.campaignResults.filter((c) => c.status !== 'Paused')

  return (
    <div className="space-y-4">
      {/* Trophy Hero Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center shadow-2xs space-y-3">
        <div className="w-14 h-14 rounded-full bg-amber-50 border border-amber-200 mx-auto flex items-center justify-center text-amber-500">
          <Trophy className="w-8 h-8" />
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-500">
            Completed Bookings Counted: <strong className="text-slate-900">{progress.totalCompletedUnique}</strong> (Cancelled excluded)
          </div>
          <div className="text-sm font-bold text-slate-700 mt-1">Total Bonus Earned</div>
          <div className="font-display text-4xl font-extrabold text-green-700 mt-0.5">
            ₹{progress.totalBonusEarned.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
            <div className="text-amber-700 font-semibold">Pending Incentive</div>
            <div className="font-display font-extrabold text-lg text-amber-900">
              ₹{progress.pendingIncentive.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <div className="text-emerald-700 font-semibold">Received Incentive</div>
            <div className="font-display font-extrabold text-lg text-emerald-900">
              ₹{progress.receivedIncentive.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </div>

      {/* Live Campaign Progress Bars */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base text-slate-900">Active Bonus Campaigns</h3>
          <span className="text-[11px] font-bold text-slate-500">{activeCampaigns.length} Active</span>
        </div>

        <div className="space-y-3.5">
          {activeCampaigns.map((camp) => (
            <div
              key={camp.id}
              className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-slate-900">{camp.title}</div>
                  <div className="text-[11px] text-slate-500">
                    {camp.startDate || 'Active'} → {camp.endDate || 'Ongoing'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display font-extrabold text-base text-green-700">
                    ₹{camp.bonusAmount.toLocaleString('en-IN')}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      camp.claimStatus === 'Approved' || camp.claimStatus === 'Paid'
                        ? 'bg-emerald-100 text-emerald-800'
                        : camp.claimStatus === 'Rejected'
                        ? 'bg-rose-100 text-rose-700'
                        : camp.reached
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {camp.claimStatus}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                  <span>
                    {camp.completedCount} / {camp.targetBookings} Bookings Completed
                  </span>
                  <span className="text-green-700">
                    {camp.reached
                      ? 'Target Reached! 🎉'
                      : `${camp.remaining} more to unlock ₹${camp.bonusAmount}`}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      camp.reached ? 'bg-emerald-600' : 'bg-[#16A34A]'
                    }`}
                    style={{ width: `${camp.pct}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Incentive History */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">Incentive History</h3>
        {progress.driverClaims.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-4 bg-slate-50 rounded-xl">
            Complete your target bookings to unlock automatic wallet incentives!
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {progress.driverClaims.map((cl) => (
              <div key={cl.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900">{cl.campaignTitle}</div>
                  <div className="text-[11px] text-slate-500">
                    {cl.earnedAt || 'Processed'} • {cl.completedCount}/{cl.targetBookings} trips
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-extrabold text-sm text-green-700">
                    +₹{Number(cl.bonusAmount || 0).toLocaleString('en-IN')}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      cl.status === 'Approved' || cl.status === 'Paid'
                        ? 'bg-emerald-100 text-emerald-700'
                        : cl.status === 'Rejected'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {cl.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex items-center justify-center gap-2 text-xs font-bold text-amber-800">
          <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
          Today&apos;s Earnings: ₹{state.todayEarnings.toLocaleString('en-IN')}
        </div>
      </div>
    </div>
  )
}

export function WalletScreen({
  state,
  withdrawalRequests = [],
  onAddMoney,
  onWithdraw,
  onSaveBank,
}) {
  const [modal, setModal] = useState(null) // 'add' | 'withdraw' | 'bank' | null
  const [amount, setAmount] = useState('500')
  const [bankForm, setBankForm] = useState(state.bankDetails || {})

  const istStats = computeDriverIncomeStats(state.tripHistory || [])
  const totalEarnings = istStats.totalIncome
  const todayIstEarnings = istStats.todayIncome
  const yesterdayIstEarnings = istStats.yesterdayIncome
  const dateWiseEntries = Object.entries(istStats.dateWiseMap || {})
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 10)
  const pendingBalance = (withdrawalRequests || [])
    .filter((w) => w.status === 'Pending')
    .reduce((sum, w) => sum + Number(w.amount || 0), 0)

  const handleSubmit = (e) => {
    e.preventDefault()
    const num = parseInt(amount, 10)
    if (!num || num <= 0) return
    if (modal === 'add') {
      onAddMoney(num)
    } else if (modal === 'withdraw') {
      onWithdraw(num, bankForm)
    }
    setModal(null)
  }

  return (
    <div className="space-y-4">
      {/* Earnings KPI Summary Grid (Phases 4 & 7 — IST 12 AM reset) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {[
          { label: `Today Income (IST)`, value: `₹${todayIstEarnings.toLocaleString('en-IN')}`, tone: 'bg-blue-50 border-blue-200 text-blue-800' },
          { label: `Yesterday Income (IST)`, value: `₹${yesterdayIstEarnings.toLocaleString('en-IN')}`, tone: 'bg-indigo-50 border-indigo-200 text-indigo-800' },
          { label: 'Total Income', value: `₹${totalEarnings.toLocaleString('en-IN')}`, tone: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
          { label: 'Completed Bookings', value: String(istStats.completedCount), tone: 'bg-slate-50 border-slate-200 text-slate-900' },
          { label: 'Available Balance', value: `₹${state.walletBalance.toLocaleString('en-IN')}`, tone: 'bg-green-50 border-green-300 text-green-800' },
          { label: 'Pending Withdrawal', value: `₹${pendingBalance.toLocaleString('en-IN')}`, tone: 'bg-amber-50 border-amber-200 text-amber-800' },
        ].map((card) => (
          <div key={card.label} className={`rounded-2xl border p-3.5 shadow-2xs ${card.tone}`}>
            <div className="text-[11px] font-bold opacity-80">{card.label}</div>
            <div className="font-display font-extrabold text-xl mt-0.5">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Date-Wise Income History (IST 12:00 AM Rollover) */}
      {dateWiseEntries.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-slate-900">
              Daily Income Log (IST Midnight Reset)
            </h3>
            <span className="text-[10px] font-bold text-slate-500">
              Today: {istStats.todayIstKey}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {dateWiseEntries.map(([dateKey, amt]) => (
              <div
                key={dateKey}
                className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between"
              >
                <span className="font-semibold text-slate-600">
                  {dateKey === istStats.todayIstKey
                    ? 'Today'
                    : dateKey === istStats.yesterdayIstKey
                    ? 'Yesterday'
                    : dateKey}
                </span>
                <span className="font-extrabold text-emerald-700">₹{amt.toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Wallet Action Hero + Bank Account Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-slate-500">Linked Payout Bank Account</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">
              {state.bankDetails?.bankName || 'Add Bank Account'} •{' '}
              {state.bankDetails?.accountNumber
                ? `A/C ****${String(state.bankDetails.accountNumber).slice(-4)}`
                : state.bankDetails?.upiId || 'Not configured'}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  state.bankDetails?.verificationStatus === 'Verified'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {state.bankDetails?.verificationStatus || 'Pending Verification'}
              </span>
              {state.bankDetails?.ifsc && (
                <span className="text-[11px] text-slate-500 font-semibold">
                  IFSC: {state.bankDetails.ifsc}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setBankForm(state.bankDetails || {})
              setModal('bank')
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
          >
            {state.bankDetails?.accountNumber ? 'Edit Bank' : '+ Add Bank Account'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setAmount('500')
              setModal('add')
            }}
            className="py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Money
          </button>
          <button
            type="button"
            onClick={() => {
              setBankForm(state.bankDetails || {})
              setAmount('1000')
              setModal('withdraw')
            }}
            className="py-3 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            Withdraw Now
          </button>
        </div>
      </div>

      {/* Withdrawal History */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">
          Withdrawal History ({withdrawalRequests.length})
        </h3>
        {withdrawalRequests.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-4 bg-slate-50 rounded-xl">
            No withdrawal requests placed yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {withdrawalRequests.map((w) => (
              <div key={w.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900">
                    {w.id} • {w.bankOrUpi}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {w.requestedAt}
                    {w.reason ? ` • Note: ${w.reason}` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-extrabold text-sm text-slate-900">
                    ₹{Number(w.amount || 0).toLocaleString('en-IN')}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      w.status === 'Approved'
                        ? 'bg-emerald-100 text-emerald-700'
                        : w.status === 'Disapproved'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {w.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Per-Booking Earnings Breakdown / Transactions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">
          Per-Booking Earnings &amp; Transactions
        </h3>
        <div className="divide-y divide-slate-100">
          {state.transactions.map((txn) => (
            <div key={txn.id} className="py-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      txn.type === 'credit'
                        ? 'bg-green-50 text-green-600'
                        : 'bg-red-50 text-red-600'
                    }`}
                  >
                    {txn.type === 'credit' ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{txn.title}</div>
                    <div className="text-[11px] text-slate-400">{txn.date} • {txn.id}</div>
                  </div>
                </div>
                <span
                  className={`font-bold text-sm ${
                    txn.type === 'credit' ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  {txn.type === 'credit' ? '+' : '-'}₹{txn.amount}
                </span>
              </div>
              {txn.breakdown && (
                <div className="ml-12 p-2.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Total Booking</span>
                    <span className="font-bold text-slate-900">₹{txn.breakdown.totalAmount}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Commission Deducted</span>
                    <span className="font-bold text-rose-600">-₹{txn.breakdown.commissionDeducted}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Driver Earning</span>
                    <span className="font-bold text-emerald-700">₹{txn.breakdown.driverEarning}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Hospital Share</span>
                    <span className="font-bold text-blue-700">₹{txn.breakdown.hospitalEarning || 0}</span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Add / Withdraw / Bank Modal */}
      {(modal === 'add' || modal === 'withdraw') && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">
                {modal === 'add' ? 'Add Money to Wallet' : 'Withdraw Now to Bank'}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500">Withdrawal / Add Amount (₹)</label>
              <input
                type="number"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 w-full px-3.5 py-3 rounded-xl border border-slate-300 text-lg font-bold text-slate-900 outline-none focus:border-green-600"
              />
              <div className="flex gap-2 mt-2">
                {['500', '1000', '2000'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(preset)}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    +₹{preset}
                  </button>
                ))}
              </div>
            </div>

            {modal === 'withdraw' && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] space-y-0.5 text-slate-700">
                <div className="font-bold text-slate-900">
                  {state.bankDetails?.holderName || 'Missing Holder Name'}
                </div>
                <div>
                  {state.bankDetails?.bankName || 'Bank'} • A/C {state.bankDetails?.accountNumber || '—'} • IFSC {state.bankDetails?.ifsc || '—'}
                </div>
                <div>UPI: {state.bankDetails?.upiId || '—'}</div>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
            >
              {modal === 'add' ? 'Proceed via UPI' : 'Submit Withdrawal Request'}
            </button>
          </form>
        </div>
      )}

      {modal === 'bank' && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">Add / Edit Bank Account</h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            {[
              { key: 'holderName', label: 'Account Holder Name' },
              { key: 'accountNumber', label: 'Bank Account Number' },
              { key: 'ifsc', label: 'IFSC Code' },
              { key: 'bankName', label: 'Bank Name' },
              { key: 'upiId', label: 'UPI ID' },
            ].map((f) => (
              <div key={f.key}>
                <label className="text-xs font-semibold text-slate-500">{f.label}</label>
                <input
                  value={bankForm[f.key] || ''}
                  onChange={(e) => setBankForm({ ...bankForm, [f.key]: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold outline-none focus:border-green-600"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                onSaveBank?.({ ...bankForm, verificationStatus: 'Pending Verification' })
                setModal(null)
              }}
              className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
            >
              Save Bank Account (Send for Admin Verification)
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function ProfileScreen({ state, onNavigate, onUpdateDriver, onLogout, onCallSupport }) {
  const [editOpen, setEditOpen] = useState(false)
  const [form, setForm] = useState(state.driver)

  const menuItems = [
    { label: 'My Earnings & Incentives', icon: Wallet, tab: 'incentives' },
    { label: 'Trip History', icon: History, tab: 'trips' },
    { label: 'Vehicle & My Documents', icon: FileCheck2, tab: 'documents' },
    { label: 'Select Services', icon: SlidersHorizontal, tab: 'duty' },
    { label: 'Bank Details', icon: Landmark, tab: 'bank' },
    { label: 'Notifications', icon: Bell, tab: 'notifications' },
    { label: 'Help & Support (8658941501)', icon: Headphones, tab: 'support' },
    { label: 'Settings', icon: Settings, tab: 'settings' },
  ]

  return (
    <div className="space-y-4">
      {/* Driver Identity Card (combining Ola Driver + Image 2 Profile) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-lime-200/40 pointer-events-none" />
        <div className="flex flex-col items-center text-center">
          <div className="relative">
            <DriverAvatar name={state.driver.name} photoUrl={state.driver.photoUrl} size="lg" />
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center border-2 border-white">
              <BadgeCheck className="w-3.5 h-3.5" />
            </span>
          </div>
          <h2 className="mt-3 font-display text-xl font-extrabold text-slate-900">
            {state.driver.name}
          </h2>
          <div className="text-xs font-semibold text-slate-500 mt-0.5">
            Driver ID: {state.driver.driverId}
          </div>
          <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-xs font-bold text-slate-900">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            {state.driver.rating} • {state.driver.status}
          </div>
        </div>

        {/* Key Info Grid from Image 2 */}
        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 gap-2.5 text-xs">
          <div className="bg-slate-50 rounded-xl p-2.5">
            <span className="text-slate-400 block">Mobile</span>
            <span className="font-bold text-slate-800">{state.driver.mobile}</span>
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5">
            <span className="text-slate-400 block">Ambulance No</span>
            <span className="font-bold text-slate-800">{state.vehicle.number}</span>
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5 col-span-2">
            <span className="text-slate-400 block">Vehicle Name</span>
            <span className="font-bold text-slate-800">{state.vehicle.name || state.vehicle.type}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setForm(state.driver)
            setEditOpen(true)
          }}
          className="mt-3 w-full py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" />
          Edit Profile
        </button>
      </div>

      {/* Exact Ola Driver Menu List */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
        {menuItems.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.tab}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <Icon className="w-5 h-5 text-slate-800" />
                <span className="text-sm font-semibold text-slate-800">{item.label}</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )
        })}

        <button
          type="button"
          onClick={onLogout}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-red-50 transition text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <LogOut className="w-5 h-5 text-red-600" />
            <span className="text-sm font-semibold text-red-600">Logout</span>
          </div>
          <ChevronRight className="w-4 h-4 text-red-400" />
        </button>
      </div>

      {/* Exact Ola Driver Need Help Footer */}
      <button
        type="button"
        onClick={onCallSupport}
        className="w-full bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-center gap-3 hover:border-green-500 transition shadow-2xs cursor-pointer"
      >
        <Headphones className="w-6 h-6 text-slate-900" />
        <div className="text-left">
          <div className="text-xs font-bold text-slate-900">Need Help?</div>
          <div className="text-xs font-semibold text-green-700">Call 8658941501</div>
        </div>
      </button>

      {/* Edit Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-3">
            <h3 className="font-display font-bold text-lg text-slate-900">Edit Profile</h3>
            <div>
              <label className="text-xs font-semibold text-slate-500">Full Name</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500">Mobile Number</label>
              <input
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500">Email</label>
              <input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateDriver(form)
                  setEditOpen(false)
                }}
                className="flex-1 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function VehicleDocumentsScreen({ state, onToggleDoc }) {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg text-slate-900">Assigned Vehicle &amp; Documents</h2>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600 inline-flex items-center gap-1">
            <Lock className="w-3 h-3" /> Admin Controlled
          </span>
        </div>

        <div className="flex justify-center bg-slate-50 rounded-2xl py-3">
          <AmbulanceIllustration className="w-52 h-28" />
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block">Vehicle No.</span>
            <span className="font-extrabold text-sm text-slate-900">{state.vehicle.number}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block">Vehicle Name</span>
            <span className="font-extrabold text-xs text-slate-900">
              {state.vehicle.name || state.vehicle.type}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
            <span className="text-emerald-700 block">Odometer</span>
            <span className="font-extrabold text-sm text-emerald-900">
              {(state.vehicle.odometerKm || 42142).toLocaleString('en-IN')} km
            </span>
          </div>
        </div>

        <div className="text-[11px] font-semibold text-slate-500 bg-blue-50/70 border border-blue-200 rounded-xl px-3 py-2">
          Vehicle assignment &amp; category permissions can only be changed from Admin Panel.
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base text-slate-900">Uploaded Documents</h3>
          <span className="px-2.5 py-1 rounded-full bg-green-100 text-green-700 text-xs font-bold inline-flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Verified
          </span>
        </div>

        <div className="space-y-2.5">
          {Object.entries(state.documents).map(([key, doc]) => (
            <button
              key={key}
              type="button"
              onClick={() => onToggleDoc(key)}
              className="w-full p-3.5 rounded-xl border border-slate-200 hover:border-green-500 flex items-center justify-between text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <FileCheck2 className="w-5 h-5 text-green-600" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">{doc.label}</div>
                  <div className="text-[11px] text-green-600 font-medium">
                    {doc.uploaded ? 'Uploaded & Verified' : 'Tap to Upload'}
                  </div>
                </div>
              </div>
              <CheckCircle2
                className={`w-5 h-5 ${doc.uploaded ? 'text-green-600' : 'text-slate-300'}`}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function PackageDetailsScreen({ state, onSubscribe }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs text-center space-y-5">
      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
        <Award className="w-4 h-4" />
        {state.subscription.active ? `Active • Valid Till ${state.subscription.validTill}` : 'Plan Expired'}
      </div>

      <div>
        <div className="font-display text-4xl font-extrabold text-green-700">
          ₹{state.subscription.price.toLocaleString('en-IN')}
        </div>
        <div className="text-sm font-bold text-slate-700 mt-1">
          {state.subscription.planName}
        </div>
      </div>

      <div className="space-y-2.5 text-left bg-slate-50 rounded-2xl p-4 border border-slate-100">
        {[
          'Mini Ambulance & Emergency Dispatch Priority',
          '24×7 Priority Driver & Hospital Support',
          'Weekly Incentives up to ₹500 per milestone',
          'Zero Commission on Direct Hospital Transfers',
        ].map((perk) => (
          <div key={perk} className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
            <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
            <span>{perk}</span>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={onSubscribe}
        className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm shadow-sm cursor-pointer"
      >
        {state.subscription.active ? 'Renew Package (₹5,000)' : 'Subscribe Now'}
      </button>
    </div>
  )
}

export function NotificationsScreen({ notifications, onMarkAllRead, onSelectNotification }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold text-lg text-slate-900">Notifications</h2>
        <button
          type="button"
          onClick={onMarkAllRead}
          className="text-xs font-bold text-green-700 hover:underline cursor-pointer"
        >
          Mark all read
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs">
        {notifications.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => onSelectNotification(n)}
            className={`w-full p-4 flex items-start justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer ${
              !n.read ? 'bg-emerald-50/35' : ''
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  !n.read ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  {n.title}
                  {!n.read && <span className="w-2 h-2 rounded-full bg-green-600" />}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">{n.subtitle}</div>
                <div className="text-[11px] text-slate-400 mt-1">{n.time}</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
          </button>
        ))}
      </div>
    </div>
  )
}

export function BankDetailsScreen({ bankDetails, onSave }) {
  const [form, setForm] = useState(bankDetails)

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-green-700 flex items-center justify-center">
          <Building2 className="w-6 h-6" />
        </div>
        <div>
          <h2 className="font-display font-bold text-lg text-slate-900">Bank Details</h2>
          <p className="text-xs text-slate-500">Used for instant wallet payouts &amp; incentives</p>
          <span
            className={`inline-flex mt-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              bankDetails?.verificationStatus === 'Verified'
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {bankDetails?.verificationStatus || 'Pending Verification'}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {[
          { key: 'holderName', label: 'Account Holder Name' },
          { key: 'bankName', label: 'Bank Name' },
          { key: 'accountNumber', label: 'Account Number' },
          { key: 'ifsc', label: 'IFSC Code' },
          { key: 'upiId', label: 'UPI ID' },
        ].map((f) => (
          <div key={f.key}>
            <label className="text-xs font-semibold text-slate-500">{f.label}</label>
            <input
              value={form[f.key]}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 outline-none focus:border-green-600"
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onSave(form)}
        className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
      >
        Save Bank Details
      </button>
    </div>
  )
}

export function SupportScreen({ messages, onSendMessage, onCallSupport }) {
  const [text, setText] = useState('')
  const [chatOpen, setChatOpen] = useState(true)

  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    onSendMessage(text.trim())
    setText('')
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center shadow-2xs space-y-4">
        <div className="w-16 h-16 rounded-full bg-emerald-50 text-green-700 mx-auto flex items-center justify-center">
          <Headphones className="w-8 h-8" />
        </div>
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900">Need Help?</h2>
          <p className="text-xs text-slate-500 mt-1">
            Contact our 24×7 Ambulance Driver support team • Helpline:{' '}
            <strong className="text-green-700">8658941501</strong>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCallSupport}
            className="py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PhoneCall className="w-4 h-4" />
            Call 8658941501
          </button>
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            className="py-3 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            Chat Support
          </button>
        </div>
      </div>

      {chatOpen && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="px-4 py-3 bg-slate-900 text-white text-xs font-bold flex items-center justify-between">
            <span>Live Support Chat (Online)</span>
            <span className="w-2 h-2 rounded-full bg-lime-400" />
          </div>
          <div className="p-4 space-y-2.5 max-h-60 overflow-y-auto bg-slate-50">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === 'driver' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-xs ${
                    m.sender === 'driver'
                      ? 'bg-[#16A34A] text-white rounded-br-xs'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs'
                  }`}
                >
                  <div>{m.text}</div>
                  <div className="text-[9px] opacity-70 mt-1 text-right">{m.time}</div>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={submit} className="p-2.5 bg-white border-t border-slate-200 flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type your issue (e.g. payout, trip, RC)..."
              className="flex-1 px-3 py-2 rounded-xl bg-slate-100 text-xs outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-green-600 text-white flex items-center justify-center cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  )
}

export function SettingsScreen({ state, onToggleOnline, onChangeLanguage, onChangePassword, onLogout }) {
  const [pwdOpen, setPwdOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [newPwd, setNewPwd] = useState('')

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
        {/* On Duty / Off Duty */}
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-green-600" />
            <div>
              <div className="text-sm font-bold text-slate-900">On Duty / Off Duty</div>
              <div className="text-xs text-slate-500">
                {state.isOnline ? 'Currently On Duty' : 'Currently Off Duty'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleOnline}
            className={`w-12 h-7 rounded-full p-1 transition flex items-center cursor-pointer ${
              state.isOnline ? 'bg-green-600 justify-end' : 'bg-slate-300 justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow" />
          </button>
        </div>

        {/* Language Selector */}
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-slate-700" />
            <div>
              <div className="text-sm font-bold text-slate-900">Language</div>
              <div className="text-xs text-slate-500">
                {state.language === 'en' ? 'English' : 'हिन्दी (Hindi)'}
              </div>
            </div>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              className={`px-3 py-1 rounded-lg cursor-pointer ${
                state.language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('hi')}
              className={`px-3 py-1 rounded-lg cursor-pointer ${
                state.language === 'hi' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPwdOpen(true)}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-slate-700" />
            <span className="text-sm font-bold text-slate-900">Change Password</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => setAboutOpen(true)}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <Info className="w-5 h-5 text-slate-700" />
            <span className="text-sm font-bold text-slate-900">About App</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="w-full p-4 flex items-center justify-between hover:bg-red-50 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <LogOut className="w-5 h-5 text-red-600" />
            <span className="text-sm font-bold text-red-600">Logout</span>
          </div>
          <ChevronRight className="w-4 h-4 text-red-400" />
        </button>
      </div>

      {pwdOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <h3 className="font-display font-bold text-lg text-slate-900">Change Password</h3>
            <input
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              placeholder="Enter new password"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-green-600"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPwdOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangePassword(newPwd)
                  setNewPwd('')
                  setPwdOpen(false)
                }}
                className="flex-1 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold cursor-pointer"
              >
                Update
              </button>
            </div>
          </div>
        </div>
      )}

      {aboutOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-3 text-center">
            <h3 className="font-display font-bold text-lg text-slate-900">
              Ambulance Driver Portal
            </h3>
            <p className="text-xs text-slate-500">
              Version 2.6.0 • Service with Humanity. Complete emergency dispatch, live navigation, wallet & incentive suite.
            </p>
            <button
              type="button"
              onClick={() => setAboutOpen(false)}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
