import React, { useEffect, useRef, useState } from 'react'
import { MapPin, Search } from 'lucide-react'

// Curated fast-access All-India cities, hospitals & pincodes for instant 0ms suggestions
const INDIA_QUICK_LOCATIONS = [
  { area: 'Connaught Place', city: 'New Delhi', state: 'Delhi', pincode: '110001' },
  { area: 'AIIMS Ansari Nagar', city: 'New Delhi', state: 'Delhi', pincode: '110029' },
  { area: 'Chandni Chowk', city: 'Delhi', state: 'Delhi', pincode: '110006' },
  { area: 'Dwarka Sector 10', city: 'New Delhi', state: 'Delhi', pincode: '110075' },
  { area: 'Rohini Sector 7', city: 'Delhi', state: 'Delhi', pincode: '110085' },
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

function formatLocationLabel(item) {
  return `${item.area}, ${item.city}, ${item.state} - ${item.pincode}`
}

/**
 * All-India City, Area & 6-Digit Pincode Autocomplete Input.
 * Combines instant curated India locations with live India Post API lookup.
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

  // Query India Post public API when user types >= 3 chars or 6-digit pincode
  useEffect(() => {
    const q = (value || '').trim()
    if (!open || q.length < 3) return

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const isPin = /^\d{6}$/.test(q)
      const isCityOrArea = /^[a-zA-Z\s]{3,}$/.test(q)
      if (!isPin && !isCityOrArea) return

      setLoading(true)
      try {
        const endpoint = isPin
          ? `https://api.postalpincode.in/pincode/${q}`
          : `https://api.postalpincode.in/postoffice/${encodeURIComponent(q)}`
        const res = await fetch(endpoint, { signal: controller.signal })
        const data = await res.json()
        const offices = data?.[0]?.PostOffice
        if (Array.isArray(offices)) {
          const mapped = offices.slice(0, 12).map((po) => ({
            area: po.Name,
            city: po.District || po.Division || po.Block || '',
            state: po.State || '',
            pincode: po.Pincode || '',
          }))
          setRemoteResults(mapped)
        } else {
          setRemoteResults([])
        }
      } catch {
        // silent fallback to local India list
      } finally {
        setLoading(false)
      }
    }, 300)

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

  // Deduplicate local + live India Post API results
  const combined = []
  const seen = new Set()
  for (const item of [...localMatches, ...remoteResults]) {
    const key = `${item.area}-${item.pincode}`.toLowerCase()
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
              <Search className="w-3 h-3" /> All India Location &amp; Pincode Search
            </span>
            {loading && <span className="text-green-700">Searching India Post...</span>}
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
                    {item.city}, {item.state}
                  </div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[10px] font-extrabold shrink-0">
                {item.pincode}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
