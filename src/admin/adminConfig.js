import { AMBULANCE_CATALOG, HELPLINE_NUMBER, SOS_NUMBER } from '../customer/customerData'

function buildDefaultVehicleFares() {
  const rows = []
  Object.entries(AMBULANCE_CATALOG).forEach(([cat, items]) => {
    items.forEach((item) => {
      rows.push({
        id: item.id,
        category: cat,
        vehicleName: item.name,
        baseFare: Number(item.price || 1000),
        hourlyRate: Number(item.hourlyRate || 0),
        perKm: cat === 'ICU' ? 60 : cat === 'Outstation' ? 35 : 25,
        waitingPerMin: cat === 'ICU' ? 10 : 5,
        adminCommissionPct: 10,
        hospitalCommissionPct: 5,
        active: true,
      })
    })
  })
  return rows
}

function buildDefaultFleetVehicles() {
  const rows = []
  let n = 1
  Object.entries(AMBULANCE_CATALOG).forEach(([cat, items]) => {
    const fleetCat = cat === 'Rental' ? 'Rental' : cat === 'Outstation' ? 'Outstation' : 'Ambulance'
    items.forEach((item) => {
      rows.push({
        id: `FLT-${100 + n}`,
        vehicleNumber: `MP09 SS ${1000 + n}`,
        vehicleName: item.name,
        vehicleType: `${cat} • ${item.shortName}`,
        fleetCategory: fleetCat,
        ownerName: 'Sai Seva Fleet Partner',
        assignedDriver: n === 1 ? 'Rakesh Kumar' : 'Available / Unassigned',
        status: 'Active',
      })
      n += 1
    })
  })
  return rows
}

export const ADMIN_CONFIG_LOCAL_KEY = 'sai_seva_admin_panel_config_v2'

export const PERMISSION_KEYS = [
  { key: 'dashboard', label: 'View Dashboard & Analytics' },
  { key: 'drivers_approve', label: 'Approve / Disapprove Drivers & Docs' },
  { key: 'drivers_manage', label: 'Add / Edit / Duty Toggle Drivers' },
  { key: 'bookings_manage', label: 'Manage Trips, Assign & Bed Bookings' },
  { key: 'pricing_manage', label: 'Manage Vehicle Types, Zones & Set Price' },
  { key: 'users_manage', label: 'Manage Customers & Wallet Credit/Debit' },
  { key: 'finance_view', label: 'Withdrawals, Reports & Commission' },
  { key: 'settings_manage', label: 'System Settings, Master Data & Admins' },
]

