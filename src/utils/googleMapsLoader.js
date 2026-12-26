import { supabase } from '../lib/supabaseClient'

const GOOGLE_MAPS_KEY_STORAGE = 'saiseva_google_maps_api_key'
const ADMIN_CFG_STORAGE = 'sai_seva_admin_panel_config_v2'

let sdkPromise = null
let sdkLoadedKey = ''
let sdkAuthFailed = false
let supabaseKeySyncStarted = false
const billingCheckCache = new Map()

// Known unbilled project key fallback: Places API (New) works, JS SDK/Geocoding require billing.
// Always re-verified live if user replaces the key in Admin Settings.
function getKnownBillingCacheKey(key) {
  return `saiseva_gmap_billing_ok_${String(key || '').slice(-6)}`
}

async function isGoogleMapsBillingEnabled(key) {
  if (!key || typeof window === 'undefined') return false
  if (billingCheckCache.has(key)) return billingCheckCache.get(key)
  try {
    const cached = window.sessionStorage?.getItem(getKnownBillingCacheKey(key))
    if (cached === '1') {
      billingCheckCache.set(key, true)
      return true
    }
    if (cached === '0') {
      billingCheckCache.set(key, false)
      return false
    }
  } catch {
    // ignore storage errors
  }
  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=India&key=${encodeURIComponent(key)}`
    )
    const data = await res.json()
    const denied =
      data?.status === 'REQUEST_DENIED' ||
      /billing/i.test(String(data?.error_message || ''))
    const ok = !denied
    billingCheckCache.set(key, ok)
    try {
      window.sessionStorage?.setItem(getKnownBillingCacheKey(key), ok ? '1' : '0')
    } catch {
      // ignore
    }
    if (!ok) markGoogleMapsAuthFailed()
    return ok
  } catch {
    return false
  }
}

function cleanPin(s) {
  return String(s || '')
    .replace(/\s*[-–,]?\s*\b\d{6}\b/g, '')
    .replace(/,\s*,+/g, ',')
    .replace(/^[,\s]+|[,\s]+$/g, '')
}

export function isGoogleMapsAuthFailed() {
  return sdkAuthFailed
}

export function markGoogleMapsAuthFailed() {
  if (sdkAuthFailed) return
  sdkAuthFailed = true
  sdkPromise = null
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('saiseva_gmap_auth_failed'))
    window.dispatchEvent(new Event('saiseva_gmap_key_updated'))
  }
}

export function getGoogleMapsApiKey() {
  try {
    const envKey = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_GOOGLE_MAPS_API_KEY : ''
    if (envKey && String(envKey).trim()) return String(envKey).trim()
    if (typeof window !== 'undefined' && window.localStorage) {
      const direct = window.localStorage.getItem(GOOGLE_MAPS_KEY_STORAGE)
      if (direct && direct.trim()) return direct.trim()
      const adminRaw = window.localStorage.getItem(ADMIN_CFG_STORAGE)
      if (adminRaw) {
        const parsed = JSON.parse(adminRaw)
        const cfgKey = parsed?.systemSettings?.mapFirebase?.googleMapsApiKey
        if (cfgKey && String(cfgKey).trim()) return String(cfgKey).trim()
      }
    }
  } catch {
    // ignore storage errors
  }
  return ''
}

export function saveGoogleMapsApiKey(key) {
  const cleaned = String(key || '').trim()
  let changed = false
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const prev = window.localStorage.getItem(GOOGLE_MAPS_KEY_STORAGE) || ''
      if (prev !== cleaned) changed = true
      if (cleaned) {
        window.localStorage.setItem(GOOGLE_MAPS_KEY_STORAGE, cleaned)
      } else {
        window.localStorage.removeItem(GOOGLE_MAPS_KEY_STORAGE)
      }
    }
  } catch {
    // ignore storage errors
  }
  if (cleaned !== sdkLoadedKey) {
    sdkPromise = null
    sdkAuthFailed = false
    billingCheckCache.delete(cleaned)
    try {
      window.sessionStorage?.removeItem(getKnownBillingCacheKey(cleaned))
    } catch {
      // ignore
    }
  }
  if (changed && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('saiseva_gmap_key_updated'))
  }
}

export async function syncGoogleMapsKeyFromSupabase() {
  const existing = getGoogleMapsApiKey()
  if (existing) return existing
  if (supabaseKeySyncStarted) return ''
  supabaseKeySyncStarted = true
  try {
    const { data } = await supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'admin_panel_config')
      .maybeSingle()
    if (data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value
      const k = parsed?.systemSettings?.mapFirebase?.googleMapsApiKey
      if (k && String(k).trim()) {
        saveGoogleMapsApiKey(k)
        return String(k).trim()
      }
    }
  } catch {
    // ignore
  }
  return ''
}

export function loadGoogleMapsSdk(explicitKey) {
  const key = String(explicitKey || getGoogleMapsApiKey() || '').trim()
  if (!key || typeof window === 'undefined' || sdkAuthFailed) {
    return Promise.resolve(null)
  }
  if (window.google?.maps && sdkLoadedKey === key) {
    return Promise.resolve(window.google)
  }
  if (sdkPromise && sdkLoadedKey === key) {
    return sdkPromise
  }

  sdkLoadedKey = key

  window.gm_authFailure = () => {
    markGoogleMapsAuthFailed()
  }

  sdkPromise = isGoogleMapsBillingEnabled(key).then((billingOk) => {
    if (!billingOk || sdkAuthFailed) {
      sdkAuthFailed = true
      sdkPromise = null
      return null
    }
    return new Promise((resolve) => {
      const existing = document.getElementById('saiseva-google-maps-sdk')
      if (existing) existing.remove()
      const script = document.createElement('script')
      script.id = 'saiseva-google-maps-sdk'
      script.async = true
      script.defer = true
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        key
      )}&libraries=places&region=IN`
      script.onload = () => {
        if (sdkAuthFailed || !window.google?.maps) {
          resolve(null)
        } else {
          resolve(window.google)
        }
      }
      script.onerror = () => {
        sdkPromise = null
        resolve(null)
      }
      document.head.appendChild(script)
    })
  })

  return sdkPromise
}

