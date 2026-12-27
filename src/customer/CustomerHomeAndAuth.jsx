import React, { useState } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BedDouble,
  Building2,
  Check,
  Clock,
  Crosshair,
  Eye,
  EyeOff,
  FileUp,
  HeartPulse,
  Lock,
  Navigation,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Star,
  User,
  X,
} from 'lucide-react'
import { AmbulanceIllustration, SaiSevaLogo } from '../components/BrandAssets'
import { GoogleLiveAmbulanceMap } from '../components/CityMap'
import { IndiaLocationInput } from '../components/IndiaLocationInput'
import { checkAreaAllowed } from '../admin/adminConfig'
import {
  loginCustomerWithPassword,
  registerCustomerWithPassword,
  requestPortalOtp,
  resetPortalPasswordWithOtp,
  verifyPortalOtp,
} from '../lib/supabaseClient'
import {
  AMBULANCE_CATALOG,
  getVehicleMedicalSpecs,
  HELPLINE_NUMBER,
  HOSPITAL_ALL_11_AMBULANCES,
  HOSPITALS_LIST,
  REHAB_CENTERS_LIST,
  SOS_NUMBER,
} from './customerData'

function CustomerAuthShell({ children }) {
  return (
    <div className="min-h-[100dvh] bg-[#F3F5F7] flex flex-col items-center justify-center p-0 sm:p-6">
      <div className="w-full sm:max-w-[430px] min-h-[100dvh] sm:min-h-[780px] bg-white sm:rounded-[32px] sm:shadow-2xl sm:border sm:border-slate-200/80 sm:overflow-hidden flex flex-col">
        {children}
      </div>
    </div>
  )
}

export function CustomerSplashScreen({ onGetStarted }) {
  return (
    <CustomerAuthShell>
      <div className="relative flex-1 flex flex-col justify-between bg-gradient-to-b from-white via-white to-lime-50/70 px-6 pt-14 pb-8 overflow-hidden">
        <svg
          viewBox="0 0 400 140"
          className="absolute inset-x-0 bottom-36 w-full text-slate-200/60 pointer-events-none"
          fill="currentColor"
        >
          <path d="M0 140V80H28V55H52V92H70V40H102V78H125V28H156V85H180V48H212V90H235V20H270V75H295V52H328V88H352V38H382V82H400V140H0Z" />
          <path d="M0 132 Q 200 105 400 128 L 400 140 L 0 140 Z" fill="#D9F91B" fillOpacity="0.28" />
        </svg>

        <div className="relative z-10 flex flex-col items-center text-center mt-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-600 text-[11px] font-bold mb-4">
            <HeartPulse className="w-3.5 h-3.5" />
            24×7 Emergency • SOS {SOS_NUMBER} • {HELPLINE_NUMBER}
          </div>
          <SaiSevaLogo size="lg" />
          <h1 className="mt-5 font-display text-2xl font-extrabold text-slate-900 tracking-tight">
            Move Fast. Save Lives.
          </h1>
          <p className="mt-1.5 text-sm font-medium text-slate-500">
            Book Ambulance, Bed &amp; Rehab Anytime, Anywhere
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-center my-4 sm:my-6">
          <AmbulanceIllustration className="w-64 sm:w-80 max-w-full h-36 sm:h-44 drop-shadow-md" sirenOn />
        </div>

        <div className="relative z-10 space-y-3">
          <button
            type="button"
            onClick={onGetStarted}
            className="w-full py-4 rounded-full bg-[#111827] hover:bg-black text-white font-bold text-base shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
          >
            Login / Sign Up
            <ArrowRight className="w-4 h-4" />
          </button>
          <p className="text-center text-[11px] font-semibold text-slate-500">
            Secure OTP-verified Customer account required
          </p>
        </div>
      </div>
    </CustomerAuthShell>
  )
}

