import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Building2, MapPin, Search, X } from 'lucide-react'
import { INDIA_HOSPITALS_DIRECTORY } from '../data/indiaHospitals'
import { BHUBANESWAR_HOSPITALS, BHUBANESWAR_PLACES } from '../data/bhubaneswarDirectory'
import { GJAY_ODISHA_HOSPITALS } from '../data/gjayOdishaHospitals'
import nhpHospitalsUrl from '../data/nhpHospitals.json?url'
import {
  getGoogleMapsApiKey,
  resolveGooglePlaceCoords,
  searchGooglePlacesIndia,
  syncGoogleMapsKeyFromSupabase,
} from '../utils/googleMapsLoader'

let nhpCache = null
let nhpFetchPromise = null

function loadNhpHospitals() {
  if (nhpCache) return Promise.resolve(nhpCache)
  if (!nhpFetchPromise) {
    nhpFetchPromise = fetch(nhpHospitalsUrl)
      .then((r) => r.json())
      .then((arr) => {
        if (Array.isArray(arr)) {
          nhpCache = arr.map((t) => ({
            name: t[0] || '',
            area: t[1] || '',
            city: t[2] || '',
            state: t[3] || '',
            lat: typeof t[4] === 'number' ? t[4] : undefined,
            lng: typeof t[5] === 'number' ? t[5] : undefined,
            isHospital: true,
            _blob: `${t[0] || ''} ${t[1] || ''} ${t[2] || ''} ${t[3] || ''}`.toLowerCase(),
          }))
        } else {
          nhpCache = []
        }
        return nhpCache
      })
      .catch(() => {
        nhpFetchPromise = null
        return []
      })
  }
  return nhpFetchPromise
}

// Curated fast-access All-India cities & localities (merged with Pan-India + Bhubaneswar + GJAY Odisha directories)
const INDIA_QUICK_LOCATIONS = [
  ...INDIA_HOSPITALS_DIRECTORY.map((h) => ({ ...h, isHospital: true })),
  ...BHUBANESWAR_HOSPITALS.map((h) => ({ ...h, isHospital: true })),
  ...GJAY_ODISHA_HOSPITALS.map((h) => ({ ...h, isHospital: true })),
  ...BHUBANESWAR_PLACES,
  { area: 'Connaught Place', city: 'New Delhi', state: 'Delhi' },
  { area: 'Uttam Nagar', city: 'New Delhi', state: 'Delhi' },
  { area: 'Dwarka Sector 10', city: 'New Delhi', state: 'Delhi' },
  { area: 'Rohini Sector 7', city: 'New Delhi', state: 'Delhi' },
  { area: 'Rajwada / Sarafa', city: 'Indore', state: 'Madhya Pradesh' },
  { area: 'MP Nagar / Arera Colony', city: 'Bhopal', state: 'Madhya Pradesh' },
  { area: 'Freeganj', city: 'Ujjain', state: 'Madhya Pradesh' },
  { area: 'Fort / Nariman Point', city: 'Mumbai', state: 'Maharashtra' },
  { area: 'Andheri West', city: 'Mumbai', state: 'Maharashtra' },
  { area: 'Shivaji Nagar', city: 'Pune', state: 'Maharashtra' },
  { area: 'MG Road / Shivajinagar', city: 'Bengaluru', state: 'Karnataka' },
  { area: 'Banjara Hills', city: 'Hyderabad', state: 'Telangana' },
  { area: 'Anna Salai', city: 'Chennai', state: 'Tamil Nadu' },
  { area: 'Park Street', city: 'Kolkata', state: 'West Bengal' },
  { area: 'Hazratganj', city: 'Lucknow', state: 'Uttar Pradesh' },
  { area: 'Sector 18', city: 'Noida', state: 'Uttar Pradesh' },
  { area: 'MI Road', city: 'Jaipur', state: 'Rajasthan' },
  { area: 'Kankarbagh', city: 'Patna', state: 'Bihar' },
  { area: 'Navrangpura', city: 'Ahmedabad', state: 'Gujarat' },
  { area: 'Sector 17', city: 'Chandigarh', state: 'Chandigarh' },
  { area: 'Bapuji Nagar', city: 'Bhubaneswar', state: 'Odisha' },
  { area: 'Athwa Lines', city: 'Surat', state: 'Gujarat' },
  { area: 'Sitabuldi', city: 'Nagpur', state: 'Maharashtra' },
  { area: 'DLF Phase 3', city: 'Gurugram', state: 'Haryana' },
]