/**
 * Search Google Places API (New) across India for Hospitals, Clinics, and Localities.
 * Returns { name, area, city, state, isHospital, placeId, lat, lng } without PIN codes.
 */
export async function searchGooglePlacesIndia(query, explicitKey, signal) {
  const key = String(explicitKey || getGoogleMapsApiKey() || '').trim()
  const q = String(query || '').trim()
  if (!key || q.length < 2) return []

  const alreadyHosp = /hospital|clinic|aiims|medical|health|nursing|phc|chc|care/i.test(q)
  const textQueryHosp = alreadyHosp ? q : `${q} hospital`

  const [textHospRes, autoRes] = await Promise.all([
    fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location,places.types',
      },
      body: JSON.stringify({
        textQuery: textQueryHosp,
        regionCode: 'IN',
        maxResultCount: 18,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
      },
      body: JSON.stringify({
        input: q,
        includedRegionCodes: ['in'],
        regionCode: 'IN',
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ])

  const out = []

  ;(textHospRes?.places || []).forEach((p) => {
    const rawName = cleanPin(p?.displayName?.text || '').split('|')[0].trim()
    const addr = cleanPin(p?.formattedAddress || '').replace(/,?\s*India$/i, '')
    const loc = p?.location
    const types = Array.isArray(p?.types) ? p.types : []
    const isHosp =
      types.some((t) =>
        ['hospital', 'medical_center', 'general_hospital', 'medical_clinic', 'doctor', 'health'].includes(t)
      ) || /hospital|clinic|aiims|medical|health|nursing|care|dispensary/i.test(`${rawName} ${addr}`)
    if (!rawName) return
    out.push({
      name: isHosp ? rawName : '',
      area: isHosp ? addr : [rawName, addr].filter(Boolean).join(', '),
      city: '',
      state: '',
      isHospital: isHosp,
      placeId: p.id,
      lat: Number.isFinite(Number(loc?.latitude)) ? Number(loc.latitude) : undefined,
      lng: Number.isFinite(Number(loc?.longitude)) ? Number(loc.longitude) : undefined,
    })
  })

  ;(autoRes?.suggestions || []).forEach((s) => {
    const pred = s?.placePrediction
    if (!pred) return
    const main = cleanPin(pred?.structuredFormat?.mainText?.text || pred?.text?.text || '')
    const sec = cleanPin(pred?.structuredFormat?.secondaryText?.text || '').replace(/,?\s*India$/i, '')
    const types = Array.isArray(pred?.types) ? pred.types : []
    const isHosp =
      types.some((t) => ['hospital', 'medical_center', 'doctor', 'health'].includes(t)) ||
      /hospital|clinic|aiims|medical|health|nursing|care/i.test(`${main} ${sec}`)
    if (!main) return
    out.push({
      name: isHosp ? main : '',
      area: isHosp ? sec : [main, sec].filter(Boolean).join(', '),
      city: '',
      state: '',
      isHospital: isHosp,
      placeId: pred.placeId,
    })
  })

  return out
}

export async function resolveGooglePlaceCoords(placeId, explicitKey) {
  const key = String(explicitKey || getGoogleMapsApiKey() || '').trim()
  if (!key || !placeId) return null
  try {
    const cleanId = String(placeId).replace(/^places\//, '')
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(cleanId)}`, {
      headers: {
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'location,displayName,formattedAddress',
      },
    })
    if (!res.ok) return null
    const d = await res.json()
    const lat = Number(d?.location?.latitude)
    const lng = Number(d?.location?.longitude)
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng }
    }
  } catch {
    // ignore
  }
  return null
}

function decodeEncodedPolyline(encoded) {
  const points = []
  let index = 0
  let lat = 0
  let lng = 0
  while (index < encoded.length) {
    let b
    let shift = 0
    let result = 0
    do {
      b = encoded.charCodeAt(index++) - 63
      result |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1
    lat += dlat

    shift = 0
    result = 0
    do {
      b = encoded.charCodeAt(index++) - 63
      result |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1
    lng += dlng

    points.push({ lat: lat / 1e5, lng: lng / 1e5 })
  }
  return points
}

export async function fetchGoogleRouteV2(origin, destination, explicitKey) {
  const key = String(explicitKey || getGoogleMapsApiKey() || '').trim()
  if (!key || !origin?.lat || !destination?.lat) return null
  try {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
        destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
        travelMode: 'DRIVE',
      }),
    })
    if (!res.ok) return null
    const data = await res.json()
    const route = data?.routes?.[0]
    if (!route) return null
    const km = Math.max(0.5, Math.round((Number(route.distanceMeters || 0) / 1000) * 10) / 10)
    const secMatch = String(route.duration || '').match(/(\d+)/)
    const min = Math.max(2, Math.round((secMatch ? Number(secMatch[1]) : km * 90) / 60))
    const encoded = route?.polyline?.encodedPolyline
    const path = encoded ? decodeEncodedPolyline(encoded) : []
    return { km, min, path }
  } catch {
    return null
  }
}
