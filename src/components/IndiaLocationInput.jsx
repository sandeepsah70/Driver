import React, { useEffect, useRef, useState } from 'react'
import { Building2, MapPin, Search, X } from 'lucide-react'
import { INDIA_HOSPITALS_DIRECTORY } from '../data/indiaHospitals'

// Curated fast-access All-India cities & localities (merged with Pan-India Hospital Directory)
const INDIA_QUICK_LOCATIONS = [
  ...INDIA_HOSPITALS_DIRECTORY.map((h) => ({ ...h, isHospital: true })),
  { area: 'Connaught Place', city: 'New Delhi', state: 'Delhi', pincode: '110001' },
  { area: 'Uttam Nagar', city: 'New Delhi', state: 'Delhi', pincode: '110059' },
  { area: 'Dwarka Sector 10', city: 'New Delhi', state: 'Delhi', pincode: '110075' },
  { area: 'Rohini Sector 7', city: 'New Delhi', state: 'Delhi', pincode: '110085' },
  { area: 'Rajwada / Sarafa', city: 'Indore', state: 'Madhya Pradesh', pincode: '452002' },
  { area: 'MP Nagar / Arera Colony', city: 'Bhopal', state: 'Madhya Pradesh', pincode: '462011' },
  { area: 'Freeganj', city: 'Ujjain', state: 'Madhya Pradesh', pincode: '456010' },
  { area: 'Fort / Nariman Point', city: 'Mumbai', state: 'Maharashtra', pincode: '400001' },
  { area: 'Andheri West', city: 'Mumbai', state: 'Maharashtra', pincode: '400053' },
  { area: 'Shivaji Nagar', city: 'Pune', state: 'Maharashtra', pincode: '411005' },
  { area: 'MG Road / Shivajinagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
  { area: 'Banjara Hills', city: 'Hyderabad', state: 'Telangana', pincode: '500034' },
  { area: 'Anna Salai', city: 'Chennai', state: 'Tamil Nadu', pincode: '600006' },
  { area: 'Park Street', city: 'Kolkata', state: 'West Bengal', pincode: '700016' },
  { area: 'Hazratganj', city: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001' },
  { area: 'Sector 18', city: 'Noida', state: 'Uttar Pradesh', pincode: '201301' },
  { area: 'MI Road', city: 'Jaipur', state: 'Rajasthan', pincode: '302001' },
  { area: 'Kankarbagh', city: 'Patna', state: 'Bihar', pincode: '800020' },
  { area: 'Navrangpura', city: 'Ahmedabad', state: 'Gujarat', pincode: '380009' },
  { area: 'Sector 17', city: 'Chandigarh', state: 'Chandigarh', pincode: '160017' },
  { area: 'Bapuji Nagar', city: 'Bhubaneswar', state: 'Odisha', pincode: '751009' },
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
  const parts = [item.name, item.area, item.city, item.state].filter(Boolean)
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
  onSelectMeta,
  placeholder = 'Search city, hospital, area or 6-digit pincode',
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
          // 1) Photon Komoot India search (prioritize hospitals & complete addresses across India)
          const searchQ = q.toLowerCase().includes('india') ? q : `${q}, India`
          requests.push(
            fetch(
              `https://photon.komoot.io/api/?q=${encodeURIComponent(searchQ)}&limit=12`,
              { signal: controller.signal }
            )
              .then((r) => r.json())
              .catch(() => null)
          )
          // 2) Live Hospital-specific Photon query so typing any town/name shows local hospitals too!
          const hospQ =
            q.toLowerCase().includes('hospital') || q.toLowerCase().includes('aiims')
              ? searchQ
              : `${q} hospital, India`
          requests.push(
            fetch(
              `https://photon.komoot.io/api/?q=${encodeURIComponent(hospQ)}&limit=10`,
              { signal: controller.signal }
            )
              .then((r) => r.json())
              .catch(() => null)
          )
          // 3) India Post PostOffice lookup for exact pincode list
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
          const photonGeneral = Array.isArray(responses[0]?.features) ? responses[0].features : []
          const photonHospitals = Array.isArray(responses[1]?.features) ? responses[1].features : []
          const postOffices = Array.isArray(responses[2]?.[0]?.PostOffice)
            ? responses[2][0].PostOffice
            : []
          const fallbackPin = postOffices[0]?.Pincode || ''

          const mapFeature = (f, forceHosp = false) => {
            const p = f?.properties || {}
            if (p.countrycode && String(p.countrycode).toUpperCase() !== 'IN') return null
            const isHosp =
              forceHosp ||
              p.osm_value === 'hospital' ||
              p.osm_value === 'clinic' ||
              String(p.name || '').toLowerCase().includes('hospital') ||
              String(p.name || '').toLowerCase().includes('aiims')
            const title = p.name || p.street || p.district || ''
            const addrParts = [p.street, p.district, p.locality].filter(
              (x) => x && x.toLowerCase() !== String(title).toLowerCase()
            )
            const city = p.city || p.county || ''
            const state = p.state || ''
            const pincode = p.postcode || fallbackPin || ''
            const coords = f?.geometry?.coordinates
            if (!title) return null
            return {
              name: isHosp ? title : '',
              area: isHosp ? addrParts.join(', ') || city : [title, ...addrParts].join(', '),
              city,
              state,
              pincode,
              isHospital: isHosp,
              lat: Array.isArray(coords) ? Number(coords[1]) : undefined,
              lng: Array.isArray(coords) ? Number(coords[0]) : undefined,
            }
          }

          photonHospitals.forEach((f) => {
            const mapped = mapFeature(f, false)
            if (mapped?.isHospital) collected.push(mapped)
          })
          photonGeneral.forEach((f) => {
            const mapped = mapFeature(f, false)
            if (mapped) collected.push(mapped)
          })

          postOffices.slice(0, 6).forEach((po) => {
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
  const qWords = qLower.split(/\s+/).filter(Boolean)
  const localMatches = INDIA_QUICK_LOCATIONS.filter((item) => {
    if (!qLower) return true
    const blob = `${item.name || ''} ${item.area || ''} ${item.city || ''} ${item.state || ''} ${item.pincode || ''}`.toLowerCase()
    return qWords.every((w) => blob.includes(w))
  })

  // Prioritize instant Pan-India curated hospitals + live Photon hospitals + India Post results
  const combined = []
  const seen = new Set()
  for (const item of [...localMatches, ...remoteResults]) {
    const key = `${item.name || ''}-${item.area}-${item.city}-${item.pincode}`.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      combined.push(item)
    }
  }

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div className="flex items-center gap-1 min-w-0">
        <input
          autoFocus={autoFocus}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value)
            setOpen(true)
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 text-sm font-bold text-slate-900 outline-none bg-transparent"
        />
        {value && open && (
          <button
            type="button"
            onClick={() => {
              onChange('')
              setRemoteResults([])
              setOpen(true)
            }}
            className="p-1 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
            title="Clear to search hospital or city"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (combined.length > 0 || loading) && (
        <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-white rounded-2xl border border-slate-200 shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
          <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-500 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Search className="w-3 h-3" /> All India Hospitals, Addresses &amp; PIN Codes
            </span>
            {loading && <span className="text-green-700">Searching...</span>}
          </div>

          {combined.slice(0, 22).map((item, idx) => (
            <button
              key={`${item.pincode}-${item.name || item.area}-${idx}`}
              type="button"
              onClick={() => {
                onChange(formatLocationLabel(item))
                if (onSelectMeta) onSelectMeta(item)
                setOpen(false)
              }}
              className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50/70 flex items-start justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-start gap-2 min-w-0">
                {item.isHospital ? (
                  <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                ) : (
                  <MapPin className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {item.name || item.area}
                  </div>
                  <div className="text-[11px] text-slate-500 line-clamp-2">
                    {[item.name ? item.area : '', item.city, item.state].filter(Boolean).join(', ')}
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
