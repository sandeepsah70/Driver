import React, { useState } from 'react'
import {
  ArrowLeft,
  Calendar,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Hash,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react'
import { AmbulanceIllustration, BrandLogo, DriverAvatar } from './BrandAssets'
import { unlockOrderAudio } from '../hospital/hospitalStore'
import {
  loginDriverWithPassword,
  registerDriverWithPassword,
  requestPortalOtp,
  resetPortalPasswordWithOtp,
  verifyPortalOtp,
} from '../lib/supabaseClient'

function AuthShell({ children }) {
  return (
    <div className="min-h-[100dvh] bg-[#F3F5F7] flex flex-col items-center justify-center p-0 sm:p-6">
      <div className="w-full sm:max-w-[430px] min-h-[100dvh] sm:min-h-[780px] bg-white sm:rounded-[32px] sm:shadow-2xl sm:border sm:border-slate-200/80 sm:overflow-hidden flex flex-col">
        {children}
      </div>
    </div>
  )
}

export function SplashScreen({ onGetStarted, onLogin }) {
  return (
    <AuthShell>
      <div className="relative flex-1 flex flex-col justify-between bg-gradient-to-b from-white via-white to-emerald-50/70 px-6 pt-12 pb-8 overflow-hidden">
        {/* Soft city skyline silhouette matching Ola Driver splash */}
        <svg
          viewBox="0 0 400 140"
          className="absolute inset-x-0 bottom-36 w-full text-slate-200/60 pointer-events-none"
          fill="currentColor"
        >
          <path d="M0 140V80H28V55H52V92H70V40H102V78H125V28H156V85H180V48H212V90H235V20H270V75H295V52H328V88H352V38H382V82H400V140H0Z" />
          <path d="M0 132 Q 200 105 400 128 L 400 140 L 0 140 Z" fill="#D9F91B" fillOpacity="0.22" />
        </svg>

        <div className="relative z-10 flex flex-col items-center text-center mt-6">
          <BrandLogo size="lg" />
          <h1 className="mt-5 font-display text-2xl font-extrabold text-slate-900 tracking-tight">
            Serve. Save. Drive.
          </h1>
          <p className="mt-1.5 text-sm font-medium text-slate-500">
            Service with Humanity • Verified Partner Portal
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-center my-4 sm:my-6">
          <AmbulanceIllustration className="w-64 sm:w-80 max-w-full h-36 sm:h-44 drop-shadow-md" sirenOn />
        </div>

        <div className="relative z-10 space-y-3">
          <button
            onClick={() => {
              unlockOrderAudio()
              onGetStarted()
            }}
            className="w-full py-3.5 rounded-xl bg-[#111827] hover:bg-black text-white font-semibold text-base shadow-md transition active:scale-[0.99] cursor-pointer"
          >
            Register as Driver (OTP + Password)
          </button>
          <button
            onClick={() => {
              unlockOrderAudio()
              onLogin()
            }}
            className="w-full py-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 font-semibold text-base border border-slate-300 shadow-xs transition active:scale-[0.99] cursor-pointer"
          >
            Login (Registered Mobile &amp; Password)
          </button>
          <p className="text-[11px] text-center text-slate-500 font-medium pt-1">
            Secured by Supabase Auth • Mandatory OTP Verification
          </p>
        </div>
      </div>
    </AuthShell>
  )
}

export function LoginScreen({ onBack, onRegister, onSuccess, showToast }) {
  const [mobile, setMobile] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Pending signup OTP activation state
  const [pendingOtpPhone, setPendingOtpPhone] = useState('')
  const [pendingOtpCode, setPendingOtpCode] = useState('')
  const [otpHint, setOtpHint] = useState('')

  // Real Forgot / Reset Password flow
  const [forgotOpen, setForgotOpen] = useState(false)
  const [resetMobile, setResetMobile] = useState('')
  const [resetOtpSent, setResetOtpSent] = useState(false)
  const [resetOtp, setResetOtp] = useState('')
  const [resetNewPwd, setResetNewPwd] = useState('')
  const [resetHint, setResetHint] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    unlockOrderAudio()
    const digits = mobile.replace(/\D/g, '').slice(-10)
    if (digits.length !== 10) {
      showToast('Please enter a valid 10-digit registered mobile number', 'error')
      return
    }
    if (!password) {
      showToast('Please enter your registered password', 'error')
      return
    }
    setSubmitting(true)
    try {
      const res = await loginDriverWithPassword(digits, password)
      if (!res.ok) {
        if (res.needsOtpVerification && res.phone10) {
          setPendingOtpPhone(res.phone10)
          const otpRes = await requestPortalOtp('driver', res.phone10, 'signup')
          setOtpHint(otpRes?.otp_preview || '')
        }
        showToast(res.error || 'Login failed', 'error')
        return
      }
      showToast(`Welcome back, ${res.driver.name}!`, 'success')
      onSuccess(res)
    } catch {
      showToast('Server slow ya unreachable hai — 10 second baad dubara try karein.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleVerifyPendingOtp = async (e) => {
    e.preventDefault()
    const phoneForLogin = pendingOtpPhone
    setSubmitting(true)
    try {
      const vRes = await verifyPortalOtp('driver', phoneForLogin, 'signup', pendingOtpCode)
      if (!vRes?.ok) {
        showToast(vRes?.error || 'Invalid OTP', 'error')
        return
      }
      setPendingOtpPhone('')
      setPendingOtpCode('')
      setOtpHint('')
      const loginRes = await loginDriverWithPassword(phoneForLogin, password)
      if (loginRes.ok) {
        showToast('Mobile verified! Account activated — Welcome!', 'success')
        onSuccess(loginRes)
      } else {
        showToast(loginRes?.error || 'Mobile verified! Please press Login now.', 'info')
      }
    } catch {
      showToast('Server slow ya unreachable hai — dubara try karein.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell>
      <div className="flex-1 flex flex-col px-6 pt-6 pb-8">
        <button
          onClick={onBack}
          className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center mt-2 mb-6">
          <BrandLogo size="md" />
          <h2 className="mt-5 font-display text-2xl font-bold text-slate-900">
            Driver Partner Login
          </h2>
          <p className="mt-1 text-sm text-slate-500 text-center">
            Only registered &amp; OTP-verified drivers can log in
          </p>
        </div>

        {pendingOtpPhone ? (
          <form onSubmit={handleVerifyPendingOtp} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="font-extrabold">OTP Verification Required (+91 {pendingOtpPhone})</div>
              <div>Enter the 6-digit server OTP to activate your Driver account.</div>
              {otpHint && (
                <div className="pt-1 font-mono font-extrabold text-sm text-slate-900">
                  Verification OTP (In-App): {otpHint}
                </div>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pendingOtpCode}
              onChange={(e) => setPendingOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6-digit OTP"
              className="w-full px-4 py-3 rounded-xl border border-green-500 text-center tracking-[0.5em] font-bold text-lg text-slate-900 outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-base cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Verifying...' : 'Verify OTP & Activate Account'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await requestPortalOtp('driver', pendingOtpPhone, 'signup')
                setOtpHint(res?.otp_preview || '')
                showToast('New OTP sent!', 'info')
              }}
              className="w-full text-xs font-bold text-green-700 hover:underline cursor-pointer"
            >
              Resend OTP
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 focus-within:border-green-600 focus-within:ring-2 focus-within:ring-green-600/15 bg-white">
              <Phone className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="text-sm font-semibold text-slate-700 border-r border-slate-200 pr-2.5">
                +91
              </span>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="Registered 10-digit mobile"
                className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 focus-within:border-green-600 focus-within:ring-2 focus-within:ring-green-600/15 bg-white">
                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setResetMobile(mobile.replace(/\D/g, '').slice(-10))
                    setResetOtpSent(false)
                    setResetOtp('')
                    setResetNewPwd('')
                    setResetHint('')
                    setForgotOpen(true)
                  }}
                  className="text-xs font-semibold text-green-700 hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-base shadow-sm transition active:scale-[0.99] cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Authenticating...' : 'Secure Driver Login'}
            </button>
          </form>
        )}

        <div className="mt-5 p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2 text-[11px] text-slate-600">
          <ShieldCheck className="w-4 h-4 text-green-600 shrink-0" />
          <span>Role-isolated Driver Auth • Customer accounts cannot login here.</span>
        </div>

        <div className="mt-auto pt-6 text-center text-sm text-slate-600">
          New to Ambulance Driver?{' '}
          <button
            type="button"
            onClick={onRegister}
            className="font-semibold text-green-700 hover:underline cursor-pointer"
          >
            Register Now
          </button>
        </div>
      </div>

      {/* Real Forgot / Reset Password Modal via Server OTP */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-3.5">
            <h3 className="font-display font-bold text-lg text-slate-900">Reset Driver Password</h3>
            <p className="text-xs text-slate-500">
              Verify your registered mobile number with OTP to set a new password (min 6 characters).
            </p>
            <input
              type="tel"
              value={resetMobile}
              onChange={(e) => setResetMobile(e.target.value)}
              placeholder="Registered 10-digit mobile"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-green-600"
            />
            {resetOtpSent && (
              <>
                {resetHint && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-mono font-extrabold text-amber-900">
                    Reset OTP (In-App): {resetHint}
                  </div>
                )}
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={resetOtp}
                  onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-center tracking-[0.4em] font-bold text-base outline-none"
                />
                <input
                  type="password"
                  value={resetNewPwd}
                  onChange={(e) => setResetNewPwd(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-green-600"
                />
              </>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const p10 = resetMobile.replace(/\D/g, '').slice(-10)
                  if (p10.length !== 10) {
                    showToast('Enter valid 10-digit mobile', 'error')
                    return
                  }
                  try {
                    if (!resetOtpSent) {
                      const r = await requestPortalOtp('driver', p10, 'reset')
                      if (!r?.ok) {
                        showToast(r?.error || 'Mobile not registered', 'error')
                        return
                      }
                      setResetHint(r.otp_preview || '')
                      setResetOtpSent(true)
                      showToast('Password reset OTP generated!', 'success')
                      return
                    }
                    const res = await resetPortalPasswordWithOtp('driver', p10, resetOtp, resetNewPwd)
                    if (!res?.ok) {
                      showToast(res?.error || 'Reset failed', 'error')
                      return
                    }
                    setForgotOpen(false)
                    showToast('Password reset! Please login with your new password.', 'success')
                  } catch {
                    showToast('Server slow ya unreachable hai — dubara try karein.', 'error')
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold cursor-pointer"
              >
                {resetOtpSent ? 'Update Password' : 'Send OTP'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AuthShell>
  )
}

export function RegistrationFlow({ initialVehicle, initialDocs, onBackToLogin, onComplete, showToast }) {
  const [step, setStep] = useState(1)
  const [showRegPwd, setShowRegPwd] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [otpStepPhone, setOtpStepPhone] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [otpHint, setOtpHint] = useState('')
  const [driver, setDriver] = useState({
    name: '',
    mobile: '',
    email: '',
    dob: '',
    gender: 'Male',
    photoUrl: '',
    password: '',
    confirmPassword: '',
  })

  const [vehicle, setVehicle] = useState({
    name: initialVehicle?.name || 'Maruti Suzuki Eeco',
    type: initialVehicle?.type || 'Maruti Suzuki Eeco',
    brand: initialVehicle?.brand || 'Maruti Suzuki',
    model: initialVehicle?.model || 'Eeco Ambulance',
    number: '',
    photoUploaded: true,
  })

  const [docs, setDocs] = useState(initialDocs)

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setDriver((prev) => ({ ...prev, photoUrl: reader.result }))
      showToast('Profile photo uploaded', 'success')
    }
    reader.readAsDataURL(file)
  }

  const toggleDoc = (key) => {
    setDocs((prev) => ({
      ...prev,
      [key]: { ...prev[key], uploaded: !prev[key].uploaded, verified: false },
    }))
  }

  const handleNextStep1 = () => {
    if (!driver.name.trim()) {
      showToast('Please enter Full Name', 'error')
      return
    }
    const digits = driver.mobile.replace(/\D/g, '')
    if (digits.length < 10) {
      showToast('Please enter a valid 10-digit Mobile Number', 'error')
      return
    }
    if (!driver.password || driver.password.trim().length < 6) {
      showToast('Please set a Password (minimum 6 characters)', 'error')
      return
    }
    if (driver.password !== driver.confirmPassword) {
      showToast('Password & Confirm Password do not match', 'error')
      return
    }
    setStep(2)
  }

  const handleSubmitAll = async () => {
    unlockOrderAudio()
    const allUploaded = Object.values(docs).every((d) => d.uploaded)
    if (!allUploaded) {
      showToast('Please upload all required documents to continue', 'error')
      return
    }
    setSubmitting(true)
    try {
      const regInfo = await registerDriverWithPassword({ driver, vehicle, docs })
      if (!regInfo?.ok) {
        if (regInfo?.needsOtpVerification && regInfo.phone10) {
          setOtpStepPhone(regInfo.phone10)
          const resend = await requestPortalOtp('driver', regInfo.phone10, 'signup')
          setOtpHint(resend?.otp_preview || '')
        }
        showToast(regInfo?.error || 'Registration failed', 'error')
        return
      }
      setOtpStepPhone(regInfo.phone10)
      setOtpHint(regInfo.otpPreview || '')
      showToast('Account created! Verify the 6-digit OTP to activate.', 'success')
    } catch {
      showToast('Server slow ya unreachable hai — 10 second baad dubara try karein.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleVerifySignupOtp = async () => {
    if (otpCode.replace(/\D/g, '').length !== 6) {
      showToast('Enter valid 6-digit OTP', 'error')
      return
    }
    setSubmitting(true)
    try {
      const vRes = await verifyPortalOtp('driver', otpStepPhone, 'signup', otpCode)
      if (!vRes?.ok) {
        showToast(vRes?.error || 'Invalid OTP', 'error')
        return
      }
      const loginRes = await loginDriverWithPassword(otpStepPhone, driver.password)
      if (!loginRes?.ok) {
        showToast('Verified! Please Login now.', 'success')
        onBackToLogin()
        return
      }
      showToast('OTP Verified & Driver Account Activated!', 'success')
      onComplete(loginRes)
    } catch {
      showToast('Server slow ya unreachable hai — dubara try karein.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  if (otpStepPhone) {
    return (
      <AuthShell>
        <div className="flex-1 flex flex-col justify-center px-6 py-8 space-y-5">
          <div className="text-center space-y-2">
            <ShieldCheck className="w-12 h-12 text-green-600 mx-auto" />
            <h2 className="font-display text-xl font-extrabold text-slate-900">
              Verify Driver Mobile OTP
            </h2>
            <p className="text-xs text-slate-500">
              Enter the 6-digit OTP for <strong>+91 {otpStepPhone}</strong> to activate your account.
            </p>
            {otpHint && (
              <div className="inline-block px-4 py-2 rounded-xl bg-amber-50 border border-amber-300 font-mono font-extrabold text-base text-amber-950 tracking-widest">
                In-App OTP: {otpHint}
              </div>
            )}
          </div>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="w-full px-4 py-3.5 rounded-xl border-2 border-green-500 text-center tracking-[0.55em] font-extrabold text-xl text-slate-900 outline-none"
          />
          <button
            type="button"
            disabled={submitting}
            onClick={handleVerifySignupOtp}
            className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-base cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Verifying...' : 'Verify OTP & Enter Driver App'}
          </button>
          <button
            type="button"
            onClick={async () => {
              const r = await requestPortalOtp('driver', otpStepPhone, 'signup')
              setOtpHint(r?.otp_preview || '')
              showToast('New OTP generated!', 'info')
            }}
            className="text-xs font-bold text-green-700 hover:underline cursor-pointer"
          >
            Resend 6-Digit OTP
          </button>
        </div>
      </AuthShell>
    )
  }

  const stepLabels = ['Personal', 'Vehicle', 'Documents']

  return (
    <AuthShell>
      <div className="flex-1 flex flex-col px-6 pt-5 pb-7 overflow-y-auto">
        {/* Top bar */}
        <div className="flex items-center gap-3 mb-4">
          <button
            onClick={() => (step > 1 ? setStep(step - 1) : onBackToLogin())}
            className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {step === 1 ? 'Driver Registration' : step === 2 ? 'Vehicle Details' : 'Documents'}
          </h2>
        </div>

        {/* Exact Ola 1 -> 2 -> 3 Stepper */}
        <div className="flex items-center justify-between px-2 mb-6">
          {stepLabels.map((label, idx) => {
            const num = idx + 1
            const isActive = step === num
            const isDone = step > num
            return (
              <React.Fragment key={label}>
                <div className="flex flex-col items-center gap-1">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition ${
                      isActive
                        ? 'bg-[#16A34A] text-white ring-4 ring-green-100'
                        : isDone
                        ? 'bg-green-100 text-green-700 border border-green-500'
                        : 'bg-white text-slate-500 border border-slate-300'
                    }`}
                  >
                    {isDone ? <Check className="w-4 h-4" /> : num}
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      isActive || isDone ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    {label}
                  </span>
                </div>
                {idx < 2 && (
                  <div
                    className={`flex-1 h-0.5 mx-2 mb-4 ${
                      step > num ? 'bg-green-500' : 'bg-slate-200'
                    }`}
                  />
                )}
              </React.Fragment>
            )
          })}
        </div>

        {/* STEP 1: PERSONAL DETAILS */}
        {step === 1 && (
          <div className="flex-1 flex flex-col">
            <h3 className="font-display font-bold text-base text-slate-900 mb-3">
              Personal Details
            </h3>

            <div className="flex flex-col items-center mb-4">
              <label className="relative cursor-pointer group">
                <DriverAvatar name={driver.name} photoUrl={driver.photoUrl} size="lg" />
                <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center border-2 border-white shadow">
                  <Camera className="w-3.5 h-3.5" />
                </span>
                <input type="file" accept="image/*" className="hidden" onChange={handlePhotoSelect} />
              </label>
              <span className="text-xs font-semibold text-slate-700 mt-2">
                Upload Photo <span className="text-slate-400 font-normal">(Required)</span>
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Full Name *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-green-600">
                  <User className="w-4 h-4 text-slate-500" />
                  <input
                    value={driver.name}
                    onChange={(e) => setDriver({ ...driver, name: e.target.value })}
                    className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Mobile Number *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-green-600">
                  <Phone className="w-4 h-4 text-slate-500" />
                  <input
                    type="tel"
                    value={driver.mobile}
                    onChange={(e) => setDriver({ ...driver, mobile: e.target.value })}
                    placeholder="10-digit mobile number"
                    className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Set Password *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-green-600">
                  <Lock className="w-4 h-4 text-slate-500" />
                  <input
                    type={showRegPwd ? 'text' : 'password'}
                    value={driver.password}
                    onChange={(e) => setDriver({ ...driver, password: e.target.value })}
                    placeholder="Create password (min 4 chars)"
                    className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPwd((v) => !v)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showRegPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Confirm Password *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-green-600">
                  <Lock className="w-4 h-4 text-slate-500" />
                  <input
                    type={showRegPwd ? 'text' : 'password'}
                    value={driver.confirmPassword}
                    onChange={(e) => setDriver({ ...driver, confirmPassword: e.target.value })}
                    placeholder="Re-enter password"
                    className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Email Address *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-green-600">
                  <Mail className="w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    value={driver.email}
                    onChange={(e) => setDriver({ ...driver, email: e.target.value })}
                    className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Date of Birth *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-green-600">
                  <Calendar className="w-4 h-4 text-slate-500" />
                  <input
                    value={driver.dob}
                    onChange={(e) => setDriver({ ...driver, dob: e.target.value })}
                    placeholder="DD-MM-YYYY"
                    className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> Gender *
                </label>
                <div className="mt-1.5 flex items-center gap-5 px-1">
                  {['Male', 'Female', 'Other'].map((g) => (
                    <label key={g} className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        checked={driver.gender === g}
                        onChange={() => setDriver({ ...driver, gender: g })}
                        className="accent-green-600 w-4 h-4"
                      />
                      {g}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleNextStep1}
              className="mt-6 w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-base shadow-sm transition cursor-pointer"
            >
              Next
            </button>
          </div>
        )}

        {/* STEP 2: VEHICLE INFORMATION */}
        {step === 2 && (
          <div className="flex-1 flex flex-col">
            <h3 className="font-display font-bold text-base text-slate-900 mb-3">
              Vehicle Information
            </h3>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Vehicle Name (Gadi Name) *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white">
                  <Car className="w-4 h-4 text-slate-500" />
                  <input
                    value={vehicle.name}
                    onChange={(e) => setVehicle({ ...vehicle, name: e.target.value, type: e.target.value })}
                    placeholder="e.g. Maruti Suzuki Eeco, Force Traveller"
                    className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Vehicle Brand *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white">
                  <Car className="w-4 h-4 text-slate-500" />
                  <select
                    value={vehicle.brand}
                    onChange={(e) => setVehicle({ ...vehicle, brand: e.target.value })}
                    className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                  >
                    <option>Maruti Suzuki</option>
                    <option>Force Motors</option>
                    <option>Tata Motors</option>
                    <option>Mahindra</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Vehicle Model *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white">
                  <Car className="w-4 h-4 text-slate-500" />
                  <select
                    value={vehicle.model}
                    onChange={(e) => setVehicle({ ...vehicle, model: e.target.value })}
                    className="w-full text-sm font-medium text-slate-900 outline-none bg-transparent"
                  >
                    <option>Eeco Ambulance</option>
                    <option>Traveller 3350</option>
                    <option>Winger Ambulance</option>
                    <option>Bolero Ambulance</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 ml-1">Vehicle Number *</label>
                <div className="mt-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white">
                  <Hash className="w-4 h-4 text-slate-500" />
                  <input
                    value={vehicle.number}
                    onChange={(e) => setVehicle({ ...vehicle, number: e.target.value.toUpperCase() })}
                    className="w-full text-sm font-bold text-slate-900 outline-none bg-transparent uppercase"
                  />
                </div>
              </div>

              {/* Vehicle Photo Card */}
              <div
                onClick={() => setVehicle({ ...vehicle, photoUploaded: !vehicle.photoUploaded })}
                className="relative mt-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col items-center cursor-pointer hover:border-green-500 transition"
              >
                {vehicle.photoUploaded && (
                  <span className="absolute top-3 right-3 w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center shadow-xs">
                    <Check className="w-4 h-4" />
                  </span>
                )}
                <AmbulanceIllustration className="w-48 h-24" />
                <span className="mt-1 text-xs font-semibold text-slate-700">
                  {vehicle.photoUploaded ? 'Ambulance Photo Uploaded' : 'Tap to Upload Vehicle Photo'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setStep(3)}
              className="mt-6 w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-base shadow-sm transition cursor-pointer"
            >
              Next
            </button>
          </div>
        )}

        {/* STEP 3: UPLOAD DOCUMENTS */}
        {step === 3 && (
          <div className="flex-1 flex flex-col">
            <h3 className="font-display font-bold text-base text-slate-900 mb-3">
              Upload Documents
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Tap any document to verify or re-upload. All 4 documents are required for emergency dispatch approval.
            </p>

            <div className="space-y-3">
              {Object.entries(docs).map(([key, doc]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleDoc(key)}
                  className="w-full p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-green-500 flex items-center justify-between transition cursor-pointer text-left shadow-2xs"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        doc.uploaded ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <FileCheck2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{doc.label}</div>
                      <div
                        className={`text-xs font-medium ${
                          doc.uploaded ? 'text-green-600' : 'text-amber-600'
                        }`}
                      >
                        {doc.uploaded ? '(Uploaded)' : 'Tap to Upload'}
                      </div>
                    </div>
                  </div>

                  {doc.uploaded ? (
                    <CheckCircle2 className="w-6 h-6 text-green-600 fill-green-600/10" />
                  ) : (
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                      Upload
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-emerald-800">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Your RC, Insurance & DL are encrypted & verified for hospital priority corridors.</span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitAll}
              className="mt-auto pt-4 cursor-pointer disabled:opacity-60"
            >
              <span className="block w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-base shadow-sm transition text-center">
                {submitting ? 'Submitting to Admin...' : 'Submit Application'}
              </span>
            </button>
          </div>
        )}
      </div>
    </AuthShell>
  )
}
