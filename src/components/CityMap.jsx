import React, { useState } from 'react'
import { Crosshair, ExternalLink, MapPin, Minus, Navigation, Plus, Siren } from 'lucide-react'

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

  const externalDirectionsUrl =
    cleanPickup && cleanDrop
      ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
          cleanPickup
        )}&destination=${encodeURIComponent(cleanDrop)}&travelmode=driving`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          cleanPickup || cleanDrop || 'Indore'
        )}`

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
        <a
          href={externalDirectionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          Directions <ExternalLink className="w-3 h-3" />
        </a>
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