export function CustomerAuthScreen({ initialUser, onBack, onLoginSuccess, showToast }) {
  const [authTab, setAuthTab] = useState('login') // 'login' | 'signup'
  const [name, setName] = useState(initialUser?.name || '')
  const [mobile, setMobile] = useState(
    (initialUser?.mobile || '').replace('+91 ', '').trim() || ''
  )
  const [email, setEmail] = useState(initialUser?.email || '')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [busy, setBusy] = useState(false)

  // Mandatory 6-digit OTP verification state (signup activation)
  const [otpPhase, setOtpPhase] = useState(null) // { phone10, otpPreview, pendingCustomer }
  const [otpCode, setOtpCode] = useState('')

  // Forgot / Reset password modal state
  const [resetOpen, setResetOpen] = useState(false)
  const [resetPhone, setResetPhone] = useState('')
  const [resetOtpSent, setResetOtpSent] = useState(false)
  const [resetOtpPreview, setResetOtpPreview] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [resetNewPass, setResetNewPass] = useState('')
  const [resetBusy, setResetBusy] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    const digits = mobile.replace(/\D/g, '').slice(-10)
    if (digits.length < 10) {
      showToast('Please enter a valid 10-digit Phone Number', 'error')
      return
    }
    if (!password || password.length < 6) {
      showToast('Please enter a Password (minimum 6 characters)', 'error')
      return
    }

    if (authTab === 'signup') {
      if (!name.trim()) {
        showToast('Please enter your Full Name', 'error')
        return
      }
      if (password !== confirmPassword) {
        showToast('Password and Confirm Password do not match', 'error')
        return
      }
      setBusy(true)
      const res = await registerCustomerWithPassword({
        name: name.trim(),
        mobile: digits,
        password,
        email: email.trim(),
      })
      setBusy(false)
      if (!res.ok) {
        showToast(res.error || 'Could not complete customer signup', 'error')
        return
      }
      if (res.needsOtpVerification) {
        setOtpCode('')
        setOtpPhase({
          phone10: digits,
          otpPreview: res.otpPreview || '',
          pendingCustomer: res.customer || { name: name.trim(), mobile: digits, email: email.trim() },
        })
        showToast('OTP generated! Verify your mobile number to activate account.', 'info')
        return
      }
      showToast(`Account created & verified! Welcome, ${res.customer.name}`, 'success')
      onLoginSuccess({
        id: res.customer.id,
        name: res.customer.name,
        mobile: res.customer.mobile,
        email: res.customer.email || '',
      })
      return
    }

    setBusy(true)
    const res = await loginCustomerWithPassword(digits, password)
    setBusy(false)
    if (!res.ok) {
      if (res.needsOtpVerification) {
        const otpReq = await requestPortalOtp('customer', digits, 'signup')
        setOtpCode('')
        setOtpPhase({
          phone10: digits,
          otpPreview: otpReq?.otp_preview || res.otpPreview || '',
          pendingCustomer: res.customer || { mobile: digits },
        })
        showToast('Please verify your mobile OTP to activate your account.', 'info')
        return
      }
      showToast(res.error || 'Invalid Phone Number or Password', 'error')
      return
    }
    showToast(`Welcome back, ${res.customer.name}!`, 'success')
    onLoginSuccess({
      id: res.customer.id,
      name: res.customer.name,
      mobile: res.customer.mobile,
      email: res.customer.email || '',
    })
  }

  const handleVerifySignupOtp = async (e) => {
    e.preventDefault()
    if (!otpPhase?.phone10) return
    const code = otpCode.replace(/\D/g, '').slice(0, 6)
    if (code.length < 6) {
      showToast('Enter the 6-digit OTP code', 'error')
      return
    }
    setBusy(true)
    const vRes = await verifyPortalOtp('customer', otpPhase.phone10, 'signup', code)
    if (!vRes.ok) {
      setBusy(false)
      showToast(vRes.error || 'Invalid or expired OTP', 'error')
      return
    }
    // Now complete authenticated login
    const loginRes = await loginCustomerWithPassword(otpPhase.phone10, password)
    setBusy(false)
    if (!loginRes.ok) {
      setOtpPhase(null)
      setAuthTab('login')
      showToast('Mobile verified! Please login with your phone & password.', 'success')
      return
    }
    showToast(`Mobile verified! Welcome, ${loginRes.customer.name}`, 'success')
    onLoginSuccess({
      id: loginRes.customer.id,
      name: loginRes.customer.name,
      mobile: loginRes.customer.mobile,
      email: loginRes.customer.email || '',
    })
  }

  const handleResendOtp = async () => {
    if (!otpPhase?.phone10) return
    setBusy(true)
    const r = await requestPortalOtp('customer', otpPhase.phone10, 'signup')
    setBusy(false)
    if (!r.ok) {
      showToast(r.error || 'Could not resend OTP', 'error')
      return
    }
    setOtpPhase((p) => (p ? { ...p, otpPreview: r.otp_preview || '' } : p))
    showToast('New 6-digit OTP generated!', 'success')
  }

  const handleSendResetOtp = async () => {
    const digits = resetPhone.replace(/\D/g, '').slice(-10)
    if (digits.length < 10) {
      showToast('Enter valid 10-digit registered mobile number', 'error')
      return
    }
    setResetBusy(true)
    const r = await requestPortalOtp('customer', digits, 'reset')
    setResetBusy(false)
    if (!r.ok) {
      showToast(r.error || 'Mobile number not found or OTP failed', 'error')
      return
    }
    setResetOtpSent(true)
    setResetOtpPreview(r.otp_preview || '')
    showToast('Reset OTP generated! Enter OTP & new password.', 'info')
  }

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault()
    const digits = resetPhone.replace(/\D/g, '').slice(-10)
    if (resetCode.replace(/\D/g, '').length < 6) {
      showToast('Enter the 6-digit OTP', 'error')
      return
    }
    if (!resetNewPass || resetNewPass.length < 6) {
      showToast('New password must be at least 6 characters', 'error')
      return
    }
    setResetBusy(true)
    const res = await resetPortalPasswordWithOtp('customer', digits, resetCode.trim(), resetNewPass)
    setResetBusy(false)
    if (!res.ok) {
      showToast(res.error || 'Could not reset password', 'error')
      return
    }
    setResetOpen(false)
    setResetOtpSent(false)
    setResetCode('')
    setResetNewPass('')
    setMobile(digits)
    setPassword('')
    setAuthTab('login')
    showToast('Password reset successful! Login with your new password.', 'success')
  }

  if (otpPhase) {
    return (
      <CustomerAuthShell>
        <div className="flex-1 flex flex-col px-6 pt-5 pb-8">
          <button
            type="button"
            onClick={() => setOtpPhase(null)}
            className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex flex-col items-center text-center mt-4 mb-6">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-green-700 flex items-center justify-center mb-3">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h2 className="font-display text-xl font-extrabold text-slate-900">
              Verify Mobile OTP
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Mandatory OTP verification for +91 {otpPhase.phone10}
            </p>
          </div>

          {otpPhase.otpPreview && (
            <div className="mb-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-center space-y-1">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                In-App Server OTP (No SMS Gateway Configured)
              </div>
              <div className="font-mono text-2xl font-extrabold tracking-[0.3em] text-slate-900">
                {otpPhase.otpPreview}
              </div>
              <div className="text-[10px] text-amber-700">
                Stored hashed in Supabase • Valid 10 min • Single use
              </div>
            </div>
          )}

          <form onSubmit={handleVerifySignupOtp} className="space-y-4">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6-digit OTP"
              className="w-full px-4 py-3.5 rounded-xl border border-slate-300 text-center tracking-[0.35em] font-mono text-lg font-extrabold outline-none focus:border-green-600"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Verifying...' : 'Verify OTP & Activate Account'}
            </button>
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={busy}
              className="w-full py-2 text-xs font-bold text-green-700 hover:underline cursor-pointer"
            >
              Resend OTP
            </button>
          </form>
        </div>
      </CustomerAuthShell>
    )
  }

  return (
    <CustomerAuthShell>
      <div className="flex-1 flex flex-col px-6 pt-5 pb-8">
        <button
          type="button"
          onClick={onBack}
          className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center text-center mt-2 mb-5">
          <SaiSevaLogo size="lg" />
          <h2 className="mt-4 font-display text-xl font-extrabold text-slate-900">
            {authTab === 'login' ? 'Customer Login' : 'Customer Sign Up'}
          </h2>
          <p className="text-xs font-medium text-slate-500 mt-1">
            {authTab === 'login'
              ? 'Login with your Registered Phone & Password'
              : 'Create OTP-verified account • Supabase Auth Secured'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 mb-4">
          <button
            type="button"
            onClick={() => setAuthTab('login')}
            className={`py-2.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
              authTab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            Login (Phone)
          </button>
          <button
            type="button"
            onClick={() => setAuthTab('signup')}
            className={`py-2.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
              authTab === 'signup' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            New Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {authTab === 'signup' && (
            <div>
              <label className="text-xs font-bold text-slate-600 ml-1 block mb-1">
                Customer Name *
              </label>
              <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 bg-white focus-within:border-green-600">
                <User className="w-4 h-4 text-slate-500 shrink-0" />
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full text-sm font-semibold text-slate-900 outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-600 ml-1 block mb-1">
              Phone Number *
            </label>
            <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 bg-white focus-within:border-green-600">
              <Phone className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="text-sm font-bold text-slate-700 border-r border-slate-200 pr-2">
                +91
              </span>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full text-sm font-semibold text-slate-900 outline-none"
              />
            </div>
          </div>

          {authTab === 'signup' && (
            <div>
              <label className="text-xs font-bold text-slate-600 ml-1 block mb-1">
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@email.com"
                className="w-full px-3.5 py-3 rounded-xl border border-slate-300 bg-white focus:border-green-600 text-sm font-semibold text-slate-900 outline-none"
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-600 ml-1">
                Password *
              </label>
              {authTab === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setResetPhone(mobile.replace(/\D/g, '').slice(-10))
                    setResetOtpSent(false)
                    setResetOpen(true)
                  }}
                  className="text-[11px] font-bold text-green-700 hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 bg-white focus-within:border-green-600">
              <Lock className="w-4 h-4 text-slate-500 shrink-0" />
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={authTab === 'signup' ? 'Create password (min 6 chars)' : 'Enter password'}
                className="w-full text-sm font-semibold text-slate-900 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {authTab === 'signup' && (
            <div>
              <label className="text-xs font-bold text-slate-600 ml-1 block mb-1">
                Confirm Password *
              </label>
              <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 bg-white focus-within:border-green-600">
                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full text-sm font-semibold text-slate-900 outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-base shadow-sm cursor-pointer mt-2 disabled:opacity-60"
          >
            {busy
              ? 'Please wait...'
              : authTab === 'login'
              ? 'Login Securely'
              : 'Sign Up & Verify OTP'}
          </button>

          {authTab === 'login' && (
            <p className="text-[11px] text-center text-slate-500">
              New customer?{' '}
              <button
                type="button"
                onClick={() => setAuthTab('signup')}
                className="text-green-700 font-bold hover:underline cursor-pointer"
              >
                Create New Account
              </button>
            </p>
          )}
        </form>

        <div className="mt-auto pt-6 text-center text-xs font-semibold text-slate-500">
          24×7 Helpline: {HELPLINE_NUMBER} • Emergency SOS: {SOS_NUMBER}
        </div>
      </div>

      {resetOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Reset Customer Password
              </h3>
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {!resetOtpSent ? (
              <div className="space-y-3">
                <input
                  type="tel"
                  value={resetPhone}
                  onChange={(e) => setResetPhone(e.target.value)}
                  placeholder="Registered 10-digit mobile number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold outline-none focus:border-green-600"
                />
                <button
                  type="button"
                  onClick={handleSendResetOtp}
                  disabled={resetBusy}
                  className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {resetBusy ? 'Sending...' : 'Send Reset OTP'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetPasswordSubmit} className="space-y-3">
                {resetOtpPreview && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-center">
                    <div className="text-[10px] font-bold text-amber-800 uppercase">
                      In-App Server OTP
                    </div>
                    <div className="font-mono text-lg font-extrabold tracking-widest text-slate-900">
                      {resetOtpPreview}
                    </div>
                  </div>
                )}
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-center font-mono font-bold tracking-widest outline-none focus:border-green-600"
                />
                <input
                  type="password"
                  value={resetNewPass}
                  onChange={(e) => setResetNewPass(e.target.value)}
                  placeholder="New Password (min 6 chars)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold outline-none focus:border-green-600"
                />
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="w-full py-2.5 rounded-xl bg-[#16A34A] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {resetBusy ? 'Updating...' : 'Verify OTP & Update Password'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </CustomerAuthShell>
  )
}

export function CustomerHomeScreen({
  state,
  adminConfig,
  onBookSelection,
  onOpenBedBooking,
  onDetectGps,
  onUpdateLocations,
}) {
  const [homeModeTab, setHomeModeTab] = useState('ambulance') // 'ambulance' | 'rental' | 'outstation'
  const areaCheck = checkAreaAllowed(state.pickupAddress, state.dropAddress, adminConfig, {
    pickupCoords: state.pickupCoords || null,
    dropCoords: state.dropCoords || null,
  })
  const activeLocNames = (adminConfig?.serviceLocations || [])
    .filter((l) => l.status === 'Active' && !String(l.name || '').toLowerCase().includes('all regions'))
    .map((l) => l.name)
    .slice(0, 4)

  const swargathPrice = Number(adminConfig?.addonAndSpecialPricing?.swargathSpecialVanPrice ?? 1800)
  const icuVentPrice = Number(adminConfig?.addonAndSpecialPricing?.icuVentilatorPrice ?? 3500)

  const QUICK_AMBULANCE_RIDES = [
    {
      cat: 'BLS',
      id: 'bls_eeco',
      title: 'Normal Ambulance',
      etaMin: 4,
      price: 1200,
    },
    {
      cat: 'Dead Body',
      id: 'db_swargarath',
      title: 'Swargath',
      etaMin: 10,
      price: swargathPrice,
    },
    {
      cat: 'ICU',
      id: 'icu_winger',
      title: 'Ventilator Ambulance',
      etaMin: 6,
      price: icuVentPrice,
    },
  ]

  const displayedRides =
    homeModeTab === 'rental'
      ? [
          { cat: 'Rental', id: 'bls_omni_ac', title: 'Micro Rental (Omni / Eco)', etaMin: 4, price: 1100 },
          { cat: 'Rental', id: 'bls_bolero', title: 'Mini Rental (Bolero / Tavera / Innova)', etaMin: 6, price: 1700 },
          { cat: 'Rental', id: 'bls_tempo', title: 'Big Rental (Tempo Traveller / Winger)', etaMin: 8, price: 2400 },
        ]
      : homeModeTab === 'outstation'
      ? [
          { cat: 'Outstation', id: 'bls_omni_ac', title: 'Micro Outstation (Omni / Eco)', etaMin: 8, price: 1100 },
          { cat: 'Outstation', id: 'bls_bolero', title: 'Mini Outstation (Bolero / Tavera / Innova)', etaMin: 10, price: 1700 },
          { cat: 'Outstation', id: 'bls_tempo', title: 'Big Outstation (Tempo Traveller / Winger)', etaMin: 12, price: 2400 },
        ]
      : QUICK_AMBULANCE_RIDES

  const [pickedRide, setPickedRide] = useState({ cat: 'BLS', id: 'bls_eeco' })
  const activeRide =
    displayedRides.find((r) => r.id === pickedRide.id && r.cat === pickedRide.cat) ||
    displayedRides[0]

  return (
    <div className="w-full max-w-full min-w-0 space-y-0">
      {/* Floating White Pickup (Red Dot) & Drop ("Where to...") Card */}
      <div className="relative z-30 w-full min-w-0 bg-white rounded-2xl shadow-lg border border-slate-200 px-3 py-1 divide-y divide-slate-100">
        {/* Pickup Row */}
        <div className="flex items-center gap-2.5 py-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0 ring-2 ring-red-100" />
          <div className="flex-1 min-w-0">
            <IndiaLocationInput
              value={state.pickupAddress}
              onChange={(val) =>
                onUpdateLocations({ pickupAddress: val, locationLabel: val, pickupCoords: null })
              }
              onSelectMeta={(item) => {
                if (item?.lat && item?.lng) {
                  onUpdateLocations({ pickupCoords: { lat: item.lat, lng: item.lng } })
                }
              }}
              placeholder="Enter pickup area, hospital or city"
            />
          </div>
          {state.pickupAddress && (
            <button
              type="button"
              onClick={() =>
                onUpdateLocations({ pickupAddress: '', locationLabel: '', pickupCoords: null })
              }
              className="w-6 h-6 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
              title="Clear pickup address"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onDetectGps}
            className="w-7 h-7 rounded-full bg-emerald-50 hover:bg-emerald-100 text-green-700 border border-emerald-200 flex items-center justify-center cursor-pointer shrink-0"
            title="Use Current GPS"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Where to... Drop Row */}
        <div className="flex items-center gap-2.5 py-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-green-600 shrink-0 ring-2 ring-emerald-100" />
          <div className="flex-1 min-w-0">
            <IndiaLocationInput
              value={state.dropAddress}
              onChange={(val) => onUpdateLocations({ dropAddress: val, dropCoords: null })}
              onSelectMeta={(item) => {
                if (item?.lat && item?.lng) {
                  onUpdateLocations({ dropCoords: { lat: item.lat, lng: item.lng } })
                }
              }}
              placeholder="Where to... (Search any Govt / Private Hospital)"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateLocations({
                pickupAddress: state.dropAddress,
                dropAddress: state.pickupAddress,
                locationLabel: state.dropAddress,
                pickupCoords: state.dropCoords || null,
                dropCoords: state.pickupCoords || null,
              })
            }
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer shrink-0"
            title="Swap Pickup and Drop"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Google Road Map with 7 Patrolling Ambulances around Customer FROM */}
      <div className="-mt-2 relative z-10">
        <GoogleLiveAmbulanceMap
          homeMode
          pickup={state.pickupAddress}
          drop={state.dropAddress}
          fromCoordsOverride={state.pickupCoords}
          toCoordsOverride={state.dropCoords}
          animateLoop
          heightClass="h-52 sm:h-60"
        />
      </div>

      {/* Bottom Sheet Category + Selectable Ambulance List + Blue Book Now CTA */}
      <div className="-mt-3 relative z-20 bg-white rounded-t-3xl rounded-b-2xl border border-slate-200 shadow-lg p-3.5 space-y-3">
        {/* Category Icon Cards: Ambulance | Rental | Outstation (Point 1 & Point 7A) */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setHomeModeTab('ambulance')
              setPickedRide({ cat: 'BLS', id: 'bls_eeco' })
            }}
            className={`rounded-xl py-2.5 px-1.5 flex flex-col items-center justify-center gap-1 border text-center transition cursor-pointer min-w-0 ${
              homeModeTab === 'ambulance'
                ? 'bg-[#1E73BE] border-[#1E73BE] text-white shadow-sm'
                : 'bg-white border-slate-200 text-slate-800 hover:border-blue-400'
            }`}
          >
            <AmbulanceIllustration className="w-9 h-5" />
            <span className="text-[11px] font-bold leading-tight truncate w-full">
              Ambulance
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setHomeModeTab('rental')
              setPickedRide({ cat: 'Rental', id: 'bls_omni_ac' })
            }}
            className={`rounded-xl py-2.5 px-1.5 flex flex-col items-center justify-center gap-1 border text-center transition cursor-pointer min-w-0 ${
              homeModeTab === 'rental'
                ? 'bg-[#1E73BE] border-[#1E73BE] text-white shadow-sm'
                : 'bg-white border-slate-200 text-slate-800 hover:border-blue-400'
            }`}
          >
            <Clock
              className={`w-5 h-5 ${homeModeTab === 'rental' ? 'text-white' : 'text-emerald-600'}`}
            />
            <span className="text-[11px] font-bold leading-tight truncate w-full">
              Rental
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setHomeModeTab('outstation')
              setPickedRide({ cat: 'Outstation', id: 'bls_eeco' })
            }}
            className={`rounded-xl py-2.5 px-1.5 flex flex-col items-center justify-center gap-1 border text-center transition cursor-pointer min-w-0 ${
              homeModeTab === 'outstation'
                ? 'bg-[#1E73BE] border-[#1E73BE] text-white shadow-sm'
                : 'bg-white border-slate-200 text-slate-800 hover:border-blue-400'
            }`}
          >
            <Navigation
              className={`w-5 h-5 ${homeModeTab === 'outstation' ? 'text-white' : 'text-indigo-600'}`}
            />
            <span className="text-[11px] font-bold leading-tight truncate w-full">
              Outstation
            </span>
          </button>
        </div>

        {/* Selectable Ambulance Rows (matching screenshot card list) */}
        <div className="space-y-2">
          {displayedRides.map((ride) => {
            const isSelected = activeRide?.id === ride.id && activeRide?.cat === ride.cat
            return (
              <button
                key={`${ride.cat}-${ride.id}`}
                type="button"
                onClick={() => setPickedRide({ cat: ride.cat, id: ride.id })}
                className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-2 border-[#1E73BE] bg-blue-50/35 shadow-2xs'
                    : 'border border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <AmbulanceIllustration className="w-11 h-7 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                      {ride.title}{' '}
                      <span className="text-emerald-700 font-bold">
                        ({ride.etaMin} min away)
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-slate-500">
                      Est. ₹{ride.price.toLocaleString('en-IN')} • {ride.cat}
                    </div>
                  </div>
                </div>

                {isSelected ? (
                  <span className="w-5 h-5 rounded-full bg-[#1E73BE] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                ) : (
                  <span className="w-5 h-5 rounded-full border-2 border-slate-300 shrink-0" />
                )}
              </button>
            )
          })}
        </div>

        {/* Out-of-Area 20 KM Service Restriction Warning */}
        {!areaCheck.allowed && (
          <div className="rounded-xl bg-red-50 border-2 border-red-400 p-3 flex items-start gap-2.5 text-xs text-red-900">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold text-red-700 text-sm">
                ORDER NOT SERVICE AVAILABLE
              </div>
              <div className="font-semibold mt-0.5">
                Both Pickup &amp; Drop must be within{' '}
                <strong>{areaCheck.radiusKm || 20} km</strong> of{' '}
                {areaCheck.nearestCity ||
                  (activeLocNames.length > 0 ? activeLocNames.join(', ') : 'active service city')}
                .
                {areaCheck.pickupDistKm != null && areaCheck.dropDistKm != null
                  ? ` (Pickup: ${areaCheck.pickupDistKm} km, Drop: ${areaCheck.dropDistKm} km)`
                  : ''}
              </div>
            </div>
          </div>
        )}

        {/* Big Blue Book Now CTA */}
        <button
          type="button"
          onClick={() => onBookSelection(activeRide.cat, activeRide.id)}
          className={`w-full py-3.5 rounded-xl font-display font-extrabold text-base shadow-md transition cursor-pointer ${
            areaCheck.allowed
              ? 'bg-[#1E73BE] hover:bg-[#175B96] text-white'
              : 'bg-rose-600 hover:bg-rose-700 text-white'
          }`}
        >
          {areaCheck.allowed ? 'Book Now' : 'ORDER NOT SERVICE AVAILABLE'}
        </button>
      </div>

      {/* Animated Bed Booking Button + Time Rental Card Below */}
      <div className="mt-3 grid grid-cols-1 min-[340px]:grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenBedBooking}
          className="relative overflow-hidden bg-gradient-to-br from-blue-600 to-indigo-700 text-white rounded-2xl p-4 text-left shadow-md hover:shadow-lg transition transform hover:-translate-y-0.5 cursor-pointer space-y-2 animate-pulse-ring"
        >
          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-lime-300 text-slate-950 text-[9px] font-extrabold animate-bounce">
            2 OPTIONS
          </span>
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
            <BedDouble className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="font-display font-extrabold text-sm">Bed Booking</div>
            <div className="text-[11px] text-blue-100">Hospital &amp; Rehab Center</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onBookSelection('Rental', AMBULANCE_CATALOG.Rental?.[0]?.id || 'rent_eeco')
          }
          className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-green-500 transition text-left shadow-2xs space-y-2 cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-green-600 flex items-center justify-center">
            <Navigation className="w-6 h-6" />
          </div>
          <div>
            <div className="font-display font-bold text-sm text-slate-900">Time Rental</div>
            <div className="text-[11px] text-slate-500">Book by Hours (2h–24h)</div>
          </div>
        </button>
      </div>
    </div>
  )
}

