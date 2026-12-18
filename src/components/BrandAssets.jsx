import React from 'react'

/**
 * Ola-Driver-inspired circular emblem with lime-yellow core & medical cross,
 * paired with bold "AMBULANCE Driver" wordmark.
 */
export function BrandLogo({ size = 'md', light = false, showSub = true }) {
  const sizes = {
    sm: { circle: 'w-8 h-8', text: 'text-base', sub: 'text-[10px]' },
    md: { circle: 'w-11 h-11', text: 'text-xl', sub: 'text-xs' },
    lg: { circle: 'w-14 h-14', text: 'text-2xl', sub: 'text-sm' },
  }
  const s = sizes[size] || sizes.md

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${s.circle} relative rounded-full bg-[#0F172A] flex items-center justify-center shadow-sm ring-2 ${
          light ? 'ring-white/25' : 'ring-slate-900/10'
        }`}
      >
        {/* Signature lime-yellow Ola ring */}
        <svg viewBox="0 0 48 48" className="w-full h-full p-1.5">
          <circle cx="24" cy="24" r="18" fill="#D9F91B" />
          <circle cx="24" cy="24" r="11" fill="#0F172A" />
          {/* Crisp medical cross inside */}
          <rect x="22" y="17" width="4" height="14" rx="1" fill="#D9F91B" />
          <rect x="17" y="22" width="14" height="4" rx="1" fill="#D9F91B" />
        </svg>
        <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-red-500 border-2 border-white" />
      </div>
      <div className="leading-none">
        <div
          className={`font-display font-extrabold tracking-tight flex items-center gap-1 ${s.text} ${
            light ? 'text-white' : 'text-slate-950'
          }`}
        >
          <span>AMBULANCE</span>
        </div>
        {showSub && (
          <div
            className={`font-semibold tracking-wide mt-0.5 ${s.sub} ${
              light ? 'text-lime-300' : 'text-slate-600'
            }`}
          >
            Driver
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Custom Sai Seva Ambulance Service Emblem & Wordmark
 */
export function SaiSevaLogo({ size = 'md', light = false, showSub = true }) {
  const sizes = {
    sm: { circle: 'w-9 h-9', text: 'text-sm sm:text-base', sub: 'text-[10px]' },
    md: { circle: 'w-12 h-12', text: 'text-lg sm:text-xl', sub: 'text-xs' },
    lg: { circle: 'w-16 h-16', text: 'text-2xl', sub: 'text-xs sm:text-sm' },
  }
  const s = sizes[size] || sizes.md

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${s.circle} relative rounded-2xl bg-gradient-to-br from-[#0F172A] via-[#143321] to-[#16A34A] flex items-center justify-center shadow-md ring-2 ${
          light ? 'ring-white/30' : 'ring-emerald-600/20'
        }`}
      >
        <svg viewBox="0 0 48 48" className="w-full h-full p-1.5">
          <circle cx="24" cy="24" r="17" fill="#D9F91B" />
          <circle cx="24" cy="24" r="11.5" fill="#0F172A" />
          {/* Medical Cross + Lifeline */}
          <rect x="22" y="15.5" width="4" height="17" rx="1.2" fill="#EF4444" />
          <rect x="15.5" y="22" width="17" height="4" rx="1.2" fill="#EF4444" />
          <path
            d="M12 24H17L19.5 19L22.5 29L25.5 21L27.5 24H36"
            stroke="#D9F91B"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
        <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-red-500 border-2 border-white animate-pulse" />
      </div>
      <div className="leading-tight">
        <div
          className={`font-display font-extrabold tracking-tight ${s.text} ${
            light ? 'text-white' : 'text-slate-950'
          }`}
        >
          SAI SEVA
        </div>
        {showSub && (
          <div
            className={`font-bold tracking-wide ${s.sub} ${
              light ? 'text-lime-300' : 'text-green-700'
            }`}
          >
            Ambulance Service
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Custom Ola-themed Ambulance Vector Illustration (white body, lime + emerald striping, red cross & beacon).
 */
export function AmbulanceIllustration({ className = 'w-64 h-36', sirenOn = false }) {
  return (
    <svg
      viewBox="0 0 320 170"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Ground shadow */}
      <ellipse cx="160" cy="148" rx="126" ry="12" fill="#0F172A" fillOpacity="0.12" />

      {/* Siren glow */}
      {sirenOn && (
        <circle cx="152" cy="30" r="18" fill="#EF4444" fillOpacity="0.28" className="animate-ping" />
      )}

      {/* Beacon light bar */}
      <rect x="136" y="25" width="32" height="10" rx="5" fill="#DC2626" />
      <rect x="148" y="25" width="8" height="10" fill="#EFF6FF" />

      {/* Ambulance Main Body */}
      <path
        d="M36 62C36 47.6406 47.6406 36 62 36H198C210 36 220 42 227 52L249 78L278 86C287 88.5 292 96 292 105V126C292 132.627 286.627 138 280 138H44C39.5817 138 36 134.418 36 130V62Z"
        fill="#FFFFFF"
        stroke="#0F172A"
        strokeWidth="3"
      />

      {/* Signature Ola Lime + Green diagonal livery */}
      <path
        d="M38 104H188L172 136H44C40 136 38 133 38 129V104Z"
        fill="#D9F91B"
      />
      <path
        d="M170 104H205L190 136H154L170 104Z"
        fill="#16A34A"
      />

      {/* Front Windshield & Cabin Window */}
      <path
        d="M202 47H220L242 78H202V47Z"
        fill="#CBD5E1"
        stroke="#0F172A"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Rear frosted medical window */}
      <rect
        x="54"
        y="50"
        width="44"
        height="26"
        rx="5"
        fill="#E2E8F0"
        stroke="#0F172A"
        strokeWidth="2.5"
      />

      {/* Medical Cross Emblem */}
      <circle cx="136" cy="72" r="21" fill="#FEF2F2" stroke="#EF4444" strokeWidth="2" />
      <rect x="131.5" y="59" width="9" height="26" rx="2" fill="#EF4444" />
      <rect x="123" y="67.5" width="26" height="9" rx="2" fill="#EF4444" />

      {/* Ola-style badge on door */}
      <circle cx="220" cy="108" r="10" fill="#0F172A" />
      <circle cx="220" cy="108" r="6" fill="#D9F91B" />
      <circle cx="220" cy="108" r="2.5" fill="#0F172A" />

      {/* Headlight & Taillight */}
      <path d="M282 103H291V115H284C282.895 115 282 114.105 282 113V103Z" fill="#FDE047" />
      <rect x="36" y="103" width="6" height="14" rx="2" fill="#EF4444" />

      {/* Bumper strip */}
      <rect x="33" y="128" width="262" height="8" rx="4" fill="#1E293B" />

      {/* Wheels */}
      <g>
        <circle cx="92" cy="136" r="22" fill="#0F172A" />
        <circle cx="92" cy="136" r="13" fill="#E2E8F0" />
        <circle cx="92" cy="136" r="5" fill="#475569" />
      </g>
      <g>
        <circle cx="242" cy="136" r="22" fill="#0F172A" />
        <circle cx="242" cy="136" r="13" fill="#E2E8F0" />
        <circle cx="242" cy="136" r="5" fill="#475569" />
      </g>
    </svg>
  )
}

/**
 * Clean Driver Avatar SVG
 */
export function DriverAvatar({ name = 'Rakesh Kumar', photoUrl = '', size = 'md' }) {
  const sizes = {
    sm: 'w-9 h-9 text-xs',
    md: 'w-14 h-14 text-base',
    lg: 'w-20 h-20 text-xl',
  }
  const s = sizes[size] || sizes.md

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className={`${s} rounded-full object-cover border-2 border-green-500 shadow-sm bg-slate-100`}
      />
    )
  }

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')

  return (
    <div
      className={`${s} rounded-full bg-gradient-to-br from-emerald-600 to-slate-900 text-white font-bold flex items-center justify-center border-2 border-lime-300 shadow-sm select-none`}
    >
      {initials || 'AD'}
    </div>
  )
}
