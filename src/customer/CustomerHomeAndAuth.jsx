import React, { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Building2,
  CheckCircle2,
  ChevronRight,
  Crosshair,
  HeartPulse,
  Lock,
  MapPin,
  Navigation,
  Phone,
  PhoneCall,
  Search,
  ShieldCheck,
  Siren,
  Star,
  User,
  X,
} from 'lucide-react'
import { AmbulanceIllustration, BrandLogo } from '../components/BrandAssets'
import { HOSPITALS_LIST, POPULAR_PLACES } from './customerData'

function CustomerAuthShell({ children }) {
  return (
    <div className="min-h-screen bg-[#F3F5F7] flex flex-col items-center justify-center p-0 sm:p-6">
      <div className="w-full sm:max-w-[430px] min-h-screen sm:min-h-[780px] bg-white sm:rounded-[32px] sm:shadow-2xl sm:border sm:border-slate-200/80 overflow-hidden flex flex-col">
        {children}
      </div>
    </div>
  )
}

export function CustomerSplashScreen({ onGetStarted, onQuickSkip }) {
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
            24×7 Emergency & Hospital Connect
          </div>
          <BrandLogo size="lg" showSub={false} />
          <h1 className="mt-5 font-display text-2xl font-extrabold text-slate-900 tracking-tight">
            Move Fast. Save Lives.
          </h1>
          <p className="mt-1.5 text-sm font-medium text-slate-500">
            Book Bed or Ambulance Anytime, Anywhere
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-center my-6">
          <AmbulanceIllustration className="w-80 h-44 drop-shadow-md" sirenOn />
        </div>

        <div className="relative z-10 space-y-3">
          <button
            type="button"
            onClick={onGetStarted}
            className="w-full py-4 rounded-full bg-[#111827] hover:bg-black text-white font-bold text-base shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
          >
            Get Started
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onQuickSkip}
            className="w-full py-2 text-xs font-bold text-green-700 hover:text-green-800 cursor-pointer"
          >
            Book Ambulance Instantly (Guest Demo) →
          </button>
        </div>
      </div>
    </CustomerAuthShell>
  )
}

export function CustomerAuthScreen({ initialUser, onBack, onLoginSuccess, showToast }) {
  const [mode, setMode] = useState('login') // 'login' | 'signup'
  const [name, setName] = useState(initialUser.name || 'Sandeep Sah')
  const [mobile, setMobile] = useState('98765 43210')
  const [otp, setOtp] = useState('4829')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!mobile.trim()) {
      showToast('Enter mobile number', 'error')
      return
    }
    if (!otp.trim() || otp.trim().length < 4) {
      showToast('Enter 4-digit OTP (Demo: 4829)', 'error')
      return
    }
    showToast('Welcome to Ambulance Connect!', 'success')
    onLoginSuccess({
      name: mode === 'signup' ? name : initialUser.name,
      mobile: `+91 ${mobile}`,
    })
  }

  return (
    <CustomerAuthShell>
      <div className="flex-1 flex flex-col px-6 pt-6 pb-8">
        <button
          type="button"
          onClick={onBack}
          className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center text-center mt-2 mb-6">
          <BrandLogo size="md" showSub={false} />
          <h2 className="mt-4 font-display text-2xl font-extrabold text-slate-900">
            Ambulance Connect
          </h2>
          <p className="text-xs font-medium text-slate-500 mt-1">Your Health Our Priority</p>
        </div>

        {/* Login / Sign Up Switcher */}
        <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl mb-5">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              mode === 'login' ? 'bg-[#16A34A] text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              mode === 'signup' ? 'bg-[#16A34A] text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 bg-white focus-within:border-green-600">
              <User className="w-4 h-4 text-slate-500" />
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name"
                className="w-full text-sm font-medium outline-none"
              />
            </div>
          )}

          <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 bg-white focus-within:border-green-600">
            <Phone className="w-4 h-4 text-slate-500" />
            <span className="text-sm font-bold text-slate-700 border-r border-slate-200 pr-2">
              +91
            </span>
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="Mobile Number"
              className="w-full text-sm font-medium outline-none"
            />
          </div>

          <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-300 bg-white focus-within:border-green-600">
            <Lock className="w-4 h-4 text-slate-500" />
            <input
              type="text"
              maxLength={4}
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="Enter OTP (Demo: 4829)"
              className="w-full text-sm font-bold tracking-widest outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-base shadow-sm cursor-pointer"
          >
            {mode === 'login' ? 'Login' : 'Create Account'}
          </button>

          <button
            type="button"
            onClick={() => {
              setOtp('4829')
              showToast('New OTP sent: 4829', 'success')
            }}
            className="w-full py-2 text-xs font-bold text-slate-700 hover:text-green-700 cursor-pointer"
          >
            Get OTP Again
          </button>
        </form>

        <div className="mt-auto pt-6 text-center text-xs font-semibold text-slate-500">
          Only Mobile &amp; OTP Required • Instant Access
        </div>
      </div>
    </CustomerAuthShell>
  )
}