export const DEFAULT_ADMIN_CONFIG = {
  systemSettings: {
    trip: {
      dispatchType: 'One By One',
      searchRadiusKm: 5,
      scheduleAfterMin: 30,
      minScheduleSearchMin: 30,
      maxRegularFindMin: 5,
      maxBiddingFindMin: 5,
      acceptRejectSec: 30,
      autoCancelMin: 10,
    },
    wallet: {
      minWithdrawAmount: 500,
      minDriverBalanceToAccept: 100,
      minCustomerOrderWallet: 0,
      minOwnerBalance: 500,
      enableUserWallet: true,
      enableDriverWallet: true,
    },
    app: {
      appName: 'Sai Seva Ambulance',
      navBarColor: '#0B4DD8',
      sideBarColor: '#2a3042',
      sideBarTextColor: '#a2a5af',
      currencySymbol: '₹',
      currencyCode: 'INR',
      helpline: HELPLINE_NUMBER,
      sosNumber: SOS_NUMBER,
      hospitalCommissionPct: 5,
      showOtpFeature: true,
      showBankInfo: true,
      enableRideLater: true,
      enableOutstation: true,
      enableBedBooking: true,
    },
    payment: {
      razorpayEnabled: true,
      razorpayKeyId: 'rzp_live_saiseva',
      upiId: 'saiseva@upi',
      cashEnabled: true,
      walletEnabled: true,
    },
    referral: {
      enabled: true,
      userBonus: 30,
      driverBonus: 50,
    },
    mapFirebase: {
      mapProvider: 'Sai Seva Interactive Map',
      defaultLocation: 'Indore, India',
      googleMapsApiKey: '',
      pushNotificationsEnabled: true,
    },
    mail: {
      supportEmail: 'support@saisevaambulance.in',
      smtpHost: 'smtp.saisevaambulance.in',
    },
  },
  privileges: [
    {
      id: 'ROLE-SUPER',
      name: 'Super Admin',
      description: 'Full control over all modules, approvals, pricing & settings',
      permissions: PERMISSION_KEYS.map((p) => p.key),
      active: true,
    },
    {
      id: 'ROLE-APPROVER',
      name: 'Driver Verification Officer',
      description: 'Can review KYC documents, approve or disapprove drivers',
      permissions: ['dashboard', 'drivers_approve', 'drivers_manage'],
      active: true,
    },
    {
      id: 'ROLE-DISPATCH',
      name: 'Dispatch & Fleet Manager',
      description: 'Manage live trips, assign ambulances, SOS & bed reservations',
      permissions: ['dashboard', 'bookings_manage', 'users_manage'],
      active: true,
    },
  ],
  subAdmins: [
    {
      id: 'ADM-01',
      name: 'Primary Admin',
      email: 'admin@saisevaambulance.in',
      mobile: HELPLINE_NUMBER,
      role: 'Super Admin',
      location: 'All India',
      status: 'Active',
    },
  ],
  masterData: {
    vehicleMakes: [
      { id: 'MK-1', name: 'Maruti Suzuki', status: 'Active' },
      { id: 'MK-2', name: 'Mahindra', status: 'Active' },
      { id: 'MK-3', name: 'Tata Motors', status: 'Active' },
      { id: 'MK-4', name: 'Force Motors', status: 'Active' },
      { id: 'MK-5', name: 'Toyota', status: 'Active' },
    ],
    vehicleModels: [
      { id: 'MD-1', make: 'Maruti Suzuki', name: 'Eeco BLS Ambulance', lightAccess: 'Emergency Siren & Light', allowedCategories: 'Local, Rental', status: 'Active' },
      { id: 'MD-2', make: 'Maruti Suzuki', name: 'Omni Micro Ambulance', lightAccess: 'Standard Beacon', allowedCategories: 'Local', status: 'Active' },
      { id: 'MD-3', make: 'Mahindra', name: 'Bolero Ambulance', lightAccess: 'Emergency Siren & Light', allowedCategories: 'Local, Outstation', status: 'Active' },
      { id: 'MD-4', make: 'Tata Motors', name: 'Winger ICU / BLS', lightAccess: 'Priority ICU Siren & Light', allowedCategories: 'Local, Outstation, ICU', status: 'Active' },
      { id: 'MD-5', make: 'Force Motors', name: 'Tempo Traveller ICU', lightAccess: 'Priority ICU Siren & Light', allowedCategories: 'Outstation, Rental, ICU', status: 'Active' },
      { id: 'MD-6', make: 'Force Motors', name: 'Swargarath Van', lightAccess: 'No Siren Light (Ceremonial)', allowedCategories: 'Special, Dead Body', status: 'Active' },
    ],
    countries: [
      { id: 'CT-1', name: 'India', code: 'IN', dialCode: '+91', currency: 'INR (₹)', status: 'Active' },
    ],
    driverDocs: [
      { id: 'DD-1', key: 'drivingLicence', name: 'Driving Licence', accountType: 'Driver', hasExpiry: true, hasIdNumber: true, status: 'Active' },
      { id: 'DD-2', key: 'rcBook', name: 'RC Book', accountType: 'Driver', hasExpiry: true, hasIdNumber: true, status: 'Active' },
      { id: 'DD-3', key: 'insurance', name: 'Vehicle Insurance', accountType: 'Driver', hasExpiry: true, hasIdNumber: true, status: 'Active' },
      { id: 'DD-4', key: 'profilePhoto', name: 'Profile Photo', accountType: 'Driver', hasExpiry: false, hasIdNumber: false, status: 'Active' },
      { id: 'DD-5', key: 'aadhaarKyc', name: 'Aadhaar / ID Proof', accountType: 'Driver', hasExpiry: false, hasIdNumber: true, status: 'Active' },
    ],
    ownerDocs: [
      { id: 'OD-1', name: 'Business / Ambulance Permit', hasExpiry: true, hasIdNumber: true, status: 'Active' },
      { id: 'OD-2', name: 'Owner PAN / Aadhaar', hasExpiry: false, hasIdNumber: true, status: 'Active' },
    ],
    fleetDocs: [
      { id: 'FD-1', name: 'Commercial Fitness Certificate', hasExpiry: true, hasIdNumber: true, status: 'Active' },
      { id: 'FD-2', name: 'Pollution Certificate (PUC)', hasExpiry: true, hasIdNumber: false, status: 'Active' },
    ],
    rentalPackages: [
      { id: 'RP-1', name: '2 Hours (20 km)', hours: 2, km: 20, price: 1000, extraKmRate: 25, extraHourRate: 400, status: 'Active' },
      { id: 'RP-2', name: '4 Hours (40 km)', hours: 4, km: 40, price: 1800, extraKmRate: 25, extraHourRate: 400, status: 'Active' },
      { id: 'RP-3', name: '8 Hours (80 km)', hours: 8, km: 80, price: 3200, extraKmRate: 25, extraHourRate: 350, status: 'Active' },
      { id: 'RP-4', name: '12 Hours (120 km)', hours: 12, km: 120, price: 4500, extraKmRate: 25, extraHourRate: 350, status: 'Active' },
      { id: 'RP-5', name: '24 Hours (Full Day)', hours: 24, km: 200, price: 7500, extraKmRate: 22, extraHourRate: 300, status: 'Active' },
    ],
    banners: [
      { id: 'BN-1', title: '24x7 Emergency Ambulance Dispatch', subtitle: 'BLS, ICU Ventilator & Dead Body Van across India', placement: 'Customer Home', status: 'Active' },
      { id: 'BN-2', title: 'Hospital & Rehab Bed Reservation', subtitle: 'Instant ICU, General & Physiotherapy beds', placement: 'Customer Home', status: 'Active' },
    ],
  },
  serviceLocations: [
    { id: 'LOC-1', name: 'Indore, Madhya Pradesh', pincode: '452001', radiusKm: 35, lat: 22.7196, lng: 75.8577, timezone: 'Asia/Kolkata', status: 'Active' },
    { id: 'LOC-2', name: 'Bhopal, Madhya Pradesh', pincode: '462001', radiusKm: 40, lat: 23.2599, lng: 77.4126, timezone: 'Asia/Kolkata', status: 'Active' },
    { id: 'LOC-3', name: 'Ujjain, Madhya Pradesh', pincode: '456001', radiusKm: 30, lat: 23.1765, lng: 75.7885, timezone: 'Asia/Kolkata', status: 'Active' },
    { id: 'LOC-4', name: 'India (All Regions)', pincode: '110001', radiusKm: 150, lat: 28.6139, lng: 77.209, timezone: 'Asia/Kolkata', status: 'Active' },
  ],
  geofencingZones: [
    { id: 'ZN-1', name: 'Indore Metro & Hospital Ring', location: 'Indore, Madhya Pradesh', pincode: '452001', keywords: 'indore, vijay nagar, rajwada, palasia, civil hospital, bombay hospital, chl, 452, 452001', radiusKm: 35, unit: 'Km', status: 'Active' },
    { id: 'ZN-2', name: 'Bhopal AIIMS & City Zone', location: 'Bhopal, Madhya Pradesh', pincode: '462001', keywords: 'bhopal, aiims, habibganj, mp nagar, 462, 462001', radiusKm: 40, unit: 'Km', status: 'Active' },
    { id: 'ZN-3', name: 'Ujjain City & Highway Zone', location: 'Ujjain, Madhya Pradesh', pincode: '456001', keywords: 'ujjain, dewas, mahakal, 456, 456001', radiusKm: 30, unit: 'Km', status: 'Active' },
  ],
  strictAreaOrderFilter: false,
  addonAndSpecialPricing: {
    oxygenPrice: 250,
    shiftingBoyPrice: 300,
    fridgeBoxPrice: 500,
    acPrice: 200,
    deadBodySupportPrice: 600,
    rentalBaseFare: 1000,
    rentalHourlyRate: 500,
    outstationBaseFare: 2400,
    outstationPerKm: 35,
  },
  vehicleFares: buildDefaultVehicleFares(),
  vehicleNumberPricing: [
    {
      id: 'VNP-1',
      vehicleNumber: '035r51',
      category: 'BLS',
      vehicleName: 'Eeco BLS Ambulance',
      baseFare: 1200,
      baseDistanceKm: 5,
      perKm: 35,
      commissionPct: 10,
      fixedCommission: 0,
      status: 'Active',
    },
  ],
  vehicleTypes: [
    { id: 'VT-1', name: 'Micro Ambulance', iconType: 'Ambulance', capacity: '1 Patient + 1 Attendant', price: 250, commissionPct: 10, pricingMode: 'both', status: 'Active' },
    { id: 'VT-2', name: 'Mini / BLS Ambulance', iconType: 'Ambulance', capacity: '1 Patient + 2 Attendants', price: 1200, commissionPct: 10, pricingMode: 'both', status: 'Active' },
    { id: 'VT-3', name: 'Big Ambulance (Traveller)', iconType: 'Traveller', capacity: '1 Patient + 4 Attendants', price: 2000, commissionPct: 12, pricingMode: 'both', status: 'Active' },
    { id: 'VT-4', name: 'ICU Ventilator Ambulance', iconType: 'ICU', capacity: 'Ventilator + Paramedic', price: 3500, commissionPct: 12, pricingMode: 'both', status: 'Active' },
    { id: 'VT-5', name: 'Dead Body Van / Freezer', iconType: 'Special', capacity: 'Freezer Box + 2 Attendants', price: 1200, commissionPct: 10, pricingMode: 'both', status: 'Active' },
    { id: 'VT-6', name: 'Swargarath (Antim Yatra)', iconType: 'Swargarath', capacity: 'Ceremonial Support', price: 1800, commissionPct: 10, pricingMode: 'both', status: 'Active' },
  ],
  pricingRules: [
    { id: 'PR-1', location: 'India (All Regions)', vehicleType: 'Micro Ambulance', priceType: 'Ride Now', baseFare: 250, baseDistanceKm: 2, perKm: 25, waitingPerMin: 3, adminCommissionPct: 10, status: 'Active' },
    { id: 'PR-2', location: 'India (All Regions)', vehicleType: 'Mini / BLS Ambulance', priceType: 'Ride Now', baseFare: 1200, baseDistanceKm: 5, perKm: 35, waitingPerMin: 5, adminCommissionPct: 10, status: 'Active' },
    { id: 'PR-3', location: 'India (All Regions)', vehicleType: 'Big Ambulance (Traveller)', priceType: 'Ride Later', baseFare: 2000, baseDistanceKm: 5, perKm: 45, waitingPerMin: 8, adminCommissionPct: 12, status: 'Active' },
    { id: 'PR-4', location: 'India (All Regions)', vehicleType: 'ICU Ventilator Ambulance', priceType: 'Ride Now', baseFare: 3500, baseDistanceKm: 5, perKm: 65, waitingPerMin: 10, adminCommissionPct: 12, status: 'Active' },
    { id: 'PR-5', location: 'India (All Regions)', vehicleType: 'Dead Body Van / Freezer', priceType: 'Ride Now', baseFare: 1200, baseDistanceKm: 5, perKm: 35, waitingPerMin: 5, adminCommissionPct: 10, status: 'Active' },
    { id: 'PR-6', location: 'India (All Regions)', vehicleType: 'Swargarath (Antim Yatra)', priceType: 'Ride Later', baseFare: 1800, baseDistanceKm: 5, perKm: 40, waitingPerMin: 6, adminCommissionPct: 10, status: 'Active' },
  ],
  owners: [
    { id: 'OWN-101', name: 'Sai Seva Fleet Partner', company: 'Sai Seva Medical Transport', mobile: '+91 98260 11223', email: 'fleet@saiseva.in', location: 'Indore, Madhya Pradesh', totalVehicles: 4, approvalStatus: 'Approved', declinedReason: '' },
    { id: 'OWN-102', name: 'Malwa Ambulance Care', company: 'Malwa Care Travels', mobile: '+91 97550 33445', email: 'malwa@care.in', location: 'Ujjain, Madhya Pradesh', totalVehicles: 2, approvalStatus: 'Pending', declinedReason: '' },
  ],
  fleetVehicles: buildDefaultFleetVehicles(),
  sosNumbers: [
    { id: 'SOS-1', name: 'Sai Seva 24x7 Helpline', number: HELPLINE_NUMBER, status: 'Active' },
    { id: 'SOS-2', name: 'National Emergency SOS', number: SOS_NUMBER, status: 'Active' },
    { id: 'SOS-3', name: 'Govt Ambulance Toll-Free', number: '108', status: 'Active' },
  ],
  sosAlerts: [],
  withdrawalRequests: [
    { id: 'WDR-101', driverId: 'DRV2026', driverName: 'Rakesh Kumar', amount: 1500, bankOrUpi: 'rakesh.drv@upi', requestedAt: 'Today, 11:20 AM', status: 'Pending', reason: '' },
  ],
  promoCodes: [
    { id: 'PRM-1', code: 'SAISEVA10', discountType: 'Percent', value: 10, maxDiscount: 300, validTill: '31 Dec 2026', status: 'Active' },
    { id: 'PRM-2', code: 'CARE100', discountType: 'Flat', value: 100, maxDiscount: 100, validTill: '31 Dec 2026', status: 'Active' },
  ],
  cancellationRules: {
    userCancelFee: 50,
    driverCancelPenalty: 100,
    freeCancelWindowMin: 3,
    reasons: [
      { id: 'CR-1', role: 'User', reason: 'Ambulance delayed beyond ETA', chargeApplicable: false, status: 'Active' },
      { id: 'CR-2', role: 'User', reason: 'Changed hospital / plan', chargeApplicable: true, status: 'Active' },
      { id: 'CR-3', role: 'Driver', reason: 'Vehicle mechanical issue', chargeApplicable: false, status: 'Active' },
    ],
  },
  complaints: [
    { id: 'CMP-101', fromType: 'User', fromName: 'Patient Family', subject: 'Delay in highway toll clearance', details: 'Took extra 10 mins at toll plaza.', date: '16 Dec 2026', status: 'Resolved', adminNote: 'FASTag verified' },
  ],
  customNotifications: [
    { id: 'NTF-ADM-1', target: 'All Drivers', title: 'Keep GPS & Duty ON for Priority ICU Calls', message: 'High demand near Indore & Bhopal hospitals.', sentAt: 'Today, 09:00 AM' },
  ],
  chats: [
    {
      id: 'CHT-1',
      participantType: 'Driver',
      participantName: 'Rakesh Kumar (DRV2026)',
      mobile: '+91 98765 43210',
      unread: 0,
      messages: [
        { id: 'M-1', sender: 'driver', text: 'Sir, my RC Book and Insurance are uploaded for verification.', time: '10:15 AM' },
        { id: 'M-2', sender: 'admin', text: 'Received! Verified and approved.', time: '10:18 AM' },
      ],
    },
  ],
  translations: [
    { id: 'TR-1', key: 'book_ambulance', en: 'Book Ambulance', hi: 'एम्बुलेंस बुक करें' },
    { id: 'TR-2', key: 'reserve_bed', en: 'Reserve Hospital Bed', hi: 'हॉस्पिटल बेड बुक करें' },
    { id: 'TR-3', key: 'driver_approved', en: 'Driver Approved', hi: 'ड्राइवर स्वीकृत' },
  ],
}

