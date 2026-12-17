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
  PackageCheck,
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

export function IncentivesScreen({ state }) {
  const milestones = [
    { label: '5 Trips Completed', bonus: 500, done: state.weeklyTripsCount >= 5 },
    { label: 'Extra Service (ICU / Night)', bonus: 500, done: true },
    { label: 'Performance Bonus (4.8★)', bonus: 500, done: state.driver.rating >= 4.7 },
  ]

  const pct = Math.min(100, Math.round((state.weeklyTripsCount / 7) * 100))

  return (
    <div className="space-y-4">
      {/* Trophy Hero Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center shadow-2xs space-y-3">
        <div className="w-16 h-16 rounded-full bg-amber-50 border border-amber-200 mx-auto flex items-center justify-center text-amber-500">
          <Trophy className="w-9 h-9" />
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-400">
            This Week (16 – 22 Dec 2026)
          </div>
          <div className="text-sm font-bold text-slate-700 mt-1">Total Incentives</div>
          <div className="font-display text-4xl font-extrabold text-green-700 mt-0.5">
            ₹{state.totalIncentives.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="pt-2">
          <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1.5">
            <span>Weekly Trips Progress</span>
            <span>{state.weeklyTripsCount} / 7 Trips</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-[#16A34A] rounded-full transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Incentive Details */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">Incentive Details</h3>
        <div className="divide-y divide-slate-100">
          {milestones.map((m) => (
            <div key={m.label} className="py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2
                  className={`w-5 h-5 ${m.done ? 'text-green-600' : 'text-slate-300'}`}
                />
                <span className="text-sm font-semibold text-slate-800">{m.label}</span>
              </div>
              <span className="font-bold text-sm text-green-700">₹{m.bonus}</span>
            </div>
          ))}
        </div>

        <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex items-center justify-center gap-2 text-xs font-bold text-amber-800">
          <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
          Keep doing great work! Today&apos;s Earnings: ₹{state.todayEarnings.toLocaleString('en-IN')}
        </div>
      </div>
    </div>
  )
}

export function WalletScreen({ state, onAddMoney, onWithdraw }) {
  const [modal, setModal] = useState(null) // 'add' | 'withdraw' | null
  const [amount, setAmount] = useState('500')

  const handleSubmit = (e) => {
    e.preventDefault()
    const num = parseInt(amount, 10)
    if (!num || num <= 0) return
    if (modal === 'add') {
      onAddMoney(num)
    } else {
      onWithdraw(num)
    }
    setModal(null)
  }

  return (
    <div className="space-y-4">
      {/* Wallet Balance Hero */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center shadow-2xs space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-green-700 mx-auto flex items-center justify-center">
          <Wallet className="w-8 h-8" />
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-500">Available Balance</div>
          <div className="font-display text-4xl font-extrabold text-slate-950 mt-1">
            ₹{state.walletBalance.toLocaleString('en-IN')}
          </div>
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
              setAmount('1000')
              setModal('withdraw')
            }}
            className="py-3 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            Withdraw
          </button>
        </div>
      </div>

      {/* Transactions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">Transactions</h3>
        <div className="divide-y divide-slate-100">
          {state.transactions.map((txn) => (
            <div key={txn.id} className="py-3 flex items-center justify-between gap-3">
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
          ))}
        </div>
      </div>

      {/* Add / Withdraw Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">
                {modal === 'add' ? 'Add Money to Wallet' : 'Withdraw to Bank'}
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
              <label className="text-xs font-semibold text-slate-500">Amount (₹)</label>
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

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
            >
              {modal === 'add' ? 'Proceed via UPI' : `Transfer to ${state.bankDetails.bankName}`}
            </button>
          </form>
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
    { label: 'Package Details (₹5,000/mo)', icon: PackageCheck, tab: 'package' },
    { label: 'Bank Details', icon: Landmark, tab: 'bank' },
    { label: 'Notifications', icon: Bell, tab: 'notifications' },
    { label: 'Help & Support', icon: Headphones, tab: 'support' },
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
          <div className="bg-slate-50 rounded-xl p-2.5">
            <span className="text-slate-400 block">Vehicle Name</span>
            <span className="font-bold text-slate-800">{state.vehicle.name || state.vehicle.type}</span>
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5">
            <span className="text-slate-400 block">Package</span>
            <span className="font-bold text-green-700">₹5,000 / Month</span>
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
          <div className="text-xs font-semibold text-green-700">Call 080-3355-3355</div>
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

export function VehicleDocumentsScreen({ state, onToggleDoc, onUpdateVehicle }) {
  const [editing, setEditing] = useState(false)
  const [veh, setVeh] = useState(state.vehicle)

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-slate-900">Vehicle & Documents</h2>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="text-xs font-bold text-green-700 hover:underline cursor-pointer"
          >
            {editing ? 'Cancel' : 'Edit Vehicle'}
          </button>
        </div>

        <div className="flex justify-center bg-slate-50 rounded-2xl py-3">
          <AmbulanceIllustration className="w-52 h-28" />
        </div>

        {editing ? (
          <div className="space-y-2.5">
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                Vehicle Number
              </label>
              <input
                value={veh.number}
                onChange={(e) => setVeh({ ...veh, number: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold uppercase"
                placeholder="Vehicle Number"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                Vehicle Name (Gadi Name)
              </label>
              <input
                value={veh.name || veh.type || ''}
                onChange={(e) => setVeh({ ...veh, name: e.target.value, type: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-medium"
                placeholder="e.g. Maruti Suzuki Eeco, Force Traveller"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                onUpdateVehicle(veh)
                setEditing(false)
              }}
              className="w-full py-2.5 rounded-xl bg-green-600 text-white text-xs font-bold cursor-pointer"
            >
              Save Vehicle Details
            </button>
          </div>
        ) : (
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
        )}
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
          <p className="text-xs text-slate-500">Used for instant wallet payouts & incentives</p>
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
            Contact our 24×7 Ambulance Driver support team
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCallSupport}
            className="py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PhoneCall className="w-4 h-4" />
            Call Support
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