const NEAREST_FALLBACK_HUBS = [
  { lat: 28.6356, lng: 77.0205, label: 'Uttam Nagar, New Delhi, Delhi' },
  { lat: 28.6139, lng: 77.209, label: 'Connaught Place, New Delhi, Delhi' },
  { lat: 22.7196, lng: 75.8577, label: 'Indore, Madhya Pradesh' },
  { lat: 23.2599, lng: 77.4126, label: 'Bhopal, Madhya Pradesh' },
  { lat: 19.076, lng: 72.8777, label: 'Mumbai, Maharashtra' },
  { lat: 12.9716, lng: 77.5946, label: 'Bengaluru, Karnataka' },
  { lat: 26.8467, lng: 80.9462, label: 'Lucknow, Uttar Pradesh' },
  { lat: 25.5941, lng: 85.1376, label: 'Patna, Bihar' },
]

function stripPinCode(val) {
  return String(val || '')
    .replace(/\s*[-–,]?\s*\b\d{6}\b/g, '')
    .replace(/,\s*,+/g, ',')
    .replace(/^[,\s]+|[,\s]+$/g, '')
}

function normalizeIndiaQuery(raw) {
  return String(raw || '')
    .replace(/\b(bhuvneshwar|bhubneshwar|bhuvaneshwar|bhubaneshwar|bbsr)\b/gi, 'Bhubaneswar')
    .trim()
}

function formatLocationLabel(item) {
  const parts = [item.name, item.area, item.city, item.state]
    .map((p) => stripPinCode(p))
    .filter(Boolean)
  const uniqueParts = parts.filter(
    (p, idx) => idx === 0 || p.toLowerCase() !== parts[idx - 1].toLowerCase()
  )
  return uniqueParts.join(', ')
}

function isHospitalLikeText(text) {
  const s = String(text || '').toLowerCase()
  return (
    s.includes('hospital') ||
    s.includes('clinic') ||
    s.includes('aiims') ||
    s.includes('medical') ||
    s.includes('health centre') ||
    s.includes('health sub') ||
    s.includes('heallth') ||
    s.includes('dispensary') ||
    s.includes('nursing') ||
    s.includes('maternity') ||
    s.includes('trauma') ||
    s.includes('care') ||
    s.includes('phc') ||
    s.includes('chc') ||
    s.includes('arogya') ||
    s.includes('swasthya') ||
    s.includes('hospital')
  )
}

function mapArcGisCandidate(cand, forceHospital = false) {
  const attr = cand?.attributes || {}
  const loc = cand?.location || {}
  const rawName = stripPinCode(attr.PlaceName || cand?.address || '')
  const rawAddr = stripPinCode(attr.Place_addr || '')
  const city = stripPinCode(attr.City || '')
  const state = stripPinCode(attr.Region || '')
  if (!rawName) return null

  const cleanArea = stripPinCode(
    rawAddr
      .replace(new RegExp(`^${rawName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')},?\\s*`, 'i'), '')
      .replace(/,?\s*India$/i, '')
  )

  const hospFlag = forceHospital || isHospitalLikeText(`${rawName} ${cleanArea}`)
  return {
    name: hospFlag ? rawName : '',
    area: hospFlag ? cleanArea || city : [rawName, cleanArea].filter(Boolean).join(', '),
    city,
    state,
    isHospital: hospFlag,
    lat: Number.isFinite(Number(loc.y)) ? Number(loc.y) : undefined,
    lng: Number.isFinite(Number(loc.x)) ? Number(loc.x) : undefined,
  }
}

function mapNominatimPlace(item, forceHospital = false) {
  const a = item?.address || {}
  const displayParts = String(item?.display_name || '')
    .split(',')
    .map((s) => stripPinCode(s.trim()))
    .filter((s) => s && s.toLowerCase() !== 'india')

  const title = stripPinCode(item?.name || displayParts[0] || '')
  if (!title) return null
  const city = stripPinCode(a.city || a.town || a.village || a.state_district || a.county || '')
  const state = stripPinCode(a.state || '')
  const roadArea = stripPinCode(
    [a.road, a.suburb || a.neighbourhood || a.city_district]
      .filter((x) => x && x.toLowerCase() !== title.toLowerCase())
      .join(', ')
  )
  const area = roadArea || displayParts.slice(1, 3).join(', ')
  const hospFlag =
    forceHospital ||
    item?.class === 'amenity' ||
    item?.type === 'hospital' ||
    item?.type === 'clinic' ||
    isHospitalLikeText(title)

  return {
    name: hospFlag ? title : '',
    area: hospFlag ? area || city : [title, area].filter(Boolean).join(', '),
    city,
    state,
    isHospital: hospFlag,
    lat: Number.isFinite(Number(item?.lat)) ? Number(item.lat) : undefined,
    lng: Number.isFinite(Number(item?.lon)) ? Number(item.lon) : undefined,
  }
}

