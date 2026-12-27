export const DEFAULT_INCENTIVE_CAMPAIGNS = [
  {
    id: 'CMP-5-500',
    title: '5 Completed Bookings Bonus',
    targetBookings: 5,
    bonusAmount: 500,
    startDate: '2026-12-01',
    endDate: '2027-01-31',
    status: 'Active',
  },
  {
    id: 'CMP-10-1000',
    title: '10 Completed Bookings Super Bonus',
    targetBookings: 10,
    bonusAmount: 1000,
    startDate: '2026-12-01',
    endDate: '2027-01-31',
    status: 'Active',
  },
]

/**
 * Generates a 4-digit Drop OTP guaranteed to be different from Pickup OTP.
 */
export function generateSeparateDropOtp(pickupOtp) {
  const cleanPickup = String(pickupOtp || '').replace(/\D/g, '').trim()
  let candidate = ''
  for (let i = 0; i < 20; i += 1) {
    candidate = String(Math.floor(1000 + Math.random() * 9000))
    if (candidate !== cleanPickup) return candidate
  }
  const num = Number(cleanPickup || 1234)
  return String(((num + 1357) % 9000) + 1000)
}

function parseTripDateMs(trip) {
  if (!trip) return 0
  if (typeof trip.timestamp === 'number' && trip.timestamp > 0) return trip.timestamp
  if (trip.created_at) {
    const t = new Date(trip.created_at).getTime()
    if (Number.isFinite(t) && t > 0) return t
  }
  if (trip.updated_at) {
    const t = new Date(trip.updated_at).getTime()
    if (Number.isFinite(t) && t > 0) return t
  }
  return Date.now()
}

export function isTripEligibleForCampaign(trip, campaign) {
  if (!trip || !campaign) return false
  // STRICT: Only successfully Completed bookings count (NEVER Cancelled / Rejected / Pending)
  const st = String(trip.status || '').trim().toLowerCase()
  if (st !== 'completed') return false

  const tripMs = parseTripDateMs(trip)
  if (campaign.startDate) {
    const startMs = new Date(`${campaign.startDate}T00:00:00`).getTime()
    if (Number.isFinite(startMs) && tripMs < startMs) return false
  }
  if (campaign.endDate) {
    const endMs = new Date(`${campaign.endDate}T23:59:59.999`).getTime()
    if (Number.isFinite(endMs) && tripMs > endMs) return false
  }
  return true
}

/**
 * Computes deduplicated completed bookings progress & incentive totals for a driver.
 * Never double-counts a booking ID and never counts Cancelled/Pending trips.
 */
export function computeDriverIncentiveProgress({
  driverId = '',
  trips = [],
  campaigns = [],
  claims = [],
}) {
  const safeCampaigns = Array.isArray(campaigns) && campaigns.length > 0
    ? campaigns
    : DEFAULT_INCENTIVE_CAMPAIGNS
  const safeClaims = Array.isArray(claims) ? claims : []

  // Deduplicate strictly by trip id
  const uniqueCompletedMap = new Map()
  for (const t of Array.isArray(trips) ? trips : []) {
    if (!t?.id) continue
    if (driverId && t.driver_id && String(t.driver_id) !== String(driverId)) continue
    if (String(t.status || '').trim().toLowerCase() !== 'completed') continue
    const key = String(t.id)
    if (!uniqueCompletedMap.has(key)) {
      uniqueCompletedMap.set(key, t)
    }
  }
  const uniqueCompletedTrips = Array.from(uniqueCompletedMap.values())

  let totalBonusEarned = 0
  let pendingIncentive = 0
  let receivedIncentive = 0

  const campaignResults = safeCampaigns.map((camp) => {
    const target = Math.max(1, Number(camp.targetBookings || 1))
    const bonus = Math.max(0, Number(camp.bonusAmount || 0))
    const eligibleTrips = uniqueCompletedTrips.filter((t) => isTripEligibleForCampaign(t, camp))
    const completedCount = eligibleTrips.length
    const remaining = Math.max(0, target - completedCount)
    const pct = Math.min(100, Math.round((completedCount / target) * 100))
    const reached = completedCount >= target

    const claim = safeClaims.find(
      (c) => String(c.campaignId) === String(camp.id) && String(c.driverId) === String(driverId)
    )
    const claimStatus = claim?.status
      ? String(claim.status)
      : reached
      ? 'Pending'
      : 'In Progress'

    if (claimStatus === 'Approved' || claimStatus === 'Paid') {
      receivedIncentive += bonus
      totalBonusEarned += bonus
    } else if (claimStatus === 'Pending' && reached) {
      pendingIncentive += bonus
      totalBonusEarned += bonus
    }

    return {
      ...camp,
      targetBookings: target,
      bonusAmount: bonus,
      completedCount,
      remaining,
      pct,
      reached,
      claimId: claim?.id || `INC-${camp.id}-${driverId}`,
      claimStatus,
      claim,
    }
  })

  // Also include any historical claims for deleted/archived campaigns
  const knownClaimIds = new Set(campaignResults.map((c) => c.claimId))
  const extraClaims = safeClaims.filter(
    (c) => String(c.driverId) === String(driverId) && !knownClaimIds.has(String(c.id))
  )
  for (const ec of extraClaims) {
    const amt = Math.max(0, Number(ec.bonusAmount || 0))
    if (ec.status === 'Approved' || ec.status === 'Paid') {
      receivedIncentive += amt
      totalBonusEarned += amt
    } else if (ec.status === 'Pending') {
      pendingIncentive += amt
      totalBonusEarned += amt
    }
  }

  return {
    totalCompletedUnique: uniqueCompletedTrips.length,
    totalBonusEarned,
    pendingIncentive,
    receivedIncentive,
    campaignResults,
    driverClaims: safeClaims.filter((c) => String(c.driverId) === String(driverId)),
  }
}
