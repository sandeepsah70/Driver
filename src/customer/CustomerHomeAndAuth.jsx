import React, { useState } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BedDouble,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crosshair,
  FileUp,
  HeartPulse,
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
import { AmbulanceIllustration, SaiSevaLogo } from '../components/BrandAssets'
import { IndiaLocationInput } from '../components/IndiaLocationInput'
import {
  AMBULANCE_CATALOG,
  HELPLINE_NUMBER,
  HOSPITALS_LIST,
  POPULAR_AMBULANCES,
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
            Get Started
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onQuickSkip}
            className="w-full py-2 text-xs font-bold text-green-700 hover:text-green-800 cursor-pointer"
          >
            Continue as Guest →
          </button>
        </div>
      </div>
    </CustomerAuthShell>
  )
}

export function CustomerAuthScreen({ initialUser, onBack, onLoginSuccess, showToast }) {
  const [name, setName] = useState(initialUser.name || '')
  const [mobile, setMobile] = useState(
    (initialUser.mobile || '').replace('+91 ', '').trim() || ''
  )

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!name.trim()) {
      showToast('Please enter your Name', 'error')
      return
    }
    if (!mobile.trim() || mobile.replace(/\D/g, '').length < 10) {
      showToast('Please enter a valid 10-digit Phone Number', 'error')
      return
    }
    showToast(`Welcome, ${name.trim()}!`, 'success')
    onLoginSuccess({
      name: name.trim(),
      mobile: `+91 ${mobile.trim()}`,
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

        <div className="flex flex-col items-center text-center mt-4 mb-8">
          <SaiSevaLogo size="lg" />
          <h2 className="mt-5 font-display text-xl font-extrabold text-slate-900">
            Customer Login
          </h2>
          <p className="text-xs font-medium text-slate-500 mt-1">
            Enter your Name and Phone Number to continue
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-600 ml-1 block mb-1">
              Customer Name *
            </label>
            <div className="flex items-center gap-2.5 px-3.5 py-3.5 rounded-xl border border-slate-300 bg-white focus-within:border-green-600">
              <User className="w-4 h-4 text-slate-500 shrink-0" />
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full text-sm font-semibold text-slate-900 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600 ml-1 block mb-1">
              Phone Number *
            </label>
            <div className="flex items-center gap-2.5 px-3.5 py-3.5 rounded-xl border border-slate-300 bg-white focus-within:border-green-600">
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

          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-base shadow-sm cursor-pointer mt-2"
          >
            Login &amp; Continue
          </button>
        </form>

        <div className="mt-auto pt-6 text-center text-xs font-semibold text-slate-500">
          24×7 Helpline: {HELPLINE_NUMBER} • Emergency SOS: {SOS_NUMBER}
        </div>
      </div>
    </CustomerAuthShell>
  )
}

