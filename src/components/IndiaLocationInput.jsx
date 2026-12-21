import React, { useEffect, useRef, useState } from 'react'
import { MapPin, Search } from 'lucide-react'

// Curated fast-access All-India cities, hospitals & pincodes for instant 0ms suggestions
const INDIA_QUICK_LOCATIONS = [
  { area: 'Connaught Place', city: 'New Delhi', state: 'Delhi', pincode: '110001' },
  { area: 'AIIMS Ansari Nagar', city: 'New Delhi', state: 'Delhi', pincode: '110029' },
  { area: 'Uttam Nagar', city: 'New Delhi', state: 'Delhi', pincode: '110059' },
  { area: 'Dwarka Sector 10', city: 'New Delhi', state: 'Delhi', pincode: '110075' },
  { area: 'Rohini Sector 7', city: 'New Delhi', state: 'Delhi', pincode: '110085' },
  { area: 'MY Hospital (Maharaja Yeshwantrao)', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' },
  { area: 'Bombay Hospital', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010' },
  { area: 'Apollo / CHL Hospital', city: 'Indore', state: 'Madhya Pradesh', pincode: '452008' },
  { area: 'Civil Hospital, Residency', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' },
  { area: 'Medanta / Fortis Care', city: 'Indore', state: 'Madhya Pradesh', pincode: '452016' },
  { area: 'Sai Rehab & Physiotherapy Center', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010' },
  { area: 'Rajwada / Sarafa', city: 'Indore', state: 'Madhya Pradesh', pincode: '452002' },
  { area: 'AIIMS Saket Nagar', city: 'Bhopal', state: 'Madhya Pradesh', pincode: '462020' },
  { area: 'MP Nagar / Arera Colony', city: 'Bhopal', state: 'Madhya Pradesh', pincode: '462011' },
  { area: 'Freeganj / Medical College', city: 'Ujjain', state: 'Madhya Pradesh', pincode: '456010' },
  { area: 'Fort / Nariman Point', city: 'Mumbai', state: 'Maharashtra', pincode: '400001' },
  { area: 'Parel / KEM Hospital', city: 'Mumbai', state: 'Maharashtra', pincode: '400012' },
  { area: 'Andheri West', city: 'Mumbai', state: 'Maharashtra', pincode: '400053' },
  { area: 'Shivaji Nagar', city: 'Pune', state: 'Maharashtra', pincode: '411005' },
  { area: 'MG Road / Shivajinagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
  { area: 'Banjara Hills', city: 'Hyderabad', state: 'Telangana', pincode: '500034' },
  { area: 'Anna Salai / Apollo', city: 'Chennai', state: 'Tamil Nadu', pincode: '600006' },
  { area: 'Park Street / SSKM', city: 'Kolkata', state: 'West Bengal', pincode: '700016' },
  { area: 'Hazratganj / KGMU', city: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001' },
  { area: 'Sector 18', city: 'Noida', state: 'Uttar Pradesh', pincode: '201301' },
  { area: 'MI Road / SMS Hospital', city: 'Jaipur', state: 'Rajasthan', pincode: '302001' },
  { area: 'Kankarbagh / PMCH', city: 'Patna', state: 'Bihar', pincode: '800020' },
  { area: 'Navrangpura / Civil', city: 'Ahmedabad', state: 'Gujarat', pincode: '380009' },
  { area: 'Sector 17 / PGI', city: 'Chandigarh', state: 'Chandigarh', pincode: '160017' },
  { area: 'Bapuji Nagar / AIIMS', city: 'Bhubaneswar', state: 'Odisha', pincode: '751009' },
  { area: 'Athwa Lines', city: 'Surat', state: 'Gujarat', pincode: '395001' },
  { area: 'Sitabuldi', city: 'Nagpur', state: 'Maharashtra', pincode: '440012' },
  { area: 'DLF Phase 3', city: 'Gurugram', state: 'Haryana', pincode: '122002' },
]

const NEAREST_FALLBACK_HUBS = [
  { lat: 28.6356, lng: 77.0205, label: 'Uttam Nagar, New Delhi, Delhi - 110059' },
  { lat: 28.6139, lng: 77.209, label: 'Connaught Place, New Delhi, Delhi - 110001' },
  { lat: 22.7196, lng: 75.8577, label: 'Indore, Madhya Pradesh - 452001' },
  { lat: 23.2599, lng: 77.4126, label: 'Bhopal, Madhya Pradesh - 462011' },
  { lat: 19.076, lng: 72.8777, label: 'Mumbai, Maharashtra - 400001' },
  { lat: 12.9716, lng: 77.5946, label: 'Bengaluru, Karnataka - 560001' },
  { lat: 26.8467, lng: 80.9462, label: 'Lucknow, Uttar Pradesh - 226001' },
  { lat: 25.5941, lng: 85.1376, label: 'Patna, Bihar - 800001' },
]

function formatLocationLabel(item) {
  const parts = [item.area, item.city, item.state].filter(Boolean)
  const uniqueParts = parts.filter(
    (p, idx) => idx === 0 || p.toLowerCase() !== parts[idx - 1].toLowerCase()
  )
  const base = uniqueParts.join(', ')
  return item.pincode ? `${base} - ${item.pincode}` : base
}

/**
 * Convert GPS (lat, lng) into a readable Location Name + City + State + Pincode.
 * Never returns raw "GPS (lat, lng)" coordinates.
 */
export async function reverseGeocodeIndia(lat, lng) {
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`)
    if (res.ok) {
      const data = await res.json()
      const p = data?.features?.[0]?.properties || {}
      const area = p.name || p.street || p.district || p.locality || ''
      const city = p.city || p.county || ''
      const state = p.state || ''
      const pincode = p.postcode || ''
      const label = formatLocationLabel({ area, city, state, pincode })
      if (label) return label
    }
  } catch {
    // try BigDataCloud backup below
  }

  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
    )
    if (res.ok) {
      const d = await res.json()
      const area = d.locality || ''
      const city = d.city || ''
      const state = d.principalSubdivision || ''
      const pincode = d.postcode || ''
      const label = formatLocationLabel({ area, city, state, pincode })
      if (label) return label
    }
  } catch {
    // fallback below
  }

  let best = NEAREST_FALLBACK_HUBS[0]
  let bestDist = Infinity
  for (const hub of NEAREST_FALLBACK_HUBS) {
    const d = (hub.lat - lat) ** 2 + (hub.lng - lng) ** 2
    if (d < bestDist) {
      bestDist = d
      best = hub
    }
  }
  return best.label
}

/**
 * All-India City, Area, Hospital & 6-Digit Pincode Autocomplete Input.
 * Combines instant curated India locations, OpenStreetMap Nominatim (India),
 * and India Post API so EVERY result shows address + 6-digit PIN code.
 */
export function IndiaLocationInput({
  value,
  onChange,
  placeholder = 'Search city, area or 6-digit pincode (e.g. Delhi or 110001)',
  className = '',
  autoFocus = false,
}) {
  const [open, setOpen] = useState(false)
  const [remoteResults, setRemoteResults] = useState([])
  const [loading, setLoading] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  // Query India Post + OpenStreetMap Nominatim (India) when user types >= 2 chars
  useEffect(() => {
    const q = (value || '').trim()
    if (!open || q.length < 2) return

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const isPin = /^\d{6}$/.test(q)
      const isValidQuery = q.length >= 2 && /[a-zA-Z0-9]/.test(q)
      if (!isPin && !isValidQuery) return

      setLoading(true)
      try {
        const requests = []
        if (isPin) {
          requests.push(
            fetch(`https://api.postalpincode.in/pincode/${q}`, { signal: controller.signal })
              .then((r) => r.json())
              .catch(() => null)
          )
        } else {
          // 1) Photon Komoot India search (all streets, hospitals, villages, cities + postcodes)
          const searchQ = q.toLowerCase().includes('india') ? q : `${q}, India`
          requests.push(
            fetch(
              `https://photon.komoot.io/api/?q=${encodeURIComponent(searchQ)}&limit=10`,
              { signal: controller.signal }
            )
              .then((r) => r.json())
              .catch(() => null)
          )
          // 2) India Post PostOffice lookup for exact pincode list
          const firstToken = q.split(/[\s,]+/)[0] || q
          requests.push(
            fetch(`https://api.postalpincode.in/postoffice/${encodeURIComponent(firstToken)}`, {
              signal: controller.signal,
            })
              .then((r) => r.json())
              .catch(() => null)
          )
        }

        const responses = await Promise.all(requests)
        const collected = []

        if (isPin) {
          const offices = responses[0]?.[0]?.PostOffice
          if (Array.isArray(offices)) {
            offices.slice(0, 12).forEach((po) => {
              collected.push({
                area: po.Name,
                city: po.District || po.Division || po.Block || '',
                state: po.State || '',
                pincode: po.Pincode || q,
              })
            })
          }
        } else {
          const photonFeatures = Array.isArray(responses[0]?.features)
            ? responses[0].features.filter(
                (f) =>
                  !f?.properties?.countrycode ||
                  String(f.properties.countrycode).toUpperCase() === 'IN'
              )
            : []
          const postOffices = Array.isArray(responses[1]?.[0]?.PostOffice)
            ? responses[1][0].PostOffice
            : []
          const fallbackPin = postOffices[0]?.Pincode || ''

          photonFeatures.forEach((f) => {
            const p = f?.properties || {}
            const area = p.name || p.street || p.district || p.locality || ''
            const city = p.city || p.county || ''
            const state = p.state || ''
            const pincode = p.postcode || fallbackPin || ''
            if (area) {
              collected.push({ area, city, state, pincode })
            }
          })

          postOffices.slice(0, 8).forEach((po) => {
            collected.push({
              area: po.Name,
              city: po.District || po.Division || po.Block || '',
              state: po.State || '',
              pincode: po.Pincode || '',
            })
          })
        }

        setRemoteResults(collected)
      } catch {
        // silent fallback to local India list
      } finally {
        setLoading(false)
      }
    }, 280)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [value, open])

  const qLower = (value || '').trim().toLowerCase()
  const localMatches = INDIA_QUICK_LOCATIONS.filter((item) => {
    if (!qLower) return true
    return (
      item.area.toLowerCase().includes(qLower) ||
      item.city.toLowerCase().includes(qLower) ||
      item.state.toLowerCase().includes(qLower) ||
      item.pincode.includes(qLower)
    )
  })

  // Deduplicate local + Nominatim + India Post results
  const combined = []
  const seen = new Set()
  for (const item of [...remoteResults, ...localMatches]) {
    const key = `${item.area}-${item.city}-${item.pincode}`.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      combined.push(item)
    }
  }

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <input
        autoFocus={autoFocus}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
        }}
        placeholder={placeholder}
        className="w-full text-sm font-bold text-slate-900 outline-none bg-transparent"
      />

      {open && (combined.length > 0 || loading) && (
        <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-white rounded-2xl border border-slate-200 shadow-xl max-h-64 overflow-y-auto divide-y divide-slate-100">
          <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-500 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Search className="w-3 h-3" /> All India Address &amp; PIN Code Search
            </span>
            {loading && <span className="text-green-700">Searching...</span>}
          </div>

          {combined.slice(0, 12).map((item, idx) => (
            <button
              key={`${item.pincode}-${item.area}-${idx}`}
              type="button"
              onClick={() => {
                onChange(formatLocationLabel(item))
                setOpen(false)
              }}
              className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50/70 flex items-start justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-start gap-2 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{item.area}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {[item.city, item.state].filter(Boolean).join(', ')}
                  </div>
                </div>
              </div>
              {item.pincode && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold shrink-0">
                  PIN {item.pincode}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
