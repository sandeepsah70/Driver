import React, { useState } from 'react'
import {
  Ambulance,
  ArrowDownLeft,
  ArrowUpRight,
  BedDouble,
  ChevronRight,
  Crown,
  Headphones,
  LogOut,
  PhoneCall,
  Plus,
  ShieldCheck,
  Star,
  Wallet,
  X,
} from 'lucide-react'
import { DriverAvatar } from '../components/BrandAssets'
import { HELPLINE_NUMBER, SOS_NUMBER } from './customerData'

export function CustomerBookingsScreen({
  state,
  onOpenBook,
  onShowPassToast,
  hospitalRequests = [],
  onCallVirtual,
}) {
  const [filter, setFilter] = useState('All') // 'All' | 'Completed' | 'Cancelled'

  const list = state.bookings.filter((b) =>
    filter === 'All' ? true : b.status === filter
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold text-lg text-slate-900">My Rides &amp; Bookings</h2>
        <button
          type="button"
          onClick={onOpenBook}
          className="px-3 py-1.5 rounded-xl bg-green-600 text-white text-xs font-bold cursor-pointer"
        >
          + Book New
        </button>
      </div>

      {/* Ola Screen 8 Tabs: All | Completed | Cancelled */}
      <div className="flex gap-2">
        {['All', 'Completed', 'Cancelled'].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
              filter === tab
                ? 'bg-[#111827] text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {list.map((b) => {
          const liveReq = hospitalRequests.find((r) => r.bookingId === b.id || r.id === b.id)
          const displayStatus = liveReq
            ? liveReq.status === 'Accepted'
              ? `Accepted by ${liveReq.acceptedHospitalName}`
              : liveReq.status === 'Waiting'
              ? `Calling ${liveReq.targetHospitalName}...`
              : liveReq.status
            : b.status

          return (
            <div
              key={b.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      b.kind !== 'Ambulance'
                        ? 'bg-blue-50 text-blue-600'
                        : 'bg-emerald-50 text-green-700'
                    }`}
                  >
                    {b.kind !== 'Ambulance' ? (
                      <BedDouble className="w-5 h-5" />
                    ) : (
                      <Ambulance className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{b.dateLabel}</div>
                    <div className="text-xs font-semibold text-slate-700 truncate">
                      {b.vehicleName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {b.distanceKm} km • {b.durationMin} min • {b.drop}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-display font-extrabold text-base text-slate-900">
                    ₹{b.fare.toLocaleString('en-IN')}
                  </div>
                  <div
                    className={`text-[11px] font-bold mt-0.5 ${
                      displayStatus.includes('Completed') || displayStatus.includes('Accepted')
                        ? 'text-green-600'
                        : displayStatus.includes('Calling')
                        ? 'text-amber-600'
                        : 'text-red-500'
                    }`}
                  >
                    {displayStatus}
                  </div>
                  {b.ratingGiven && (
                    <div className="text-[10px] font-bold text-amber-600 inline-flex items-center gap-0.5">
                      {b.ratingGiven} <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                    </div>
                  )}
                </div>
              </div>

              {liveReq && (
                <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div>
                    <span className="font-bold text-blue-900">
                      {liveReq.status === 'Accepted'
                        ? `Confirmed: ${liveReq.acceptedHospitalName}`
                        : `Active Queue: ${liveReq.targetHospitalName}`}
                    </span>
                    {liveReq.missedHospitals?.length > 0 && (
                      <span className="block text-slate-500">
                        Forwarded after 30s from {liveReq.missedHospitals.map((m) => m.hospitalName).join(', ')}
                      </span>
                    )}
                  </div>
                  {onCallVirtual && (
                    <button
                      type="button"
                      onClick={() =>
                        onCallVirtual({
                          number: liveReq.hospitalVirtualNumber || HELPLINE_NUMBER,
                          name: `${liveReq.acceptedHospitalName || liveReq.targetHospitalName} (Virtual)`,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <PhoneCall className="w-3 h-3" /> {liveReq.hospitalVirtualNumber}
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Ola Pass style Ambulance Care Pass */}
      <button
        type="button"
        onClick={onShowPassToast}
        className="w-full bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between text-left hover:border-green-500 transition cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-green-600 text-white flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display font-extrabold text-sm text-slate-900">
              Ambulance Care Pass
            </div>
            <div className="text-xs text-slate-600">
              Priority dispatch &amp; save 15% on every ride
            </div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-green-700" />
      </button>
    </div>
  )
}

export function CustomerWalletScreen({ state, onAddMoney }) {
  const [modalOpen, setModalOpen] = useState(false)
  const [amount, setAmount] = useState('1000')

  const handleSubmit = (e) => {
    e.preventDefault()
    const num = parseInt(amount, 10)
    if (!num || num <= 0) return
    onAddMoney(num)
    setModalOpen(false)
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center shadow-2xs space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-green-700 mx-auto flex items-center justify-center">
          <Wallet className="w-8 h-8" />
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-500">Available Wallet Balance</div>
          <div className="font-display text-4xl font-extrabold text-slate-950 mt-1">
            ₹{state.walletBalance.toLocaleString('en-IN')}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Money via UPI
        </button>
      </div>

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
                  <div className="text-[11px] text-slate-400">
                    {txn.date} • {txn.id}
                  </div>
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">Add Money</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <input
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-lg font-bold outline-none focus:border-green-600"
            />
            <div className="flex gap-2">
              {['500', '1000', '2000'].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAmount(p)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  +₹{p}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#16A34A] text-white font-bold text-sm cursor-pointer"
            >
              Pay via UPI
            </button>
          </form>
        </div>
      )}
    </div>
  )
}

export function CustomerAccountScreen({
  state,
  onUpdateEmergencyContact,
  onNavigate,
  onCallSupport,
  onLogout,
}) {
  const [sosContact, setSosContact] = useState(state.user.emergencyContact)
  const [editingSos, setEditingSos] = useState(false)

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center gap-4">
        <DriverAvatar name={state.user.name} size="md" />
        <div>
          <h2 className="font-display font-extrabold text-lg text-slate-900">
            {state.user.name}
          </h2>
          <div className="text-xs font-semibold text-slate-500">{state.user.mobile}</div>
          <div className="text-xs text-green-700 font-bold mt-0.5 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Verified Patient / Family Account
          </div>
        </div>
      </div>

      {/* Family Emergency Contact */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-slate-500 uppercase">Emergency Family Contact</div>
          <button
            type="button"
            onClick={() => {
              if (editingSos) {
                onUpdateEmergencyContact(sosContact)
              }
              setEditingSos((v) => !v)
            }}
            className="text-xs font-bold text-green-700 hover:underline cursor-pointer"
          >
            {editingSos ? 'Save' : 'Edit'}
          </button>
        </div>
        {editingSos ? (
          <input
            value={sosContact}
            onChange={(e) => setSosContact(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
          />
        ) : (
          <div className="text-sm font-bold text-slate-900">{state.user.emergencyContact}</div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate('bookings')}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
        >
          <span className="text-sm font-semibold text-slate-800">My Rides &amp; Bed Bookings</span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('wallet')}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
        >
          <span className="text-sm font-semibold text-slate-800">
            Wallet (₹{state.walletBalance.toLocaleString('en-IN')})
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('beds')}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
        >
          <span className="text-sm font-semibold text-slate-800">Nearby Hospitals &amp; Beds</span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={onCallSupport}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
        >
          <span className="text-sm font-semibold text-slate-800 flex items-center gap-2">
            <Headphones className="w-4 h-4 text-green-600" />
            Sai Seva Helpline ({HELPLINE_NUMBER}) • SOS {SOS_NUMBER}
          </span>
          <PhoneCall className="w-4 h-4 text-green-600" />
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-red-50 text-left cursor-pointer"
        >
          <span className="text-sm font-semibold text-red-600 flex items-center gap-2">
            <LogOut className="w-4 h-4" />
            Logout
          </span>
          <ChevronRight className="w-4 h-4 text-red-400" />
        </button>
      </div>
    </div>
  )
}