export function mergeAdminConfig(raw) {
  if (!raw || typeof raw !== 'object') return DEFAULT_ADMIN_CONFIG
  return {
    ...DEFAULT_ADMIN_CONFIG,
    ...raw,
    systemSettings: {
      ...DEFAULT_ADMIN_CONFIG.systemSettings,
      ...(raw.systemSettings || {}),
      trip: { ...DEFAULT_ADMIN_CONFIG.systemSettings.trip, ...(raw.systemSettings?.trip || {}) },
      wallet: { ...DEFAULT_ADMIN_CONFIG.systemSettings.wallet, ...(raw.systemSettings?.wallet || {}) },
      app: { ...DEFAULT_ADMIN_CONFIG.systemSettings.app, ...(raw.systemSettings?.app || {}) },
      payment: { ...DEFAULT_ADMIN_CONFIG.systemSettings.payment, ...(raw.systemSettings?.payment || {}) },
      referral: { ...DEFAULT_ADMIN_CONFIG.systemSettings.referral, ...(raw.systemSettings?.referral || {}) },
      mapFirebase: { ...DEFAULT_ADMIN_CONFIG.systemSettings.mapFirebase, ...(raw.systemSettings?.mapFirebase || {}) },
      mail: { ...DEFAULT_ADMIN_CONFIG.systemSettings.mail, ...(raw.systemSettings?.mail || {}) },
    },
    masterData: {
      ...DEFAULT_ADMIN_CONFIG.masterData,
      ...(raw.masterData || {}),
    },
    cancellationRules: {
      ...DEFAULT_ADMIN_CONFIG.cancellationRules,
      ...(raw.cancellationRules || {}),
    },
    vehicleFares:
      Array.isArray(raw.vehicleFares) && raw.vehicleFares.length > 0
        ? raw.vehicleFares
        : DEFAULT_ADMIN_CONFIG.vehicleFares,
    vehicleNumberPricing:
      Array.isArray(raw.vehicleNumberPricing)
        ? raw.vehicleNumberPricing
        : DEFAULT_ADMIN_CONFIG.vehicleNumberPricing,
    addonAndSpecialPricing: {
      ...DEFAULT_ADMIN_CONFIG.addonAndSpecialPricing,
      ...(raw.addonAndSpecialPricing || {}),
    },
    strictAreaOrderFilter: Boolean(raw.strictAreaOrderFilter),
  }
}

