import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Building2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Flag,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Siren,
  User,
  WifiOff,
  X,
} from 'lucide-react'
import { AmbulanceIllustration } from './BrandAssets'
import {
  fetchGoogleRouteV2,
  getGoogleMapsApiKey,
  isGoogleMapsAuthFailed,
  loadGoogleMapsSdk,
  markGoogleMapsAuthFailed,
  syncGoogleMapsKeyFromSupabase,
} from '../utils/googleMapsLoader'

const AMBULANCE_MARKER_SVG =
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="38" height="26" viewBox="0 0 38 26"><rect x="1" y="2" width="36" height="22" rx="6" fill="#ffffff" stroke="#16a34a" stroke-width="2"/><rect x="4" y="15" width="22" height="5" rx="1.5" fill="#d9f91b"/><rect x="14" y="5" width="3" height="9" rx="1" fill="#ef4444"/><rect x="11" y="8" width="9" height="3" rx="1" fill="#ef4444"/><circle cx="31" cy="7" r="2.5" fill="#22c55e"/></svg>'
  )

const KNOWN_PLACE_COORDS = [
  { match: 'bombay hospital', lat: 22.7533, lng: 75.8937 },
  { match: 'my hospital', lat: 22.7145, lng: 75.8812 },
  { match: 'maharaja yeshwantrao', lat: 22.7145, lng: 75.8812 },
  { match: 'apollo', lat: 22.7351, lng: 75.8902 },
  { match: 'chl', lat: 22.7351, lng: 75.8902 },
  { match: 'civil hospital', lat: 22.7077, lng: 75.8758 },
  { match: 'medanta', lat: 22.7787, lng: 75.8266 },
  { match: 'sai rehab', lat: 22.7532, lng: 75.8937 },
  { match: 'vijay nagar', lat: 22.7533, lng: 75.8937 },
  { match: 'rajwada', lat: 22.7186, lng: 75.8557 },
  { match: 'palasia', lat: 22.7244, lng: 75.8839 },
  { match: 'indore', lat: 22.7196, lng: 75.8577 },
  { match: 'bhopal', lat: 23.2599, lng: 77.4126 },
  { match: 'ujjain', lat: 23.1765, lng: 75.7885 },
  { match: 'dewas', lat: 22.9676, lng: 76.0534 },
  { match: 'delhi', lat: 28.6139, lng: 77.2090 },
  { match: 'mumbai', lat: 19.0760, lng: 72.8777 },
  { match: 'pune', lat: 18.5204, lng: 73.8567 },
  { match: 'bengaluru', lat: 12.9716, lng: 77.5946 },
  { match: 'hyderabad', lat: 17.3850, lng: 78.4867 },
  { match: 'chennai', lat: 13.0827, lng: 80.2707 },
  { match: 'kolkata', lat: 22.5726, lng: 88.3639 },
  { match: 'jaipur', lat: 26.9124, lng: 75.7873 },
  { match: 'lucknow', lat: 26.8467, lng: 80.9462 },
  { match: 'ahmedabad', lat: 23.0225, lng: 72.5714 },
  { match: 'nagpur', lat: 21.1458, lng: 79.0882 },
  { match: 'surat', lat: 21.1702, lng: 72.8311 },
  { match: 'patna', lat: 25.5941, lng: 85.1376 },
  { match: 'bhubaneswar', lat: 20.2961, lng: 85.8245 },
  { match: 'bhuvneshwar', lat: 20.2961, lng: 85.8245 },
  { match: 'bhubaneshwar', lat: 20.2961, lng: 85.8245 },
  { match: 'patia', lat: 20.3605, lng: 85.8248 },
  { match: 'khandagiri', lat: 20.2661, lng: 85.7832 },
  { match: 'saheed nagar', lat: 20.2887, lng: 85.8488 },
  { match: 'capital hospital', lat: 20.2601, lng: 85.8227 },
  { match: 'kims', lat: 20.3533, lng: 85.8141 },
  { match: 'sum hospital', lat: 20.2835, lng: 85.7697 },
  { match: 'health village', lat: 20.2938, lng: 85.8145 },
  { match: 'ankura', lat: 20.2584, lng: 85.8292 },
  { match: 'manipal', lat: 20.2611, lng: 85.7815 },
  { match: 'amri', lat: 20.2611, lng: 85.7815 },
]

export function parseOrLookupLocalCoords(label, fallback = { lat: 22.7196, lng: 75.8577 }) {
  const s = String(label || '').trim()
  const coordMatch = s.match(/(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/)
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1])
    const lng = parseFloat(coordMatch[2])
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85) {
      return { lat, lng, exact: true }
    }
  }
  const lower = s.toLowerCase()
  for (const entry of KNOWN_PLACE_COORDS) {
    if (lower.includes(entry.match)) {
      return { lat: entry.lat, lng: entry.lng, exact: true }
    }
  }
  return { ...fallback, exact: false }
}

function latLngToWorld(lat, lng, zoom) {
  const scale = 256 * Math.pow(2, zoom)
  const clampedLat = Math.max(-85, Math.min(85, lat))
  const sinLat = Math.sin((clampedLat * Math.PI) / 180)
  const x = ((lng + 180) / 360) * scale
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale
  return { x, y }
}

export function calcRoadKm(a, b) {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  const straight = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
  return Math.max(1.2, Math.round(straight * 1.22 * 10) / 10)
}

const NEARBY_FROM_AMBULANCES = [
  { id: 'AMB-01', dx: -34, dy: -22, ax: 7, ay: 4, speed: 0.24, phase: 0.0, eta: '2m' },
  { id: 'AMB-02', dx: 36, dy: -26, ax: 6, ay: 6, speed: 0.20, phase: 1.1, eta: '3m' },
  { id: 'AMB-03', dx: -44, dy: 14, ax: 5, ay: 7, speed: 0.22, phase: 2.2, eta: '4m' },
  { id: 'AMB-04', dx: 28, dy: 24, ax: 8, ay: 4, speed: 0.26, phase: 3.1, eta: '2m' },
  { id: 'AMB-05', dx: 4, dy: -38, ax: 9, ay: 3, speed: 0.19, phase: 4.0, eta: '5m' },
  { id: 'AMB-06', dx: -16, dy: 34, ax: 6, ay: 5, speed: 0.25, phase: 5.0, eta: '3m' },
  { id: 'AMB-07', dx: 48, dy: 2, ax: 5, ay: 8, speed: 0.21, phase: 5.8, eta: '6m' },
]

function computeNearbyAmbulancePositions(
  anchorX,
  anchorY,
  tick,
  width,
  height,
  minPadX = 20,
  minTop = 26,
  minBottom = 40
) {
  return NEARBY_FROM_AMBULANCES.map((a) => {
    const rawX = anchorX + a.dx + Math.sin(tick * a.speed + a.phase) * a.ax
    const rawY = anchorY + a.dy + Math.cos(tick * a.speed + a.phase) * a.ay
    const x = Math.max(minPadX, Math.min(width - minPadX, rawX))
    const y = Math.max(minTop, Math.min(height - minBottom, rawY))
    const vx = Math.cos(tick * a.speed + a.phase) * a.ax * a.speed
    return { ...a, x, y, facingLeft: vx < 0 }
  })
}

/**
 * Real Google Road Map Tiles + Blue Route + Animated Moving Ambulance from FROM -> TO.
 * Uses pointer-events-none on tiles so mobile touch scrolling stays 100% smooth.
 */
