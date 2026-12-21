const GOOGLE_MAPS_KEY_STORAGE = 'saiseva_google_maps_api_key'
const ADMIN_CFG_STORAGE = 'sai_seva_admin_panel_config_v2'

let sdkPromise = null
let sdkLoadedKey = ''
let sdkAuthFailed = false

function cleanPin(s) {
  return String(s || '')
    .replace(/\s*[-–,]?\s*\b\d{6}\b/g, '')
    .replace(/,\s*,+/g, ',')
    .replace(/^[,\s]+|[,\s]+$/g, '')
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
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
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
  }
}

export function loadGoogleMapsSdk(explicitKey) {
  const key = String(explicitKey || getGoogleMapsApiKey() || '').trim()
  if (!key || typeof window === 'undefined' || sdkAuthFailed) {
    return Promise.resolve(null)
  }
  if (window.google?.maps?.places && sdkLoadedKey === key) {
    return Promise.resolve(window.google)
  }
  if (sdkPromise && sdkLoadedKey === key) {
    return sdkPromise
  }

  sdkLoadedKey = key
  sdkAuthFailed = false

  window.gm_authFailure = () => {
    sdkAuthFailed = true
    sdkPromise = null
  }

  sdkPromise = new Promise((resolve) => {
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

  return sdkPromise
}

export async function searchGooglePlacesIndia(query, explicitKey) {
  const g = await loadGoogleMapsSdk(explicitKey)
  if (!g?.maps?.places || sdkAuthFailed) return []

  const q = String(query || '').trim()
  if (q.length < 2) return []

  const dummyDiv = document.createElement('div')
  const placesSvc = new g.maps.places.PlacesService(dummyDiv)
  const autoSvc = new g.maps.places.AutocompleteService()

  const hospitalQuery = /hospital|clinic|aiims|medical|health|nursing/i.test(q)
    ? `${q}, India`
    : `${q} hospital, India`

  const [textHospResults, autoResults] = await Promise.all([
    new Promise((res) => {
      placesSvc.textSearch({ query: hospitalQuery, region: 'in' }, (results, status) => {
        if (status === g.maps.places.PlacesServiceStatus.OK && Array.isArray(results)) {
          res(results)
        } else {
          res([])
        }
      })
    }),
    new Promise((res) => {
      autoSvc.getPlacePredictions(
        { input: q, componentRestrictions: { country: 'in' } },
        (preds, status) => {
          if (status === g.maps.places.PlacesServiceStatus.OK && Array.isArray(preds)) {
            res(preds)
          } else {
            res([])
          }
        }
      )
    }),
  ])

  const out = []
  textHospResults.slice(0, 15).forEach((r) => {
    const loc = r?.geometry?.location
    const name = cleanPin(r?.name || '')
    const addr = cleanPin(r?.formatted_address || '').replace(/,?\s*India$/i, '')
    if (!name) return
    out.push({
      name,
      area: addr,
      city: '',
      state: '',
      isHospital: true,
      placeId: r.place_id,
      lat: loc ? Number(loc.lat()) : undefined,
      lng: loc ? Number(loc.lng()) : undefined,
    })
  })

  autoResults.slice(0, 10).forEach((p) => {
    const main = cleanPin(p?.structured_formatting?.main_text || p?.description || '')
    const sec = cleanPin(p?.structured_formatting?.secondary_text || '').replace(/,?\s*India$/i, '')
    const isHosp =
      (Array.isArray(p.types) && (p.types.includes('hospital') || p.types.includes('doctor') || p.types.includes('health'))) ||
      /hospital|clinic|aiims|medical|health|nursing|care/i.test(`${main} ${sec}`)
    if (!main) return
    out.push({
      name: isHosp ? main : '',
      area: isHosp ? sec : [main, sec].filter(Boolean).join(', '),
      city: '',
      state: '',
      isHospital: isHosp,
      placeId: p.place_id,
    })
  })

  return out
}

export async function resolveGooglePlaceCoords(placeId, explicitKey) {
  if (!placeId) return null
  const g = await loadGoogleMapsSdk(explicitKey)
  if (!g?.maps?.places || sdkAuthFailed) return null
  const svc = new g.maps.places.PlacesService(document.createElement('div'))
  return new Promise((res) => {
    svc.getDetails({ placeId, fields: ['geometry', 'name', 'formatted_address'] }, (place, status) => {
      const loc = place?.geometry?.location
      if (status === g.maps.places.PlacesServiceStatus.OK && loc) {
        res({ lat: Number(loc.lat()), lng: Number(loc.lng()) })
      } else {
        res(null)
      }
    })
  })
}