export function BedBookingScreen({
  onBack,
  onConfirmBed,
  showToast,
  dynamicHospitals,
  bookedVehicleNames = [],
}) {
  const [facilityKind, setFacilityKind] = useState(null) // null | 'hospital' | 'rehab'
  const [query, setQuery] = useState('')
  const [selectedPlace, setSelectedPlace] = useState(null)
  const [patientName, setPatientName] = useState('')
  const [disease, setDisease] = useState('')
  const [docMode, setDocMode] = useState('no_document') // 'no_document' | 'with_document'
  const [docFileName, setDocFileName] = useState('')
  const [docFileDataUrl, setDocFileDataUrl] = useState('')
  const [docFileType, setDocFileType] = useState('')
  const [paymentScheme, setPaymentScheme] = useState('Cash') // 'Cash' | 'Ayushman' | 'Insurance'
  const [selectedHospitalVehicleId, setSelectedHospitalVehicleId] = useState('bls_eeco')
  const [pendingAction, setPendingAction] = useState(null) // 'reserve_only' | 'book_ambulance' | null

  const liveHospitals =
    Array.isArray(dynamicHospitals) && dynamicHospitals.length > 0
      ? [
          HOSPITALS_LIST[0],
          ...dynamicHospitals.filter(
            (h) =>
              h.kind === 'Hospital' &&
              h.approvalStatus === 'Approved' &&
              h.isOnline !== false &&
              Number(h.walletBalance ?? 0) > 0
          ),
        ]
      : HOSPITALS_LIST

  const liveRehabs =
    Array.isArray(dynamicHospitals) && dynamicHospitals.length > 0
      ? dynamicHospitals.filter(
          (h) =>
            h.kind === 'Rehab / Physiotherapy' &&
            h.approvalStatus === 'Approved' &&
            h.isOnline !== false &&
            Number(h.walletBalance ?? 0) > 0
        )
      : REHAB_CENTERS_LIST

  const listSource = facilityKind === 'rehab' ? liveRehabs : liveHospitals
  const filtered = listSource.filter(
    (h) =>
      h.name.toLowerCase().includes(query.toLowerCase()) ||
      h.area.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => (facilityKind ? setFacilityKind(null) : onBack())}
          className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-display font-bold text-lg text-slate-900">
          {facilityKind === 'hospital'
            ? 'Select Hospital'
            : facilityKind === 'rehab'
            ? 'Rehab & Physiotherapy Centers'
            : 'Bed Booking'}
        </h2>
      </div>

      {/* Step 1: Animated Choice between Hospital OR Rehab Center / Physiotherapy Center */}
      {!facilityKind ? (
        <div className="space-y-3 pt-2">
          <p className="text-xs font-semibold text-slate-500">
            Choose facility type to reserve a bed &amp; book ambulance:
          </p>

          <button
            type="button"
            onClick={() => setFacilityKind('hospital')}
            className="w-full bg-white rounded-2xl border-2 border-emerald-500 p-5 shadow-md hover:shadow-lg transition transform hover:-translate-y-0.5 flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-green-700 flex items-center justify-center shrink-0 animate-pulse">
                <Building2 className="w-8 h-8" />
              </div>
              <div>
                <div className="font-display font-extrabold text-base text-slate-900">
                  1. Hospital Bed Booking
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  ICU, Oxygen &amp; General Beds • Apollo, Bombay, Civil &amp; Medanta
                </div>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-green-600 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setFacilityKind('rehab')}
            className="w-full bg-white rounded-2xl border-2 border-indigo-500 p-5 shadow-md hover:shadow-lg transition transform hover:-translate-y-0.5 flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 animate-pulse">
                <Activity className="w-8 h-8" />
              </div>
              <div>
                <div className="font-display font-extrabold text-base text-slate-900">
                  2. Rehab Center / Physiotherapy Center
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Neuro Rehab, Stroke Recovery, Ortho &amp; Spine Physiotherapy
                </div>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-indigo-600 shrink-0" />
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2.5 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-2xs">
            <Search className="w-4 h-4 text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                facilityKind === 'rehab'
                  ? 'Search Rehab / Physiotherapy Center...'
                  : 'Search Hospital Near You...'
              }
              className="w-full text-sm font-medium outline-none"
            />
          </div>

          <div className="space-y-3">
            {filtered.map((hosp) => (
              <div
                key={hosp.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                      facilityKind === 'rehab'
                        ? 'bg-indigo-50 text-indigo-600'
                        : 'bg-blue-50 text-blue-600'
                    }`}
                  >
                    {facilityKind === 'rehab' ? (
                      <Activity className="w-6 h-6" />
                    ) : (
                      <Building2 className="w-6 h-6" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-slate-900 truncate">
                      {hosp.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {hosp.distanceKm} km • {hosp.area}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          Number(hosp.icuBeds || 0) +
                            Number(hosp.oxygenBeds || 0) +
                            Number(hosp.generalBeds || 0) >
                          0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {Number(hosp.icuBeds || 0) +
                          Number(hosp.oxygenBeds || 0) +
                          Number(hosp.generalBeds || 0) >
                        0
                          ? 'Beds Available (Instant)'
                          : 'Beds Full'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold">
                        ICU: {hosp.icuBeds}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        O₂: {hosp.oxygenBeds}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                        Gen: {hosp.generalBeds ?? 10}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold inline-flex items-center gap-0.5">
                        <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" /> {hosp.rating}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPlace(hosp)}
                  className="px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Select
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Bed Reservation Modal (No ₹800 Deposit; Name, Disease, Document/No-Document, Cash/Ayushman/Insurance) */}
      {selectedPlace && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-3.5 my-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900">
                  {selectedPlace.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedPlace.kind} • {selectedPlace.area}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlace(null)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">
                Patient Name *
              </label>
              <input
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Enter patient full name"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-green-600"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">
                Disease / Medical Condition *
              </label>
              <input
                value={disease}
                onChange={(e) => setDisease(e.target.value)}
                placeholder="e.g. Cardiac, Fracture, Stroke Rehab"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-green-600"
              />
            </div>

            {/* Two Document Options: No Document | With Document */}
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                Document Option
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDocMode('no_document')}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    docMode === 'no_document'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  No Document
                </button>
                <button
                  type="button"
                  onClick={() => setDocMode('with_document')}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    docMode === 'with_document'
                      ? 'bg-green-600 text-white border-green-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  With Document
                </button>
              </div>

              {docMode === 'with_document' && (
                <div className="mt-2 space-y-2">
                  <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-dashed border-green-500 bg-emerald-50/60 text-xs font-semibold text-emerald-900 cursor-pointer">
                    <span className="flex items-center gap-2 truncate">
                      <FileUp className="w-4 h-4 text-green-700 shrink-0" />
                      <span className="truncate">
                        {docFileName || 'Upload Prescription / ID / Report'}
                      </span>
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-green-600 text-white text-[10px] font-bold shrink-0">
                      Choose File
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf,.doc,.docx"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (!f) return
                        setDocFileName(f.name)
                        setDocFileType(f.type || 'application/octet-stream')
                        if (String(f.type || '').startsWith('image/')) {
                          const reader = new FileReader()
                          reader.onload = () => {
                            const rawUrl = String(reader.result || '')
                            const img = new Image()
                            img.onload = () => {
                              try {
                                const maxSide = 900
                                const ratio = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1))
                                const w = Math.max(1, Math.round(img.width * ratio))
                                const h = Math.max(1, Math.round(img.height * ratio))
                                const canvas = document.createElement('canvas')
                                canvas.width = w
                                canvas.height = h
                                canvas.getContext('2d')?.drawImage(img, 0, 0, w, h)
                                setDocFileDataUrl(canvas.toDataURL('image/jpeg', 0.78))
                              } catch {
                                setDocFileDataUrl(rawUrl)
                              }
                            }
                            img.onerror = () => setDocFileDataUrl(rawUrl)
                            img.src = rawUrl
                          }
                          reader.readAsDataURL(f)
                        } else if (f.size <= 450 * 1024) {
                          const reader = new FileReader()
                          reader.onload = () => setDocFileDataUrl(String(reader.result || ''))
                          reader.readAsDataURL(f)
                        } else {
                          setDocFileDataUrl('')
                          showToast('File attached by name (image or PDF <= 450KB best for preview)', 'info')
                        }
                      }}
                    />
                  </label>
                  {docFileDataUrl && String(docFileType || '').startsWith('image/') && (
                    <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <img
                        src={docFileDataUrl}
                        alt={docFileName}
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                      <div className="text-[11px] text-slate-600 min-w-0">
                        <div className="font-bold text-slate-800 truncate">{docFileName}</div>
                        <div className="text-emerald-700 font-semibold">
                          Ready — Hospital Panel par show hoga
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Cash | Ayushman | Insurance */}
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                Payment / Scheme Option
              </label>
              <div className="grid grid-cols-3 gap-2">
                {['Cash', 'Ayushman', 'Insurance'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setPaymentScheme(opt)}
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      paymentScheme === opt
                        ? 'bg-[#16A34A] text-white border-green-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {/* All 11 Hospital Ambulance Categories with Complete Medical Specs */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Select Ambulance (If Booking Bed + Ambulance Together)</span>
                <span className="text-[10px] text-emerald-700 font-extrabold">All 11 Types</span>
              </label>
              <div className="max-h-48 overflow-y-auto space-y-2 pr-0.5">
                {HOSPITAL_ALL_11_AMBULANCES.map((veh) => {
                  const specs = getVehicleMedicalSpecs(veh)
                  const isPicked = selectedHospitalVehicleId === veh.id
                  const isBusy = bookedVehicleNames.includes(String(veh.name || '').toLowerCase())
                  return (
                    <button
                      key={veh.id}
                      type="button"
                      onClick={() => setSelectedHospitalVehicleId(veh.id)}
                      className={`w-full p-2.5 rounded-xl border text-left transition cursor-pointer space-y-1.5 ${
                        isPicked
                          ? 'border-2 border-green-600 bg-emerald-50/50'
                          : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <AmbulanceIllustration className="w-10 h-6 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 truncate">
                              {veh.name}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {specs.model} • {specs.patientCapacity}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-extrabold text-slate-900">
                            ₹{Number(veh.price).toLocaleString('en-IN')}
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              isBusy
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isBusy ? 'Unavailable' : 'Available'}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1 text-[9px] font-bold">
                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                          {specs.acType}
                        </span>
                        {specs.hasOxygen && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">O₂</span>
                        )}
                        {specs.hasICU && (
                          <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700">ICU</span>
                        )}
                        {specs.hasVentilator && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">
                            Ventilator
                          </span>
                        )}
                        {specs.hasCardiacMonitor && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800">
                            Cardiac
                          </span>
                        )}
                        {specs.hasNICU && (
                          <span className="px-1.5 py-0.5 rounded bg-pink-50 text-pink-700">
                            NICU
                          </span>
                        )}
                        <span className="text-slate-500">
                          • {selectedPlace.distanceKm || veh.distanceKm} km • {specs.driverInfo}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (!patientName.trim()) {
                    showToast('Please enter Patient Name', 'error')
                    return
                  }
                  if (docMode === 'with_document' && !docFileName) {
                    showToast('Please upload document or select No Document', 'error')
                    return
                  }
                  setPendingAction('reserve_only')
                }}
                className="py-3 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
              >
                <ShieldCheck className="w-4 h-4 text-lime-300" />
                Reserve Bed
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!patientName.trim()) {
                    showToast('Please enter Patient Name', 'error')
                    return
                  }
                  if (docMode === 'with_document' && !docFileName) {
                    showToast('Please upload document or select No Document', 'error')
                    return
                  }
                  setPendingAction('book_ambulance')
                }}
                className="py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Navigation className="w-4 h-4" />
                Book Ambulance
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fare & Booking Notice Popup for Hospital / Ambulance */}
      {pendingAction && selectedPlace && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Siren className="w-5 h-5" />
              </span>
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">
                  {pendingAction === 'reserve_only' ? 'Confirm Bed Reservation' : 'Confirm Ambulance Booking'}
                </h3>
                <p className="text-[11px] text-slate-500">{selectedPlace.name}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-950 leading-relaxed">
              Fare will be changed based on actual time and distance. This amount is not fixed and may change according to time or distance.
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = pendingAction
                  const chosenAmb =
                    HOSPITAL_ALL_11_AMBULANCES.find((v) => v.id === selectedHospitalVehicleId) ||
                    HOSPITAL_ALL_11_AMBULANCES[0]
                  setPendingAction(null)
                  onConfirmBed({
                    hospital: selectedPlace,
                    bedType: selectedPlace.kind === 'Rehab / Physiotherapy' ? 'Rehab Bed' : 'Hospital Bed',
                    patientName: patientName.trim(),
                    disease: disease.trim() || 'General Care',
                    docMode,
                    docFileName,
                    docFileDataUrl,
                    docFileType,
                    paymentScheme,
                    goToAmbulance: action === 'book_ambulance',
                    linkedVehicle: action === 'book_ambulance' ? chosenAmb : null,
                  })
                  setSelectedPlace(null)
                  setPatientName('')
                  setDisease('')
                  setDocFileName('')
                  setDocFileDataUrl('')
                  setDocFileType('')
                }}
                className="py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
              >
                OK, Proceed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