export function GoogleLiveAmbulanceMap({
  pickup = 'Indore, Madhya Pradesh',
  drop = 'Bombay Hospital, Indore',
  fromCoordsOverride = null,
  toCoordsOverride = null,
  driverLiveCoords = null,
  showNearbySwarm = true,
  onRouteMetrics = null,
  onDetectGps = null,
  animateLoop = true,
  progress = 0.45,
  heightClass = 'h-56 sm:h-64',
  homeMode = false,
}) {
  const hasDrop = Boolean(String(drop || '').trim())
  const dropShortName = String(drop || '').split(',')[0].trim()
  const [mapMode, setMapMode] = useState('route') // 'route' | 'gmap'
  const [zoomOffset, setZoomOffset] = useState(0)
  const [sdkReady, setSdkReady] = useState(false)
  const [googleRouteStats, setGoogleRouteStats] = useState(null)
  const gMapDivRef = useRef(null)
  const gLiveDriverMarkerRef = useRef(null)
  const [apiKey, setApiKey] = useState(() => getGoogleMapsApiKey())

  useEffect(() => {
    const refresh = () => {
      if (isGoogleMapsAuthFailed()) setSdkReady(false)
      setApiKey(getGoogleMapsApiKey())
    }
    const onAuthFail = () => setSdkReady(false)
    window.addEventListener('saiseva_gmap_key_updated', refresh)
    window.addEventListener('saiseva_gmap_auth_failed', onAuthFail)
    syncGoogleMapsKeyFromSupabase().then((k) => {
      setApiKey(k || '')
    })
    return () => {
      window.removeEventListener('saiseva_gmap_key_updated', refresh)
      window.removeEventListener('saiseva_gmap_auth_failed', onAuthFail)
    }
  }, [])

  // Auto-detect Google Maps "Oops! Something went wrong." (.gm-err-container) and hide cleanly to fallback map
  useEffect(() => {
    const el = gMapDivRef.current
    if (!el || !sdkReady) return
    const checkErr = () => {
      if (el.querySelector('.gm-err-container')) {
        markGoogleMapsAuthFailed()
        setSdkReady(false)
      }
    }
    checkErr()
    const obs = new MutationObserver(checkErr)
    obs.observe(el, { childList: true, subtree: true })
    const timer = window.setTimeout(checkErr, 1500)
    return () => {
      obs.disconnect()
      window.clearTimeout(timer)
    }
  }, [sdkReady])

  const [fromCoords, setFromCoords] = useState(() =>
    fromCoordsOverride
      ? { ...fromCoordsOverride, exact: true }
      : parseOrLookupLocalCoords(pickup, { lat: 22.7196, lng: 75.8577 })
  )
  const [toCoords, setToCoords] = useState(() =>
    toCoordsOverride
      ? { ...toCoordsOverride, exact: true }
      : parseOrLookupLocalCoords(drop, { lat: 22.7533, lng: 75.8937 })
  )
  const [loopProgress, setLoopProgress] = useState(0.08)
  const [patrolTick, setPatrolTick] = useState(0)

  // Activate official Google Maps JS SDK + Routes API v2 + 7 patrolling ambulances near FROM
  useEffect(() => {
    if (!apiKey || isGoogleMapsAuthFailed()) {
      setSdkReady(false)
      setGoogleRouteStats(null)
      return
    }
    let active = true
    let patrolTimer = null
    loadGoogleMapsSdk(apiKey).then((g) => {
      if (!active || !g?.maps || !gMapDivRef.current) {
        if (active) setSdkReady(false)
        return
      }
      try {
        const map = new g.maps.Map(gMapDivRef.current, {
          center: { lat: fromCoords.lat, lng: fromCoords.lng },
          zoom: hasDrop ? 13 : 15,
          disableDefaultUI: false,
          mapTypeControl: false,
          streetViewControl: false,
          gestureHandling: 'cooperative',
        })

        // Marker A (Customer FROM)
        new g.maps.Marker({
          position: { lat: fromCoords.lat, lng: fromCoords.lng },
          map,
          label: { text: 'A', color: '#ffffff', fontWeight: 'bold' },
          title: pickup || 'Pickup (FROM)',
        })

        const ambIcon = {
          url: AMBULANCE_MARKER_SVG,
          scaledSize: new g.maps.Size(36, 26),
          anchor: new g.maps.Point(18, 13),
        }

        // Dedicated live assigned Driver marker when tracking an active booking
        if (!showNearbySwarm) {
          const initPos =
            driverLiveCoords?.lat && driverLiveCoords?.lng
              ? { lat: driverLiveCoords.lat, lng: driverLiveCoords.lng }
              : {
                  lat: fromCoords.lat + (toCoords.lat - fromCoords.lat) * Math.max(0, Math.min(1, progress)),
                  lng: fromCoords.lng + (toCoords.lng - fromCoords.lng) * Math.max(0, Math.min(1, progress)),
                }
          gLiveDriverMarkerRef.current = new g.maps.Marker({
            position: initPos,
            map,
            icon: ambIcon,
            title: 'Assigned Live Ambulance',
            zIndex: 999,
          })
        }

        // 7 patrolling Ambulance markers near Customer FROM (only while browsing/searching)
        const nearbyMarkers = showNearbySwarm
          ? NEARBY_FROM_AMBULANCES.map((a, idx) => {
              const baseDLat = a.dy * -0.00018
              const baseDLng = a.dx * 0.00018
              const marker = new g.maps.Marker({
                position: { lat: fromCoords.lat + baseDLat, lng: fromCoords.lng + baseDLng },
                map,
                icon: ambIcon,
                title: `Ambulance ${idx + 1} (Nearby FROM)`,
              })
              return { a, baseDLat, baseDLng, marker }
            })
          : []

        let step = 0
        if (nearbyMarkers.length > 0) {
          patrolTimer = window.setInterval(() => {
            step = (step + 1) % 10000
            nearbyMarkers.forEach(({ a, baseDLat, baseDLng, marker }) => {
              marker.setPosition({
                lat: fromCoords.lat + baseDLat + Math.cos(step * a.speed + a.phase) * 0.0009,
                lng: fromCoords.lng + baseDLng + Math.sin(step * a.speed + a.phase) * 0.0009,
              })
            })
          }, 550)
        }

        if (hasDrop) {
          const dropMarker = new g.maps.Marker({
            position: { lat: toCoords.lat, lng: toCoords.lng },
            map,
            label: { text: 'B', color: '#ffffff', fontWeight: 'bold' },
            title: drop,
          })
          const info = new g.maps.InfoWindow({
            content: `<div style="font-size:12px;font-weight:700;color:#0f172a;max-width:210px;line-height:1.35;">${String(
              drop
            ).replace(/</g, '&lt;')}</div>`,
          })
          dropMarker.addListener('click', () => info.open(map, dropMarker))

          const bounds = new g.maps.LatLngBounds()
          bounds.extend({ lat: fromCoords.lat, lng: fromCoords.lng })
          bounds.extend({ lat: toCoords.lat, lng: toCoords.lng })
          map.fitBounds(bounds, { top: 38, right: 28, bottom: 42, left: 28 })

          fetchGoogleRouteV2(fromCoords, toCoords, apiKey).then((rt) => {
            if (!active || !rt) return
            setGoogleRouteStats({ km: rt.km, min: rt.min })
            const polyPath =
              rt.path.length >= 2
                ? rt.path
                : [
                    { lat: fromCoords.lat, lng: fromCoords.lng },
                    { lat: toCoords.lat, lng: toCoords.lng },
                  ]
            new g.maps.Polyline({
              path: polyPath,
              geodesic: true,
              strokeColor: '#2563EB',
              strokeOpacity: 0.9,
              strokeWeight: 5,
              map,
            })
          })
        } else {
          setGoogleRouteStats(null)
        }

        setSdkReady(true)
      } catch {
        setSdkReady(false)
      }
    })
    return () => {
      active = false
      gLiveDriverMarkerRef.current = null
      if (patrolTimer) window.clearInterval(patrolTimer)
    }
  }, [apiKey, fromCoords.lat, fromCoords.lng, toCoords.lat, toCoords.lng, pickup, drop, hasDrop, showNearbySwarm])

  // Smoothly update assigned Driver's live marker position & report distance/ETA metrics
  useEffect(() => {
    const activeDrvPos =
      driverLiveCoords?.lat && driverLiveCoords?.lng
        ? { lat: Number(driverLiveCoords.lat), lng: Number(driverLiveCoords.lng) }
        : {
            lat: fromCoords.lat + (toCoords.lat - fromCoords.lat) * Math.max(0, Math.min(1, progress)),
            lng: fromCoords.lng + (toCoords.lng - fromCoords.lng) * Math.max(0, Math.min(1, progress)),
          }
    if (gLiveDriverMarkerRef.current) {
      try {
        gLiveDriverMarkerRef.current.setPosition(activeDrvPos)
      } catch {
        // ignore
      }
    }
    if (typeof onRouteMetrics === 'function') {
      const drvToPickupKm = calcRoadKm(activeDrvPos, fromCoords)
      const drvToPickupEtaMin = Math.max(1, Math.round(drvToPickupKm * 2.4))
      const totalTripKm = googleRouteStats?.km || (hasDrop ? calcRoadKm(fromCoords, toCoords) : 0)
      const totalTripMin = googleRouteStats?.min || Math.max(4, Math.round(totalTripKm * 2.6))
      onRouteMetrics({
        driverToPickupKm: drvToPickupKm,
        driverToPickupEtaMin: drvToPickupEtaMin,
        pickupToDropKm: totalTripKm,
        pickupToDropMin: totalTripMin,
      })
    }
  }, [
    driverLiveCoords?.lat,
    driverLiveCoords?.lng,
    progress,
    fromCoords.lat,
    fromCoords.lng,
    toCoords.lat,
    toCoords.lng,
    googleRouteStats?.km,
    googleRouteStats?.min,
    hasDrop,
    onRouteMetrics,
  ])

  useEffect(() => {
    const patrolTimer = window.setInterval(() => {
      setPatrolTick((t) => (t + 1) % 10000)
    }, 250)
    return () => window.clearInterval(patrolTimer)
  }, [])

  useEffect(() => {
    if (fromCoordsOverride?.lat && fromCoordsOverride?.lng) {
      setFromCoords({ lat: fromCoordsOverride.lat, lng: fromCoordsOverride.lng, exact: true })
      return
    }
    const localFrom = parseOrLookupLocalCoords(pickup, { lat: 22.7196, lng: 75.8577 })
    setFromCoords(localFrom)
    if (localFrom.exact || !pickup) return
    let active = true
    fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(
        pickup
      )}&countryCode=IND&maxLocations=1&f=json`
    )
      .then((r) => r.json())
      .then((data) => {
        const loc = data?.candidates?.[0]?.location
        if (active && Number.isFinite(Number(loc?.y)) && Number.isFinite(Number(loc?.x))) {
          setFromCoords({ lat: Number(loc.y), lng: Number(loc.x), exact: true })
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [pickup, fromCoordsOverride])

  useEffect(() => {
    if (toCoordsOverride?.lat && toCoordsOverride?.lng) {
      setToCoords({ lat: toCoordsOverride.lat, lng: toCoordsOverride.lng, exact: true })
      return
    }
    const localTo = parseOrLookupLocalCoords(drop, { lat: 22.7533, lng: 75.8937 })
    setToCoords(localTo)
    if (localTo.exact || !drop) return
    let active = true
    fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(
        drop
      )}&countryCode=IND&maxLocations=1&f=json`
    )
      .then((r) => r.json())
      .then((data) => {
        const loc = data?.candidates?.[0]?.location
        if (active && Number.isFinite(Number(loc?.y)) && Number.isFinite(Number(loc?.x))) {
          setToCoords({ lat: Number(loc.y), lng: Number(loc.x), exact: true })
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [drop, toCoordsOverride])

  useEffect(() => {
    if (!animateLoop) return
    const timer = window.setInterval(() => {
      setLoopProgress((p) => (p >= 0.98 ? 0.04 : +(p + 0.025).toFixed(3)))
    }, 120)
    return () => window.clearInterval(timer)
  }, [animateLoop])

  const activeT = animateLoop ? loopProgress : Math.max(0.03, Math.min(0.97, progress))

  const mapBox = useMemo(() => {
    const W = 400
    const H = 240
    const pad = 44
    const singlePointFocus = homeMode && !hasDrop
    let chosenZoom = singlePointFocus ? 14 : 12
    if (!singlePointFocus) {
      for (let z = 14; z >= 4; z--) {
        const wf = latLngToWorld(fromCoords.lat, fromCoords.lng, z)
        const wt = latLngToWorld(toCoords.lat, toCoords.lng, z)
        if (Math.abs(wf.x - wt.x) <= W - pad * 2 && Math.abs(wf.y - wt.y) <= H - pad * 2) {
          chosenZoom = z
          break
        }
      }
    }

    chosenZoom = Math.max(10, Math.min(17, chosenZoom + zoomOffset))
    const wf = latLngToWorld(fromCoords.lat, fromCoords.lng, chosenZoom)
    const wt = latLngToWorld(toCoords.lat, toCoords.lng, chosenZoom)
    const cx = singlePointFocus ? wf.x : (wf.x + wt.x) / 2
    const cy = singlePointFocus ? wf.y : (wf.y + wt.y) / 2

    const fromPx = { x: wf.x - cx + W / 2, y: wf.y - cy + H / 2 }
    const toPx = singlePointFocus
      ? fromPx
      : { x: wt.x - cx + W / 2, y: wt.y - cy + H / 2 }

    // Control point for gentle curved road path
    const midX = (fromPx.x + toPx.x) / 2
    const midY = (fromPx.y + toPx.y) / 2
    const dx = toPx.x - fromPx.x
    const dy = toPx.y - fromPx.y
    const ctrl = { x: midX - dy * 0.16, y: midY + dx * 0.16 }

    // Tile grid covering W x H
    const leftWorld = cx - W / 2
    const topWorld = cy - H / 2
    const minTx = Math.floor(leftWorld / 256)
    const maxTx = Math.floor((cx + W / 2) / 256)
    const minTy = Math.floor(topWorld / 256)
    const maxTy = Math.floor((cy + H / 2) / 256)
    const maxTileIdx = Math.pow(2, chosenZoom) - 1

    const tiles = []
    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        if (ty < 0 || ty > maxTileIdx) continue
        const wrapTx = ((tx % (maxTileIdx + 1)) + (maxTileIdx + 1)) % (maxTileIdx + 1)
        tiles.push({
          key: `${chosenZoom}-${tx}-${ty}`,
          xPx: tx * 256 - leftWorld,
          yPx: ty * 256 - topWorld,
          src: `https://mt1.google.com/vt/lyrs=m&x=${wrapTx}&y=${ty}&z=${chosenZoom}`,
          fallbackSrc: `https://tile.openstreetmap.org/${chosenZoom}/${wrapTx}/${ty}.png`,
        })
      }
    }

    return { W, H, fromPx, toPx, ctrl, tiles }
  }, [fromCoords, toCoords, homeMode, hasDrop, zoomOffset])

  const calcKm = useMemo(() => calcRoadKm(fromCoords, toCoords), [fromCoords, toCoords])
  const roadKm = googleRouteStats?.km || calcKm
  const etaMin = googleRouteStats?.min || Math.max(4, Math.round((roadKm / 40) * 60))
  const nearbyFromAmbulances = useMemo(
    () =>
      computeNearbyAmbulancePositions(
        mapBox.fromPx.x,
        mapBox.fromPx.y,
        patrolTick,
        mapBox.W,
        mapBox.H,
        20,
        28,
        42
      ),
    [mapBox.fromPx.x, mapBox.fromPx.y, mapBox.W, mapBox.H, patrolTick]
  )

  // Interpolate ambulance along quadratic bezier from FROM -> TO
  const u = 1 - activeT
  const ambX =
    u * u * mapBox.fromPx.x + 2 * u * activeT * mapBox.ctrl.x + activeT * activeT * mapBox.toPx.x
  const ambY =
    u * u * mapBox.fromPx.y + 2 * u * activeT * mapBox.ctrl.y + activeT * activeT * mapBox.toPx.y
  const facingLeft = mapBox.toPx.x < mapBox.fromPx.x

  return (
    <div
      className={`w-full max-w-full min-w-0 bg-white overflow-hidden ${
        homeMode ? 'rounded-2xl border border-slate-200 shadow-xs' : 'rounded-2xl border border-slate-200 shadow-sm'
      }`}
    >
      {!homeMode && (
        <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="w-2.5 h-2.5 rounded-full bg-lime-300 animate-pulse shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold text-lime-300 uppercase tracking-wider truncate">
                Google Map Route • Ambulance Live Dispatch
              </div>
              <div className="text-[11px] font-semibold truncate text-slate-100">
                {pickup || 'Pickup'} → {drop || 'Destination'}
              </div>
            </div>
          </div>
          <span className="px-2 py-1 rounded-lg bg-white/15 text-lime-300 text-[11px] font-extrabold shrink-0 whitespace-nowrap">
            {roadKm} km • {etaMin} min
          </span>
        </div>
      )}

      <div className={`relative w-full ${heightClass} bg-[#E5E7EB] overflow-hidden select-none`}>
        {/* Always mounted with full dimensions so Google Maps JS SDK initializes cleanly */}
        <div
          ref={gMapDivRef}
          className={`absolute inset-0 w-full h-full ${
            sdkReady ? 'z-10 opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />
        {!sdkReady && mapMode === 'gmap' ? (
          <iframe
            title="Live Google Map"
            src={
              hasDrop && String(pickup || '').trim()
                ? `https://maps.google.com/maps?saddr=${encodeURIComponent(
                    String(pickup).trim()
                  )}&daddr=${encodeURIComponent(String(drop).trim())}&output=embed`
                : `https://maps.google.com/maps?q=${encodeURIComponent(
                    String(drop || pickup || 'Bhubaneswar, India').trim()
                  )}&output=embed`
            }
            className="w-full h-full border-0 block"
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : !sdkReady ? (
          <div className="absolute inset-0 pointer-events-none">
            {/* Real Google Map Road Tiles with OpenStreetMap fallback */}
            <div className="absolute inset-0">
              {mapBox.tiles.map((t) => (
                <img
                  key={t.key}
                  src={t.src}
                  alt=""
                  draggable={false}
                  onError={(e) => {
                    if (!e.currentTarget.dataset.fb) {
                      e.currentTarget.dataset.fb = '1'
                      e.currentTarget.src = t.fallbackSrc
                    }
                  }}
                  className="absolute max-w-none block"
                  style={{
                    left: `${(t.xPx / mapBox.W) * 100}%`,
                    top: `${(t.yPx / mapBox.H) * 100}%`,
                    width: `${(256 / mapBox.W) * 100}%`,
                    height: `${(256 / mapBox.H) * 100}%`,
                  }}
                />
              ))}
            </div>

            {/* Route Path + A/B Markers + Hospital Badges */}
            <svg viewBox={`0 0 ${mapBox.W} ${mapBox.H}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
              {/* Nearby Hospital H Badges around pickup area */}
              <g transform={`translate(${Math.max(24, mapBox.fromPx.x - 95)}, ${Math.max(36, mapBox.fromPx.y - 30)})`}>
                <circle r="10" fill="#F472B6" stroke="#FFFFFF" strokeWidth="1.8" />
                <text y="3.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFFFFF">
                  H
                </text>
              </g>
              <g transform={`translate(${Math.min(mapBox.W - 24, mapBox.fromPx.x + 110)}, ${Math.max(40, mapBox.fromPx.y - 45)})`}>
                <circle r="9" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.8" />
                <text y="3" textAnchor="middle" fontSize="9" fontWeight="900" fill="#FFFFFF">
                  H
                </text>
              </g>

              {(!homeMode || hasDrop) && (
                <>
                  <path
                    d={`M ${mapBox.fromPx.x.toFixed(1)} ${mapBox.fromPx.y.toFixed(1)} Q ${mapBox.ctrl.x.toFixed(1)} ${mapBox.ctrl.y.toFixed(1)} ${mapBox.toPx.x.toFixed(1)} ${mapBox.toPx.y.toFixed(1)}`}
                    fill="none"
                    stroke="#1E40AF"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeOpacity="0.28"
                  />
                  <path
                    d={`M ${mapBox.fromPx.x.toFixed(1)} ${mapBox.fromPx.y.toFixed(1)} Q ${mapBox.ctrl.x.toFixed(1)} ${mapBox.ctrl.y.toFixed(1)} ${mapBox.toPx.x.toFixed(1)} ${mapBox.toPx.y.toFixed(1)}`}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="4.5"
                    strokeDasharray="8 6"
                    strokeLinecap="round"
                  />
                </>
              )}

              {/* FROM Green Marker */}
              <g transform={`translate(${mapBox.fromPx.x}, ${mapBox.fromPx.y})`}>
                <circle r="13" fill="#16A34A" fillOpacity="0.22" />
                <circle r="9" fill="#16A34A" stroke="#FFFFFF" strokeWidth="2.5" />
                <text y="3" textAnchor="middle" fontSize="9" fontWeight="900" fill="#FFFFFF">
                  A
                </text>
              </g>

              {/* TO Red Pin */}
              {(!homeMode || hasDrop) && (
                <g transform={`translate(${mapBox.toPx.x}, ${mapBox.toPx.y})`}>
                  <path
                    d="M0 -22 C-8 -22 -13 -16 -13 -9 C-13 -2 0 9 0 9 C0 9 13 -2 13 -9 C13 -16 8 -22 0 -22 Z"
                    fill="#DC2626"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <text y="-7" textAnchor="middle" fontSize="9" fontWeight="900" fill="#FFFFFF">
                    B
                  </text>
                </g>
              )}
            </svg>

            {/* Searched Hospital Name Callout near Pin B (below Pin B if near top buttons) */}
            {(!homeMode || hasDrop) && dropShortName && (
              <div
                className={`absolute -translate-x-1/2 px-2 py-0.5 rounded-md bg-white/95 border border-red-300 shadow text-[9px] font-extrabold text-red-700 max-w-[130px] truncate ${
                  (mapBox.toPx.y / mapBox.H) * 100 < 42 ? 'translate-y-2' : '-translate-y-full'
                }`}
                style={{
                  left: `${Math.max(20, Math.min(78, (mapBox.toPx.x / mapBox.W) * 100))}%`,
                  top:
                    (mapBox.toPx.y / mapBox.H) * 100 < 42
                      ? `${Math.min(72, (mapBox.toPx.y / mapBox.H) * 100 + 2)}%`
                      : `${Math.max(18, (mapBox.toPx.y / mapBox.H) * 100 - 9)}%`,
                }}
              >
                {dropShortName}
              </div>
            )}

            {/* 7 Always-On Nearby Ambulances patrolling around Customer FROM Location */}
            {nearbyFromAmbulances.map((amb) => (
              <div
                key={amb.id}
                data-nearby-ambulance={amb.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-200"
                style={{
                  left: `${(amb.x / mapBox.W) * 100}%`,
                  top: `${(amb.y / mapBox.H) * 100}%`,
                }}
              >
                <div className="relative bg-white/95 rounded-lg px-1 py-0.5 shadow-md border border-emerald-500/80 flex items-center justify-center">
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-green-500 border border-white" />
                  <div style={{ transform: amb.facingLeft ? 'scaleX(-1)' : 'none' }}>
                    <AmbulanceIllustration className="w-7 h-4" />
                  </div>
                </div>
              </div>
            ))}

            {/* Smoothly Animated Ambulance Photo Overlay gliding FROM -> TO */}
            {(!homeMode || hasDrop) && (
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-100"
                style={{
                  left: `${(ambX / mapBox.W) * 100}%`,
                  top: `${(ambY / mapBox.H) * 100}%`,
                }}
              >
                <div className="relative bg-white/95 rounded-xl px-1.5 py-0.5 shadow-lg border-2 border-emerald-600 flex items-center justify-center">
                  <div style={{ transform: facingLeft ? 'scaleX(-1)' : 'none' }}>
                    <AmbulanceIllustration className="w-11 h-7" sirenOn />
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* Top-Left Live Fleet Count Near FROM + Top-Right Google Map Live Toggle */}
        <div
          className={`pointer-events-none absolute left-2 z-20 px-2.5 py-1 rounded-full bg-slate-900/85 text-white text-[10px] font-extrabold shadow flex items-center gap-1.5 border border-white/15 ${
            homeMode ? 'top-3' : 'top-2'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-lime-400 animate-pulse" />
          <span>7 Ambulances Near FROM</span>
        </div>

        {!sdkReady && (
          <div
            className={`pointer-events-auto absolute right-2 z-20 flex flex-col items-end gap-1.5 ${
              homeMode ? 'top-3' : 'top-2'
            }`}
          >
            <button
              type="button"
              onClick={() => setMapMode((m) => (m === 'route' ? 'gmap' : 'route'))}
              className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shadow-md border cursor-pointer transition ${
                mapMode === 'gmap'
                  ? 'bg-slate-900 text-lime-300 border-slate-700'
                  : 'bg-white/95 hover:bg-white text-blue-700 border-blue-200'
              }`}
            >
              {mapMode === 'gmap' ? 'Route View' : 'Google Live'}
            </button>

            {homeMode && mapMode === 'route' && (
              <div className="flex flex-col bg-white/95 rounded-xl shadow-md border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setZoomOffset((z) => Math.min(3, z + 1))}
                  className="w-8 h-7 flex items-center justify-center text-slate-800 hover:bg-slate-100 cursor-pointer border-b border-slate-200"
                  aria-label="Zoom in"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomOffset((z) => Math.max(-2, z - 1))}
                  className="w-8 h-7 flex items-center justify-center text-slate-800 hover:bg-slate-100 cursor-pointer"
                  aria-label="Zoom out"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {homeMode && onDetectGps && (
              <button
                type="button"
                onClick={onDetectGps}
                className="w-8 h-8 rounded-full bg-white/95 hover:bg-white text-blue-700 shadow-md border border-slate-200 flex items-center justify-center cursor-pointer"
                title="Recenter to my GPS"
                aria-label="Recenter GPS"
              >
                <Crosshair className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Bottom Status Pills & WhatsApp Support */}
        {homeMode ? (
          <>
            {(hasDrop && (sdkReady || mapMode === 'route')) && (
              <div className="pointer-events-none absolute bottom-3 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 text-[10px] font-extrabold shadow border border-slate-200 max-w-[75%] truncate">
                {roadKm} km • {etaMin} min • {dropShortName}
              </div>
            )}
            <a
              href="https://wa.me/918658941501?text=Hi%20Sai%20Seva%20Ambulance%2C%20I%20need%20urgent%20ambulance%20booking"
              target="_blank"
              rel="noopener noreferrer"
              className="pointer-events-auto absolute bottom-3 right-3 z-20 w-11 h-11 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white shadow-lg flex items-center justify-center border-2 border-white transition"
              title="WhatsApp 24x7 Ambulance Support"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                <path d="M12 2a9.9 9.9 0 0 0-8.5 15l-1.3 4.7 4.8-1.3A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-2.8.8.8-2.7-.2-.3A8 8 0 1 1 12 20Zm4.4-5.9c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.6 6.6 0 0 1-3.2-2.8c-.2-.3.2-.3.6-1.1 0-.2 0-.4-.1-.5s-.6-1.4-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1 2.7s1.8 2.8 4.4 3.9c2.6 1.1 2.6.7 3 .7a2.6 2.6 0 0 0 1.8-1.3 2.1 2.1 0 0 0 .1-1.2c-.1-.1-.3-.2-.5-.3Z" />
              </svg>
            </a>
          </>
        ) : (
          <div className="pointer-events-none absolute bottom-2 left-2 right-2 z-20 flex items-center justify-between gap-2 text-[10px] font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 shadow border border-slate-200 truncate max-w-[48%]">
              A: {String(pickup || 'Pickup').slice(0, 26)}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white/95 text-red-700 shadow border border-slate-200 truncate max-w-[48%]">
              B: {String(drop || 'Hospital').slice(0, 26)}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Interactive Google Map showing Pickup -> Drop route cleanly without requiring an API key.
 */
export function GoogleMapRouteMap({
  pickup = '',
  drop = '',
  heightClass = 'h-56 sm:h-64',
  title = 'Live Route on Google Maps',
}) {
  const [interactive, setInteractive] = useState(false)
  const cleanPickup = String(pickup || '').trim()
  const cleanDrop = String(drop || '').trim()

  const embedUrl =
    cleanPickup && cleanDrop
      ? `https://maps.google.com/maps?saddr=${encodeURIComponent(cleanPickup)}&daddr=${encodeURIComponent(
          cleanDrop
        )}&output=embed`
      : `https://maps.google.com/maps?q=${encodeURIComponent(
          cleanPickup || cleanDrop || 'Indore, India'
        )}&output=embed`

  const toggleInteractive = () => setInteractive((v) => !v)

  return (
    <div className="w-full max-w-full min-w-0 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
      <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 text-xs min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <MapPin className="w-4 h-4 text-lime-300 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold text-lime-300 uppercase tracking-wider truncate">
              {title}
            </div>
            <div className="font-semibold truncate text-[11px] text-slate-100">
              {cleanPickup || 'Pickup'} → {cleanDrop || 'Drop'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleInteractive}
          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
        >
          <Navigation className="w-3 h-3" /> {interactive ? 'Lock Map' : 'In-App Directions'}
        </button>
      </div>

      <div className={`relative w-full ${heightClass} bg-slate-100`}>
        <iframe
          key={embedUrl}
          title={title}
          src={embedUrl}
          className={`w-full h-full border-0 block ${
            interactive ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          referrerPolicy="no-referrer-when-downgrade"
        />
        <button
          type="button"
          onClick={() => setInteractive((v) => !v)}
          className={`absolute bottom-2 left-2 z-10 px-2.5 py-1 rounded-lg text-[10px] font-extrabold shadow-md border cursor-pointer transition ${
            interactive
              ? 'bg-slate-900 text-lime-300 border-slate-700'
              : 'bg-white/95 text-slate-800 border-slate-200 hover:bg-white'
          }`}
        >
          {interactive ? 'Done Moving Map (Enable Page Scroll)' : 'Tap to Move Map'}
        </button>
      </div>
    </div>
  )
}

function formatOsrmStep(step) {
  const m = step?.maneuver || {}
  const type = String(m.type || 'continue').toLowerCase()
  const mod = String(m.modifier || '').toLowerCase()
  const road = String(step?.name || '').trim()
  const distM = Math.round(Number(step?.distance || 0))
  let label = 'Continue straight'
  if (type === 'depart') label = road ? `Start on ${road}` : 'Start towards destination'
  else if (type === 'arrive') label = 'Arrive at destination'
  else if (type === 'roundabout' || type === 'rotary') label = road ? `Take roundabout onto ${road}` : 'Take the roundabout'
  else if (type === 'turn' || type === 'end of road' || type === 'fork' || type === 'off ramp' || type === 'merge') {
    const dir = mod.includes('left') ? 'Turn left' : mod.includes('right') ? 'Turn right' : mod.includes('uturn') ? 'Make a U-turn' : 'Continue'
    label = road ? `${dir} onto ${road}` : dir
  } else if (road) {
    label = `Continue on ${road}`
  }
  return {
    instruction: label,
    distanceM: distM,
    type,
    modifier: mod,
  }
}

async function fetchOsrmNavigation(from, to) {
  if (!from?.lat || !from?.lng || !to?.lat || !to?.lng) return null
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 7000)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    const json = await res.json()
    const route = json?.routes?.[0]
    if (!route) return null
    const coords = Array.isArray(route?.geometry?.coordinates)
      ? route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }))
      : []
    const steps = (route?.legs?.[0]?.steps || [])
      .map(formatOsrmStep)
      .filter((s) => s.instruction)
    return {
      coords,
      distanceKm: Math.max(0.1, Math.round((Number(route.distance || 0) / 1000) * 10) / 10),
      etaMin: Math.max(1, Math.round(Number(route.duration || 60) / 60)),
      steps,
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function StepIcon({ type, modifier, className = 'w-5 h-5' }) {
  if (type === 'arrive') return <Flag className={className} />
  if (String(modifier || '').includes('left')) return <ArrowLeft className={className} />
  if (String(modifier || '').includes('right')) return <ArrowRight className={className} />
  return <ArrowUp className={className} />
}

/**
 * Full-screen in-app navigation modal with OSRM turn-by-turn road routing,
 * live moving ambulance marker on keyless Google road tiles, and embedded
 * Google Maps fallback — 100% inside the website/APK without external redirects.
 */
export function InAppNavigationModal({
  open = false,
  onClose,
  title = 'In-App Live Navigation',
  origin = '',
  destination = '',
  originLabel = '',
  destinationLabel = '',
  originCoords = null,
  destinationCoords = null,
  driverLiveCoords = null,
  distanceKm = null,
  etaMin = null,
  progress = 0.15,
  role = 'driver', // 'driver' | 'customer'
  gpsStatus = 'live', // 'live' | 'searching' | 'unavailable'
  isOffline = false,
  lastUpdatedAt = null,
  isInTrip = false,
}) {
  const [navTab, setNavTab] = useState('route') // 'route' | 'gmap'
  const [stepsExpanded, setStepsExpanded] = useState(false)
  const [navZoom, setNavZoom] = useState(14)
  const [followDriver, setFollowDriver] = useState(true)
  const [osrmRoute, setOsrmRoute] = useState(null)
  const [routeError, setRouteError] = useState(false)
  const lastOsrmFetchRef = useRef({ ts: 0, lat: 0, lng: 0, destKey: '' })
  const containerRef = useRef(null)
  const [boxSize, setBoxSize] = useState({ w: 420, h: 420 })

  const displayFrom = String(originLabel || origin || 'Current Location').trim()
  const displayTo = String(destinationLabel || destination || 'Destination').trim()

  const resolvedFrom = useMemo(() => {
    if (originCoords?.lat && originCoords?.lng) return originCoords
    if (driverLiveCoords?.lat && driverLiveCoords?.lng) return driverLiveCoords
    return parseOrLookupLocalCoords(origin || displayFrom, { lat: 20.2961, lng: 85.8245 })
  }, [originCoords?.lat, originCoords?.lng, driverLiveCoords?.lat, driverLiveCoords?.lng, origin, displayFrom])

  const resolvedTo = useMemo(() => {
    if (destinationCoords?.lat && destinationCoords?.lng) return destinationCoords
    return parseOrLookupLocalCoords(destination || displayTo, { lat: 20.2961, lng: 85.8245 })
  }, [destinationCoords?.lat, destinationCoords?.lng, destination, displayTo])

  // Track map container size for crisp tile + polyline projection
  useEffect(() => {
    if (!open || !containerRef.current) return
    const measure = () => {
      if (!containerRef.current) return
      const r = containerRef.current.getBoundingClientRect()
      if (r.width > 40 && r.height > 40) {
        setBoxSize({ w: Math.round(r.width), h: Math.round(r.height) })
      }
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro && containerRef.current) ro.observe(containerRef.current)
    window.addEventListener('resize', measure)
    return () => {
      if (ro) ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [open, navTab])

  // Fetch real OSRM road-by-road route + turn-by-turn steps (throttled: 12s or >40m move)
  useEffect(() => {
    if (!open) return
    const destKey = `${resolvedTo.lat.toFixed(4)},${resolvedTo.lng.toFixed(4)}`
    const prev = lastOsrmFetchRef.current
    const movedKm =
      prev.ts > 0 ? calcRoadKm({ lat: prev.lat, lng: prev.lng }, resolvedFrom) : 999
    if (prev.destKey === destKey && Date.now() - prev.ts < 12000 && movedKm < 0.05) {
      return
    }
    lastOsrmFetchRef.current = {
      ts: Date.now(),
      lat: resolvedFrom.lat,
      lng: resolvedFrom.lng,
      destKey,
    }
    let active = true
    fetchOsrmNavigation(resolvedFrom, resolvedTo).then((res) => {
      if (!active) return
      if (res) {
        setOsrmRoute(res)
        setRouteError(false)
      } else {
        setRouteError(true)
      }
    })
    return () => {
      active = false
    }
  }, [open, resolvedFrom.lat, resolvedFrom.lng, resolvedTo.lat, resolvedTo.lng])

  // Auto-fit zoom cleanly between Driver and Destination on open/dest change
  useEffect(() => {
    if (!open) return
    const km = osrmRoute?.distanceKm ?? distanceKm ?? calcRoadKm(resolvedFrom, resolvedTo)
    const ideal = km > 80 ? 8 : km > 35 ? 10 : km > 15 ? 11 : km > 6 ? 12 : km > 2.5 ? 13 : 14
    setNavZoom(ideal)
  }, [open, resolvedTo.lat, resolvedTo.lng, Boolean(osrmRoute?.distanceKm)])

  if (!open) return null

  const fallbackKm = calcRoadKm(resolvedFrom, resolvedTo)
  const activeKm = osrmRoute?.distanceKm ?? distanceKm ?? fallbackKm
  const activeEta = osrmRoute?.etaMin ?? etaMin ?? Math.max(2, Math.round(Number(activeKm || 1) * 2.4))
  const nextStep = osrmRoute?.steps?.[0] || null
  const upcomingSteps = (osrmRoute?.steps || []).slice(0, 8)

  const driverPt = driverLiveCoords?.lat && driverLiveCoords?.lng ? driverLiveCoords : resolvedFrom
  const centerCoord = followDriver
    ? {
        lat: (driverPt.lat * 0.58 + resolvedTo.lat * 0.42),
        lng: (driverPt.lng * 0.58 + resolvedTo.lng * 0.42),
      }
    : {
        lat: (resolvedFrom.lat + resolvedTo.lat) / 2,
        lng: (resolvedFrom.lng + resolvedTo.lng) / 2,
      }

  const centerWorld = latLngToWorld(centerCoord.lat, centerCoord.lng, navZoom)
  const toScreen = (lat, lng) => {
    const p = latLngToWorld(lat, lng, navZoom)
    return {
      x: p.x - centerWorld.x + boxSize.w / 2,
      y: p.y - centerWorld.y + boxSize.h / 2,
    }
  }

  const tileSize = 256
  const maxTile = Math.pow(2, navZoom)
  const startTX = Math.floor((centerWorld.x - boxSize.w / 2) / tileSize) - 1
  const endTX = Math.floor((centerWorld.x + boxSize.w / 2) / tileSize) + 1
  const startTY = Math.floor((centerWorld.y - boxSize.h / 2) / tileSize) - 1
  const endTY = Math.floor((centerWorld.y + boxSize.h / 2) / tileSize) + 1
  const tiles = []
  for (let ty = startTY; ty <= endTY; ty++) {
    if (ty < 0 || ty >= maxTile) continue
    for (let tx = startTX; tx <= endTX; tx++) {
      const wrappedTX = ((tx % maxTile) + maxTile) % maxTile
      tiles.push({
        key: `${navZoom}-${tx}-${ty}`,
        left: tx * tileSize - (centerWorld.x - boxSize.w / 2),
        top: ty * tileSize - (centerWorld.y - boxSize.h / 2),
        src: `https://mt1.google.com/vt/lyrs=m&x=${wrappedTX}&y=${ty}&z=${navZoom}`,
      })
    }
  }

  const polyPoints = (
    osrmRoute?.coords?.length >= 2 ? osrmRoute.coords : [driverPt, resolvedTo]
  )
    .map((c) => {
      const pt = toScreen(c.lat, c.lng)
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`
    })
    .join(' ')

  const driverScreen = toScreen(driverPt.lat, driverPt.lng)
  const destScreen = toScreen(resolvedTo.lat, resolvedTo.lng)

  const saddr = `${driverPt.lat},${driverPt.lng}`
  const daddr = `${resolvedTo.lat},${resolvedTo.lng}`
  const embedUrl = `https://maps.google.com/maps?saddr=${encodeURIComponent(
    saddr
  )}&daddr=${encodeURIComponent(daddr)}&output=embed`

  const syncAgeSec = lastUpdatedAt ? Math.max(0, Math.round((Date.now() - lastUpdatedAt) / 1000)) : null

  return (
    <div className="fixed inset-0 z-[9990] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl h-[100dvh] sm:h-[92dvh] sm:max-h-[820px] bg-white sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0">
              <Navigation className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-extrabold text-sm truncate">{title}</div>
              <div className="text-[10px] font-bold flex items-center gap-1.5 flex-wrap">
                {isOffline ? (
                  <span className="text-amber-300 flex items-center gap-1">
                    <WifiOff className="w-3 h-3" /> Weak/Offline • Last Location
                  </span>
                ) : gpsStatus === 'unavailable' ? (
                  <span className="text-amber-300">GPS Unavailable • Route Active</span>
                ) : gpsStatus === 'searching' ? (
                  <span className="text-sky-300">GPS Syncing...</span>
                ) : (
                  <span className="text-lime-300">
                    ● LIVE {role === 'customer' ? 'Driver Tracking' : 'Road Navigation'}
                    {syncAgeSec !== null ? ` • ${syncAgeSec}s ago` : ''}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
            aria-label="Close Navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Turn-by-Turn Google-Maps-Style Banner */}
        <div className="px-3.5 py-2.5 bg-emerald-700 text-white flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <StepIcon
                type={nextStep?.type}
                modifier={nextStep?.modifier}
                className="w-6 h-6 text-white"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider font-extrabold text-emerald-100">
                {role === 'customer'
                  ? `Driver is ~${activeEta} min away (${activeKm} km)`
                  : nextStep?.distanceM
                  ? `In ${nextStep.distanceM >= 1000 ? `${(nextStep.distanceM / 1000).toFixed(1)} km` : `${nextStep.distanceM} m`}`
                  : 'Follow highlighted road'}
              </div>
              <div className="font-display font-extrabold text-sm leading-tight truncate">
                {role === 'customer'
                  ? `Heading to ${displayTo}`
                  : nextStep?.instruction || `Head towards ${displayTo}`}
              </div>
            </div>
          </div>
          {upcomingSteps.length > 0 && (
            <button
              type="button"
              onClick={() => setStepsExpanded((v) => !v)}
              className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-[10px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              Steps
              {stepsExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Expandable Turn-by-Turn Road Steps List */}
        {stepsExpanded && upcomingSteps.length > 0 && (
          <div className="max-h-40 overflow-y-auto bg-emerald-950 text-white px-3.5 py-2 space-y-1.5 text-[11px] shrink-0 border-b border-emerald-800">
            {upcomingSteps.map((st, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 py-1 border-b border-emerald-900/80 last:border-0">
                <div className="flex items-center gap-2 min-w-0">
                  <StepIcon type={st.type} modifier={st.modifier} className="w-4 h-4 text-lime-300 shrink-0" />
                  <span className="truncate font-semibold">{st.instruction}</span>
                </div>
                <span className="text-[10px] text-emerald-200 font-bold shrink-0">
                  {st.distanceM >= 1000 ? `${(st.distanceM / 1000).toFixed(1)} km` : `${st.distanceM} m`}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Mode Switcher + Address Strip */}
        <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 text-[11px]">
          <div className="flex items-center gap-2 font-extrabold">
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              {activeKm} km
            </span>
            <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800">
              ETA ~{activeEta} min
            </span>
            {routeError && (
              <span className="text-[10px] font-bold text-amber-700">Direct route</span>
            )}
          </div>
          <div className="flex bg-white p-0.5 rounded-xl border border-slate-200 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setNavTab('route')}
              className={`px-3 py-1 rounded-lg cursor-pointer ${
                navTab === 'route' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Live Route
            </button>
            <button
              type="button"
              onClick={() => setNavTab('gmap')}
              className={`px-3 py-1 rounded-lg cursor-pointer ${
                navTab === 'gmap' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Google Map Embed
            </button>
          </div>
        </div>

        {/* Map Body (100% Embedded In-App) */}
        <div ref={containerRef} className="relative flex-1 min-h-0 bg-slate-200 overflow-hidden">
          {navTab === 'gmap' ? (
            <iframe
              key={embedUrl}
              title={title}
              src={embedUrl}
              className="w-full h-full border-0 block"
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : (
            <>
              {/* Keyless Google Road Map Tiles */}
              <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
                {tiles.map((t) => (
                  <img
                    key={t.key}
                    src={t.src}
                    alt=""
                    draggable={false}
                    style={{
                      position: 'absolute',
                      left: `${t.left}px`,
                      top: `${t.top}px`,
                      width: `${tileSize}px`,
                      height: `${tileSize}px`,
                      maxWidth: 'none',
                    }}
                  />
                ))}
              </div>

              {/* Road Route Polyline SVG */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox={`0 0 ${boxSize.w} ${boxSize.h}`}
              >
                <polyline
                  points={polyPoints}
                  fill="none"
                  stroke="#0f172a"
                  strokeOpacity="0.28"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={polyPoints}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              {/* Customer Pickup / Hospital Destination Pin */}
              <div
                className="absolute pointer-events-none -translate-x-1/2 -translate-y-full z-10"
                style={{ left: `${destScreen.x}px`, top: `${destScreen.y}px` }}
              >
                <div
                  className={`px-2 py-0.5 mb-1 rounded-full text-white text-[9px] font-extrabold shadow whitespace-nowrap max-w-[155px] truncate ${
                    isInTrip ? 'bg-red-600' : 'bg-blue-600'
                  }`}
                >
                  {isInTrip ? `Drop: ${displayTo}` : `Customer: ${displayTo}`}
                </div>
                <div
                  className={`w-9 h-9 rounded-full border-2 border-white shadow-lg flex items-center justify-center mx-auto ${
                    isInTrip ? 'bg-red-600' : 'bg-blue-600'
                  }`}
                >
                  {isInTrip ? (
                    <Building2 className="w-4 h-4 text-white" />
                  ) : (
                    <User className="w-4 h-4 text-white" />
                  )}
                </div>
              </div>

              {/* Live Ambulance / Driver Marker */}
              <div
                className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 z-20 transition-all duration-700"
                style={{ left: `${driverScreen.x}px`, top: `${driverScreen.y}px` }}
              >
                <div className="w-13 h-13 rounded-full bg-emerald-500/25 border border-emerald-500/50 flex items-center justify-center animate-pulse-ring">
                  <img
                    src={AMBULANCE_MARKER_SVG}
                    alt="Live Ambulance"
                    className="w-11 h-7 drop-shadow-lg"
                  />
                </div>
                <div className="text-center text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-slate-900/95 text-lime-300 shadow -mt-1 whitespace-nowrap">
                  {role === 'customer' ? 'Ambulance (Live)' : 'Ambulance (You)'}
                </div>
              </div>

              {/* Zoom & Recenter Controls */}
              <div className="absolute right-3 bottom-4 z-30 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setNavZoom((z) => Math.min(18, z + 1))}
                  className="w-10 h-10 rounded-full bg-white shadow-md border border-slate-200 flex items-center justify-center text-slate-800 cursor-pointer"
                  aria-label="Zoom in"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setNavZoom((z) => Math.max(6, z - 1))}
                  className="w-10 h-10 rounded-full bg-white shadow-md border border-slate-200 flex items-center justify-center text-slate-800 cursor-pointer"
                  aria-label="Zoom out"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFollowDriver(true)
                    setNavZoom(14)
                  }}
                  className="w-10 h-10 rounded-full bg-emerald-600 text-white shadow-md flex items-center justify-center cursor-pointer"
                  aria-label="Recenter on Driver"
                >
                  <Crosshair className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Bottom Address & Action Footer */}
        <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 text-[11px]">
            <div className="font-bold text-slate-800 truncate">{displayFrom} → {displayTo}</div>
            <div className="text-[10px] text-slate-500">
              In-App Navigation • Auto-updating live ({activeKm} km • ~{activeEta} min)
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-extrabold cursor-pointer shrink-0"
          >
            Minimize
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Interactive City Vector Map inspired by Ola Driver & Google Maps Navigation.
 * Supports idle GPS mode (Home) and live route navigation mode (On Trip).
 */
export function CityMap({
  mode = 'home', // 'home' | 'navigation'
  pickup = 'Civil Hospital, Indore',
  drop = 'Railway Station, Indore',
  progress = 0.35, // 0 to 1 along route
  sirenActive = false,
  onToggleSiren,
  heightClass = 'h-64',
}) {
  const [zoom, setZoom] = useState(1)
  const [patrolTick, setPatrolTick] = useState(0)

  useEffect(() => {
    const patrolTimer = window.setInterval(() => {
      setPatrolTick((t) => (t + 1) % 10000)
    }, 250)
    return () => window.clearInterval(patrolTimer)
  }, [])

  const fromAnchor = mode === 'home' ? { x: 200, y: 150 } : { x: 95, y: 245 }
  const nearbyCityAmbulances = useMemo(
    () => computeNearbyAmbulancePositions(fromAnchor.x, fromAnchor.y, patrolTick, 400, 300, 24, 30, 34),
    [fromAnchor.x, fromAnchor.y, patrolTick]
  )

  // Interpolate ambulance position along the curved route (M 95 250 C 145 200, 215 155, 290 78)
  // Using cubic bezier approximation for smooth position
  const t = Math.max(0, Math.min(1, progress))
  const p0 = { x: 95, y: 245 }
  const p1 = { x: 135, y: 185 }
  const p2 = { x: 225, y: 165 }
  const p3 = { x: 295, y: 78 }

  const ambX =
    Math.pow(1 - t, 3) * p0.x +
    3 * Math.pow(1 - t, 2) * t * p1.x +
    3 * (1 - t) * Math.pow(t, 2) * p2.x +
    Math.pow(t, 3) * p3.x
  const ambY =
    Math.pow(1 - t, 3) * p0.y +
    3 * Math.pow(1 - t, 2) * t * p1.y +
    3 * (1 - t) * Math.pow(t, 2) * p2.y +
    Math.pow(t, 3) * p3.y

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden bg-[#ECEFF1] border border-slate-200 select-none`}>
      <svg
        viewBox="0 0 400 300"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full transition-transform duration-300"
        style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
      >
        {/* Map base */}
        <rect width="400" height="300" fill="#F1F3F4" />

        {/* Parks / Green zones */}
        <path d="M20 20H115V85H20Z" rx="12" fill="#D9F0DC" />
        <path d="M275 185H380V275H275Z" rx="12" fill="#D9F0DC" />
        <circle cx="210" cy="60" r="24" fill="#DCEFE0" />

        {/* River / Water body */}
        <path
          d="M-10 140 Q 90 120, 175 165 T 410 145"
          fill="none"
          stroke="#BFE0F9"
          strokeWidth="18"
          strokeLinecap="round"
        />

        {/* Secondary city roads */}
        <g stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round">
          <line x1="0" y1="55" x2="400" y2="55" />
          <line x1="0" y1="110" x2="400" y2="110" />
          <line x1="0" y1="210" x2="400" y2="210" />
          <line x1="0" y1="265" x2="400" y2="265" />
          <line x1="70" y1="0" x2="70" y2="300" />
          <line x1="165" y1="0" x2="165" y2="300" />
          <line x1="255" y1="0" x2="255" y2="300" />
          <line x1="340" y1="0" x2="340" y2="300" />
        </g>

        {/* Major arterial yellow/white highways */}
        <path
          d="M15 285 L 145 190 L 245 150 L 385 45"
          fill="none"
          stroke="#FDE68A"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M40 15 L 195 165 L 350 285"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="9"
          strokeLinecap="round"
        />

        {/* Landmark labels */}
        <g fontSize="8" fontWeight="700" fill="#64748B" fontFamily="Inter, sans-serif">
          <text x="28" y="48">City Park</text>
          <text x="285" y="232">Hospital Zone</text>
          <text x="172" y="104">MG Road</text>
          <text x="76" y="204">Ring Road</text>
        </g>

        {/* Hospital H Badges */}
        <g>
          <rect x="118" y="220" width="14" height="14" rx="3" fill="#EF4444" />
          <text x="122" y="230" fontSize="9" fontWeight="800" fill="#FFFFFF">H</text>
          <rect x="305" y="55" width="14" height="14" rx="3" fill="#2563EB" />
          <text x="309" y="65" fontSize="9" fontWeight="800" fill="#FFFFFF">H</text>
        </g>

        {mode === 'home' ? (
          /* Home Idle GPS Pulse */
          <g>
            <circle cx="200" cy="150" r="34" fill="#16A34A" fillOpacity="0.14" />
            <circle cx="200" cy="150" r="18" fill="#16A34A" fillOpacity="0.22" />
            <circle cx="200" cy="150" r="10" fill="#16A34A" stroke="#FFFFFF" strokeWidth="3" />
            {/* Nearby available hospital markers */}
            <circle cx="115" cy="95" r="5" fill="#0F172A" />
            <circle cx="285" cy="115" r="5" fill="#0F172A" />
            <circle cx="145" cy="235" r="5" fill="#0F172A" />
          </g>
        ) : (
          /* Active Route Navigation */
          <g>
            {/* Outer route shadow */}
            <path
              d="M 95 245 C 135 185, 225 165, 295 78"
              fill="none"
              stroke="#1D4ED8"
              strokeWidth="9"
              strokeLinecap="round"
              strokeOpacity="0.25"
            />
            {/* Signature Ola / Maps Blue Route Line */}
            <path
              d="M 95 245 C 135 185, 225 165, 295 78"
              fill="none"
              stroke="#2563EB"
              strokeWidth="5.5"
              strokeLinecap="round"
            />

            {/* Green Pickup Marker (matching Ola Driver UI) */}
            <g transform="translate(95, 245)">
              <circle r="11" fill="#16A34A" stroke="#FFFFFF" strokeWidth="2.5" />
              <path d="M0 -5 L4 4 L0 2 L-4 4 Z" fill="#FFFFFF" />
            </g>

            {/* Red Drop Pin (matching Ola Driver UI) */}
            <g transform="translate(295, 78)">
              <path
                d="M0 -24 C-9 -24 -14 -17 -14 -10 C-14 -2 0 10 0 10 C0 10 14 -2 14 -10 C14 -17 9 -24 0 -24 Z"
                fill="#DC2626"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <circle cx="0" cy="-11" r="4.5" fill="#FFFFFF" />
            </g>

            {/* Live Moving Ambulance Marker */}
            <g transform={`translate(${ambX}, ${ambY})`}>
              {sirenActive && (
                <circle r="20" fill="#EF4444" fillOpacity="0.32" className="animate-ping" />
              )}
              <circle r="13" fill="#0F172A" stroke="#D9F91B" strokeWidth="2.5" />
              <rect x="-2" y="-6" width="4" height="12" rx="1" fill="#D9F91B" />
              <rect x="-6" y="-2" width="12" height="4" rx="1" fill="#D9F91B" />
            </g>
          </g>
        )}
      </svg>

      {/* 7 Nearby Patrolling Ambulances around Customer FROM / Pickup Marker */}
      <div
        className="absolute inset-0 pointer-events-none transition-transform duration-300"
        style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
      >
        {nearbyCityAmbulances.map((amb) => (
          <div
            key={amb.id}
            data-nearby-ambulance={amb.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-200"
            style={{
              left: `${(amb.x / 400) * 100}%`,
              top: `${(amb.y / 300) * 100}%`,
            }}
          >
            <div className="relative bg-white/95 rounded-lg px-1 py-0.5 shadow border border-emerald-500/80 flex items-center justify-center">
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-green-500 border border-white" />
              <div style={{ transform: amb.facingLeft ? 'scaleX(-1)' : 'none' }}>
                <AmbulanceIllustration className="w-7 h-4" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Live Count Badge of Nearby Ambulances */}
      <div
        className={`absolute left-3 px-2.5 py-1 rounded-full bg-slate-900/85 text-white text-[10px] font-extrabold shadow flex items-center gap-1.5 border border-white/15 pointer-events-none ${
          mode === 'home' ? 'top-3' : 'bottom-3'
        }`}
      >
        <span className="w-2 h-2 rounded-full bg-lime-400 animate-pulse" />
        <span>7 Ambulances Near FROM</span>
      </div>

      {/* Top Navigation Floating Banner (when in navigation mode) */}
      {mode === 'navigation' && (
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2.5 bg-[#0F172A]/95 text-white px-3.5 py-2 rounded-xl shadow-lg">
            <div className="w-8 h-8 rounded-lg bg-green-600 flex items-center justify-center shrink-0">
              <Navigation className="w-4 h-4 text-white rotate-45" />
            </div>
            <div>
              <div className="text-xs font-extrabold leading-tight">
                {progress < 0.85 ? `${(1.8 * (1 - progress)).toFixed(1)} km • Turn Right` : 'Arriving at Drop'}
              </div>
              <div className="text-[10px] text-slate-300 truncate max-w-[165px]">
                Towards {drop}
              </div>
            </div>
          </div>

          {onToggleSiren && (
            <button
              type="button"
              onClick={onToggleSiren}
              className={`pointer-events-auto px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg transition cursor-pointer ${
                sirenActive
                  ? 'bg-red-600 text-white animate-siren'
                  : 'bg-white text-slate-800 border border-slate-200'
              }`}
            >
              <Siren className="w-4 h-4" />
              {sirenActive ? 'SIREN ON' : 'Siren'}
            </button>
          )}
        </div>
      )}

      {/* Map Controls (Zoom & Recenter) */}
      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.15).toFixed(2)))}
          className="w-8 h-8 rounded-lg bg-white shadow-md border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
          title="Zoom in"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.9, +(z - 0.15).toFixed(2)))}
          className="w-8 h-8 rounded-lg bg-white shadow-md border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
          title="Zoom out"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          className="w-8 h-8 rounded-lg bg-white shadow-md border border-slate-200 flex items-center justify-center text-green-700 hover:bg-slate-50 cursor-pointer"
          title="Recenter GPS"
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Pickup Chip on Home Map */}
      {mode === 'home' && (
        <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur px-3 py-1.5 rounded-xl shadow border border-slate-200 text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-green-600 animate-pulse" />
          GPS Active • {pickup}
        </div>
      )}
    </div>
  )
}