export function isDriverBlocked(driver) {
  const s = String(driver?.status || '').toLowerCase()
  const meta = driver?.documents?._adminMeta || {}
  return s === 'blocked' || meta.blocked === true
}

export function checkAreaAllowed(pickup, drop, config) {
  if (!config?.strictAreaOrderFilter) return { allowed: true, matchedZone: null }
  const activeZones = (config.geofencingZones || []).filter((z) => z.status === 'Active')
  const activeLocs = (config.serviceLocations || []).filter((l) => l.status === 'Active')
  if (activeZones.length === 0 && activeLocs.length === 0) {
    return { allowed: true, matchedZone: null }
  }

  const text = `${pickup || ''} ${drop || ''}`.toLowerCase()

  // Match against Geofencing Zones (keywords, location, name, pincode)
  for (const zone of activeZones) {
    const rawTokens = [zone.keywords, zone.location, zone.name, zone.pincode]
      .filter(Boolean)
      .join(',')
    const tokens = rawTokens
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 2 && t !== 'india' && t !== 'india (all regions)')
    if (tokens.some((tok) => text.includes(tok))) {
      return { allowed: true, matchedZone: zone }
    }
  }

  // Also match against Admin Service Locations (city/area name & pincode)
  for (const loc of activeLocs) {
    const rawTokens = [loc.name, loc.pincode].filter(Boolean).join(',')
    const tokens = rawTokens
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 2 && t !== 'india' && t !== 'india (all regions)')
    if (tokens.some((tok) => text.includes(tok))) {
      return { allowed: true, matchedZone: loc }
    }
  }

  return { allowed: false, matchedZone: null }
}

export function getDriverApprovalStatus(driver) {
  const s = String(driver?.status || '').toLowerCase()
  if (s === 'blocked' || driver?.documents?._adminMeta?.blocked) return 'Blocked'
  if (s === 'verified' || s === 'approved') return 'Approved'
  if (s === 'disapproved' || s === 'declined' || s === 'rejected') return 'Disapproved'
  return 'Pending'
}

export function getDriverMeta(driver) {
  const docs = driver?.documents || {}
  return docs._adminMeta || {}
}

export function getDriverDocEntries(driver) {
  const docs = driver?.documents || {}
  return Object.entries(docs).filter(([k, v]) => k !== '_adminMeta' && v && typeof v === 'object')
}

export function formatINR(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`
}