/**
 * Convert GPS (lat, lng) into a readable Indian location name (without PIN code).
 * Never returns raw "GPS (lat, lng)" coordinates.
 */
export async function reverseGeocodeIndia(lat, lng) {
  try {
    const res = await fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?location=${lng},${lat}&f=json`
    )
    if (res.ok) {
      const data = await res.json()
      const a = data?.address || {}
      const area = stripPinCode(a.Address || a.Neighborhood || a.District || '')
      const city = stripPinCode(a.City || a.Subregion || '')
      const state = stripPinCode(a.Region || '')
      const label = formatLocationLabel({ area, city, state })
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
      const area = stripPinCode(d.locality || '')
      const city = stripPinCode(d.city || '')
      const state = stripPinCode(d.principalSubdivision || '')
      const label = formatLocationLabel({ area, city, state })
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
 * All-India Small & Large Government + Private Hospitals & Address Autocomplete Input.
 * Never shows PIN codes in the input or suggestion cards.
 */
export function IndiaLocationInput({
  value,
  onChange,
  onSelectMeta,
  placeholder = 'Search any Govt / Private hospital, area or city',
  className = '',
  autoFocus = false,
}) {
  const [open, setOpen] = useState(false)
  const [remoteResults, setRemoteResults] = useState([])
  const [nhpList, setNhpList] = useState(() => nhpCache || [])
  const [loading, setLoading] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    syncGoogleMapsKeyFromSupabase()
  }, [])

  useEffect(() => {
    if (!open || nhpList.length > 0) return
    let active = true
    loadNhpHospitals().then((list) => {
      if (active && list.length > 0) setNhpList(list)
    })
    return () => {
      active = false
    }
  }, [open, nhpList.length])

  useEffect(() => {
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  // Query Pan-India Hospitals (small & large private/gov) + general places when typing >= 2 chars
  useEffect(() => {
    const rawQ = (value || '').trim()
    const q = normalizeIndiaQuery(rawQ)
    if (!open || q.length < 2) return

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const isPin = /^\d{6}$/.test(q)
      const isValidQuery = q.length >= 2 && /[a-zA-Z0-9]/.test(q)
      if (!isPin && !isValidQuery) return

      setLoading(true)
      try {
        if (isPin) {
          const pinRes = await fetch(`https://api.postalpincode.in/pincode/${q}`, {
            signal: controller.signal,
          })
            .then((r) => r.json())
            .catch(() => null)
          const offices = pinRes?.[0]?.PostOffice
          const collected = []
          if (Array.isArray(offices)) {
            offices.slice(0, 12).forEach((po) => {
              collected.push({
                area: stripPinCode(po.Name),
                city: stripPinCode(po.District || po.Division || po.Block || ''),
                state: stripPinCode(po.State || ''),
              })
            })
          }
          setRemoteResults(collected)
          return
        }

        const qLower = q.toLowerCase()
        const alreadyHospitalQuery =
          qLower.includes('hospital') ||
          qLower.includes('clinic') ||
          qLower.includes('aiims') ||
          qLower.includes('health') ||
          qLower.includes('medical') ||
          qLower.includes('nursing') ||
          qLower.includes('phc') ||
          qLower.includes('chc') ||
          qLower.includes('dispensary')

        const hospDirectUrl = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(
          q
        )}&countryCode=IND&category=Hospital,Medical%20Clinic&outFields=PlaceName,Place_addr,City,Region&maxLocations=20&f=json`

        const hospCityUrl = alreadyHospitalQuery
          ? null
          : `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(
              `hospital ${q}`
            )}&countryCode=IND&category=Hospital,Medical%20Clinic&outFields=PlaceName,Place_addr,City,Region&maxLocations=25&f=json`

        const osmHospQuery = alreadyHospitalQuery ? `${q}, India` : `${q} hospital, India`
        const osmUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
          osmHospQuery
        )}&format=json&addressdetails=1&countrycodes=in&limit=12`

        const generalPlaceUrl = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(
          q
        )}&countryCode=IND&outFields=PlaceName,Place_addr,City,Region&maxLocations=8&f=json`

        const gKey = getGoogleMapsApiKey() || (await syncGoogleMapsKeyFromSupabase())

        const [googleRes, arcDirect, arcCity, osmRes, arcGeneral] = await Promise.all([
          gKey ? searchGooglePlacesIndia(q, gKey, controller.signal).catch(() => []) : Promise.resolve([]),
          fetch(hospDirectUrl, { signal: controller.signal })
            .then((r) => r.json())
            .catch(() => null),
          hospCityUrl
            ? fetch(hospCityUrl, { signal: controller.signal })
                .then((r) => r.json())
                .catch(() => null)
            : Promise.resolve(null),
          fetch(osmUrl, { signal: controller.signal })
            .then((r) => r.json())
            .catch(() => null),
          fetch(generalPlaceUrl, { signal: controller.signal })
            .then((r) => r.json())
            .catch(() => null),
        ])

        const collected = []
        if (Array.isArray(googleRes)) {
          googleRes.forEach((g) => collected.push(g))
        }
        ;(arcDirect?.candidates || []).forEach((c) => {
          const m = mapArcGisCandidate(c, true)
          if (m) collected.push(m)
        })
        ;(arcCity?.candidates || []).forEach((c) => {
          const m = mapArcGisCandidate(c, true)
          if (m) collected.push(m)
        })
        if (Array.isArray(osmRes)) {
          osmRes.forEach((o) => {
            const m = mapNominatimPlace(o, false)
            if (m) collected.push(m)
          })
        }
        ;(arcGeneral?.candidates || []).forEach((c) => {
          const m = mapArcGisCandidate(c, false)
          if (m) collected.push(m)
        })

        setRemoteResults(collected)
      } catch {
        // silent fallback to local India list
      } finally {
        setLoading(false)
      }
    }, 260)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [value, open])

  const qLower = normalizeIndiaQuery(value || '').toLowerCase()
  const localMatches = useMemo(() => {
    const words = qLower.split(/\s+/).filter(Boolean)
    return INDIA_QUICK_LOCATIONS.filter((item) => {
      if (!qLower) return true
      const blob = `${item.name || ''} ${item.area || ''} ${item.city || ''} ${item.state || ''} ${item.pincode || ''}`.toLowerCase()
      return words.every((w) => blob.includes(w))
    })
  }, [qLower])

  // Search full 29,600+ data.gov.in NHP All-India Hospital Directory once loaded (fast in-memory filter)
  const nhpMatches = useMemo(() => {
    if (!open || qLower.length < 2 || nhpList.length === 0) return []
    const words = qLower.split(/\s+/).filter(Boolean)
    const hits = []
    for (let i = 0; i < nhpList.length; i++) {
      const item = nhpList[i]
      let ok = true
      for (let w = 0; w < words.length; w++) {
        if (!item._blob.includes(words[w])) {
          ok = false
          break
        }
      }
      if (ok) {
        hits.push(item)
        if (hits.length >= 120) break
      }
    }
    return hits
  }, [open, qLower, nhpList])

  // Prioritize Hospitals first (Curated Pan-India/Bhubaneswar/GJAY + NHP All-India + Live Govt/Private), then Places
  const merged = [...localMatches, ...nhpMatches, ...remoteResults]
  const sorted = [
    ...merged.filter((item) => item.isHospital),
    ...merged.filter((item) => !item.isHospital),
  ]

  const combined = []
  const seen = new Set()
  for (const item of sorted) {
    const key = `${item.name || ''}-${item.area}-${item.city}-${item.state}`.toLowerCase()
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
        <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-white rounded-2xl border border-slate-200 shadow-xl max-h-80 overflow-y-auto divide-y divide-slate-100">
          <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-500 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Search className="w-3 h-3" /> All India Govt &amp; Private Hospitals &amp; Places
            </span>
            {loading && <span className="text-green-700">Searching...</span>}
          </div>

          {combined.slice(0, 300).map((item, idx) => (
            <button
              key={`${item.name || item.area}-${item.city}-${idx}`}
              type="button"
              onClick={() => {
                onChange(formatLocationLabel(item))
                if (onSelectMeta) {
                  if (item.placeId && !Number.isFinite(item.lat)) {
                    resolveGooglePlaceCoords(item.placeId).then((coords) => {
                      onSelectMeta(coords ? { ...item, ...coords } : item)
                    })
                  } else {
                    onSelectMeta(item)
                  }
                }
                setOpen(false)
              }}
              className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50/70 flex items-start gap-2 cursor-pointer"
            >
              {item.isHospital ? (
                <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {stripPinCode(item.name || item.area)}
                </div>
                <div className="text-[11px] text-slate-500 line-clamp-2">
                  {[item.name ? stripPinCode(item.area) : '', stripPinCode(item.city), stripPinCode(item.state)]
                    .filter(Boolean)
                    .join(', ')}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