export function CustomerHomeScreen({
  state,
  onSelectCategoryAndBook,
  onOpenBedBooking,
  onSelectPopularAmbulance,
  onCallEmergency,
  onCallHelpline,
  onDetectGps,
  onUpdateLocations,
  onNavigate,
}) {
  const [olaMode, setOlaMode] = useState('CITY') // 'CITY' | 'OUTSTATION' | 'RENTALS'
  const [rideWhen, setRideWhen] = useState('Now')

  const categories = [
    { id: 'BLS', label: 'BLS', sub: 'Micro/Mini' },
    { id: 'ICU', label: 'ICU', sub: 'Force/Vent' },
    { id: 'Dead Body', label: 'Dead Body', sub: 'Swargarath' },
    { id: 'Outstation', label: 'Outstation', sub: 'Inter-City' },
    { id: 'Rental', label: 'Rental', sub: 'Hourly' },
  ]

  const olaRides =
    olaMode === 'OUTSTATION'
      ? (AMBULANCE_CATALOG.Outstation || []).map((v) => ({ ...v, cat: 'Outstation' }))
      : olaMode === 'RENTALS'
      ? (AMBULANCE_CATALOG.Rental || []).map((v) => ({ ...v, cat: 'Rental' }))
      : [
          ...AMBULANCE_CATALOG.BLS.slice(0, 2).map((v) => ({ ...v, cat: 'BLS' })),
          ...AMBULANCE_CATALOG.ICU.slice(0, 1).map((v) => ({ ...v, cat: 'ICU' })),
          ...AMBULANCE_CATALOG['Dead Body']
            .filter((v) => v.id === 'db_swargarath' || v.id === 'db_big_ambulance')
            .map((v) => ({ ...v, cat: 'Dead Body' })),
        ]

  return (
    <div className="space-y-3 w-full max-w-full min-w-0">
      {/* Dedicated Welcome Card with Customer Name right after Login */}
      <div className="w-full min-w-0 bg-white rounded-2xl px-4 py-3 border border-emerald-200 bg-gradient-to-r from-emerald-50/80 to-white shadow-2xs">
        <div className="text-[10px] sm:text-[11px] font-bold text-green-700 uppercase tracking-wider">
          Sai Seva Ambulance Service
        </div>
        <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 truncate">
          Welcome, {state.user.name}!
        </h2>
      </div>

      {/* Quick Emergency Hero */}
      <div className="relative w-full rounded-2xl bg-gradient-to-r from-[#D9F91B] via-[#BCE818] to-[#84CC16] p-3.5 sm:p-5 overflow-hidden shadow-sm border border-lime-400">
        <div className="relative z-10 max-w-[78%] sm:max-w-[70%] space-y-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950 text-lime-300 text-[10px] font-extrabold">
            <Siren className="w-3 h-3" /> 24×7 EMERGENCY
          </span>
          <h3 className="font-display text-base sm:text-xl font-extrabold text-slate-950 leading-tight">
            Sai Seva Ambulance Service
          </h3>
          <p className="text-[11px] font-semibold text-slate-800">
            Fast • Safe • Hospital &amp; Rehab Verified
          </p>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={onCallEmergency}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] sm:text-xs font-extrabold flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              SOS {SOS_NUMBER}
            </button>
            <button
              type="button"
              onClick={onCallHelpline}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-black text-white text-[11px] sm:text-xs font-extrabold flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5 text-lime-300" />
              Call {HELPLINE_NUMBER}
            </button>
          </div>
        </div>
        <div className="absolute right-0 bottom-0 pointer-events-none opacity-85 sm:opacity-100">
          <AmbulanceIllustration className="w-24 sm:w-40 h-16 sm:h-24" sirenOn />
        </div>
      </div>

      {/* Ola / Uber Style In-App FROM / TO / WHEN Booking Card (Zero External Redirects) */}
      <div className="w-full min-w-0 bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs space-y-2.5">
        {/* Ola Top Mode Tabs: CITY AMBULANCE | OUTSTATION | RENTALS */}
        <div className="grid grid-cols-3 gap-1 text-center pb-1">
          {[
            { id: 'CITY', label: 'CITY RIDE' },
            { id: 'OUTSTATION', label: 'OUTSTATION' },
            { id: 'RENTALS', label: 'RENTALS' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setOlaMode(m.id)}
              className={`py-2 px-1 rounded-full text-[11px] sm:text-xs font-extrabold tracking-wide transition cursor-pointer ${
                olaMode === m.id
                  ? 'bg-[#D9F91B] text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* FROM Field (In-App Autocomplete + GPS) */}
        <div className="flex items-center gap-2 bg-slate-100/90 rounded-xl px-3 py-2.5 border border-slate-200/80 focus-within:border-green-600 focus-within:bg-white min-w-0">
          <span className="text-[10px] font-extrabold text-slate-400 uppercase w-9 shrink-0">
            FROM
          </span>
          <div className="flex-1 min-w-0">
            <IndiaLocationInput
              value={state.pickupAddress}
              onChange={(val) => onUpdateLocations({ pickupAddress: val, locationLabel: val })}
              placeholder="Enter pickup area, city or pincode"
            />
          </div>
          <button
            type="button"
            onClick={onDetectGps}
            className="p-1.5 rounded-lg bg-white hover:bg-emerald-50 text-green-700 border border-slate-200 cursor-pointer shrink-0"
            title="Use Current GPS"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* TO Field (In-App Autocomplete + Swap) */}
        <div className="flex items-center gap-2 bg-slate-100/90 rounded-xl px-3 py-2.5 border border-slate-200/80 focus-within:border-green-600 focus-within:bg-white min-w-0">
          <span className="text-[10px] font-extrabold text-slate-400 uppercase w-9 shrink-0">
            TO
          </span>
          <div className="flex-1 min-w-0">
            <IndiaLocationInput
              value={state.dropAddress}
              onChange={(val) => onUpdateLocations({ dropAddress: val })}
              placeholder="Enter drop or hospital for estimate"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateLocations({
                pickupAddress: state.dropAddress,
                dropAddress: state.pickupAddress,
                locationLabel: state.dropAddress,
              })
            }
            className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 cursor-pointer shrink-0"
            title="Swap From and To"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* WHEN Field */}
        <div className="flex items-center gap-2 bg-slate-100/90 rounded-xl px-3 py-2 border border-slate-200/80 min-w-0">
          <span className="text-[10px] font-extrabold text-slate-400 uppercase w-9 shrink-0">
            WHEN
          </span>
          <select
            value={rideWhen}
            onChange={(e) => setRideWhen(e.target.value)}
            className="flex-1 bg-transparent text-xs sm:text-sm font-bold text-slate-900 outline-none cursor-pointer"
          >
            <option value="Now">Now (Immediate Dispatch)</option>
            <option value="30min">Schedule in 30 mins</option>
            <option value="Custom">Schedule for Later Today</option>
          </select>
        </div>

        {/* AVAILABLE RIDES List (Ola Style inside website) */}
        <div className="pt-1.5">
          <div className="flex items-center justify-between px-1 pb-1.5">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
              AVAILABLE RIDES ({olaRides.length})
            </span>
            <span className="text-[10px] font-bold text-green-700">
              {state.pickupAddress ? 'Tap to select & book' : 'Enter pickup'}
            </span>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
            {olaRides.map((veh) => (
              <button
                key={veh.id}
                type="button"
                onClick={() => onSelectPopularAmbulance(veh.cat, veh.id)}
                className="w-full px-3 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-emerald-50/50 transition cursor-pointer bg-white"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="flex flex-col items-center shrink-0 w-12">
                    <AmbulanceIllustration className="w-11 h-7" />
                    <span className="text-[10px] font-bold text-slate-500 mt-0.5">
                      {veh.etaMin} min
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {veh.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{veh.desc}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                    ₹{veh.price.toLocaleString('en-IN')}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active Tracking Shortcut */}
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

      {/* 5 Category Tiles: BLS | ICU | Dead Body | Outstation | Rental */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategoryAndBook(cat.id)}
            className="bg-white rounded-xl sm:rounded-2xl py-2.5 sm:py-3 px-0.5 sm:px-1 border border-slate-200 hover:border-green-500 hover:bg-emerald-50/30 transition flex flex-col items-center text-center gap-1 shadow-2xs cursor-pointer min-w-0"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 flex items-center justify-center">
              {cat.id === 'Rental' ? (
                <Clock className="w-4 h-4 text-green-700" />
              ) : (
                <HeartPulse className="w-4 h-4 text-green-700" />
              )}
            </div>
            <div className="text-[10px] sm:text-[11px] font-extrabold text-slate-900 leading-tight truncate w-full">
              {cat.label}
            </div>
            <div className="text-[8px] sm:text-[9px] font-medium text-slate-400 leading-none truncate w-full">
              {cat.sub}
            </div>
          </button>
        ))}
      </div>

      {/* Animated Bed Booking Button + Outstation/Rental Card */}
      <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2.5 sm:gap-3">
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
          onClick={() => onSelectCategoryAndBook('Rental')}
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

      {/* Popular Ambulances (MY Hospital & Devi Ahilya Airport removed) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-slate-900">
            Popular Ambulances
          </h3>
          <button
            type="button"
            onClick={() => onSelectCategoryAndBook('BLS')}
            className="text-xs font-bold text-green-700 hover:underline cursor-pointer"
          >
            View All →
          </button>
        </div>

        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2.5">
          {POPULAR_AMBULANCES.map((amb) => (
            <button
              key={amb.id}
              type="button"
              onClick={() => onSelectPopularAmbulance(amb.cat, amb.vehicleId)}
              className="bg-white rounded-2xl p-3.5 border border-slate-200 hover:border-green-500 text-left shadow-2xs transition cursor-pointer"
            >
              <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-[10px] font-bold text-green-700 mb-1.5">
                {amb.tag}
              </span>
              <div className="text-sm font-bold text-slate-900 truncate">{amb.name}</div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">{amb.subtitle}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Our Services Checklist */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2">
        <h3 className="font-display font-bold text-sm text-slate-900">Our Services</h3>
        <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-2 text-xs font-semibold text-slate-700">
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

export function BedBookingScreen({ onBack, onConfirmBed, showToast, dynamicHospitals }) {
  const [facilityKind, setFacilityKind] = useState(null) // null | 'hospital' | 'rehab'
  const [query, setQuery] = useState('')
  const [selectedPlace, setSelectedPlace] = useState(null)
  const [patientName, setPatientName] = useState('')
  const [disease, setDisease] = useState('')
  const [docMode, setDocMode] = useState('no_document') // 'no_document' | 'with_document'
  const [docFileName, setDocFileName] = useState('')
  const [paymentScheme, setPaymentScheme] = useState('Cash') // 'Cash' | 'Ayushman' | 'Insurance'
  const [pendingAction, setPendingAction] = useState(null) // 'reserve_only' | 'book_ambulance' | null

  const liveHospitals =
    Array.isArray(dynamicHospitals) && dynamicHospitals.length > 0
      ? [
          HOSPITALS_LIST[0],
          ...dynamicHospitals.filter(
            (h) => h.kind === 'Hospital' && h.approvalStatus === 'Approved' && h.isOnline !== false
          ),
        ]
      : HOSPITALS_LIST

  const liveRehabs =
    Array.isArray(dynamicHospitals) && dynamicHospitals.length > 0
      ? dynamicHospitals.filter(
          (h) =>
            h.kind === 'Rehab / Physiotherapy' &&
            h.approvalStatus === 'Approved' &&
            h.isOnline !== false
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
                <label className="mt-2 flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-dashed border-green-500 bg-emerald-50/60 text-xs font-semibold text-emerald-900 cursor-pointer">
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
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) setDocFileName(f.name)
                    }}
                  />
                </label>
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
                  setPendingAction(null)
                  onConfirmBed({
                    hospital: selectedPlace,
                    bedType: selectedPlace.kind === 'Rehab / Physiotherapy' ? 'Rehab Bed' : 'Hospital Bed',
                    patientName: patientName.trim(),
                    disease: disease.trim() || 'General Care',
                    docMode,
                    docFileName,
                    paymentScheme,
                    goToAmbulance: action === 'book_ambulance',
                  })
                  setSelectedPlace(null)
                  setPatientName('')
                  setDisease('')
                  setDocFileName('')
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
