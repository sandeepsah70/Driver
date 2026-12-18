import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://bqnuiqqyprvrrwedrnts.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_4H-2ySk0Xlv7Oqq3eXWf-g_VhsPqNIV'

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)

export async function syncDriverState(state) {
  try {
    const id = state.driver?.driverId || 'DRV2026'
    await supabase.from('drivers').upsert({
      id,
      name: state.driver?.name || 'Rakesh Kumar',
      mobile: state.driver?.mobile || '+91 98765 43210',
      email: state.driver?.email || '',
      dob: state.driver?.dob || '',
      gender: state.driver?.gender || '',
      rating: state.driver?.rating ?? 4.8,
      status: state.driver?.status || 'Verified',
      is_online: !!state.isOnline,
      duty_mode: state.dutyMode || 'ON DUTY',
      go_to_address: state.goToAddress || '',
      vehicle_name: state.vehicle?.name || state.vehicle?.type || '',
      vehicle_number: state.vehicle?.number || '',
      vehicle_brand: state.vehicle?.brand || '',
      vehicle_model: state.vehicle?.model || '',
      odometer_km: Number(state.vehicle?.odometerKm || 42142),
      today_earnings: Number(state.todayEarnings || 0),
      wallet_balance: Number(state.walletBalance || 0),
      total_incentives: Number(state.totalIncentives || 0),
      weekly_trips_count: Number(state.weeklyTripsCount || 0),
      subscription_plan: state.subscription?.planName || 'Monthly Package',
      subscription_price: Number(state.subscription?.price || 5000),
      subscription_active: !!state.subscription?.active,
      subscription_valid_till: state.subscription?.validTill || '',
      outstation_automator: !!state.outstationAutomator,
      enabled_services: state.enabledServices || {},
      documents: state.documents || {},
      bank_details: state.bankDetails || {},
      updated_at: new Date().toISOString(),
    })
  } catch {
    // keep UI non-blocking if offline
  }
}

export async function syncDriverTrip(driverId, trip) {
  try {
    await supabase.from('driver_trips').upsert({
      id: trip.id,
      driver_id: driverId || 'DRV2026',
      booking_type: trip.bookingType || 'Local',
      route_short: trip.routeShort || '',
      pickup: trip.pickup || '',
      drop_location: trip.drop || '',
      service_type: trip.serviceType || '',
      patient_name: trip.patientName || '',
      distance_km: Number(trip.distanceKm || 0),
      start_odometer: trip.startOdometer ?? null,
      end_odometer: trip.endOdometer ?? null,
      otp: trip.otp || null,
      customer_rating_given: trip.customerRatingGiven ?? null,
      duration_min: Number(trip.durationMin || 0),
      fare: Number(trip.fare || 0),
      status: trip.status || 'Completed',
      date_label: trip.dateLabel || '',
    })
  } catch {
    // ignore network errors
  }
}

export function getCustomerId(user) {
  const digits = (user?.mobile || '9876543210').replace(/\D/g, '')
  return `CUST-${digits.slice(-10) || '9876543210'}`
}

export async function syncCustomerProfile(state) {
  try {
    const id = getCustomerId(state.user)
    await supabase.from('customers').upsert({
      id,
      name: state.user?.name || 'Customer',
      mobile: state.user?.mobile || '+91 98765 43210',
      email: state.user?.email || '',
      emergency_contact: state.user?.emergencyContact || '',
      location_label: state.locationLabel || '',
      pickup_address: state.pickupAddress || '',
      drop_address: state.dropAddress || '',
      wallet_balance: Number(state.walletBalance || 0),
      updated_at: new Date().toISOString(),
    })
  } catch {
    // ignore network errors
  }
}

export async function syncCustomerBooking(customerUser, booking) {
  try {
    const customerId = getCustomerId(customerUser)
    await supabase.from('customer_bookings').upsert({
      id: booking.id,
      customer_id: customerId,
      customer_name: booking.customerName || customerUser?.name || 'Customer',
      customer_phone: booking.customerPhone || customerUser?.mobile || '',
      kind: booking.kind || 'Ambulance',
      category: booking.category || '',
      vehicle_name: booking.vehicleName || '',
      pickup: booking.pickup || '',
      drop_location: booking.drop || booking.drop_location || '',
      distance_km: Number(booking.distanceKm || 0),
      eta_min: Number(booking.etaMin || 0),
      duration_min: Number(booking.durationMin || 0),
      rental_hours: booking.rentalHours ?? null,
      rental_start_time: booking.rentalStartTime ?? null,
      shifting_boys: Number(booking.shiftingBoys || 0),
      patient_name: booking.patientName ?? null,
      patient_age: booking.patientAge ? String(booking.patientAge) : null,
      disease: booking.disease ?? null,
      doc_mode: booking.docMode ?? null,
      doc_file_name: booking.docFileName ?? null,
      payment_scheme: booking.paymentScheme ?? null,
      freezer_box: !!booking.freezerBox,
      dead_body_support: !!booking.deadBodySupport,
      fare: Number(booking.fare || 0),
      payment_mode: booking.paymentMode || booking.paymentScheme || 'Cash',
      otp: booking.otp ?? null,
      status: booking.status || (booking.stage === 'searching' ? 'Booked' : booking.stage || 'Booked'),
      stage: booking.stage || 'completed',
      driver_id: booking.driverId || 'DRV2026',
      driver_name: booking.driverName || 'Rohit Kumar',
      driver_phone: booking.driverPhone || '',
      vehicle_number: booking.vehicleNumber || '',
      rating_given: booking.ratingGiven ?? null,
      date_label: booking.dateLabel || 'Today',
      updated_at: new Date().toISOString(),
    })
  } catch {
    // ignore network errors
  }
}

export async function syncWalletTransaction(ownerType, ownerId, txn) {
  try {
    await supabase.from('wallet_transactions').upsert({
      id: txn.id,
      owner_type: ownerType,
      owner_id: ownerId,
      title: txn.title,
      txn_type: txn.type,
      amount: Number(txn.amount || 0),
      txn_date: txn.date || 'Today',
    })
  } catch {
    // ignore network errors
  }
}