export function CustomerHomeScreen({
  state,
  onSelectCategoryAndBook,
  onOpenBedBooking,
  onSelectPopularPlace,
  onCallEmergency,
  onDetectGps,
  onNavigate,
}) {
  const categories = [
    { id: 'BLS', label: 'BLS', sub: 'Micro/Mini' },
    { id: 'ICU', label: 'ICU', sub: 'Ventilator' },
    { id: 'Dead Body', label: 'Swargarath', sub: 'Dead Body' },
    { id: 'Outstation', label: 'Outstation', sub: 'Inter-City' },
  ]

  return (
    <div className="space-y-4">
      {/* Location Strip */}
      <div className="bg-white rounded-2xl px-4 py-3 border border-slate-200 shadow-2xs flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-green-600 shrink-0" />
          <div className="truncate">
            <span className="text-[10px] font-semibold text-slate-400 block">Your Location</span>
            <span className="text-xs sm:text-sm font-bold text-slate-900 truncate block">
              {state.locationLabel}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onDetectGps}
          className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Crosshair className="w-3.5 h-3.5 text-green-600" />
          Live GPS
        </button>
      </div>

      {/* Ola-style Lime Green Emergency Hero Banner */}
      <div className="relative rounded-2xl bg-gradient-to-r from-[#D9F91B] via-[#BCE818] to-[#84CC16] p-4 sm:p-5 overflow-hidden shadow-sm border border-lime-400">
        <div className="relative z-10 max-w-[62%] space-y-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950 text-lime-300 text-[10px] font-extrabold">
            <Siren className="w-3 h-3" /> 24×7 EMERGENCY
          </span>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-950 leading-tight">
            Emergency Ambulance Service
          </h2>
          <p className="text-xs font-semibold text-slate-800">
            Safe • Fast • Hospital Verified
          </p>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onCallEmergency}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Call Now (108)
            </button>
          </div>
        </div>
        <div className="absolute -right-5 bottom-0 pointer-events-none">
          <AmbulanceIllustration className="w-44 h-24" sirenOn />
        </div>
      </div>

      {/* Ola "Where to?" Search Bar */}
      <button
        type="button"
        onClick={() => onSelectCategoryAndBook('BLS')}
        className="w-full bg-white rounded-2xl px-4 py-3.5 border border-slate-200 shadow-2xs hover:border-green-500 flex items-center gap-3 text-left transition cursor-pointer"
      >
        <Search className="w-5 h-5 text-slate-600 shrink-0" />
        <span className="text-sm font-semibold text-slate-500 flex-1">
          Where to? (Search Hospital or Drop Location)
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-green-50 text-green-700 text-[11px] font-bold">
          Book
        </span>
      </button>

      {/* Active Tracking Shortcut if booking running */}
      {state.activeBooking && (
        <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between gap-3 shadow-md">
          <div>
            <div className="text-[11px] font-bold text-lime-300 uppercase">
              Active Ambulance • OTP: {state.activeBooking.otp}
            </div>
            <div className="text-sm font-bold truncate max-w-[210px]">
              {state.activeBooking.vehicleName} → {state.activeBooking.drop}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tracking')}
            className="px-3.5 py-2 rounded-xl bg-green-600 hover:bg-green-500 text-xs font-bold shrink-0 cursor-pointer"
          >
            Live Track
          </button>
        </div>
      )}

      {/* 4 Ola-Style Quick Category Tiles */}
      <div className="grid grid-cols-4 gap-2.5">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategoryAndBook(cat.id)}
            className="bg-white rounded-2xl py-3 px-2 border border-slate-200 hover:border-green-500 hover:bg-emerald-50/30 transition flex flex-col items-center text-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-900">
              <HeartPulse className="w-5 h-5 text-green-700" />
            </div>
            <div className="text-xs font-extrabold text-slate-900">{cat.label}</div>
            <div className="text-[10px] font-medium text-slate-400 leading-none">{cat.sub}</div>
          </button>
        ))}
      </div>

      {/* Two Dual Action Cards: Bed Booking & Ambulance Booking (Image 2 + Ola Rentals/Outstation) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenBedBooking}
          className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-green-500 transition text-left shadow-2xs space-y-2 cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <BedDouble className="w-6 h-6" />
          </div>
          <div>
            <div className="font-display font-bold text-sm text-slate-900">Bed Booking</div>
            <div className="text-[11px] text-slate-500">ICU, Oxygen &amp; Ward Beds</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectCategoryAndBook('Outstation')}
          className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-green-500 transition text-left shadow-2xs space-y-2 cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-green-600 flex items-center justify-center">
            <Navigation className="w-6 h-6" />
          </div>
          <div>
            <div className="font-display font-bold text-sm text-slate-900">Outstation</div>
            <div className="text-[11px] text-slate-500">Inter-city &amp; Swargarath</div>
          </div>
        </button>
      </div>

      {/* Popular Hospitals & Places */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-slate-900">
            Popular Hospitals &amp; Places
          </h3>
          <button
            type="button"
            onClick={onOpenBedBooking}
            className="text-xs font-bold text-green-700 hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            See all <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {POPULAR_PLACES.map((place) => (
            <button
              key={place.id}
              type="button"
              onClick={() => onSelectPopularPlace(place.name)}
              className="bg-white rounded-2xl p-3.5 border border-slate-200 hover:border-green-500 text-left shadow-2xs transition cursor-pointer"
            >
              <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-700 mb-1.5">
                {place.tag}
              </span>
              <div className="text-sm font-bold text-slate-900 truncate">{place.name}</div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">{place.subtitle}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Our Services Checklist (from Image 2) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2">
        <h3 className="font-display font-bold text-sm text-slate-900">Our Services</h3>
        <div className="grid grid-cols-3 gap-2 text-xs font-semibold text-slate-700">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
            <span>Trusted Service</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
            <span>Fast Response</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
            <span>24×7 Support</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function BedBookingScreen({ onBack, onConfirmBed }) {
  const [query, setQuery] = useState('')
  const [selectedHospital, setSelectedHospital] = useState(null)
  const [bedType, setBedType] = useState('ICU Bed')
  const [patientName, setPatientName] = useState('')
  const [bookAmbulanceAlso, setBookAmbulanceAlso] = useState(true)

  const filtered = HOSPITALS_LIST.filter(
    (h) =>
      h.name.toLowerCase().includes(query.toLowerCase()) ||
      h.area.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-display font-bold text-lg text-slate-900">Bed Booking</h2>
      </div>

      <div className="flex items-center gap-2.5 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-2xs">
        <Search className="w-4 h-4 text-slate-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Hospital Near You..."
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
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Building2 className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-slate-900 truncate">
                  {hosp.name}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {hosp.distanceKm} km • {hosp.area}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold">
                    ICU: {hosp.icuBeds}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                    O₂: {hosp.oxygenBeds}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold inline-flex items-center gap-0.5">
                    <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" /> {hosp.rating}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedHospital(hosp)}
              className="px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              Select
            </button>
          </div>
        ))}
      </div>

      {/* Reserve Bed Modal */}
      {selectedHospital && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900">
                  {selectedHospital.name}
                </h3>
                <p className="text-xs text-slate-500">{selectedHospital.area}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHospital(null)}
                className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                Select Bed Type
              </label>
              <div className="grid grid-cols-3 gap-2">
                {['ICU Bed', 'Oxygen Bed', 'General Ward'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setBedType(type)}
                    className={`py-2 px-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      bedType === type
                        ? 'bg-green-600 text-white border-green-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">
                Patient Name
              </label>
              <input
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Enter patient name"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-green-600"
              />
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 cursor-pointer">
              <input
                type="checkbox"
                checked={bookAmbulanceAlso}
                onChange={(e) => setBookAmbulanceAlso(e.target.checked)}
                className="accent-green-600 w-4 h-4"
              />
              <span>Also book an Ambulance to {selectedHospital.name}</span>
            </label>

            <div className="flex items-center justify-between text-xs font-bold text-slate-700 px-1">
              <span>Booking Deposit</span>
              <span className="text-base text-green-700">₹{selectedHospital.bedFee}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                onConfirmBed({
                  hospital: selectedHospital,
                  bedType,
                  patientName: patientName.trim() || 'Emergency Patient',
                  bookAmbulanceAlso,
                })
                setSelectedHospital(null)
              }}
              className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer flex items-center justify-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" />
              {bookAmbulanceAlso ? 'Reserve Bed & Book Ambulance' : 'Confirm Bed Reservation'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
