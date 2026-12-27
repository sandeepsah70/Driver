// Demo Driver & Vehicle Options strictly filtered by Category, Vehicle Name, and AC / Non-AC.
// Later this can be replaced with live online drivers from Supabase without changing the UI flow.

const DEMO_DRIVER_POOL = [
  { id: 'DEMO-DRV-1', name: 'Rahul Kumar', reg: 'HR 26 AB 1234', rating: 4.9, trips: 342, fareOffset: 0 },
  { id: 'DEMO-DRV-2', name: 'Amit Kumar', reg: 'HR 26 CD 5678', rating: 4.8, trips: 218, fareOffset: -100 },
  { id: 'DEMO-DRV-3', name: 'Rakesh Singh', reg: 'HR 26 EF 9012', rating: 4.7, trips: 185, fareOffset: -50 },
  { id: 'DEMO-DRV-4', name: 'Vijay Kumar', reg: 'HR 26 GH 3456', rating: 4.9, trips: 410, fareOffset: 50 },
  { id: 'DEMO-DRV-5', name: 'Suresh Patel', reg: 'OD 02 JK 7812', rating: 4.8, trips: 276, fareOffset: 100 },
]

/**
 * Generates 4–5 selectable Driver + Vehicle + Fare demo options strictly matching:
 * - selected vehicle name (e.g. "Omni Non-AC", "Bolero", "Tavera", "Innova")
 * - selected category / subCategory (e.g. "Micro", "Mini", "Big", "Swargath Special Van", "ICU", "Rental", "Outstation")
 * - AC / Non-AC preference (AC-only shows AC, Non-AC-only shows Non-AC)
 */
export function buildFilteredDemoDrivers({ vehicle, category, acAddonEnabled = false, baseTotalFare = 500 }) {
  const vehName = String(vehicle?.name || 'Ambulance').trim()
  const rawAc = String(vehicle?.acType || '').toLowerCase()
  const nameLower = vehName.toLowerCase()

  // Strict AC / Non-AC resolution (check dual AC / Non-AC FIRST before single Non-AC!)
  let acMode = 'AC'
  if (rawAc.includes('ac / non-ac') || rawAc.includes('ac/non-ac') || nameLower.includes('ac / non-ac') || nameLower.includes('ac/non-ac')) {
    acMode = acAddonEnabled ? 'AC' : 'Non-AC'
  } else if (nameLower.includes('non-ac') || nameLower.includes('non ac') || rawAc === 'non-ac') {
    acMode = 'Non-AC'
  } else if (rawAc.includes('ac') || rawAc.includes('climate')) {
    acMode = 'AC'
  } else {
    acMode = acAddonEnabled ? 'AC' : 'Non-AC'
  }

  const baseFare = Math.max(200, Math.round(Number(baseTotalFare || vehicle?.price || 500)))
  const cleanCatLabel = vehicle?.subCategory || category || 'BLS'

  return DEMO_DRIVER_POOL.map((d) => {
    const fare = Math.max(200, Math.round((baseFare + d.fareOffset) / 10) * 10)
    return {
      driverId: d.id,
      driverName: d.name,
      vehicleNumber: d.reg,
      vehicleName: vehName,
      categoryLabel: cleanCatLabel,
      acMode,
      rating: d.rating,
      trips: d.trips,
      fare,
      etaMin: Math.max(2, Number(vehicle?.etaMin || 5) + (d.fareOffset < 0 ? 1 : 0)),
      isDemo: true,
    }
  }).sort((a, b) => a.fare - b.fare)
}