const DARK_GOOGLE_MAP_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#1b2838' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#cbd5e1' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0f172a' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#f8fafc' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#f59e0b' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#162836' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2b3d54' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#1e293b' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3b5372' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0f172a' }] },
]

/**
 * Dark-Theme Google Map for Driver Home Screen (matching Screenshot 1) with live Ambulance marker,
 * pulsing blue GPS circle, recenter button, and bottom floating KPI cards.
 */
export function DriverDarkHomeMap({
  coords,
  isOnline = true,
  fallbackPlace = 'Bhubaneswar, Odisha',
  todayEarnings = 0,
  ridesCompleted = 0,
  vehiclesAvailable = 1,
  fullBleed = false,
  topOverlay = null,
  bottomOverlay = null,
  onDetectGps,
  onOpenEarnings,
  onOpenTrips,
  onOpenVehicle,
}) {
  const [tileStyle, setTileStyle] = useState('dark') // 'dark' | 'day' | 'gmap'
  const [tileZoom, setTileZoom] = useState(14)
  const mapRef = useRef(null)
  const gMapObjRef = useRef(null)
  const markerRef = useRef(null)
  const circleRef = useRef(null)
  const [sdkReady, setSdkReady] = useState(false)
  const [apiKey, setApiKey] = useState(() => getGoogleMapsApiKey())

  const center = useMemo(() => {
    if (coords?.lat && coords?.lng) return { lat: Number(coords.lat), lng: Number(coords.lng) }
    return parseOrLookupLocalCoords(fallbackPlace, { lat: 20.2961, lng: 85.8245 })
  }, [coords?.lat, coords?.lng, fallbackPlace])

  useEffect(() => {
    const refresh = () => {
      if (isGoogleMapsAuthFailed()) setSdkReady(false)
      setApiKey(getGoogleMapsApiKey())
    }
    const onAuthFail = () => setSdkReady(false)
    window.addEventListener('saiseva_gmap_key_updated', refresh)
    window.addEventListener('saiseva_gmap_auth_failed', onAuthFail)
    syncGoogleMapsKeyFromSupabase().then((k) => {
      setApiKey(k || '')
    })
    return () => {
      window.removeEventListener('saiseva_gmap_key_updated', refresh)
      window.removeEventListener('saiseva_gmap_auth_failed', onAuthFail)
    }
  }, [])

  useEffect(() => {
    const el = mapRef.current
    if (!el || !sdkReady) return
    const checkErr = () => {
      if (el.querySelector('.gm-err-container')) {
        markGoogleMapsAuthFailed()
        setSdkReady(false)
      }
    }
    checkErr()
    const obs = new MutationObserver(checkErr)
    obs.observe(el, { childList: true, subtree: true })
    const timer = window.setTimeout(checkErr, 1500)
    return () => {
      obs.disconnect()
      window.clearTimeout(timer)
    }
  }, [sdkReady])

  useEffect(() => {
    if (!apiKey || isGoogleMapsAuthFailed()) {
      setSdkReady(false)
      return
    }
    let active = true
    loadGoogleMapsSdk(apiKey).then((g) => {
      if (!active || !g?.maps || !mapRef.current) return
      try {
        const map = new g.maps.Map(mapRef.current, {
          center,
          zoom: 15,
          styles: DARK_GOOGLE_MAP_STYLES,
          disableDefaultUI: true,
          zoomControl: false,
          gestureHandling: 'cooperative',
        })
        gMapObjRef.current = map
        circleRef.current = new g.maps.Circle({
          strokeColor: '#60A5FA',
          strokeOpacity: 0.45,
          strokeWeight: 1.5,
          fillColor: '#3B82F6',
          fillOpacity: 0.22,
          map,
          center,
          radius: 170,
        })
        markerRef.current = new g.maps.Marker({
          position: center,
          map,
          icon: {
            url: AMBULANCE_MARKER_SVG,
            scaledSize: new g.maps.Size(44, 30),
            anchor: new g.maps.Point(22, 15),
          },
          title: 'Your Live Ambulance GPS',
        })
        setSdkReady(true)
      } catch {
        setSdkReady(false)
      }
    })
    return () => {
      active = false
    }
  }, [apiKey])

  useEffect(() => {
    if (gMapObjRef.current && markerRef.current) {
      markerRef.current.setPosition(center)
      circleRef.current?.setCenter(center)
      gMapObjRef.current.panTo(center)
    }
  }, [center.lat, center.lng])

  return (
    <div
      className={
        fullBleed
          ? 'relative w-full h-[calc(100dvh-7.35rem)] lg:h-[calc(100dvh-4rem)] min-h-[500px] overflow-hidden bg-[#1b2838] select-none'
          : 'relative w-full h-[430px] sm:h-[470px] rounded-3xl overflow-hidden border border-slate-800 bg-[#1b2838] shadow-xl select-none'
      }
    >
      {/* Official Google Dark Map Canvas (hidden cleanly if auth fails) */}
      <div
        ref={mapRef}
        className={`absolute inset-0 w-full h-full ${
          sdkReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Crisp Ola Partner-Style Google Road Map (Dark / Day / Live Google iframe, zero billing key needed) */}
      {!sdkReady && tileStyle === 'gmap' ? (
        <iframe
          title="Driver Live Google Map"
          src={`https://maps.google.com/maps?q=${encodeURIComponent(
            `${center.lat},${center.lng}`
          )}&z=${tileZoom}&output=embed`}
          className="absolute inset-0 w-full h-full border-0 block"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : !sdkReady ? (() => {
        const z = tileZoom
        const wc = latLngToWorld(center.lat, center.lng, z)
        const centerTx = Math.floor(wc.x / 256)
        const centerTy = Math.floor(wc.y / 256)
        const maxIdx = Math.pow(2, z) - 1
        const darkTiles = []
        for (let tx = centerTx - 2; tx <= centerTx + 2; tx++) {
          for (let ty = centerTy - 2; ty <= centerTy + 2; ty++) {
            if (ty < 0 || ty > maxIdx) continue
            const wrapTx = ((tx % (maxIdx + 1)) + (maxIdx + 1)) % (maxIdx + 1)
            darkTiles.push({
              key: `${z}-${tx}-${ty}`,
              dx: Math.round(tx * 256 - wc.x),
              dy: Math.round(ty * 256 - wc.y),
              src: `https://mt1.google.com/vt/lyrs=m&x=${wrapTx}&y=${ty}&z=${z}`,
              fb: `https://tile.openstreetmap.org/${z}/${wrapTx}/${ty}.png`,
            })
          }
        }
        return (
          <div className={`absolute inset-0 flex items-center justify-center overflow-hidden ${tileStyle === 'day' ? 'bg-slate-200' : 'bg-[#1b2838]'}`}>
            <div
              className="absolute inset-0 pointer-events-none"
              style={
                tileStyle === 'dark'
                  ? { filter: 'invert(90%) hue-rotate(185deg) saturate(0.75) brightness(0.88) contrast(1.05)' }
                  : undefined
              }
            >
              {darkTiles.map((t) => (
                <img
                  key={t.key}
                  src={t.src}
                  alt=""
                  draggable={false}
                  onError={(e) => {
                    if (!e.currentTarget.dataset.fb) {
                      e.currentTarget.dataset.fb = '1'
                      e.currentTarget.src = t.fb
                    }
                  }}
                  className="absolute max-w-none block"
                  style={{
                    left: `calc(50% + ${t.dx}px)`,
                    top: `calc(50% + ${t.dy}px)`,
                    width: '256px',
                    height: '256px',
                  }}
                />
              ))}
            </div>
            <div className="relative z-10 flex flex-col items-center">
              <div className={`w-24 h-24 rounded-full border flex items-center justify-center ${isOnline ? 'bg-emerald-500/20 border-emerald-400/70 animate-pulse' : 'bg-slate-500/20 border-slate-400/60'}`}>
                <div className="flex flex-col items-center">
                  <AmbulanceIllustration className="w-14 h-9 drop-shadow-lg" sirenOn={isOnline} />
                  <span className={`w-3.5 h-3.5 rounded-full border-2 border-white shadow -mt-1 ${isOnline ? 'bg-emerald-500' : 'bg-slate-500'}`} />
                </div>
              </div>
            </div>
          </div>
        )
      })() : null}

      {/* Top-Left Live Partner Status + Day/Dark/Google Switcher */}
      <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5 items-start">
        <div
          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shadow-lg border flex items-center gap-1.5 ${
            isOnline
              ? 'bg-slate-900/90 text-lime-300 border-emerald-500/50'
              : 'bg-slate-900/85 text-slate-300 border-slate-600'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-lime-400 animate-pulse' : 'bg-slate-400'}`} />
          <span>{isOnline ? 'ONLINE • Customer + Hospital Live' : 'OFFLINE • No Orders'}</span>
        </div>
        {!sdkReady && (
          <div className="flex bg-white/95 p-0.5 rounded-full shadow-md border border-slate-200 text-[10px] font-extrabold">
            {[
              { id: 'dark', label: 'Dark' },
              { id: 'day', label: 'Day' },
              { id: 'gmap', label: 'Google' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setTileStyle(m.id)}
                className={`px-2.5 py-0.5 rounded-full cursor-pointer transition ${
                  tileStyle === m.id ? 'bg-slate-900 text-lime-300' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
        {topOverlay}
      </div>

      {/* Top-Right Recenter GPS + Zoom +/- Controls (Ola Partner Map UX) */}
      <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => {
            onDetectGps?.()
            if (gMapObjRef.current) gMapObjRef.current.panTo(center)
          }}
          className="w-10 h-10 rounded-xl bg-white/95 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center cursor-pointer border border-slate-200"
          title="Center on Current GPS"
        >
          <Crosshair className="w-5 h-5 text-blue-700" />
        </button>
        {!sdkReady && (
          <div className="flex flex-col bg-white/95 rounded-xl shadow-lg border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setTileZoom((z) => Math.min(18, z + 1))}
              className="w-10 h-9 flex items-center justify-center text-slate-800 hover:bg-slate-100 cursor-pointer border-b border-slate-200"
              aria-label="Zoom in"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setTileZoom((z) => Math.max(10, z - 1))}
              className="w-10 h-9 flex items-center justify-center text-slate-800 hover:bg-slate-100 cursor-pointer"
              aria-label="Zoom out"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Floating Sheet Slot + 3 White KPI Summary Cards (Ola Partner style) */}
      <div className="absolute inset-x-2.5 sm:inset-x-4 bottom-3 z-20 space-y-2.5 pointer-events-none">
        {bottomOverlay && (
          <div className="pointer-events-auto max-w-xl mx-auto w-full">
            {bottomOverlay}
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 max-w-xl mx-auto w-full pointer-events-auto">
          <button
            type="button"
            onClick={onOpenEarnings}
            className="bg-white/95 backdrop-blur-sm rounded-2xl py-3 px-2 shadow-[0_6px_24px_rgba(15,23,42,0.22)] border border-white text-center space-y-0.5 hover:border-blue-400 active:scale-[0.98] transition cursor-pointer"
          >
            <div className="text-[#0B5ED7] font-extrabold text-xs leading-none">₹</div>
            <div className="font-display font-extrabold text-base sm:text-lg text-[#0B5ED7] tabular-nums leading-tight">
              ₹{Number(todayEarnings || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] sm:text-[11px] font-semibold text-slate-700 leading-tight">
              Today Earnings
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenTrips}
            className="bg-white/95 backdrop-blur-sm rounded-2xl py-3 px-2 shadow-[0_6px_24px_rgba(15,23,42,0.22)] border border-white text-center space-y-0.5 hover:border-blue-400 active:scale-[0.98] transition cursor-pointer"
          >
            <Navigation className="w-4 h-4 text-[#0B5ED7] mx-auto" />
            <div className="font-display font-extrabold text-base sm:text-lg text-[#0B5ED7] tabular-nums leading-tight">
              {ridesCompleted}
            </div>
            <div className="text-[10px] sm:text-[11px] font-semibold text-slate-700 leading-tight">
              Rides Completed
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenVehicle}
            className="bg-white/95 backdrop-blur-sm rounded-2xl py-3 px-2 shadow-[0_6px_24px_rgba(15,23,42,0.22)] border border-white text-center space-y-0.5 hover:border-blue-400 active:scale-[0.98] transition cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-[#0B5ED7] mx-auto" />
            <div className="font-display font-extrabold text-base sm:text-lg text-[#0B5ED7] tabular-nums leading-tight">
              {vehiclesAvailable}
            </div>
            <div className="text-[10px] sm:text-[11px] font-semibold text-slate-700 leading-tight">
              Vehicles Available
            </div>
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Interactive Google Map for Admin Panel -> Fair & Location Lock:
 * Visualizes locked service areas + radius circles & lets Admin click on Google Map to pick/lock a zone.
 */
export function AdminLockZoneGoogleMap({ locations = [], defaultRadiusKm = 35, onPickLocation }) {
  const mapDivRef = useRef(null)
  const [sdkReady, setSdkReady] = useState(false)
  const [apiKey, setApiKey] = useState(() => getGoogleMapsApiKey())

  useEffect(() => {
    const refresh = () => {
      if (isGoogleMapsAuthFailed()) setSdkReady(false)
      setApiKey(getGoogleMapsApiKey())
    }
    const onAuthFail = () => setSdkReady(false)
    window.addEventListener('saiseva_gmap_key_updated', refresh)
    window.addEventListener('saiseva_gmap_auth_failed', onAuthFail)
    syncGoogleMapsKeyFromSupabase().then((k) => {
      setApiKey(k || '')
    })
    return () => {
      window.removeEventListener('saiseva_gmap_key_updated', refresh)
      window.removeEventListener('saiseva_gmap_auth_failed', onAuthFail)
    }
  }, [])

  useEffect(() => {
    const el = mapDivRef.current
    if (!el || !sdkReady) return
    const checkErr = () => {
      if (el.querySelector('.gm-err-container')) {
        markGoogleMapsAuthFailed()
        setSdkReady(false)
      }
    }
    checkErr()
    const obs = new MutationObserver(checkErr)
    obs.observe(el, { childList: true, subtree: true })
    const timer = window.setTimeout(checkErr, 1500)
    return () => {
      obs.disconnect()
      window.clearTimeout(timer)
    }
  }, [sdkReady])

  const resolvedZones = useMemo(
    () =>
      (locations || []).map((loc) => {
        const c =
          loc.lat && loc.lng
            ? { lat: Number(loc.lat), lng: Number(loc.lng) }
            : parseOrLookupLocalCoords(`${loc.name || ''} ${loc.pincode || ''}`, {
                lat: 20.2961,
                lng: 85.8245,
              })
        return {
          ...loc,
          lat: c.lat,
          lng: c.lng,
          radiusKm: Number(loc.radiusKm || defaultRadiusKm || 35),
        }
      }),
    [locations, defaultRadiusKm]
  )

  useEffect(() => {
    if (!apiKey || isGoogleMapsAuthFailed()) {
      setSdkReady(false)
      return
    }
    let active = true
    loadGoogleMapsSdk(apiKey).then((g) => {
      if (!active || !g?.maps || !mapDivRef.current) return
      try {
        const primary = resolvedZones[0] || { lat: 20.2961, lng: 85.8245 }
        const map = new g.maps.Map(mapDivRef.current, {
          center: { lat: primary.lat, lng: primary.lng },
          zoom: resolvedZones.length > 0 ? 11 : 5,
          mapTypeControl: false,
          streetViewControl: false,
        })

        const bounds = new g.maps.LatLngBounds()
        resolvedZones.forEach((z) => {
          const activeZone = z.status !== 'Inactive'
          const pos = { lat: z.lat, lng: z.lng }
          bounds.extend(pos)
          new g.maps.Marker({
            position: pos,
            map,
            title: `${z.name} (${z.radiusKm} km Lock)`,
          })
          new g.maps.Circle({
            map,
            center: pos,
            radius: z.radiusKm * 1000,
            strokeColor: activeZone ? '#16A34A' : '#94A3B8',
            strokeOpacity: 0.85,
            strokeWeight: 2,
            fillColor: activeZone ? '#22C55E' : '#CBD5E1',
            fillOpacity: 0.18,
          })
        })
        if (resolvedZones.length > 1) {
          map.fitBounds(bounds, 40)
        }

        map.addListener('click', (ev) => {
          const lat = Number(ev.latLng.lat().toFixed(5))
          const lng = Number(ev.latLng.lng().toFixed(5))
          onPickLocation?.({ lat, lng })
        })

        setSdkReady(true)
      } catch {
        setSdkReady(false)
      }
    })
    return () => {
      active = false
    }
  }, [apiKey, resolvedZones])

  const primaryZone = resolvedZones[0] || { name: 'Bhubaneswar, Odisha', lat: 20.2961, lng: 85.8245, radiusKm: 20 }
  const embedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(
    `${primaryZone.lat},${primaryZone.lng}`
  )}&z=11&output=embed`

  return (
    <div className="relative w-full h-72 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
      <div
        ref={mapDivRef}
        className={`w-full h-full ${sdkReady ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      />
      {!sdkReady && (
        <iframe
          title="Locked Service Area Map"
          src={embedSrc}
          className="absolute inset-0 w-full h-full border-0 block"
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}
      <div className="absolute bottom-2.5 left-2.5 z-10 px-3 py-1.5 rounded-xl bg-slate-900/85 text-white text-[11px] font-bold shadow">
        Active Zone: {primaryZone.name} ({primaryZone.radiusKm || 20} KM Radius)
      </div>
    </div>
  )
}
