import React, { useState } from 'react'
import {
  Ambulance,
  ArrowDownLeft,
  ArrowUpRight,
  BedDouble,
  ChevronRight,
  Crown,
  Download,
  Edit3,
  FileText,
  Gift,
  Headphones,
  Heart,
  HelpCircle,
  Home,
  ListChecks,
  LogOut,
  MapPin,
  PhoneCall,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { DriverAvatar } from '../components/BrandAssets'
import { buildInvoiceText, downloadTripInvoice, shareTripInvoice } from '../lib/invoiceUtils'
import { HELPLINE_NUMBER, SOS_NUMBER } from './customerData'

export function CustomerBookingsScreen({
  state,
  onOpenBook,
  onShowPassToast,
  hospitalRequests = [],
  onVerifyHospitalOtp,
  onResendHospitalOtp,
  onCancelBooking,
  onCallVirtual,
}) {
  const [filter, setFilter] = useState('All') // 'All' | 'Completed' | 'Cancelled'
  const [billStatus, setBillStatus] = useState('')
  const [otpDrafts, setOtpDrafts] = useState({})
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelErr, setCancelErr] = useState('')
  const [cancelBusy, setCancelBusy] = useState(false)

  const handleBillAction = async (booking, action) => {
    if (action === 'download') {
      await downloadTripInvoice(booking)
      setBillStatus(`Bill downloaded for ${booking.id}`)
      setTimeout(() => setBillStatus(''), 3000)
      return
    }
    const res = await shareTripInvoice(booking)
    if (res === 'copied') {
      setBillStatus(`Bill summary copied for ${booking.id}`)
      setTimeout(() => setBillStatus(''), 3000)
    } else if (res === 'whatsapp') {
      window.open(
        `https://wa.me/?text=${encodeURIComponent(buildInvoiceText(booking))}`,
        '_blank',
        'noopener,noreferrer'
      )
    }
  }

  const allBookings = state.activeBooking && !state.bookings.some((x) => x.id === state.activeBooking.id)
    ? [state.activeBooking, ...state.bookings]
    : state.bookings

  const list = allBookings.filter((b) =>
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

      {billStatus && (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <FileText className="w-4 h-4 text-green-700 shrink-0" />
          <span>{billStatus}</span>
        </div>
      )}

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
            ? liveReq.status === 'Admitted' || liveReq.status === 'Bed Confirmed' || liveReq.otpVerified
              ? `Bed Confirmed • ${liveReq.acceptedHospitalName || liveReq.targetHospitalName}`
              : liveReq.status === 'Accepted'
              ? `Accepted • ${liveReq.acceptedHospitalName}`
              : liveReq.status === 'Rejected'
              ? `Rejected • ${liveReq.rejectedHospitalName || liveReq.targetHospitalName || ''}`
              : liveReq.status === 'Waiting'
              ? `Pending • ${liveReq.targetHospitalName}`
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
                      displayStatus.includes('Completed') ||
                      displayStatus.includes('Accepted') ||
                      displayStatus.includes('Bed Confirmed') ||
                      displayStatus.includes('Admitted')
                        ? 'text-green-600'
                        : displayStatus.includes('Pending') || displayStatus.includes('Calling')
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
                <div
                  className={`p-2.5 rounded-xl border space-y-2 text-[11px] ${
                    liveReq.status === 'Cancelled' || liveReq.status === 'Rejected'
                      ? 'bg-red-50/80 border-red-200'
                      : 'bg-blue-50/70 border-blue-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span
                        className={`font-bold ${
                          liveReq.status === 'Cancelled' || liveReq.status === 'Rejected'
                            ? 'text-red-800'
                            : 'text-blue-900'
                        }`}
                      >
                        {liveReq.status === 'Admitted' || liveReq.otpVerified
                          ? `Admitted & OTP Verified (${liveReq.acceptedHospitalName || liveReq.targetHospitalName})`
                          : liveReq.status === 'Accepted'
                          ? `Confirmed: ${liveReq.acceptedHospitalName}`
                          : liveReq.status === 'Cancelled'
                          ? `Cancelled by Hospital (${liveReq.cancelledHospitalName || liveReq.acceptedHospitalName || liveReq.targetHospitalName})`
                          : liveReq.status === 'Rejected'
                          ? `Rejected by Hospital (${liveReq.rejectedHospitalName || liveReq.targetHospitalName})`
                          : `Active Queue: ${liveReq.targetHospitalName}`}
                      </span>
                      {(liveReq.status === 'Cancelled' || liveReq.status === 'Rejected') && liveReq.cancelReason && (
                        <span className="block text-red-700 font-semibold mt-0.5">
                          Reason: {liveReq.cancelReason}
                        </span>
                      )}
                      {liveReq.missedHospitals?.length > 0 && (
                        <span className="block text-slate-500">
                          Forwarded after 2 min from {liveReq.missedHospitals.map((m) => m.hospitalName).join(', ')}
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

                  {(liveReq.admissionOtp || b.otp) &&
                    liveReq.kind !== 'Ambulance Order' &&
                    liveReq.status !== 'Cancelled' &&
                    liveReq.status !== 'Rejected' && (() => {
                    const custOk = Boolean(liveReq.customerOtpVerified)
                    const hospOk = Boolean(liveReq.hospitalOtpVerified || liveReq.commissionSettled || liveReq.status === 'Admitted')
                    const bothOk = custOk && hospOk
                    return (
                    <div
                      className={`px-3 py-2 rounded-lg border space-y-2 ${
                        hospOk
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-amber-50 border-amber-300 text-amber-950'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold block">
                            {bothOk
                              ? 'Both OTPs Verified (Customer + Hospital) ✓'
                              : hospOk
                              ? 'Hospital OTP Verified • Patient Admitted ✓'
                              : custOk
                              ? 'Customer OTP Verified ✓ — Share OTP at Hospital Desk'
                              : 'Dual OTP Verification (Customer + Hospital)'}
                          </span>
                          <span className="text-[10px] opacity-85 block mt-0.5">
                            Customer: <strong>{custOk ? 'Verified ✓' : 'Pending'}</strong> • Hospital: <strong>{hospOk ? 'Verified ✓' : 'Pending'}</strong>
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-lime-300 font-mono font-extrabold text-sm tracking-widest">
                          {liveReq.admissionOtp || b.otp}
                        </span>
                      </div>
                      {!custOk && onVerifyHospitalOtp && (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={otpDrafts[liveReq.id] || ''}
                            onChange={(e) =>
                              setOtpDrafts((p) => ({
                                ...p,
                                [liveReq.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                              }))
                            }
                            placeholder="Enter 4-digit OTP"
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-bold outline-none"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await onVerifyHospitalOtp(liveReq, otpDrafts[liveReq.id])
                              if (ok) setOtpDrafts((p) => ({ ...p, [liveReq.id]: '' }))
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Verify OTP
                          </button>
                          {onResendHospitalOtp && !hospOk && (
                            <button
                              type="button"
                              onClick={() => onResendHospitalOtp(liveReq)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Resend
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    )
                  })()}
                </div>
              )}

              {!liveReq && b.kind !== 'Ambulance' && b.otp && (
                <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-[11px] text-amber-950">
                  <span className="font-bold">Hospital Admission OTP</span>
                  <span className="px-2.5 py-0.5 rounded bg-slate-900 text-lime-300 font-mono font-extrabold tracking-widest">
                    {b.otp}
                  </span>
                </div>
              )}

              {(() => {
                const effStatus = String(liveReq?.status || b.status || '')
                const isClosed =
                  ['Completed', 'Cancelled', 'Rejected', 'Admitted', 'Bed Confirmed', 'Escalated'].includes(effStatus) ||
                  Boolean(liveReq?.otpVerified)
                if (isClosed || !onCancelBooking) return null
                return (
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setCancelReason('')
                        setCancelErr('')
                        setCancelTarget({ booking: b, liveReq })
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Cancel Booking
                    </button>
                  </div>
                )
              })()}

              {b.status === 'Completed' && (
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-green-700" />
                    Bill Ready • INV-{b.id}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleBillAction(b, 'download')}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" /> Download Bill
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBillAction(b, 'share')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-green-800 border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3 h-3" /> Share
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {cancelTarget && (
        <div className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-red-500 space-y-3.5">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900">
                आप बुकिंग किस कारण से कैंसिल करना चाहते हैं?
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                {cancelTarget.booking.id} • Cancel reason लिखना जरूरी है — Driver / Hospital ko turant notify hoga.
              </p>
            </div>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => {
                setCancelReason(e.target.value)
                setCancelErr('')
              }}
              placeholder="e.g. Plan changed / Ambulance no longer needed / Booked by mistake..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm outline-none focus:border-red-500 resize-none"
            />
            {cancelErr && (
              <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-1.5">
                {cancelErr}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={cancelBusy}
                onClick={() => setCancelTarget(null)}
                className="py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancelBusy}
                onClick={async () => {
                  const clean = cancelReason.trim()
                  if (clean.length < 3) {
                    setCancelErr('Kripya kam se kam 3 akshar ka reason likhein.')
                    return
                  }
                  setCancelBusy(true)
                  try {
                    await onCancelBooking(cancelTarget.booking, clean, cancelTarget.liveReq)
                    setCancelTarget(null)
                    setCancelReason('')
                  } finally {
                    setCancelBusy(false)
                  }
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-60"
              >
                {cancelBusy ? 'Cancelling...' : 'Submit Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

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

export function CustomerWalletScreen({
  state,
  onAddMoney,
  withdrawalRequests = [],
  onWithdrawRequest,
}) {
  const [modalOpen, setModalOpen] = useState(false)
  const [amount, setAmount] = useState('1000')
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [wBusy, setWBusy] = useState(false)
  const [wForm, setWForm] = useState({
    amount: '',
    holderName: state.user?.name || '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
  })

  const handleSubmit = (e) => {
    e.preventDefault()
    const num = parseInt(amount, 10)
    if (!num || num <= 0) return
    onAddMoney(num)
    setModalOpen(false)
  }

  const handleWithdrawSubmit = async (e) => {
    e.preventDefault()
    const amt = Number(wForm.amount || 0)
    if (!amt || amt <= 0 || amt > Number(state.walletBalance || 0)) return
    if (!onWithdrawRequest) return
    setWBusy(true)
    try {
      const res = await onWithdrawRequest({ ...wForm, amount: amt })
      if (res?.ok) {
        setWithdrawOpen(false)
        setWForm((p) => ({ ...p, amount: '', accountNumber: '', ifsc: '', upiId: '' }))
      }
    } finally {
      setWBusy(false)
    }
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
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Money
          </button>
          <button
            type="button"
            onClick={() => setWithdrawOpen(true)}
            className="py-3 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4 text-lime-300" />
            Withdraw
          </button>
        </div>
      </div>

      {/* Live Customer Withdrawal Request Status */}
      {withdrawalRequests.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
          <h3 className="font-display font-bold text-base text-slate-900">
            Withdrawal Requests ({withdrawalRequests.length})
          </h3>
          <div className="divide-y divide-slate-100">
            {withdrawalRequests.map((w) => (
              <div key={w.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900">
                    {w.id} • ₹{Number(w.amount || 0).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{w.bankOrUpi}</div>
                  <div className="text-[10px] text-slate-400">{w.requestedAt}</div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 ${
                    w.status === 'Approved'
                      ? 'bg-emerald-100 text-emerald-700'
                      : w.status === 'Disapproved' || w.status === 'Rejected'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {w.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {withdrawOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleWithdrawSubmit}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">Withdraw Balance</h3>
              <button
                type="button"
                onClick={() => setWithdrawOpen(false)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="text-xs text-slate-500 font-semibold">
              Available Balance: <strong className="text-emerald-700">₹{Number(state.walletBalance || 0).toLocaleString('en-IN')}</strong>
            </div>
            <input
              type="number"
              required
              min="1"
              max={Number(state.walletBalance || 0)}
              value={wForm.amount}
              onChange={(e) => setWForm((p) => ({ ...p, amount: e.target.value }))}
              placeholder="Amount (₹)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
            />
            <input
              type="text"
              required
              value={wForm.holderName}
              onChange={(e) => setWForm((p) => ({ ...p, holderName: e.target.value }))}
              placeholder="Account Holder Name"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
            />
            <input
              type="text"
              value={wForm.bankName}
              onChange={(e) => setWForm((p) => ({ ...p, bankName: e.target.value }))}
              placeholder="Bank Name (e.g. SBI, HDFC)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={wForm.accountNumber}
                onChange={(e) => setWForm((p) => ({ ...p, accountNumber: e.target.value }))}
                placeholder="Account Number"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
              />
              <input
                type="text"
                value={wForm.ifsc}
                onChange={(e) => setWForm((p) => ({ ...p, ifsc: e.target.value.toUpperCase() }))}
                placeholder="IFSC Code"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold uppercase"
              />
            </div>
            <input
              type="text"
              value={wForm.upiId}
              onChange={(e) => setWForm((p) => ({ ...p, upiId: e.target.value }))}
              placeholder="OR UPI ID (e.g. name@upi)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
            />
            <button
              type="submit"
              disabled={wBusy}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-black disabled:opacity-50 text-white font-bold text-sm cursor-pointer"
            >
              {wBusy ? 'Submitting...' : 'Submit Withdrawal Request'}
            </button>
          </form>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
        <h3 className="font-display font-bold text-base text-slate-900">Transactions</h3>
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
              {txn.breakdown && (
                <div className="ml-12 p-2.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Total Amount</span>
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
  onUpdateProfile,
  onSelectSavedPlace,
  onNavigate,
  onCallSupport,
  onLogout,
}) {
  const [sosContact, setSosContact] = useState(state.user.emergencyContact)
  const [editingSos, setEditingSos] = useState(false)
  const [editModal, setEditModal] = useState(false)
  const [profileForm, setProfileForm] = useState({
    name: state.user.name || '',
    email: state.user.email || '',
    bloodGroup: state.user.bloodGroup || 'O+',
    emergencyContact: state.user.emergencyContact || '',
  })
  const [shareNote, setShareNote] = useState('')

  const completedRidesCount = state.bookings.filter((b) => b.status === 'Completed').length
  const userRating = state.user.rating || 4.9
  const savedPlaces = state.user.savedPlaces || [
    { id: 'home', label: 'Home', address: 'Vijay Nagar, Indore' },
    { id: 'hosp', label: 'Preferred Hospital', address: 'Bombay Hospital, Indore' },
    { id: 'work', label: 'Work / Family', address: 'Palasia Square, Indore' },
  ]

  const handleShareReferral = async () => {
    const code = state.user.referralCode || 'SAISEVA50'
    const text = `Book 24x7 Ambulance & Hospital Beds with Sai Seva Ambulance Service. Use my referral code ${code} to get ₹50 bonus!`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Sai Seva Referral', text })
        return
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        setShareNote('Referral code copied!')
        setTimeout(() => setShareNote(''), 2500)
        return
      }
    } catch {
      // ignore
    }
    setShareNote(`Referral code: ${code}`)
    setTimeout(() => setShareNote(''), 2500)
  }

  return (
    <div className="space-y-4">
      {/* Ola / Uber Style Hero Profile Header Card */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white rounded-3xl p-5 shadow-md space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="ring-2 ring-lime-300 rounded-full shrink-0">
              <DriverAvatar name={state.user.name} size="md" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-xl text-white truncate">
                {state.user.name}
              </h2>
              <div className="text-xs font-medium text-slate-300 truncate">
                {state.user.mobile}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-amber-300 text-[11px] font-extrabold">
                  <Star className="w-3 h-3 fill-amber-300 text-amber-300" /> {userRating}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 text-[11px] font-bold">
                  <Heart className="w-3 h-3" /> Blood: {state.user.bloodGroup || 'O+'}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-lime-300 text-[11px] font-bold">
                  <ShieldCheck className="w-3 h-3" /> Verified
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setProfileForm({
                name: state.user.name || '',
                email: state.user.email || '',
                bloodGroup: state.user.bloodGroup || 'O+',
                emergencyContact: state.user.emergencyContact || '',
              })
              setEditModal(true)
            }}
            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit
          </button>
        </div>

        {/* Ola / Uber Style 3 Quick Action Tiles */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            onClick={onCallSupport}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/20 text-center space-y-1 transition cursor-pointer"
          >
            <HelpCircle className="w-5 h-5 text-lime-300 mx-auto" />
            <div className="text-xs font-bold text-white">Help &amp; SOS</div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/20 text-center space-y-1 transition cursor-pointer"
          >
            <Wallet className="w-5 h-5 text-lime-300 mx-auto" />
            <div className="text-xs font-bold text-white">
              ₹{state.walletBalance.toLocaleString('en-IN')}
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/20 text-center space-y-1 transition cursor-pointer"
          >
            <ListChecks className="w-5 h-5 text-lime-300 mx-auto" />
            <div className="text-xs font-bold text-white">{completedRidesCount} Rides</div>
          </button>
        </div>
      </div>

      {/* Ola/Uber Saved Places Quick Pick */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-slate-500 uppercase">Saved Places (1-Tap Drop)</div>
          <span className="text-[11px] font-semibold text-green-700">Tap to set Drop</span>
        </div>
        <div className="divide-y divide-slate-100">
          {savedPlaces.map((place) => (
            <button
              key={place.id}
              type="button"
              onClick={() => onSelectSavedPlace && onSelectSavedPlace(place.address)}
              className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 rounded-xl px-1 transition cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-green-700 flex items-center justify-center shrink-0">
                  {place.id === 'home' ? <Home className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">{place.label}</div>
                  <div className="text-[11px] text-slate-500 truncate">{place.address}</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>
      </div>

      {/* Family Emergency Contact & Virtual Number Privacy */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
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
        <div className="px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] font-semibold text-emerald-900 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-green-700 shrink-0" />
          <span>
            Privacy Active: Your personal mobile number is hidden from Drivers &amp; Hospitals via Virtual Bridge.
          </span>
        </div>
      </div>

      {/* Ola / Uber Style Refer & Earn Card */}
      <div className="bg-gradient-to-r from-lime-100 via-emerald-50 to-white rounded-2xl border border-emerald-200 p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-sm text-slate-900">
              Refer &amp; Earn ₹50
            </div>
            <div className="text-[11px] text-slate-600 truncate">
              Code: <strong>{state.user.referralCode || 'SAISEVA50'}</strong> • {shareNote || 'Invite family & friends'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleShareReferral}
          className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0 cursor-pointer"
        >
          Invite
        </button>
      </div>

      {/* Menu Links */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate('bookings')}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
        >
          <span className="text-sm font-semibold text-slate-800">My Rides, Beds &amp; Invoices</span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('wallet')}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
        >
          <span className="text-sm font-semibold text-slate-800">
            Payments &amp; Wallet (₹{state.walletBalance.toLocaleString('en-IN')})
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('beds')}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
        >
          <span className="text-sm font-semibold text-slate-800">Nearby Hospitals &amp; Rehab</span>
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
            Sign Out
          </span>
          <ChevronRight className="w-4 h-4 text-red-400" />
        </button>
      </div>

      {/* Edit Profile Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (onUpdateProfile) {
                onUpdateProfile(profileForm)
              } else {
                onUpdateEmergencyContact(profileForm.emergencyContact)
              }
              setEditModal(false)
            }}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
                <User className="w-5 h-5 text-green-700" /> Edit Profile
              </h3>
              <button
                type="button"
                onClick={() => setEditModal(false)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Full Name</label>
              <input
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Email</label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">Blood Group</label>
                <select
                  value={profileForm.bloodGroup}
                  onChange={(e) => setProfileForm((p) => ({ ...p, bloodGroup: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                >
                  {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">SOS Contact</label>
                <input
                  value={profileForm.emergencyContact}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, emergencyContact: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
            >
              Save Profile
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
