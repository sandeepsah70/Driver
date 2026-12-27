import { supabase } from '../lib/supabaseClient'

const GOOGLE_MAPS_KEY_STORAGE = 'saiseva_google_maps_api_key'
const ADMIN_CFG_STORAGE = 'sai_seva_admin_panel_config_v2'

let sdkPromise = null
let sdkLoadedKey = ''
let sdkAuthFailed = false
let supabaseKeySyncStarted = false
const billingCheckCache = new Map()

const BILLING_CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 hours

// Known unbilled project key fallback: Places API (New) works, JS SDK/Geocoding require billing.
// Persisted in localStorage so tabs/reloads never re-flash or load the broken JS SDK;
// cleared immediately if Admin replaces the key in Settings.
function getKnownBillingCacheKey(key) {
  return `saiseva_gmap_billing_ok_${String(key || '').slice(-6)}`
}

function readPersistedBillingCheck(key) {
  if (!key || typeof window === 'undefined') return null
  const cacheKey = getKnownBillingCacheKey(key)
  try {
    const raw = window.localStorage?.getItem(cacheKey) || window.sessionStorage?.getItem(cacheKey)
    if (!raw) return null
    if (raw === '0') return false
    if (raw === '1') return true
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed.ok === 'boolean' && Number.isFinite(parsed.ts)) {
      if (Date.now() - parsed.ts < BILLING_CACHE_TTL_MS) return parsed.ok
    }
  } catch {
    // ignore storage errors
  }
  return null
}

function writePersistedBillingCheck(key, ok) {
  if (!key || typeof window === 'undefined') return
  const cacheKey = getKnownBillingCacheKey(key)
  const payload = JSON.stringify({ ok: Boolean(ok), ts: Date.now() })
  try {
    window.localStorage?.setItem(cacheKey, payload)
  } catch {
    // ignore
  }
  try {
    window.sessionStorage?.setItem(cacheKey, ok ? '1' : '0')
  } catch {
    // ignore
  }
}

function clearPersistedBillingCheck(key) {
  if (!key || typeof window === 'undefined') return
  const cacheKey = getKnownBillingCacheKey(key)
  try {
    window.localStorage?.removeItem(cacheKey)
  } catch {
    // ignore
  }
  try {
    window.sessionStorage?.removeItem(cacheKey)
  } catch {
    // ignore
  }
}

async function isGoogleMapsBillingEnabled(key) {
  if (!key || typeof window === 'undefined') return false
  if (billingCheckCache.has(key)) return billingCheckCache.get(key)
  const persisted = readPersistedBillingCheck(key)
  if (persisted !== null) {
    billingCheckCache.set(key, persisted)
    if (!persisted) markGoogleMapsAuthFailed()
    return persisted
  }
  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=India&key=${encodeURIComponent(key)}`
    )
    const data = await res.json()
    const status = String(data?.status || '').toUpperCase()
    const hasBillingErr = /billing|api key|referer|denied|quota/i.test(
      String(data?.error_message || '')
    )
    const ok = (status === 'OK' || status === 'ZERO_RESULTS') && !hasBillingErr
    billingCheckCache.set(key, ok)
    writePersistedBillingCheck(key, ok)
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
  if (sdkAuthFailed) return true
  const currentKey = getGoogleMapsApiKey()
  if (currentKey && readPersistedBillingCheck(currentKey) === false) {
    sdkAuthFailed = true
    return true
  }
  return false
}

export function markGoogleMapsAuthFailed() {
  const currentKey = getGoogleMapsApiKey()
  if (currentKey) {
    billingCheckCache.set(currentKey, false)
    writePersistedBillingCheck(currentKey, false)
  }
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
      const hasDirect = window.localStorage.getItem(GOOGLE_MAPS_KEY_STORAGE)
      // Respect explicit empty string saved when Admin removes the key
      if (hasDirect !== null) return hasDirect.trim()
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
  let prev = ''
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const storedRaw = window.localStorage.getItem(GOOGLE_MAPS_KEY_STORAGE)
      prev = (storedRaw || '').trim()
      if (storedRaw === null || prev !== cleaned) {
        changed = prev !== cleaned
        // Store explicit empty string when cleared so stale config caches don't revive a removed key
        window.localStorage.setItem(GOOGLE_MAPS_KEY_STORAGE, cleaned)
      }
      if (!cleaned) {
        const adminRaw = window.localStorage.getItem(ADMIN_CFG_STORAGE)
        if (adminRaw) {
          const parsed = JSON.parse(adminRaw)
          if (parsed?.systemSettings?.mapFirebase?.googleMapsApiKey) {
            parsed.systemSettings.mapFirebase.googleMapsApiKey = ''
            window.localStorage.setItem(ADMIN_CFG_STORAGE, JSON.stringify(parsed))
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  // Only reset SDK/billing cache when the API key actually changed — NOT on every Supabase poll!
  if (changed) {
    sdkPromise = null
    sdkLoadedKey = ''
    sdkAuthFailed = false
    if (prev) {
      billingCheckCache.delete(prev)
      clearPersistedBillingCheck(prev)
    }
    if (cleaned) {
      billingCheckCache.delete(cleaned)
      clearPersistedBillingCheck(cleaned)
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('saiseva_gmap_key_updated'))
    }
  }
}

export async function syncGoogleMapsKeyFromSupabase() {
  if (supabaseKeySyncStarted) return getGoogleMapsApiKey()
  supabaseKeySyncStarted = true
  try {
    const { data } = await supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'admin_panel_config')
      .maybeSingle()
    if (data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value
      const k = String(parsed?.systemSettings?.mapFirebase?.googleMapsApiKey || '').trim()
      saveGoogleMapsApiKey(k)
      return k
    }
  } catch {
    // ignore
  }
  return getGoogleMapsApiKey()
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
