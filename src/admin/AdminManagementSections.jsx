import React, { useState } from 'react'
import {
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  Send,
} from 'lucide-react'
import { AdminLockZoneGoogleMap } from '../components/CityMap'
import { reverseGeocodeIndia } from '../components/IndiaLocationInput'
import {
  checkAreaAllowed,
  CITY_CENTER_PRESETS,
  DEFAULT_SERVICE_RADIUS_KM,
  formatINR,
  PERMISSION_KEYS,
  resolvePlaceLatLng,
} from './adminConfig'
import { saveGoogleMapsApiKey } from '../utils/googleMapsLoader'

function GoogleMapCirclePreview({ areaLabel, pincode, radiusKm, onRadiusChange }) {
  const query = [pincode, areaLabel, 'India'].filter(Boolean).join(', ') || 'Indore, India'
  const r = Math.max(5, Math.min(200, Number(radiusKm || 30)))
  const zoom = r >= 100 ? 8 : r >= 50 ? 9 : r >= 25 ? 11 : 12
  const circlePx = Math.max(56, Math.min(210, Math.round(48 + r * 1.1)))
  const mapUrl = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=${zoom}&output=embed`

  return (
    <div className="space-y-2.5">
      <div className="relative rounded-2xl overflow-hidden border border-slate-300 bg-slate-100 h-64 sm:h-72">
        <iframe
          title={`Google Map - ${query}`}
          src={mapUrl}
          className="w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
        {/* Live Circle Radius Marker Overlay */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            style={{ width: `${circlePx}px`, height: `${circlePx}px` }}
            className="rounded-full border-2 border-[#0B4DD8] bg-[#0B4DD8]/15 shadow-inner flex items-center justify-center transition-all duration-200"
          >
            <div className="w-3.5 h-3.5 rounded-full bg-rose-600 border-2 border-white shadow" />
          </div>
        </div>
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-900/85 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold">
          <span>
            Google Map Circle: {areaLabel || 'Active Area'} {pincode ? `• PIN ${pincode}` : ''}
          </span>
          <span className="text-lime-300">Radius: {r} km</span>
        </div>
      </div>

      {onRadiusChange && (
        <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <span className="font-bold text-slate-700 shrink-0">Circle Radius:</span>
          <input
            type="range"
            min="5"
            max="150"
            step="5"
            value={r}
            onChange={(e) => onRadiusChange(Number(e.target.value))}
            className="flex-1 cursor-pointer accent-[#0B4DD8]"
          />
          <span className="font-extrabold text-[#0B4DD8] w-14 text-right">{r} km</span>
        </div>
      )}
    </div>
  )
}

function StatusPill({ status }) {
  const active = String(status).toLowerCase() === 'active' || String(status).toLowerCase() === 'approved' || String(status).toLowerCase() === 'resolved'
  const declined = String(status).toLowerCase() === 'disapproved' || String(status).toLowerCase() === 'declined'
  return (
    <span
      className={`px-2.5 py-1 rounded text-[11px] font-bold inline-block ${
        active
          ? 'bg-[#2dd4bf] text-white'
          : declined
          ? 'bg-rose-500 text-white'
          : 'bg-amber-100 text-amber-800'
      }`}
    >
      {status}
    </span>
  )
}

function downloadCsv(filename, rows) {
  if (!rows.length) return
  const headers = Object.keys(rows[0])
  const csv = [
    headers.join(','),
    ...rows.map((r) =>
      headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function AdminConfigurationsSection({
  subView,
  config,
  onSaveConfig,
  showToast,
}) {
  const [settingsTab, setSettingsTab] = useState('trip')
  const [draftSettings, setDraftSettings] = useState(config.systemSettings)
  const [newRoleName, setNewRoleName] = useState('')
  const [newRoleDesc, setNewRoleDesc] = useState('')
  const [newRolePerms, setNewRolePerms] = useState(['dashboard', 'drivers_approve'])
  const [newTrKey, setNewTrKey] = useState('')
  const [newTrEn, setNewTrEn] = useState('')
  const [newTrHi, setNewTrHi] = useState('')

  const updateDraft = (group, field, val) => {
    setDraftSettings((prev) => ({
      ...prev,
      [group]: { ...prev[group], [field]: val },
    }))
  }

  if (subView === 'config_privileges') {
    return (
      <div className="space-y-5">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <h2 className="font-display font-bold text-base text-slate-800">
            Privileges &amp; Sub-Admin Roles
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <input
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              placeholder="Role Name (e.g., Night Dispatch Supervisor)"
              className="px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-blue-600"
            />
            <input
              value={newRoleDesc}
              onChange={(e) => setNewRoleDesc(e.target.value)}
              placeholder="Short description"
              className="px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {PERMISSION_KEYS.map((perm) => {
              const checked = newRolePerms.includes(perm.key)
              return (
                <button
                  key={perm.key}
                  type="button"
                  onClick={() =>
                    setNewRolePerms((prev) =>
                      prev.includes(perm.key)
                        ? prev.filter((k) => k !== perm.key)
                        : [...prev, perm.key]
                    )
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    checked
                      ? 'bg-blue-50 border-blue-500 text-blue-800'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {checked ? '✓ ' : ''}
                  {perm.label}
                </button>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!newRoleName.trim()) return
              const next = {
                ...config,
                privileges: [
                  ...(config.privileges || []),
                  {
                    id: `ROLE-${Date.now().toString().slice(-4)}`,
                    name: newRoleName.trim(),
                    description: newRoleDesc.trim() || 'Custom role',
                    permissions: newRolePerms,
                    active: true,
                  },
                ],
              }
              onSaveConfig(next, 'Role & privileges saved')
              setNewRoleName('')
              setNewRoleDesc('')
            }}
            className="px-4 py-2 rounded-lg bg-[#6366F1] text-white text-xs font-bold cursor-pointer"
          >
            + Create Role
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
          <h3 className="font-bold text-sm text-slate-800">Active Roles</h3>
          <div className="space-y-2.5">
            {(config.privileges || []).map((role) => (
              <div
                key={role.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{role.name}</div>
                    <div className="text-xs text-slate-500">{role.description}</div>
                  </div>
                  <StatusPill status={role.active ? 'Active' : 'Inactive'} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(role.permissions || []).map((p) => (
                    <span
                      key={p}
                      className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (subView === 'config_translations') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <h2 className="font-display font-bold text-base text-slate-800">
          App Language Translations (EN / HI)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
          <input
            value={newTrKey}
            onChange={(e) => setNewTrKey(e.target.value)}
            placeholder="Key (e.g. sos_help)"
            className="px-3 py-2 rounded-lg border border-slate-300"
          />
          <input
            value={newTrEn}
            onChange={(e) => setNewTrEn(e.target.value)}
            placeholder="English label"
            className="px-3 py-2 rounded-lg border border-slate-300"
          />
          <input
            value={newTrHi}
            onChange={(e) => setNewTrHi(e.target.value)}
            placeholder="Hindi label"
            className="px-3 py-2 rounded-lg border border-slate-300"
          />
          <button
            type="button"
            onClick={() => {
              if (!newTrKey.trim()) return
              onSaveConfig(
                {
                  ...config,
                  translations: [
                    ...(config.translations || []),
                    { id: `TR-${Date.now()}`, key: newTrKey.trim(), en: newTrEn, hi: newTrHi },
                  ],
                },
                'Translation added'
              )
              setNewTrKey('')
              setNewTrEn('')
              setNewTrHi('')
            }}
            className="px-4 py-2 rounded-lg bg-[#0B4DD8] text-white font-bold cursor-pointer"
          >
            + Add Translation
          </button>
        </div>

        <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse min-w-[460px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2.5 px-3">Key</th>
              <th className="py-2.5 px-3">English</th>
              <th className="py-2.5 px-3">Hindi</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(config.translations || []).map((tr) => (
              <tr key={tr.id}>
                <td className="py-2.5 px-3 font-mono font-semibold text-slate-700">{tr.key}</td>
                <td className="py-2.5 px-3">{tr.en}</td>
                <td className="py-2.5 px-3">{tr.hi}</td>
                <td className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveConfig(
                        {
                          ...config,
                          translations: (config.translations || []).filter((x) => x.id !== tr.id),
                        },
                        'Translation removed'
                      )
                    }
                    className="text-rose-600 font-bold cursor-pointer"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    )
  }

  // System Settings (matching Video Frame f_018 & f_025)
  const tabs = [
    { id: 'trip', label: 'Trip Settings' },
    { id: 'wallet', label: 'Wallet Settings' },
    { id: 'app', label: 'App Settings' },
    { id: 'payment', label: 'Installation / Payment' },
    { id: 'referral', label: 'Referral' },
    { id: 'mapFirebase', label: 'Map & Firebase' },
    { id: 'mail', label: 'Mail Configuration' },
  ]

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-5">
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSettingsTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
              settingsTab === t.id
                ? 'bg-[#0B4DD8] text-white shadow-xs'
                : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {settingsTab === 'trip' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-slate-600 block mb-1">Trip Dispatch Type</label>
            <select
              value={draftSettings.trip.dispatchType}
              onChange={(e) => updateDraft('trip', 'dispatchType', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            >
              <option value="One By One">One By One (Nearest Driver First)</option>
              <option value="All Drivers">All Nearby Drivers At Once</option>
            </select>
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              Driver Search Radius in Kilometer
            </label>
            <input
              type="number"
              value={draftSettings.trip.searchRadiusKm}
              onChange={(e) => updateDraft('trip', 'searchRadiusKm', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              User Can Schedule A Ride After &quot;X&quot; Minutes
            </label>
            <input
              type="number"
              value={draftSettings.trip.scheduleAfterMin}
              onChange={(e) => updateDraft('trip', 'scheduleAfterMin', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              Minimum Time For Find Drivers (Schedule Rides, Mins)
            </label>
            <input
              type="number"
              value={draftSettings.trip.minScheduleSearchMin}
              onChange={(e) => updateDraft('trip', 'minScheduleSearchMin', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              Customer Max Wait Time For Ambulance (Minutes)
            </label>
            <input
              type="number"
              value={draftSettings.trip.maxRegularFindMin}
              onChange={(e) => updateDraft('trip', 'maxRegularFindMin', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              Trip Accept / Reject Duration For Driver (Seconds)
            </label>
            <input
              type="number"
              value={draftSettings.trip.acceptRejectSec}
              onChange={(e) => updateDraft('trip', 'acceptRejectSec', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div className="md:col-span-2 p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 font-semibold">
            Nearby Driver Dispatch Rule: Customer booking notifications are sent to drivers within{' '}
            <strong>{draftSettings.trip.searchRadiusKm} km</strong> radius, and customer waits up to{' '}
            <strong>{draftSettings.trip.maxRegularFindMin} minutes</strong> for ambulance acceptance.
          </div>
        </div>
      )}

      {settingsTab === 'wallet' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              Minimum Wallet Amount To Withdraw (₹)
            </label>
            <input
              type="number"
              value={draftSettings.wallet.minWithdrawAmount}
              onChange={(e) => updateDraft('wallet', 'minWithdrawAmount', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              Driver Minimum Wallet Balance To Accept Trip (₹)
            </label>
            <input
              type="number"
              value={draftSettings.wallet.minDriverBalanceToAccept}
              onChange={(e) =>
                updateDraft('wallet', 'minDriverBalanceToAccept', Number(e.target.value))
              }
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              Minimum Customer Wallet Balance For Order (₹)
            </label>
            <input
              type="number"
              value={draftSettings.wallet.minCustomerOrderWallet ?? 0}
              onChange={(e) =>
                updateDraft('wallet', 'minCustomerOrderWallet', Number(e.target.value))
              }
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              Owner Minimum Wallet Balance (₹)
            </label>
            <input
              type="number"
              value={draftSettings.wallet.minOwnerBalance}
              onChange={(e) => updateDraft('wallet', 'minOwnerBalance', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div className="flex flex-col justify-center gap-2">
            <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={!!draftSettings.wallet.enableUserWallet}
                onChange={(e) => updateDraft('wallet', 'enableUserWallet', e.target.checked)}
              />
              Enable Customer Wallet Feature
            </label>
            <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={!!draftSettings.wallet.enableDriverWallet}
                onChange={(e) => updateDraft('wallet', 'enableDriverWallet', e.target.checked)}
              />
              Enable Driver Wallet Feature
            </label>
          </div>
        </div>
      )}

      {settingsTab === 'app' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-slate-600 block mb-1">App Name</label>
            <input
              value={draftSettings.app.appName}
              onChange={(e) => updateDraft('app', 'appName', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Currency Code &amp; Symbol</label>
            <input
              value={`${draftSettings.app.currencyCode} (${draftSettings.app.currencySymbol})`}
              onChange={(e) => updateDraft('app', 'currencyCode', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">NavBar Color</label>
            <div className="flex gap-2">
              <input
                type="color"
                value={draftSettings.app.navBarColor}
                onChange={(e) => updateDraft('app', 'navBarColor', e.target.value)}
                className="w-11 h-10 rounded border border-slate-300"
              />
              <input
                value={draftSettings.app.navBarColor}
                onChange={(e) => updateDraft('app', 'navBarColor', e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Side Bar Color</label>
            <div className="flex gap-2">
              <input
                type="color"
                value={draftSettings.app.sideBarColor}
                onChange={(e) => updateDraft('app', 'sideBarColor', e.target.value)}
                className="w-11 h-10 rounded border border-slate-300"
              />
              <input
                value={draftSettings.app.sideBarColor}
                onChange={(e) => updateDraft('app', 'sideBarColor', e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Helpline Number</label>
            <input
              value={draftSettings.app.helpline}
              onChange={(e) => updateDraft('app', 'helpline', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">SOS Emergency Number</label>
            <input
              value={draftSettings.app.sosNumber}
              onChange={(e) => updateDraft('app', 'sosNumber', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Hospital Commission (%)</label>
            <input
              type="number"
              value={draftSettings.app.hospitalCommissionPct ?? 5}
              onChange={(e) => updateDraft('app', 'hospitalCommissionPct', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div className="md:col-span-2 flex flex-wrap gap-4 pt-2">
            {[
              ['showOtpFeature', 'Show OTP Verification'],
              ['showBankInfo', 'Show Driver Bank Info'],
              ['enableRideLater', 'Enable Ride Later / Schedule'],
              ['enableOutstation', 'Enable Outstation Trips'],
              ['enableBedBooking', 'Enable Hospital & Rehab Bed Booking'],
            ].map(([k, lbl]) => (
              <label key={k} className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!draftSettings.app[k]}
                  onChange={(e) => updateDraft('app', k, e.target.checked)}
                />
                {lbl}
              </label>
            ))}
          </div>
        </div>
      )}

      {settingsTab === 'payment' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-slate-600 block mb-1">Razorpay Key ID</label>
            <input
              value={draftSettings.payment.razorpayKeyId}
              onChange={(e) => updateDraft('payment', 'razorpayKeyId', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Official UPI ID</label>
            <input
              value={draftSettings.payment.upiId}
              onChange={(e) => updateDraft('payment', 'upiId', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div className="md:col-span-2 flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={!!draftSettings.payment.razorpayEnabled}
                onChange={(e) => updateDraft('payment', 'razorpayEnabled', e.target.checked)}
              />
              Razorpay Online Gateway
            </label>
            <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={!!draftSettings.payment.cashEnabled}
                onChange={(e) => updateDraft('payment', 'cashEnabled', e.target.checked)}
              />
              Cash Payments
            </label>
            <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={!!draftSettings.payment.walletEnabled}
                onChange={(e) => updateDraft('payment', 'walletEnabled', e.target.checked)}
              />
              Wallet Payments
            </label>
          </div>
        </div>
      )}

      {settingsTab === 'referral' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              User Referral Earning Bonus (₹30 / ₹50)
            </label>
            <input
              type="number"
              value={draftSettings.referral.userBonus}
              onChange={(e) => updateDraft('referral', 'userBonus', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">
              Driver Referral Earning Bonus (₹)
            </label>
            <input
              type="number"
              value={draftSettings.referral.driverBonus}
              onChange={(e) => updateDraft('referral', 'driverBonus', Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div className="md:col-span-2 flex gap-2 flex-wrap">
            {[30, 50, 100].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => updateDraft('referral', 'userBonus', amt)}
                className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold cursor-pointer"
              >
                Quick Set User Bonus: ₹{amt}
              </button>
            ))}
          </div>
        </div>
      )}

      {settingsTab === 'mapFirebase' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-slate-600 block mb-1">Map Engine</label>
            <input
              value={draftSettings.mapFirebase.mapProvider}
              onChange={(e) => updateDraft('mapFirebase', 'mapProvider', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Default Service Hub</label>
            <input
              value={draftSettings.mapFirebase.defaultLocation}
              onChange={(e) => updateDraft('mapFirebase', 'defaultLocation', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div className="md:col-span-2">
            <label className="font-bold text-slate-600 block mb-1">
              Google Maps &amp; Places API Key (Optional — Key-Less Mode Active)
            </label>
            <input
              value={draftSettings.mapFirebase.googleMapsApiKey || ''}
              onChange={(e) => {
                const v = e.target.value
                updateDraft('mapFirebase', 'googleMapsApiKey', v)
                saveGoogleMapsApiKey(v)
              }}
              placeholder="Optional: Leave empty for Key-Less Maps &amp; 31,000+ India Hospital Directory"
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 font-mono"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Bina API key (zero Google Cloud billing) ke poora app crisp Google road tiles, Google Maps embed aur built-in 31,000+ India Hospital Directory + ArcGIS/OSM search ke sath smoothly chalta hai. Sirf billing-enabled key hone par hi yahan paste karein.
            </p>
          </div>
        </div>
      )}

      {settingsTab === 'mail' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-bold text-slate-600 block mb-1">Support Email</label>
            <input
              value={draftSettings.mail.supportEmail}
              onChange={(e) => updateDraft('mail', 'supportEmail', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">SMTP Host</label>
            <input
              value={draftSettings.mail.smtpHost}
              onChange={(e) => updateDraft('mail', 'smtpHost', e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300"
            />
          </div>
        </div>
      )}

      <div className="flex justify-end pt-3 border-t border-slate-100">
        <button
          type="button"
          onClick={() => {
            saveGoogleMapsApiKey(draftSettings?.mapFirebase?.googleMapsApiKey || '')
            onSaveConfig(
              { ...config, systemSettings: draftSettings },
              'System settings updated & synced to Supabase!'
            )
            showToast('System Settings Saved', 'success')
          }}
          className="px-5 py-2.5 rounded-lg bg-[#0B4DD8] hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
        >
          Save System Settings
        </button>
      </div>
    </div>
  )
}

export function AdminMasterDataSection({ subView, config, onSaveConfig }) {
  const [keyword, setKeyword] = useState('')
  const [val1, setVal1] = useState('')
  const [val2, setVal2] = useState('')
  const [pkgHours, setPkgHours] = useState(4)
  const [pkgKm, setPkgKm] = useState(40)
  const [pkgPrice, setPkgPrice] = useState(1800)
  const [pkgExtraKm, setPkgExtraKm] = useState(25)
  const [pkgExtraHr, setPkgExtraHr] = useState(350)
  const [editingPkgId, setEditingPkgId] = useState(null)
  const [pkgDraft, setPkgDraft] = useState(null)
  const [lightAccess, setLightAccess] = useState('Emergency Siren & Light')
  const [allowedCategories, setAllowedCategories] = useState('Local, Outstation')
  const [hasExpiry, setHasExpiry] = useState(true)
  const [hasIdNumber, setHasIdNumber] = useState(true)

  const mapConfig = {
    master_makes: { key: 'vehicleMakes', title: 'Vehicle Make', col1: 'Make Name', col2: null },
    master_models: { key: 'vehicleModels', title: 'Vehicle Model (Light & Ride Access)', col1: 'Model Name', col2: 'Make & Light / Categories' },
    master_countries: { key: 'countries', title: 'Country & Currency', col1: 'Country', col2: 'Currency' },
    master_driver_docs: { key: 'driverDocs', title: 'Driver Needed Documents', col1: 'Document Name', col2: 'Meta' },
    master_owner_docs: { key: 'ownerDocs', title: 'Owner Needed Documents', col1: 'Document Name', col2: 'Meta' },
    master_fleet_docs: { key: 'fleetDocs', title: 'Fleet Needed Documents', col1: 'Document Name', col2: 'Meta' },
    master_rental_packages: { key: 'rentalPackages', title: 'Rental Package Types (Hours, Km & Price)', col1: 'Package Name', col2: 'Hours / Km / Price' },
    master_banners: { key: 'banners', title: 'App Banner Images', col1: 'Banner Title', col2: 'Placement' },
  }

  const meta = mapConfig[subView] || mapConfig.master_makes
  const list = config.masterData?.[meta.key] || []
  const filtered = list.filter((item) =>
    JSON.stringify(item).toLowerCase().includes(keyword.toLowerCase())
  )

  const handleAdd = () => {
    if (!val1.trim()) return
    const id = `${meta.key.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`
    let entry = { id, name: val1.trim(), status: 'Active' }
    if (subView === 'master_models')
      entry = {
        id,
        name: val1.trim(),
        make: val2.trim() || 'Maruti Suzuki',
        lightAccess,
        allowedCategories,
        status: 'Active',
      }
    if (subView === 'master_countries') entry = { id, name: val1.trim(), currency: val2.trim() || 'INR (₹)', code: 'IN', dialCode: '+91', status: 'Active' }
    if (subView.endsWith('_docs')) entry = { id, name: val1.trim(), hasExpiry, hasIdNumber, status: 'Active' }
    if (subView === 'master_rental_packages')
      entry = {
        id,
        name: val1.trim(),
        hours: Number(pkgHours || 4),
        km: Number(pkgKm || 40),
        price: Number(pkgPrice || 1800),
        extraKmRate: Number(pkgExtraKm || 25),
        extraHourRate: Number(pkgExtraHr || 350),
        status: 'Active',
      }
    if (subView === 'master_banners') entry = { id, title: val1.trim(), subtitle: val2.trim() || '24x7 Service', placement: 'Customer Home', status: 'Active' }

    onSaveConfig(
      {
        ...config,
        masterData: { ...config.masterData, [meta.key]: [entry, ...list] },
      },
      `${meta.title} item added`
    )
    setVal1('')
    setVal2('')
  }

  const toggleStatus = (id) => {
    onSaveConfig(
      {
        ...config,
        masterData: {
          ...config.masterData,
          [meta.key]: list.map((x) =>
            x.id === id ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' } : x
          ),
        },
      },
      'Status updated'
    )
  }

  const removeItem = (id) => {
    onSaveConfig(
      {
        ...config,
        masterData: {
          ...config.masterData,
          [meta.key]: list.filter((x) => x.id !== id),
        },
      },
      'Item removed'
    )
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-bold text-base text-slate-800">{meta.title}</h2>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Enter Keyword"
            className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs outline-none"
          />
        </div>
      </div>

      {/* Quick Add Row */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        <input
          value={val1}
          onChange={(e) => setVal1(e.target.value)}
          placeholder={`New ${meta.col1}`}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white flex-1 min-w-[180px]"
        />
        {meta.col2 && !subView.endsWith('_docs') && subView !== 'master_rental_packages' && (
          <input
            value={val2}
            onChange={(e) => setVal2(e.target.value)}
            placeholder={subView === 'master_models' ? 'Make (e.g. Force Motors)' : meta.col2}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white w-48"
          />
        )}
        {subView === 'master_rental_packages' && (
          <>
            <input
              type="number"
              value={pkgHours}
              onChange={(e) => setPkgHours(Number(e.target.value))}
              placeholder="Hours"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white w-20"
            />
            <input
              type="number"
              value={pkgKm}
              onChange={(e) => setPkgKm(Number(e.target.value))}
              placeholder="Km"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white w-20"
            />
            <input
              type="number"
              value={pkgPrice}
              onChange={(e) => setPkgPrice(Number(e.target.value))}
              placeholder="Price ₹"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white w-24"
            />
            <input
              type="number"
              value={pkgExtraKm}
              onChange={(e) => setPkgExtraKm(Number(e.target.value))}
              placeholder="Extra ₹/km"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white w-24"
            />
            <input
              type="number"
              value={pkgExtraHr}
              onChange={(e) => setPkgExtraHr(Number(e.target.value))}
              placeholder="Extra ₹/hr"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white w-24"
            />
          </>
        )}
        {subView === 'master_models' && (
          <>
            <select
              value={lightAccess}
              onChange={(e) => setLightAccess(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="Emergency Siren & Light">Emergency Siren &amp; Light</option>
              <option value="Standard Beacon">Standard Beacon</option>
              <option value="No Siren Light (Normal)">No Siren Light (Normal)</option>
            </select>
            <input
              value={allowedCategories}
              onChange={(e) => setAllowedCategories(e.target.value)}
              placeholder="Categories (Local, Outstation)"
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white w-44"
            />
          </>
        )}
        {subView.endsWith('_docs') && (
          <>
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hasExpiry}
                onChange={(e) => setHasExpiry(e.target.checked)}
              />
              Has Expiry Date
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hasIdNumber}
                onChange={(e) => setHasIdNumber(e.target.checked)}
              />
              Has ID Number
            </label>
          </>
        )}
        <button
          type="button"
          onClick={handleAdd}
          className="px-4 py-2 rounded-lg bg-[#6366F1] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2.5 px-3">S.No</th>
              <th className="py-2.5 px-3">{meta.col1}</th>
              {meta.col2 && <th className="py-2.5 px-3">{meta.col2}</th>}
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((item, idx) => {
              const isEditingPkg = subView === 'master_rental_packages' && editingPkgId === item.id
              return (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3">{idx + 1}</td>
                  <td className="py-3 px-3 font-bold text-slate-800">
                    {isEditingPkg ? (
                      <input
                        value={pkgDraft.name}
                        onChange={(e) => setPkgDraft((p) => ({ ...p, name: e.target.value }))}
                        className="px-2 py-1 rounded border border-blue-500 w-44"
                      />
                    ) : (
                      item.name || item.title
                    )}
                  </td>
                  {meta.col2 && (
                    <td className="py-3 px-3 text-slate-600">
                      {subView.endsWith('_docs') ? (
                        `Expiry: ${item.hasExpiry ? 'Yes' : 'No'} • ID No: ${item.hasIdNumber ? 'Yes' : 'No'}`
                      ) : subView === 'master_models' ? (
                        `${item.make || '—'} • ${item.lightAccess || 'Standard Beacon'} (${item.allowedCategories || 'All'})`
                      ) : subView === 'master_rental_packages' ? (
                        isEditingPkg ? (
                          <div className="flex flex-wrap gap-1">
                            <input
                              type="number"
                              value={pkgDraft.hours}
                              onChange={(e) => setPkgDraft((p) => ({ ...p, hours: Number(e.target.value) }))}
                              className="w-14 px-1.5 py-1 rounded border border-blue-500"
                            />
                            <input
                              type="number"
                              value={pkgDraft.km}
                              onChange={(e) => setPkgDraft((p) => ({ ...p, km: Number(e.target.value) }))}
                              className="w-14 px-1.5 py-1 rounded border border-blue-500"
                            />
                            <input
                              type="number"
                              value={pkgDraft.price || 0}
                              onChange={(e) => setPkgDraft((p) => ({ ...p, price: Number(e.target.value) }))}
                              className="w-20 px-1.5 py-1 rounded border border-blue-500"
                            />
                          </div>
                        ) : (
                          `${item.hours} hrs / ${item.km} km • ${formatINR(item.price || item.hours * 500)} (Extra: ₹${item.extraKmRate || 25}/km, ₹${item.extraHourRate || 350}/hr)`
                        )
                      ) : (
                        item.make || item.currency || item.placement
                      )}
                    </td>
                  )}
                  <td className="py-3 px-3">
                    <StatusPill status={item.status} />
                  </td>
                  <td className="py-3 px-3 text-right space-x-1.5">
                    {subView === 'master_rental_packages' && (
                      isEditingPkg ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSaveConfig(
                              {
                                ...config,
                                masterData: {
                                  ...config.masterData,
                                  rentalPackages: list.map((x) => (x.id === item.id ? pkgDraft : x)),
                                },
                              },
                              'Rental package updated!'
                            )
                            setEditingPkgId(null)
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPkgId(item.id)
                            setPkgDraft({ ...item })
                          }}
                          className="px-2.5 py-1 rounded bg-indigo-600 text-white font-bold cursor-pointer"
                        >
                          Edit
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => toggleStatus(item.id)}
                      className="px-2.5 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                    >
                      {item.status === 'Active' ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="px-2.5 py-1 rounded bg-rose-50 text-rose-600 font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function AdminTripsAndUsersSection({
  subView,
  drivers,
  customers,
  customerBookings,
  transactions,
  portalAuthAccounts = { drivers: {}, customers: {} },
  config,
  onSaveConfig,
  onUpdateBookingStatus,
  onAssignDriverToBooking,
  onAdjustCustomerWallet,
  onAddCustomer,
  onAddAdmin,
  adminPassword,
  onUpdateAdminPassword,
  showToast,
}) {
  const [keyword, setKeyword] = useState('')
  const [selectedUserForHistory, setSelectedUserForHistory] = useState(null)
  const [userWalletAmt, setUserWalletAmt] = useState('')
  const [addUserOpen, setAddUserOpen] = useState(false)
  const [newUser, setNewUser] = useState({ name: '', mobile: '', email: '', address: '' })
  const [newAdminPass, setNewAdminPass] = useState('')
  const [newSubAdmin, setNewSubAdmin] = useState({ name: '', email: '', mobile: '', role: 'Driver Verification Officer' })
  const [newLocName, setNewLocName] = useState('')
  const [newLocPincode, setNewLocPincode] = useState('751001')
  const [newLocRadius, setNewLocRadius] = useState(DEFAULT_SERVICE_RADIUS_KM)
  const [newLocCoords, setNewLocCoords] = useState({ lat: 20.2961, lng: 85.8245 })
  const [selectedMapLocation, setSelectedMapLocation] = useState(() => config.serviceLocations?.[0] || { name: 'Indore, Madhya Pradesh', pincode: '452001', radiusKm: 35 })
  const [newZone, setNewZone] = useState({ name: '', location: 'Indore, Madhya Pradesh', pincode: '452001', keywords: '', radiusKm: 35 })
  const [locFilter, setLocFilter] = useState('both') // 'both' | 'drivers' | 'customers' | 'online_drivers'
  const [focusedPin, setFocusedPin] = useState(null)
  const [editingFareId, setEditingFareId] = useState(null)
  const [fareEditDraft, setFareEditDraft] = useState(null)
  const [addonPricingDraft, setAddonPricingDraft] = useState(config.addonAndSpecialPricing || {})
  const [distanceLimitsDraft, setDistanceLimitsDraft] = useState(
    config.categoryDistanceLimits || {
      microMaxKm: 40,
      miniMaxKm: 50,
      bigMaxKm: 100,
      outstationLimitKm: 40,
      outstationRuleMode: 'outside',
    }
  )
  const [newVehicleFare, setNewVehicleFare] = useState({ category: 'BLS', vehicleName: '', baseFare: 1200, hourlyRate: 0, perKm: 30, waitingPerMin: 5, adminCommissionPct: 10, hospitalCommissionPct: 5 })
  const [newVehicleType, setNewVehicleType] = useState({ name: '', capacity: '', price: 1200, commissionPct: 10, pricingMode: 'both' })
  const [editingVTypeId, setEditingVTypeId] = useState(null)
  const [vTypeDraft, setVTypeDraft] = useState(null)
  const [fleetFilter, setFleetFilter] = useState('All') // 'All' | 'Ambulance' | 'Rental' | 'Outstation'
  const [newFleet, setNewFleet] = useState({ vehicleNumber: '', vehicleName: '', vehicleType: 'Mini / BLS', fleetCategory: 'Ambulance', ownerName: 'Sai Seva Fleet Partner', assignedDriver: 'Rakesh Kumar' })
  const [editingHospital, setEditingHospital] = useState(null)
  const [newPrice, setNewPrice] = useState({
    location: 'India (All Regions)',
    vehicleType: 'Mini / BLS Ambulance',
    priceType: 'Ride Now',
    baseFare: 1200,
    baseDistanceKm: 5,
    perKm: 35,
    waitingPerMin: 5,
    adminCommissionPct: 10,
  })
  const [ownerDeclineTarget, setOwnerDeclineTarget] = useState(null)
  const [ownerDeclineReason, setOwnerDeclineReason] = useState('')
  const [newSos, setNewSos] = useState({ name: '', number: '' })
  const [newPromo, setNewPromo] = useState({ code: '', value: 10, discountType: 'Percent', validTill: '31 Dec 2026' })
  const [notifForm, setNotifForm] = useState({ target: 'All Drivers', title: '', message: '' })
  const [activeChatId, setActiveChatId] = useState(config.chats?.[0]?.id || null)
  const [chatReply, setChatReply] = useState('')
  const [hospDeclineTarget, setHospDeclineTarget] = useState(null)
  const [hospDeclineReason, setHospDeclineReason] = useState('')
  const [newGadiFare, setNewGadiFare] = useState({
    vehicleNumber: '',
    category: 'BLS',
    vehicleName: 'Eeco BLS Ambulance',
    baseFare: 1200,
    baseDistanceKm: 5,
    perKm: 35,
    commissionPct: 10,
    fixedCommission: 0,
  })

  // Hospitals & Rehab Management + Live 30s Bed Call Queue
  if (subView === 'hospitals_manage') {
    const {
      hospitals = [],
      hospitalRequests = [],
      onApproveHospital,
      onDisapproveHospital,
      onUpdateHospital,
    } = config.__runtimeHospitals || {}

    return (
      <div className="space-y-5">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-800">
                Registered Hospitals &amp; Rehab Centers ({hospitals.length})
              </h2>
              <p className="text-xs text-slate-500">
                Approve, disapprove, or edit hospital Wallet Balance (₹) &amp; Commission (% / Fixed ₹)
              </p>
            </div>
            <a
              href="./hospital/"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-lg bg-[#0B4DD8] text-white text-xs font-bold"
            >
              Open Hospital Login / Signup →
            </a>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[840px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-3">Hospital Name</th>
                  <th className="py-2.5 px-3">Type &amp; Area</th>
                  <th className="py-2.5 px-3">Mobile / Email</th>
                  <th className="py-2.5 px-3">Virtual Number</th>
                  <th className="py-2.5 px-3">Hospital Wallet</th>
                  <th className="py-2.5 px-3">Commission (% / Fixed ₹)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {hospitals.map((h) => {
                  const hWallet = Number(h.walletBalance ?? 0)
                  return (
                  <tr key={h.id}>
                    <td className="py-3 px-3 font-bold text-slate-900">{h.name}</td>
                    <td className="py-3 px-3">
                      <div>{h.kind}</div>
                      <div className="text-[11px] text-slate-400">{h.area}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div>{h.mobile}</div>
                      <div className="text-[11px] text-slate-400">{h.email}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-blue-700">
                      {h.virtualNumber}
                    </td>
                    <td className="py-3 px-3">
                      <div className={`font-extrabold ${hWallet > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {formatINR(hWallet)}
                      </div>
                      <div className="flex gap-1 mt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateHospital &&
                            onUpdateHospital({
                              ...h,
                              walletBalance: hWallet + 500,
                              walletHistory: [
                                {
                                  id: `HW-${Date.now()}`,
                                  title: 'Admin Wallet Credit',
                                  amount: 500,
                                  date: new Date().toLocaleString('en-IN'),
                                },
                                ...(h.walletHistory || []),
                              ],
                            })
                          }
                          className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold hover:bg-emerald-100 cursor-pointer"
                        >
                          +₹500
                        </button>
                        {hWallet > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateHospital &&
                              onUpdateHospital({
                                ...h,
                                walletBalance: 0,
                              })
                            }
                            className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold hover:bg-rose-100 cursor-pointer"
                            title="Pause bed bookings for this hospital"
                          >
                            Set ₹0
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-extrabold text-indigo-700">
                      {h.commissionMode === 'fixed' ? (
                        <span>₹{h.commissionFixed ?? 0} Fixed</span>
                      ) : h.commissionMode === 'pct' ? (
                        <span>{h.commissionPct ?? 5}%</span>
                      ) : (
                        <span>
                          {h.commissionPct ?? 5}%
                          {Number(h.commissionFixed || 0) > 0
                            ? ` + ₹${Number(h.commissionFixed)}`
                            : ''}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <StatusPill status={h.approvalStatus || 'Approved'} />
                      {h.declinedReason && h.approvalStatus === 'Disapproved' && (
                        <div className="text-[10px] text-rose-600 mt-0.5">{h.declinedReason}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingHospital({
                            ...h,
                            commissionPct: h.commissionPct ?? 5,
                            commissionFixed: h.commissionFixed ?? 0,
                            commissionMode: h.commissionMode || 'both',
                            walletBalance: Number(h.walletBalance ?? 0),
                          })
                        }
                        className="px-2.5 py-1 rounded bg-indigo-600 text-white font-bold cursor-pointer"
                      >
                        Edit / Comm (% &amp; ₹)
                      </button>
                      {h.approvalStatus !== 'Approved' && (
                        <button
                          type="button"
                          onClick={() => onApproveHospital && onApproveHospital(h)}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                      )}
                      {h.approvalStatus !== 'Disapproved' && (
                        <button
                          type="button"
                          onClick={() => {
                            setHospDeclineTarget(h)
                            setHospDeclineReason('')
                          }}
                          className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold cursor-pointer"
                        >
                          Disapprove
                        </button>
                      )}
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Edit Hospital & Commission Modal */}
        {editingHospital && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 shadow-2xl text-xs">
              <h3 className="font-display font-bold text-base text-slate-900">
                Edit Hospital / Rehab &amp; Commission — {editingHospital.name}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 block mb-1">Hospital / Rehab Name</label>
                  <input
                    value={editingHospital.name}
                    onChange={(e) => setEditingHospital((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Type</label>
                  <select
                    value={editingHospital.kind}
                    onChange={(e) => setEditingHospital((p) => ({ ...p, kind: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  >
                    <option value="Hospital">Hospital</option>
                    <option value="Rehab / Physiotherapy">Rehab / Physiotherapy</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Commission Type</label>
                  <select
                    value={editingHospital.commissionMode || 'both'}
                    onChange={(e) =>
                      setEditingHospital((p) => ({ ...p, commissionMode: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
                  >
                    <option value="both">Both (% + Fixed ₹)</option>
                    <option value="pct">Percentage Only (%)</option>
                    <option value="fixed">Fixed Amount Only (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Hospital Commission (%)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingHospital.commissionPct ?? 0}
                    onChange={(e) =>
                      setEditingHospital((p) => ({ ...p, commissionPct: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-blue-500 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Fixed Commission Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 200"
                    value={editingHospital.commissionFixed ?? 0}
                    onChange={(e) =>
                      setEditingHospital((p) => ({ ...p, commissionFixed: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-emerald-500 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Area / Address</label>
                  <input
                    value={editingHospital.area}
                    onChange={(e) => setEditingHospital((p) => ({ ...p, area: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Mobile</label>
                  <input
                    value={editingHospital.mobile}
                    onChange={(e) => setEditingHospital((p) => ({ ...p, mobile: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Hospital Wallet Balance (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingHospital.walletBalance ?? 0}
                    onChange={(e) =>
                      setEditingHospital((p) => ({ ...p, walletBalance: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-emerald-500 font-bold"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingHospital(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onUpdateHospital) onUpdateHospital(editingHospital)
                    setEditingHospital(null)
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0B4DD8] text-white font-bold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
          <h3 className="font-display font-bold text-sm text-slate-800">
            Live Hospital Bed Call Queue &amp; 2-Min Auto-Forward Log ({hospitalRequests.length})
          </h3>
          {hospitalRequests.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              No live hospital bed requests dispatched yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {hospitalRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs flex flex-wrap justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {req.patientName} ({req.bedType}) • Scheme: {req.paymentScheme}
                    </div>
                    <div className="text-slate-600">
                      Customer: {req.customerProfile?.name} • Virtual No:{' '}
                      <strong className="font-mono">{req.virtualNumber}</strong> • Target:{' '}
                      <strong>{req.acceptedHospitalName || req.targetHospitalName}</strong>
                    </div>
                    {req.missedHospitals?.length > 0 && (
                      <div className="text-[11px] text-amber-700 mt-0.5">
                        Auto-forwarded from:{' '}
                        {req.missedHospitals.map((m) => m.hospitalName).join(' → ')}
                      </div>
                    )}
                  </div>
                  <StatusPill status={req.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {hospDeclineTarget && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 shadow-xl">
              <h3 className="font-bold text-sm text-slate-900">
                Disapprove Hospital — {hospDeclineTarget.name}
              </h3>
              <textarea
                rows={3}
                value={hospDeclineReason}
                onChange={(e) => setHospDeclineReason(e.target.value)}
                placeholder="Enter reason for disapproval..."
                className="w-full p-3 rounded-lg border border-slate-300 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHospDeclineTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDisapproveHospital &&
                      onDisapproveHospital(
                        hospDeclineTarget,
                        hospDeclineReason.trim() || 'Rejected by Admin'
                      )
                    setHospDeclineTarget(null)
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  Confirm Disapprove
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // Service Locations (with Google Map Circle Maker + Pincode + Sync to Geofencing)
  if (subView === 'service_locations') {
    const locs = (config.serviceLocations || []).filter((l) =>
      `${l.name} ${l.pincode || ''}`.toLowerCase().includes(keyword.toLowerCase())
    )
    const previewArea = newLocName.trim() || selectedMapLocation?.name || 'Indore, Madhya Pradesh'
    const previewPincode = newLocPincode.trim() || selectedMapLocation?.pincode || '452001'
    const previewRadius = newLocRadius || selectedMapLocation?.radiusKm || 35

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-800">
                Service Locations &amp; Google Map Circle Maker
              </h2>
              <p className="text-xs text-slate-500">
                Add Service Area / City &amp; Pincode — bookings outside added locations show &ldquo;Service Not Available&rdquo;
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                  config.strictAreaOrderFilter
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                    : 'bg-slate-50 border-slate-300 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={!!config.strictAreaOrderFilter}
                  onChange={(e) =>
                    onSaveConfig(
                      { ...config, strictAreaOrderFilter: e.target.checked },
                      e.target.checked
                        ? 'Location Lock ON: Bookings outside added locations will show Service Not Available'
                        : 'Location Lock OFF: All India orders enabled'
                    )
                  }
                />
                <span>
                  {config.strictAreaOrderFilter
                    ? 'Lock ON: Outside Locations = Service Not Available'
                    : 'Enable Outside-Location Block'}
                </span>
              </label>
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Search area or pincode"
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <input
              value={newLocName}
              onChange={(e) => setNewLocName(e.target.value)}
              placeholder="City / Area (e.g. Indore, Vijay Nagar)"
              className="px-3 py-2 rounded-lg border border-slate-300 sm:col-span-2"
            />
            <input
              value={newLocPincode}
              onChange={(e) => setNewLocPincode(e.target.value)}
              placeholder="Pincode (e.g. 452001)"
              className="px-3 py-2 rounded-lg border border-slate-300"
            />
            <button
              type="button"
              onClick={() => {
                if (!newLocName.trim() && !newLocPincode.trim()) return
                const areaName = newLocName.trim() || `PIN ${newLocPincode.trim()}`
                const pin = newLocPincode.trim()
                const rad = Number(newLocRadius || 30)
                const newLoc = {
                  id: `LOC-${Date.now().toString().slice(-4)}`,
                  name: areaName,
                  pincode: pin,
                  radiusKm: rad,
                  timezone: 'Asia/Kolkata',
                  status: 'Active',
                }
                const syncedZone = {
                  id: `ZN-${Date.now().toString().slice(-4)}`,
                  name: `${areaName}${pin ? ` (${pin})` : ''}`,
                  location: areaName,
                  pincode: pin,
                  keywords: [areaName.toLowerCase(), pin].filter(Boolean).join(', '),
                  radiusKm: rad,
                  unit: 'Km',
                  status: 'Active',
                }
                setSelectedMapLocation(newLoc)
                onSaveConfig(
                  {
                    ...config,
                    strictAreaOrderFilter: true,
                    serviceLocations: [newLoc, ...(config.serviceLocations || [])],
                    geofencingZones: [syncedZone, ...(config.geofencingZones || [])],
                  },
                  `Location "${areaName}" added! Outside bookings will now show "Service Not Available".`
                )
                setNewLocName('')
              }}
              className="px-4 py-2 rounded-lg bg-[#6366F1] text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Location &amp; Circle
            </button>
          </div>

          <GoogleMapCirclePreview
            areaLabel={previewArea}
            pincode={previewPincode}
            radiusKm={previewRadius}
            onRadiusChange={(r) => setNewLocRadius(r)}
          />
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[540px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">S.No</th>
                <th className="py-2.5 px-3">Area / City</th>
                <th className="py-2.5 px-3">Pincode</th>
                <th className="py-2.5 px-3">Circle Radius</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {locs.map((loc, idx) => (
                <tr key={loc.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3">{idx + 1}</td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMapLocation(loc)
                        setNewLocPincode(loc.pincode || '')
                        setNewLocRadius(loc.radiusKm || 30)
                      }}
                      className="font-bold text-slate-900 hover:text-[#0B4DD8] cursor-pointer text-left"
                    >
                      {loc.name}
                    </button>
                  </td>
                  <td className="py-3 px-3 font-mono font-bold text-indigo-700">{loc.pincode || '—'}</td>
                  <td className="py-3 px-3 font-semibold">{loc.radiusKm || 30} km</td>
                  <td className="py-3 px-3">
                    <StatusPill status={loc.status} />
                  </td>
                  <td className="py-3 px-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMapLocation(loc)
                        setNewLocPincode(loc.pincode || '')
                        setNewLocRadius(loc.radiusKm || 30)
                      }}
                      className="px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 font-bold cursor-pointer"
                    >
                      Mark Circle
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveConfig(
                          {
                            ...config,
                            serviceLocations: config.serviceLocations.map((x) =>
                              x.id === loc.id
                                ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                                : x
                            ),
                          },
                          'Location status updated'
                        )
                      }
                      className="px-2.5 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                    >
                      Toggle
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveConfig(
                          {
                            ...config,
                            serviceLocations: config.serviceLocations.filter((x) => x.id !== loc.id),
                          },
                          'Location deleted'
                        )
                      }
                      className="px-2.5 py-1 rounded bg-rose-50 text-rose-600 font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // Owners (Approved / Pending / Disapproved)
  if (subView === 'owners_approved' || subView === 'owners_pending') {
    const targetStatus = subView === 'owners_approved' ? 'Approved' : 'Pending'
    const list = (config.owners || []).filter((o) =>
      subView === 'owners_approved' ? o.approvalStatus === 'Approved' : o.approvalStatus !== 'Approved'
    )
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <h2 className="font-display font-bold text-base text-slate-800">
          {targetStatus === 'Approved' ? 'Approved Fleet Owners' : 'Pending / Disapproved Fleet Owners'}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">Owner / Company</th>
                <th className="py-2.5 px-3">Contact</th>
                <th className="py-2.5 px-3">Location</th>
                <th className="py-2.5 px-3">Vehicles</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Declined Reason</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((o) => (
                <tr key={o.id}>
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900">{o.name}</div>
                    <div className="text-[11px] text-slate-500">{o.company}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div>{o.mobile}</div>
                    <div className="text-slate-400">{o.email}</div>
                  </td>
                  <td className="py-3 px-3">{o.location}</td>
                  <td className="py-3 px-3 font-bold">{o.totalVehicles}</td>
                  <td className="py-3 px-3">
                    <StatusPill status={o.approvalStatus} />
                  </td>
                  <td className="py-3 px-3 text-rose-600">{o.declinedReason || '--'}</td>
                  <td className="py-3 px-3 text-right space-x-1.5">
                    {o.approvalStatus !== 'Approved' && (
                      <button
                        type="button"
                        onClick={() =>
                          onSaveConfig(
                            {
                              ...config,
                              owners: config.owners.map((x) =>
                                x.id === o.id
                                  ? { ...x, approvalStatus: 'Approved', declinedReason: '' }
                                  : x
                              ),
                            },
                            `Owner ${o.name} Approved`
                          )
                        }
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    {o.approvalStatus !== 'Disapproved' && (
                      <button
                        type="button"
                        onClick={() => {
                          setOwnerDeclineTarget(o)
                          setOwnerDeclineReason('')
                        }}
                        className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        Disapprove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {ownerDeclineTarget && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 shadow-xl">
              <h3 className="font-bold text-sm text-slate-900">
                Disapprove Owner — {ownerDeclineTarget.name}
              </h3>
              <textarea
                rows={3}
                value={ownerDeclineReason}
                onChange={(e) => setOwnerDeclineReason(e.target.value)}
                placeholder="Enter reason for disapproval..."
                className="w-full p-3 rounded-lg border border-slate-300 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOwnerDeclineTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveConfig(
                      {
                        ...config,
                        owners: config.owners.map((x) =>
                          x.id === ownerDeclineTarget.id
                            ? {
                                ...x,
                                approvalStatus: 'Disapproved',
                                declinedReason: ownerDeclineReason.trim() || 'Rejected by Admin',
                              }
                            : x
                        ),
                      },
                      `Owner ${ownerDeclineTarget.name} Disapproved`
                    )
                    setOwnerDeclineTarget(null)
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  Confirm Disapprove
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // Manage Fleet / Fleet Drivers (All Ambulance, Rental & Outstation Vehicles)
  if (subView === 'manage_fleet' || subView === 'fleet_drivers') {
    const fleetList = (config.fleetVehicles || []).filter((f) => {
      if (fleetFilter !== 'All' && (f.fleetCategory || 'Ambulance') !== fleetFilter) return false
      if (!keyword.trim()) return true
      const q = keyword.toLowerCase()
      return (
        String(f.vehicleNumber || '').toLowerCase().includes(q) ||
        String(f.vehicleName || '').toLowerCase().includes(q) ||
        String(f.vehicleType || '').toLowerCase().includes(q) ||
        String(f.assignedDriver || '').toLowerCase().includes(q)
      )
    })

    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base text-slate-800">
              {subView === 'manage_fleet'
                ? `Manage Fleet — All Ambulance, Rental & Outstation (${fleetList.length})`
                : 'Fleet Assigned Drivers'}
            </h2>
            <p className="text-xs text-slate-500">
              Manage all Ambulance, Local Rental &amp; Outstation vehicles in your fleet
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {['All', 'Ambulance', 'Rental', 'Outstation'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFleetFilter(cat)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  fleetFilter === cat
                    ? 'bg-[#0B4DD8] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
          <select
            value={newFleet.fleetCategory}
            onChange={(e) => setNewFleet((p) => ({ ...p, fleetCategory: e.target.value }))}
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          >
            <option value="Ambulance">Ambulance</option>
            <option value="Rental">Rental</option>
            <option value="Outstation">Outstation</option>
          </select>
          <input
            value={newFleet.vehicleNumber}
            onChange={(e) => setNewFleet((p) => ({ ...p, vehicleNumber: e.target.value }))}
            placeholder="Vehicle No (MP09...)"
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <input
            value={newFleet.vehicleName}
            onChange={(e) => setNewFleet((p) => ({ ...p, vehicleName: e.target.value }))}
            placeholder="Vehicle Name *"
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <input
            value={newFleet.vehicleType}
            onChange={(e) => setNewFleet((p) => ({ ...p, vehicleType: e.target.value }))}
            placeholder="Sub-Type (ICU/BLS)"
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <input
            value={newFleet.assignedDriver}
            onChange={(e) => setNewFleet((p) => ({ ...p, assignedDriver: e.target.value }))}
            placeholder="Assigned Driver"
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <button
            type="button"
            onClick={() => {
              if (!newFleet.vehicleNumber.trim() && !newFleet.vehicleName.trim()) return
              onSaveConfig(
                {
                  ...config,
                  fleetVehicles: [
                    {
                      id: `FLT-${Date.now().toString().slice(-4)}`,
                      ...newFleet,
                      vehicleNumber: newFleet.vehicleNumber.trim() || 'MP09 NEW 108',
                      vehicleName: newFleet.vehicleName.trim() || newFleet.vehicleType,
                      status: 'Active',
                    },
                    ...(config.fleetVehicles || []),
                  ],
                },
                'Fleet vehicle added!'
              )
              setNewFleet({
                vehicleNumber: '',
                vehicleName: '',
                vehicleType: 'Mini / BLS',
                fleetCategory: 'Ambulance',
                ownerName: 'Sai Seva Fleet Partner',
                assignedDriver: 'Rakesh Kumar',
              })
            }}
            className="px-3 py-2 rounded-lg bg-[#6366F1] text-white font-bold cursor-pointer"
          >
            + Add Fleet
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Vehicle Number</th>
                <th className="py-2.5 px-3">Vehicle Name &amp; Type</th>
                <th className="py-2.5 px-3">Owner</th>
                <th className="py-2.5 px-3">Assigned Driver</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fleetList.map((f) => (
                <tr key={f.id}>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                      {f.fleetCategory || 'Ambulance'}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-bold text-slate-900">{f.vehicleNumber}</td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-800">{f.vehicleName || f.vehicleType}</div>
                    <div className="text-[10px] text-slate-400">{f.vehicleType}</div>
                  </td>
                  <td className="py-3 px-3">{f.ownerName}</td>
                  <td className="py-3 px-3 font-semibold text-blue-700">{f.assignedDriver}</td>
                  <td className="py-3 px-3">
                    <StatusPill status={f.status} />
                  </td>
                  <td className="py-3 px-3 text-right space-x-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveConfig(
                          {
                            ...config,
                            fleetVehicles: config.fleetVehicles.map((x) =>
                              x.id === f.id
                                ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                                : x
                            ),
                          },
                          'Fleet status updated'
                        )
                      }
                      className="px-2.5 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                    >
                      Toggle
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveConfig(
                          {
                            ...config,
                            fleetVehicles: config.fleetVehicles.filter((x) => x.id !== f.id),
                          },
                          'Fleet vehicle removed'
                        )
                      }
                      className="px-2.5 py-1 rounded bg-rose-50 text-rose-600 font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // Admins & Security Password
  if (subView === 'admins_list') {
    return (
      <div className="space-y-5">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <h2 className="font-display font-bold text-base text-slate-800">
            Sub-Admins &amp; Staff Directory
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <input
              value={newSubAdmin.name}
              onChange={(e) => setNewSubAdmin((p) => ({ ...p, name: e.target.value }))}
              placeholder="Admin Name"
              className="px-3 py-2 rounded-lg border border-slate-300"
            />
            <input
              value={newSubAdmin.email}
              onChange={(e) => setNewSubAdmin((p) => ({ ...p, email: e.target.value }))}
              placeholder="Email"
              className="px-3 py-2 rounded-lg border border-slate-300"
            />
            <input
              value={newSubAdmin.mobile}
              onChange={(e) => setNewSubAdmin((p) => ({ ...p, mobile: e.target.value }))}
              placeholder="Mobile"
              className="px-3 py-2 rounded-lg border border-slate-300"
            />
            <select
              value={newSubAdmin.role}
              onChange={(e) => setNewSubAdmin((p) => ({ ...p, role: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300"
            >
              {(config.privileges || []).map((r) => (
                <option key={r.id} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                if (!newSubAdmin.name.trim()) return
                onAddAdmin(newSubAdmin)
                setNewSubAdmin({
                  name: '',
                  email: '',
                  mobile: '',
                  role: 'Driver Verification Officer',
                })
              }}
              className="px-4 py-2 rounded-lg bg-[#6366F1] text-white font-bold cursor-pointer"
            >
              + Add Admin
            </button>
          </div>

          <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[480px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Mobile</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(config.subAdmins || []).map((a) => (
                <tr key={a.id}>
                  <td className="py-3 px-3 font-bold text-slate-900">{a.name}</td>
                  <td className="py-3 px-3">{a.email}</td>
                  <td className="py-3 px-3">{a.mobile}</td>
                  <td className="py-3 px-3 font-semibold text-indigo-700">{a.role}</td>
                  <td className="py-3 px-3">
                    <StatusPill status={a.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs max-w-md space-y-3">
          <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900">
            <Lock className="w-4 h-4 text-blue-600" />
            Update Primary Admin Login Password (Supabase)
          </div>
          <div className="text-[11px] text-slate-500">
            Current password length: {adminPassword.length} chars
          </div>
          <input
            type="password"
            value={newAdminPass}
            onChange={(e) => setNewAdminPass(e.target.value)}
            placeholder="Enter new admin password"
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (newAdminPass.trim().length < 4) {
                showToast('Password must be at least 4 characters', 'error')
                return
              }
              onUpdateAdminPassword(newAdminPass.trim())
              setNewAdminPass('')
            }}
            className="px-4 py-2.5 rounded-lg bg-[#0B4DD8] text-white text-xs font-bold cursor-pointer"
          >
            Update Admin Password
          </button>
        </div>
      </div>
    )
  }

  // Vehicle Types (with Price ₹ button, % Commission button, and Both / Price / % Mode selector)
  if (subView === 'vehicle_types') {
    const list = (config.vehicleTypes || []).filter((v) =>
      v.name.toLowerCase().includes(keyword.toLowerCase())
    )
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-rose-600">
              Set Base Price (₹), Commission (%), or Both for each Vehicle Type
            </div>
            <h2 className="font-display font-bold text-base text-slate-800 mt-1">
              Ambulance &amp; Vehicle Types
            </h2>
          </div>
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Enter Keyword"
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
          />
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
          <input
            value={newVehicleType.name}
            onChange={(e) => setNewVehicleType((p) => ({ ...p, name: e.target.value }))}
            placeholder="Type Name (e.g. Neonatal ICU)"
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white sm:col-span-2"
          />
          <input
            value={newVehicleType.capacity}
            onChange={(e) => setNewVehicleType((p) => ({ ...p, capacity: e.target.value }))}
            placeholder="Capacity"
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <input
            type="number"
            value={newVehicleType.price}
            onChange={(e) => setNewVehicleType((p) => ({ ...p, price: Number(e.target.value) }))}
            placeholder="Price ₹"
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <input
            type="number"
            value={newVehicleType.commissionPct}
            onChange={(e) =>
              setNewVehicleType((p) => ({ ...p, commissionPct: Number(e.target.value) }))
            }
            placeholder="Comm %"
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <div className="flex gap-1.5">
            <select
              value={newVehicleType.pricingMode}
              onChange={(e) => setNewVehicleType((p) => ({ ...p, pricingMode: e.target.value }))}
              className="px-2 py-2 rounded-lg border border-slate-300 bg-white flex-1"
            >
              <option value="both">Both (₹ + %)</option>
              <option value="price">Price (₹) Only</option>
              <option value="percent">% Only</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (!newVehicleType.name.trim()) return
                onSaveConfig(
                  {
                    ...config,
                    vehicleTypes: [
                      ...(config.vehicleTypes || []),
                      {
                        id: `VT-${Date.now().toString().slice(-4)}`,
                        name: newVehicleType.name.trim(),
                        iconType: 'Ambulance',
                        capacity: newVehicleType.capacity.trim() || '1 Patient + Attendant',
                        price: Number(newVehicleType.price || 1200),
                        commissionPct: Number(newVehicleType.commissionPct || 10),
                        pricingMode: newVehicleType.pricingMode || 'both',
                        status: 'Active',
                      },
                    ],
                  },
                  'Vehicle type added with Price & %'
                )
                setNewVehicleType({ name: '', capacity: '', price: 1200, commissionPct: 10, pricingMode: 'both' })
              }}
              className="px-3 py-2 rounded-lg bg-[#6366F1] text-white font-bold cursor-pointer"
            >
              + Add
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[840px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">S.No</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Mode (Price / % / Both)</th>
                <th className="py-2.5 px-3">Price (₹)</th>
                <th className="py-2.5 px-3">Commission (%)</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((v, idx) => {
                const isEditing = editingVTypeId === v.id
                const mode = (isEditing ? vTypeDraft?.pricingMode : v.pricingMode) || 'both'
                return (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3">{idx + 1}</td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{v.name}</div>
                      <div className="text-[10px] text-slate-400">{v.capacity}</div>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={mode}
                        onChange={(e) => {
                          const nextMode = e.target.value
                          if (isEditing) {
                            setVTypeDraft((p) => ({ ...p, pricingMode: nextMode }))
                          } else {
                            onSaveConfig(
                              {
                                ...config,
                                vehicleTypes: config.vehicleTypes.map((x) =>
                                  x.id === v.id ? { ...x, pricingMode: nextMode } : x
                                ),
                              },
                              `Pricing mode set to ${nextMode.toUpperCase()}`
                            )
                          }
                        }}
                        className="px-2 py-1 rounded border border-slate-300 bg-white font-bold"
                      >
                        <option value="both">Both (Price + %)</option>
                        <option value="price">Price (₹) Only</option>
                        <option value="percent">% Only</option>
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      {isEditing ? (
                        <input
                          type="number"
                          value={vTypeDraft.price ?? 1200}
                          onChange={(e) =>
                            setVTypeDraft((p) => ({ ...p, price: Number(e.target.value) }))
                          }
                          className="w-24 px-2 py-1 rounded border border-blue-500 font-bold"
                        />
                      ) : (
                        <span className={mode === 'percent' ? 'text-slate-400 line-through' : 'font-extrabold text-emerald-700'}>
                          {formatINR(v.price ?? 1200)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {isEditing ? (
                        <input
                          type="number"
                          value={vTypeDraft.commissionPct ?? 10}
                          onChange={(e) =>
                            setVTypeDraft((p) => ({ ...p, commissionPct: Number(e.target.value) }))
                          }
                          className="w-20 px-2 py-1 rounded border border-blue-500 font-bold"
                        />
                      ) : (
                        <span className={mode === 'price' ? 'text-slate-400 line-through' : 'font-extrabold text-indigo-700'}>
                          {v.commissionPct ?? 10}%
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <StatusPill status={v.status} />
                    </td>
                    <td className="py-3 px-3 text-right space-x-1.5">
                      {isEditing ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSaveConfig(
                              {
                                ...config,
                                vehicleTypes: config.vehicleTypes.map((x) =>
                                  x.id === v.id ? vTypeDraft : x
                                ),
                              },
                              `Updated Price & % for ${v.name}`
                            )
                            setEditingVTypeId(null)
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          Save Both
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingVTypeId(v.id)
                              setVTypeDraft({ ...v, price: v.price ?? 1200, commissionPct: v.commissionPct ?? 10, pricingMode: 'price' })
                            }}
                            className="px-2 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                          >
                            + Price ₹
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingVTypeId(v.id)
                              setVTypeDraft({ ...v, price: v.price ?? 1200, commissionPct: v.commissionPct ?? 10, pricingMode: 'percent' })
                            }}
                            className="px-2 py-1 rounded bg-indigo-600 text-white font-bold cursor-pointer"
                          >
                            + %
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingVTypeId(v.id)
                              setVTypeDraft({ ...v, price: v.price ?? 1200, commissionPct: v.commissionPct ?? 10, pricingMode: 'both' })
                            }}
                            className="px-2 py-1 rounded bg-slate-900 text-white font-bold cursor-pointer"
                          >
                            Both
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onSaveConfig(
                            {
                              ...config,
                              vehicleTypes: config.vehicleTypes.map((x) =>
                                x.id === v.id
                                  ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                                  : x
                              ),
                            },
                            'Vehicle type status updated'
                          )
                        }
                        className="px-2 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                      >
                        Toggle
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // Live Locations View (Drivers + Customers on Radar Map & Live Address List)
  if (subView === 'live_locations') {
    const visibleDrivers =
      locFilter === 'customers'
        ? []
        : locFilter === 'online_drivers'
        ? drivers.filter((d) => d.is_online)
        : drivers
    const visibleCustomers =
      locFilter === 'drivers' || locFilter === 'online_drivers' ? [] : customers

    // Deterministic visual pin positions on the 400x260 radar map (or parse GPS coords if present)
    const getPinCoords = (text, idx, isDriver) => {
      const m = String(text || '').match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/)
      if (m) {
        const lat = parseFloat(m[1])
        const lng = parseFloat(m[2])
        const x = 60 + ((Math.abs(lng * 1000) % 280))
        const y = 40 + ((Math.abs(lat * 1000) % 180))
        return { x, y, hasGps: true }
      }
      const x = isDriver ? 75 + ((idx * 67) % 250) : 95 + ((idx * 83) % 230)
      const y = isDriver ? 55 + ((idx * 53) % 150) : 70 + ((idx * 61) % 140)
      return { x, y, hasGps: false }
    }

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-800">
                Live Locations — Drivers &amp; Customers Tracker
              </h2>
              <p className="text-xs text-slate-500">
                Track all Driver vehicles ({drivers.length}) and Customer pickup/drop locations ({customers.length}) in real time
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { id: 'both', label: 'Both (Drivers & Customers)' },
                { id: 'online_drivers', label: 'Online Drivers Only' },
                { id: 'drivers', label: 'All Drivers' },
                { id: 'customers', label: 'Customers Only' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLocFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    locFilter === f.id
                      ? 'bg-[#0B4DD8] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Live Map Plotting All Drivers & Customers */}
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-[#ECEFF1]">
            <svg viewBox="0 0 400 240" className="w-full h-72 sm:h-80">
              <rect width="400" height="240" fill="#F1F5F9" />
              <path d="M20 20H115V80H20Z" fill="#D9F0DC" />
              <path d="M280 150H380V225H280Z" fill="#D9F0DC" />
              <path d="M-10 115 Q 100 95, 195 135 T 410 120" fill="none" stroke="#BFE0F9" strokeWidth="14" />
              <g stroke="#FFFFFF" strokeWidth="4">
                <line x1="0" y1="60" x2="400" y2="60" />
                <line x1="0" y1="165" x2="400" y2="165" />
                <line x1="90" y1="0" x2="90" y2="240" />
                <line x1="205" y1="0" x2="205" y2="240" />
                <line x1="310" y1="0" x2="310" y2="240" />
              </g>
              <path d="M20 220 L 155 140 L 265 110 L 385 30" fill="none" stroke="#FDE68A" strokeWidth="7" />

              {visibleDrivers.map((d, idx) => {
                const pos = getPinCoords(d.go_to_address, idx, true)
                return (
                  <g
                    key={`drv-${d.id}`}
                    className="cursor-pointer"
                    onClick={() =>
                      setFocusedPin({
                        type: 'Driver',
                        title: `${d.name} (${d.vehicle_number || d.id})`,
                        sub: d.go_to_address || 'Active City GPS',
                        status: d.is_online ? 'ON DUTY' : 'OFF DUTY',
                        phone: d.mobile,
                      })
                    }
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r="14"
                      fill={d.is_online ? '#16A34A' : '#64748B'}
                      fillOpacity="0.2"
                    />
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r="7"
                      fill={d.is_online ? '#16A34A' : '#475569'}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text x={pos.x + 10} y={pos.y + 3} fontSize="8" fontWeight="700" fill="#0F172A">
                      🚑 {d.name}
                    </text>
                  </g>
                )
              })}

              {visibleCustomers.map((c, idx) => {
                const pos = getPinCoords(c.location_label || c.pickup_address, idx, false)
                return (
                  <g
                    key={`cust-${c.id}`}
                    className="cursor-pointer"
                    onClick={() =>
                      setFocusedPin({
                        type: 'Customer',
                        title: c.name,
                        sub: `Pickup: ${c.pickup_address || c.location_label || '—'} → Drop: ${c.drop_address || '—'}`,
                        status: 'Customer',
                        phone: c.mobile,
                      })
                    }
                  >
                    <circle cx={pos.x} cy={pos.y} r="13" fill="#2563EB" fillOpacity="0.18" />
                    <circle cx={pos.x} cy={pos.y} r="6.5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2" />
                    <text x={pos.x + 9} y={pos.y + 3} fontSize="8" fontWeight="700" fill="#1E3A8A">
                      📍 {c.name}
                    </text>
                  </g>
                )
              })}
            </svg>

            <div className="bg-white/95 border-t border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-4 font-bold">
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" /> Driver Online ({drivers.filter((d) => d.is_online).length})
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span className="w-3 h-3 rounded-full bg-slate-500 inline-block" /> Driver Offline
                </span>
                <span className="inline-flex items-center gap-1.5 text-blue-700">
                  <span className="w-3 h-3 rounded-full bg-blue-600 inline-block" /> Customer ({customers.length})
                </span>
              </div>
              {focusedPin && (
                <div className="font-semibold text-slate-800">
                  <strong>[{focusedPin.type}] {focusedPin.title}</strong> • {focusedPin.sub} ({focusedPin.phone})
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Side-by-Side Driver & Customer Location Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h3 className="font-bold text-sm text-slate-800">
              Drivers Live Location ({visibleDrivers.length})
            </h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {visibleDrivers.map((d) => (
                <div
                  key={d.id}
                  onClick={() =>
                    setFocusedPin({
                      type: 'Driver',
                      title: `${d.name} (${d.vehicle_number || d.id})`,
                      sub: d.go_to_address || 'Active City GPS',
                      status: d.is_online ? 'ON DUTY' : 'OFF DUTY',
                      phone: d.mobile,
                    })
                  }
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-emerald-400 cursor-pointer text-xs flex justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {d.name} • {d.vehicle_name} ({d.vehicle_number || '—'})
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      Location: <strong>{d.go_to_address || 'City GPS Active'}</strong>
                    </div>
                    <div className="text-[11px] text-slate-400">Mobile: {d.mobile}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded h-fit text-[10px] font-bold ${
                      d.is_online ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {d.is_online ? 'ON DUTY' : 'OFF DUTY'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h3 className="font-bold text-sm text-slate-800">
              Customers Live Location ({visibleCustomers.length})
            </h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {visibleCustomers.map((c) => (
                <div
                  key={c.id}
                  onClick={() =>
                    setFocusedPin({
                      type: 'Customer',
                      title: c.name,
                      sub: `Pickup: ${c.pickup_address || c.location_label || '—'} → Drop: ${c.drop_address || '—'}`,
                      status: 'Customer',
                      phone: c.mobile,
                    })
                  }
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-blue-400 cursor-pointer text-xs"
                >
                  <div className="font-bold text-slate-900">
                    {c.name} ({c.mobile})
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    GPS / Area: <strong>{c.location_label || '—'}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Pickup: {c.pickup_address || '—'} • Drop: {c.drop_address || '—'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Geofencing & Area Order Control (Google Map + Pincode Sync with Service Locations)
  if (subView === 'geofencing') {
    const strictOn = !!config.strictAreaOrderFilter
    const mapPreviewName = newZone.name.trim() || selectedMapLocation?.name || 'Indore, Madhya Pradesh'
    const mapPreviewPin = newZone.pincode.trim() || selectedMapLocation?.pincode || '452001'
    const mapPreviewRadius = newZone.radiusKm || selectedMapLocation?.radiusKm || 35

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-slate-800">
                Geofencing (Google Map + Pincode &amp; Area Sync)
              </h2>
              <p className="text-xs text-slate-500">
                Add Area + Pincode here to show live on Google Map AND sync the exact same Area &amp; Pincode to Service Locations
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={strictOn}
                onChange={(e) =>
                  onSaveConfig(
                    { ...config, strictAreaOrderFilter: e.target.checked },
                    e.target.checked
                      ? 'Strict Area Filter ON — Orders restricted to active zones!'
                      : 'Strict Area Filter OFF — All India orders allowed'
                  )
                }
              />
              <span className={strictOn ? 'text-emerald-700' : 'text-slate-700'}>
                {strictOn
                  ? 'Active: Accept Orders ONLY Inside Added Areas/Zones'
                  : 'Allow All India Orders (Click to Restrict to Zones Only)'}
              </span>
            </label>
          </div>

          <GoogleMapCirclePreview
            areaLabel={mapPreviewName}
            pincode={mapPreviewPin}
            radiusKm={mapPreviewRadius}
            onRadiusChange={(r) => setNewZone((p) => ({ ...p, radiusKm: r }))}
          />
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <input
              value={newZone.name}
              onChange={(e) => setNewZone((p) => ({ ...p, name: e.target.value }))}
              placeholder="Area / City Name (e.g. Indore)"
              className="px-3 py-2 rounded-lg border border-slate-300"
            />
            <input
              value={newZone.pincode}
              onChange={(e) => setNewZone((p) => ({ ...p, pincode: e.target.value }))}
              placeholder="Pincode (e.g. 452001)"
              className="px-3 py-2 rounded-lg border border-slate-300"
            />
            <input
              value={newZone.keywords}
              onChange={(e) => setNewZone((p) => ({ ...p, keywords: e.target.value }))}
              placeholder="Area Keywords (vijay nagar, rajwada)"
              className="px-3 py-2 rounded-lg border border-slate-300 sm:col-span-2"
            />
            <button
              type="button"
              onClick={() => {
                if (!newZone.name.trim() && !newZone.pincode.trim()) return
                const area = newZone.name.trim() || `PIN ${newZone.pincode.trim()}`
                const pin = newZone.pincode.trim()
                const rad = Number(newZone.radiusKm || 35)
                const kw = [newZone.keywords.trim(), area.toLowerCase(), pin]
                  .filter(Boolean)
                  .join(', ')
                const createdZone = {
                  id: `ZN-${Date.now().toString().slice(-4)}`,
                  name: `${area}${pin ? ` (${pin})` : ''}`,
                  location: area,
                  pincode: pin,
                  keywords: kw,
                  radiusKm: rad,
                  unit: 'Km',
                  status: 'Active',
                }
                const syncedLocation = {
                  id: `LOC-${Date.now().toString().slice(-4)}`,
                  name: area,
                  pincode: pin,
                  radiusKm: rad,
                  timezone: 'Asia/Kolkata',
                  status: 'Active',
                }
                setSelectedMapLocation(syncedLocation)
                onSaveConfig(
                  {
                    ...config,
                    geofencingZones: [createdZone, ...(config.geofencingZones || [])],
                    serviceLocations: [
                      syncedLocation,
                      ...(config.serviceLocations || []).filter(
                        (l) => l.name.toLowerCase() !== area.toLowerCase() || l.pincode !== pin
                      ),
                    ],
                  },
                  `Zone ${area} (${pin}) saved & synced to Service Locations!`
                )
                setNewZone({ name: '', location: '', pincode: '', keywords: '', radiusKm: 35 })
              }}
              className="px-3 py-2 rounded-lg bg-[#6366F1] text-white font-bold cursor-pointer"
            >
              + Add &amp; Sync Location
            </button>
          </div>

          <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[540px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">Zone / Area Name</th>
                <th className="py-2.5 px-3">Pincode</th>
                <th className="py-2.5 px-3">Allowed Area / Pincode Keywords</th>
                <th className="py-2.5 px-3">Radius</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(config.geofencingZones || []).map((z) => (
                <tr key={z.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        setNewZone({
                          name: z.location || z.name,
                          location: z.location || z.name,
                          pincode: z.pincode || '',
                          keywords: z.keywords || '',
                          radiusKm: z.radiusKm || 35,
                        })
                        setSelectedMapLocation({
                          name: z.location || z.name,
                          pincode: z.pincode || '',
                          radiusKm: z.radiusKm || 35,
                        })
                      }}
                      className="font-bold text-slate-900 hover:text-[#0B4DD8] cursor-pointer text-left"
                    >
                      {z.name}
                    </button>
                  </td>
                  <td className="py-3 px-3 font-mono font-bold text-indigo-700">{z.pincode || '—'}</td>
                  <td className="py-3 px-3 text-slate-600">{z.keywords || z.location}</td>
                  <td className="py-3 px-3 font-semibold">{z.radiusKm} {z.unit}</td>
                  <td className="py-3 px-3">
                    <StatusPill status={z.status} />
                  </td>
                  <td className="py-3 px-3 text-right space-x-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveConfig(
                          {
                            ...config,
                            geofencingZones: config.geofencingZones.map((x) =>
                              x.id === z.id
                                ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                                : x
                            ),
                          },
                          'Zone updated'
                        )
                      }
                      className="px-2.5 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                    >
                      Toggle
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveConfig(
                          {
                            ...config,
                            geofencingZones: config.geofencingZones.filter((x) => x.id !== z.id),
                          },
                          'Zone removed'
                        )
                      }
                      className="px-2.5 py-1 rounded bg-rose-50 text-rose-600 font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>

        {/* Live Orders Inside vs Outside Zone Check */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-2.5">
          <h3 className="font-bold text-sm text-slate-800">
            Recent Customer Orders — Zone Coverage Check
          </h3>
          <div className="space-y-2">
            {customerBookings.slice(0, 6).map((b) => {
              const res = checkAreaAllowed(b.pickup, b.drop_location, { ...config, strictAreaOrderFilter: true })
              return (
                <div
                  key={b.id}
                  className="p-3 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900">{b.id}</span> • {b.customer_name} •{' '}
                    <span className="text-slate-600">{b.pickup} → {b.drop_location}</span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded font-bold text-[10px] ${
                      res.allowed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {res.allowed ? `Inside Zone (${res.matchedZone?.name || 'Matched'})` : 'Outside Active Zones'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  // Option 6: Fair & Location Lock with Interactive Google Map
  if (subView === 'location_fare_lock') {
    const strictOn = !!config.strictAreaOrderFilter
    const locs = (config.serviceLocations || []).filter(
      (l) => !String(l.name || '').toLowerCase().includes('all regions')
    )
    const activeCity = locs.find((l) => l.status === 'Active') || locs[0] || null
    const applyCityCenterPreset = (preset) => {
      const rKm = Number(newLocRadius || DEFAULT_SERVICE_RADIUS_KM)
      const locObj = {
        id: `LOC-${preset.name.split(',')[0].toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6)}`,
        name: preset.name,
        pincode: preset.pincode,
        lat: preset.lat,
        lng: preset.lng,
        radiusKm: rKm,
        timezone: 'Asia/Kolkata',
        status: 'Active',
      }
      const zoneObj = {
        id: `ZN-${preset.name.split(',')[0].toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6)}`,
        name: `${preset.name} (${rKm} KM Zone)`,
        location: preset.name,
        pincode: preset.pincode,
        lat: preset.lat,
        lng: preset.lng,
        keywords: `${preset.name.split(',')[0].toLowerCase()}, ${preset.pincode}`,
        radiusKm: rKm,
        unit: 'Km',
        status: 'Active',
      }
      setNewLocName(preset.name)
      setNewLocPincode(preset.pincode)
      setNewLocCoords({ lat: preset.lat, lng: preset.lng })
      setNewLocRadius(rKm)
      onSaveConfig(
        {
          ...config,
          strictAreaOrderFilter: true,
          serviceLocations: [locObj],
          geofencingZones: [zoneObj],
        },
        `${preset.name} set as active center (${rKm} KM radius)! Outside bookings show "ORDER NOT SERVICE AVAILABLE".`
      )
    }
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-slate-800">
                6. Fair &amp; Location Lock — 20 KM Service Area Restriction
              </h2>
              <p className="text-xs text-slate-500">
                City select karein (e.g. Bhubaneswar) → Center lat/lng se <strong>{Number(newLocRadius || 20)} KM</strong> radius ke bahar Pickup ya Drop hone par <strong>&ldquo;ORDER NOT SERVICE AVAILABLE&rdquo;</strong> dikhega (Frontend + Backend dono me).
              </p>
            </div>
            <label
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-extrabold cursor-pointer ${
                strictOn
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-800'
              }`}
            >
              <input
                type="checkbox"
                checked={strictOn}
                onChange={(e) =>
                  onSaveConfig(
                    { ...config, strictAreaOrderFilter: e.target.checked },
                    e.target.checked
                      ? '20 KM Location Lock ON: Outside = "ORDER NOT SERVICE AVAILABLE"'
                      : 'Location Lock OFF: All India booking enabled'
                  )
                }
              />
              <span>
                {strictOn
                  ? 'LOCK ON: Outside Radius = ORDER NOT SERVICE AVAILABLE'
                  : 'LOCK OFF: Click to Restrict Customer Bookings'}
              </span>
            </label>
          </div>

          {activeCity && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-blue-950">
                Active Center City: <span className="text-blue-700">{activeCity.name}</span>{' '}
                {Number.isFinite(Number(activeCity.lat)) && (
                  <span className="font-mono text-[11px] text-slate-600">
                    ({Number(activeCity.lat).toFixed(4)}, {Number(activeCity.lng).toFixed(4)})
                  </span>
                )}
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-extrabold text-[11px]">
                Radius: {activeCity.radiusKm || 20} KM • Strict Both Pickup &amp; Drop
              </span>
            </div>
          )}

          {/* Quick Select City Center Presets (1-Click 20 KM Lock) */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-500">
              Quick Select Active City (Sets Center Lat/Lng + 20 KM Radius Immediately):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CITY_CENTER_PRESETS.slice(0, 10).map((preset) => {
                const isSelected = activeCity?.name === preset.name
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => applyCityCenterPreset(preset)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                      isSelected
                        ? 'bg-[#0B4DD8] text-white border-[#0B4DD8]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:border-blue-300'
                    }`}
                  >
                    {preset.name.split(',')[0]} (20 km)
                  </button>
                )
              })}
            </div>
          </div>

          {/* Interactive Google Map Showing Locked Service Zones & Click-to-Pick Location */}
          <AdminLockZoneGoogleMap
            locations={locs}
            defaultRadiusKm={Number(newLocRadius || DEFAULT_SERVICE_RADIUS_KM)}
            onPickLocation={async ({ lat, lng }) => {
              setNewLocCoords({ lat, lng })
              const label = await reverseGeocodeIndia(lat, lng)
              const pinMatch = String(label || '').match(/\b\d{6}\b/)
              setNewLocName(
                String(label || `${lat}, ${lng}`)
                  .replace(/\b\d{6}\b/g, '')
                  .replace(/,\s*,/g, ',')
                  .trim()
              )
              if (pinMatch) setNewLocPincode(pinMatch[0])
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <input
              value={newLocName}
              onChange={(e) => setNewLocName(e.target.value)}
              placeholder="City / Location Name (e.g. Bhubaneswar)"
              className="px-3 py-2.5 rounded-lg border border-slate-300 sm:col-span-2 font-semibold"
            />
            <input
              value={newLocPincode}
              onChange={(e) => setNewLocPincode(e.target.value)}
              placeholder="Pincode (e.g. 751001)"
              className="px-3 py-2.5 rounded-lg border border-slate-300 font-semibold"
            />
            <input
              type="number"
              min="2"
              max="300"
              value={newLocRadius}
              onChange={(e) => setNewLocRadius(e.target.value)}
              placeholder="Radius (KM)"
              title="Lock Radius in KM (default 20 km)"
              className="px-3 py-2.5 rounded-lg border border-slate-300 font-semibold"
            />
            <button
              type="button"
              onClick={() => {
                if (!newLocName.trim() && !newLocPincode.trim()) return
                const areaName = newLocName.trim() || `PIN ${newLocPincode.trim()}`
                const pin = newLocPincode.trim()
                const resolved = resolvePlaceLatLng(areaName) || newLocCoords
                const rKm = Math.max(1, Number(newLocRadius || DEFAULT_SERVICE_RADIUS_KM))
                const newLoc = {
                  id: `LOC-${Date.now().toString().slice(-4)}`,
                  name: areaName,
                  pincode: pin,
                  lat: Number(resolved?.lat || 20.2961),
                  lng: Number(resolved?.lng || 85.8245),
                  radiusKm: rKm,
                  timezone: 'Asia/Kolkata',
                  status: 'Active',
                }
                const syncedZone = {
                  id: `ZN-${Date.now().toString().slice(-4)}`,
                  name: `${areaName} (${rKm} KM)`,
                  location: areaName,
                  pincode: pin,
                  lat: newLoc.lat,
                  lng: newLoc.lng,
                  keywords: [areaName.toLowerCase(), pin].filter(Boolean).join(', '),
                  radiusKm: rKm,
                  unit: 'Km',
                  status: 'Active',
                }
                onSaveConfig(
                  {
                    ...config,
                    strictAreaOrderFilter: true,
                    serviceLocations: [
                      newLoc,
                      ...(config.serviceLocations || []).filter(
                        (x) => !String(x.name || '').toLowerCase().includes('all regions')
                      ),
                    ],
                    geofencingZones: [syncedZone, ...(config.geofencingZones || [])],
                  },
                  `"${areaName}" (${rKm} KM radius) locked! Outside bookings will show "ORDER NOT SERVICE AVAILABLE".`
                )
                setNewLocName('')
              }}
              className="px-4 py-2.5 rounded-lg bg-[#0B4DD8] hover:bg-blue-800 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Location &amp; Lock
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-3">Allowed City / Area Location</th>
                  <th className="py-2 px-3">Pincode</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {locs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      Add a Location above to restrict Customer bookings
                    </td>
                  </tr>
                ) : (
                  locs.map((loc) => (
                    <tr key={loc.id}>
                      <td className="py-2.5 px-3 font-bold text-slate-900">{loc.name}</td>
                      <td className="py-2.5 px-3 font-mono">{loc.pincode || '—'}</td>
                      <td className="py-2.5 px-3">
                        <StatusPill status={loc.status || 'Active'} />
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onSaveConfig(
                              {
                                ...config,
                                serviceLocations: (config.serviceLocations || []).map((x) =>
                                  x.id === loc.id
                                    ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                                    : x
                                ),
                              },
                              'Location status updated'
                            )
                          }
                          className="px-2.5 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                        >
                          Toggle
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveConfig(
                              {
                                ...config,
                                serviceLocations: (config.serviceLocations || []).filter(
                                  (x) => x.id !== loc.id
                                ),
                              },
                              'Location deleted'
                            )
                          }
                          className="px-2.5 py-1 rounded bg-rose-50 text-rose-600 font-bold cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )
  }

  // Gadi Number Price + Distance + Commission Manager
  if (subView === 'gadi_number_fare') {
    const gadiList = (config.vehicleNumberPricing || []).filter(
      (g) =>
        !keyword.trim() ||
        `${g.vehicleNumber} ${g.category} ${g.vehicleName}`
          .toLowerCase()
          .includes(keyword.toLowerCase())
    )
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-800">
                Gadi Number Price, Distance &amp; Commission Setup
              </h2>
              <p className="text-xs text-slate-500">
                Gadi ke Number (e.g. 035r51) ke hisaab se Gadi Category, Base Price (₹), Distance (km), Per-Km aur Commission (% / Fixed ₹) set karein
              </p>
            </div>
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Search Gadi Number (e.g. 035r51)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label className="font-bold text-slate-600 block mb-1">Gadi Number *</label>
              <input
                list="registered-gadi-numbers"
                value={newGadiFare.vehicleNumber}
                onChange={(e) =>
                  setNewGadiFare((p) => ({ ...p, vehicleNumber: e.target.value }))
                }
                placeholder="e.g. 035r51"
                className="w-full px-3 py-2 rounded-lg border border-blue-400 bg-white font-bold"
              />
              <datalist id="registered-gadi-numbers">
                {drivers
                  .filter((d) => d.vehicle_number)
                  .map((d) => (
                    <option key={d.id} value={d.vehicle_number}>
                      {d.name} ({d.vehicle_name})
                    </option>
                  ))}
              </datalist>
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Gadi Category *</label>
              <select
                value={newGadiFare.category}
                onChange={(e) => setNewGadiFare((p) => ({ ...p, category: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
              >
                <option value="BLS">BLS (Normal)</option>
                <option value="ICU">ICU Ventilator</option>
                <option value="Dead Body">Dead Body Van / Swargarath</option>
                <option value="Outstation">Outstation</option>
                <option value="Rental">Rental</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Vehicle / Gadi Name</label>
              <input
                value={newGadiFare.vehicleName}
                onChange={(e) => setNewGadiFare((p) => ({ ...p, vehicleName: e.target.value }))}
                placeholder="e.g. Eeco BLS Ambulance"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Base Fare (₹)</label>
              <input
                type="number"
                value={newGadiFare.baseFare}
                onChange={(e) =>
                  setNewGadiFare((p) => ({ ...p, baseFare: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Included Distance (km)</label>
              <input
                type="number"
                value={newGadiFare.baseDistanceKm}
                onChange={(e) =>
                  setNewGadiFare((p) => ({ ...p, baseDistanceKm: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Extra Per-Km (₹)</label>
              <input
                type="number"
                value={newGadiFare.perKm}
                onChange={(e) =>
                  setNewGadiFare((p) => ({ ...p, perKm: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Commission (%)</label>
              <input
                type="number"
                value={newGadiFare.commissionPct}
                onChange={(e) =>
                  setNewGadiFare((p) => ({ ...p, commissionPct: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="font-bold text-slate-600 block mb-1">Fixed Comm (₹)</label>
                <input
                  type="number"
                  value={newGadiFare.fixedCommission}
                  onChange={(e) =>
                    setNewGadiFare((p) => ({ ...p, fixedCommission: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!newGadiFare.vehicleNumber.trim()) return
                  const entry = {
                    id: `VNP-${Date.now().toString().slice(-4)}`,
                    ...newGadiFare,
                    vehicleNumber: newGadiFare.vehicleNumber.trim(),
                    status: 'Active',
                  }
                  onSaveConfig(
                    {
                      ...config,
                      vehicleNumberPricing: [entry, ...(config.vehicleNumberPricing || [])],
                    },
                    `Gadi ${entry.vehicleNumber} fare, distance & commission saved!`
                  )
                  setNewGadiFare((p) => ({ ...p, vehicleNumber: '' }))
                }}
                className="px-4 py-2 rounded-lg bg-[#6366F1] hover:bg-indigo-700 text-white font-bold cursor-pointer"
              >
                + Save Gadi Fare
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-3">Gadi Number</th>
                  <th className="py-2.5 px-3">Category &amp; Model</th>
                  <th className="py-2.5 px-3">Base Fare / Distance</th>
                  <th className="py-2.5 px-3">Extra Per-Km</th>
                  <th className="py-2.5 px-3">Commission (% + ₹)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gadiList.map((g) => (
                  <tr key={g.id}>
                    <td className="py-3 px-3 font-mono font-extrabold text-blue-700">{g.vehicleNumber}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]">
                        {g.category}
                      </span>
                      <div className="font-semibold text-slate-800 mt-0.5">{g.vehicleName}</div>
                    </td>
                    <td className="py-3 px-3 font-bold text-emerald-700">
                      {formatINR(g.baseFare)} ({g.baseDistanceKm} km)
                    </td>
                    <td className="py-3 px-3 font-semibold">{formatINR(g.perKm)}/km</td>
                    <td className="py-3 px-3 font-bold text-indigo-700">
                      {g.commissionPct}%{Number(g.fixedCommission || 0) > 0 ? ` + ₹${g.fixedCommission}` : ''}
                    </td>
                    <td className="py-3 px-3">
                      <StatusPill status={g.status || 'Active'} />
                    </td>
                    <td className="py-3 px-3 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveConfig(
                            {
                              ...config,
                              vehicleNumberPricing: (config.vehicleNumberPricing || []).map((x) =>
                                x.id === g.id
                                  ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                                  : x
                              ),
                            },
                            'Gadi fare toggled'
                          )
                        }
                        className="px-2.5 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                      >
                        Toggle
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveConfig(
                            {
                              ...config,
                              vehicleNumberPricing: (config.vehicleNumberPricing || []).filter(
                                (x) => x.id !== g.id
                              ),
                            },
                            'Gadi fare deleted'
                          )
                        }
                        className="px-2.5 py-1 rounded bg-rose-50 text-rose-600 font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )
  }

  // Fare & All Vehicles Pricing Manager (both 'fare_manager' and 'set_price')
  if (subView === 'fare_manager' || subView === 'set_price') {
    const faresList = (config.vehicleFares || []).filter(
      (vf) =>
        vf.vehicleName.toLowerCase().includes(keyword.toLowerCase()) ||
        vf.category.toLowerCase().includes(keyword.toLowerCase())
    )
    const list = (config.pricingRules || []).filter((p) =>
      p.vehicleType.toLowerCase().includes(keyword.toLowerCase())
    )
    return (
      <div className="space-y-5">
        {/* SPECIAL VEHICLE PRICES, ADD-ONS & DISTANCE LIMITS CARD */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-800">
                Swargath, ICU / N-ICU Prices, Distance Limits &amp; Add-On Pricing
              </h2>
              <p className="text-xs text-slate-500">
                Manage prices for Swargath Special Van, ICU Ambulance with Ventilator, N-ICU Ambulance, and KM limits for Micro / Mini / Big / Outstation (live synced to Customer App)
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onSaveConfig(
                  {
                    ...config,
                    addonAndSpecialPricing: addonPricingDraft,
                    categoryDistanceLimits: {
                      microMaxKm: Math.max(1, Number(distanceLimitsDraft.microMaxKm || 40)),
                      miniMaxKm: Math.max(1, Number(distanceLimitsDraft.miniMaxKm || 50)),
                      bigMaxKm: Math.max(1, Number(distanceLimitsDraft.bigMaxKm || 100)),
                      outstationLimitKm: Math.max(1, Number(distanceLimitsDraft.outstationLimitKm || 40)),
                      outstationRuleMode: distanceLimitsDraft.outstationRuleMode || 'outside',
                    },
                  },
                  'Prices & category distance limits saved & synced!'
                )
              }
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Save All Prices &amp; Limits
            </button>
          </div>

          {/* Swargath Special Van + ICU with Ventilator + N-ICU Ambulance Prices */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-1.5">
              <label className="font-extrabold text-indigo-950 block">
                Swargath Special Van Price (₹)
              </label>
              <input
                type="number"
                min="0"
                value={addonPricingDraft.swargathSpecialVanPrice ?? 1800}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({
                    ...p,
                    swargathSpecialVanPrice: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-indigo-300 bg-white font-bold"
              />
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 space-y-1.5">
              <label className="font-extrabold text-rose-950 block">
                ICU Ambulance with Ventilator (₹)
              </label>
              <input
                type="number"
                min="0"
                value={addonPricingDraft.icuVentilatorPrice ?? 3500}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({
                    ...p,
                    icuVentilatorPrice: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-rose-300 bg-white font-bold"
              />
            </div>
            <div className="rounded-xl border border-pink-200 bg-pink-50/50 p-3.5 space-y-1.5">
              <label className="font-extrabold text-pink-950 block">
                N-ICU Ambulance Price (₹)
              </label>
              <input
                type="number"
                min="0"
                value={addonPricingDraft.nicuAmbulancePrice ?? 4200}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({
                    ...p,
                    nicuAmbulancePrice: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-pink-300 bg-white font-bold"
              />
            </div>
          </div>

          {/* Micro / Mini / Big / Outstation Maximum Distance Limits */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
            <div className="text-xs font-extrabold text-emerald-950 uppercase tracking-wider">
              Distance Limits (KM) — Micro / Mini / Big &amp; Outstation
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Micro Ambulance Max KM</label>
                <input
                  type="number"
                  min="1"
                  value={distanceLimitsDraft.microMaxKm ?? 40}
                  onChange={(e) =>
                    setDistanceLimitsDraft((p) => ({ ...p, microMaxKm: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white font-extrabold text-emerald-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Mini Ambulance Max KM</label>
                <input
                  type="number"
                  min="1"
                  value={distanceLimitsDraft.miniMaxKm ?? 50}
                  onChange={(e) =>
                    setDistanceLimitsDraft((p) => ({ ...p, miniMaxKm: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white font-extrabold text-emerald-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Big Ambulance Max KM</label>
                <input
                  type="number"
                  min="1"
                  value={distanceLimitsDraft.bigMaxKm ?? 100}
                  onChange={(e) =>
                    setDistanceLimitsDraft((p) => ({ ...p, bigMaxKm: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white font-extrabold text-emerald-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Outstation Limit (KM)</label>
                <input
                  type="number"
                  min="1"
                  value={distanceLimitsDraft.outstationLimitKm ?? 40}
                  onChange={(e) =>
                    setDistanceLimitsDraft((p) => ({ ...p, outstationLimitKm: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-blue-300 bg-white font-extrabold text-blue-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Outstation Rule</label>
                <select
                  value={distanceLimitsDraft.outstationRuleMode || 'outside'}
                  onChange={(e) =>
                    setDistanceLimitsDraft((p) => ({ ...p, outstationRuleMode: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-blue-300 bg-white font-bold text-blue-900"
                >
                  <option value="outside">Outside (≥ Limit KM)</option>
                  <option value="inside">Inside (≤ Limit KM)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="font-bold text-slate-600 block mb-1">Oxygen Price (₹)</label>
              <input
                type="number"
                value={addonPricingDraft.oxygenPrice ?? 250}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({ ...p, oxygenPrice: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Shifting Boy Price (₹ / Boy)</label>
              <input
                type="number"
                value={addonPricingDraft.shiftingBoyPrice ?? 300}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({ ...p, shiftingBoyPrice: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Fridge / Freezer Box Price (₹)</label>
              <input
                type="number"
                value={addonPricingDraft.fridgeBoxPrice ?? 500}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({ ...p, fridgeBoxPrice: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">AC Add-On Price (₹)</label>
              <input
                type="number"
                value={addonPricingDraft.acPrice ?? 200}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({ ...p, acPrice: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Dead Body Support (₹)</label>
              <input
                type="number"
                value={addonPricingDraft.deadBodySupportPrice ?? 600}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({
                    ...p,
                    deadBodySupportPrice: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Rental Base Fare (₹)</label>
              <input
                type="number"
                value={addonPricingDraft.rentalBaseFare ?? 1000}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({ ...p, rentalBaseFare: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Rental Hourly Price (₹/hr)</label>
              <input
                type="number"
                value={addonPricingDraft.rentalHourlyRate ?? 500}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({ ...p, rentalHourlyRate: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Outstation Base Price (₹)</label>
              <input
                type="number"
                value={addonPricingDraft.outstationBaseFare ?? 2400}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({ ...p, outstationBaseFare: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Outstation Per Km (₹/km)</label>
              <input
                type="number"
                value={addonPricingDraft.outstationPerKm ?? 35}
                onChange={(e) =>
                  setAddonPricingDraft((p) => ({ ...p, outstationPerKm: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>
          </div>
        </div>
        {/* ALL VEHICLES FARE RATE CARD */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-800">
                Fare &amp; Rate Card — Set Price For All Vehicles (Gadi)
              </h2>
              <p className="text-xs text-slate-500">
                Edit Base Fare, Hourly Rental Rate, Per Km, Waiting Charge &amp; Commission for every ambulance/vehicle (syncs live to Customer App!)
              </p>
            </div>
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Search vehicle or category"
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
            <select
              value={newVehicleFare.category}
              onChange={(e) => setNewVehicleFare((p) => ({ ...p, category: e.target.value }))}
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="BLS">BLS</option>
              <option value="ICU">ICU</option>
              <option value="Dead Body">Dead Body</option>
              <option value="Outstation">Outstation</option>
              <option value="Rental">Rental</option>
            </select>
            <input
              value={newVehicleFare.vehicleName}
              onChange={(e) => setNewVehicleFare((p) => ({ ...p, vehicleName: e.target.value }))}
              placeholder="Vehicle Name *"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white sm:col-span-2"
            />
            <input
              type="number"
              value={newVehicleFare.baseFare}
              onChange={(e) => setNewVehicleFare((p) => ({ ...p, baseFare: Number(e.target.value) }))}
              placeholder="Base ₹"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
            />
            <input
              type="number"
              value={newVehicleFare.perKm}
              onChange={(e) => setNewVehicleFare((p) => ({ ...p, perKm: Number(e.target.value) }))}
              placeholder="₹ / km"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!newVehicleFare.vehicleName.trim()) return
                onSaveConfig(
                  {
                    ...config,
                    vehicleFares: [
                      ...(config.vehicleFares || []),
                      {
                        id: `veh_${Date.now().toString().slice(-4)}`,
                        ...newVehicleFare,
                        vehicleName: newVehicleFare.vehicleName.trim(),
                        active: true,
                      },
                    ],
                  },
                  'Vehicle fare added!'
                )
                setNewVehicleFare({
                  category: 'BLS',
                  vehicleName: '',
                  baseFare: 1200,
                  hourlyRate: 0,
                  perKm: 30,
                  waitingPerMin: 5,
                  adminCommissionPct: 10,
                  hospitalCommissionPct: 5,
                })
              }}
              className="px-3 py-2 rounded-lg bg-[#6366F1] text-white font-bold cursor-pointer"
            >
              + Add Vehicle Fare
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Vehicle Name</th>
                  <th className="py-2.5 px-3">Base Fare (₹)</th>
                  <th className="py-2.5 px-3">Per Km (₹)</th>
                  <th className="py-2.5 px-3">Hourly (₹)</th>
                  <th className="py-2.5 px-3">Waiting/Min</th>
                  <th className="py-2.5 px-3">Admin / Hosp %</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {faresList.map((vf) => {
                  const isEditing = editingFareId === vf.id
                  return (
                    <tr key={vf.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 font-bold text-indigo-700">{vf.category}</td>
                      <td className="py-3 px-3 font-bold text-slate-900">{vf.vehicleName}</td>
                      <td className="py-3 px-3">
                        {isEditing ? (
                          <input
                            type="number"
                            value={fareEditDraft.baseFare}
                            onChange={(e) =>
                              setFareEditDraft((p) => ({ ...p, baseFare: Number(e.target.value) }))
                            }
                            className="w-20 px-2 py-1 rounded border border-blue-500 font-bold"
                          />
                        ) : (
                          <span className="font-extrabold text-emerald-700">{formatINR(vf.baseFare)}</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {isEditing ? (
                          <input
                            type="number"
                            value={fareEditDraft.perKm}
                            onChange={(e) =>
                              setFareEditDraft((p) => ({ ...p, perKm: Number(e.target.value) }))
                            }
                            className="w-16 px-2 py-1 rounded border border-blue-500"
                          />
                        ) : (
                          `${formatINR(vf.perKm)}/km`
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {isEditing ? (
                          <input
                            type="number"
                            value={fareEditDraft.hourlyRate}
                            onChange={(e) =>
                              setFareEditDraft((p) => ({ ...p, hourlyRate: Number(e.target.value) }))
                            }
                            className="w-16 px-2 py-1 rounded border border-blue-500"
                          />
                        ) : vf.hourlyRate > 0 ? (
                          `${formatINR(vf.hourlyRate)}/hr`
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {isEditing ? (
                          <input
                            type="number"
                            value={fareEditDraft.waitingPerMin}
                            onChange={(e) =>
                              setFareEditDraft((p) => ({
                                ...p,
                                waitingPerMin: Number(e.target.value),
                              }))
                            }
                            className="w-14 px-2 py-1 rounded border border-blue-500"
                          />
                        ) : (
                          `${formatINR(vf.waitingPerMin)}/m`
                        )}
                      </td>
                      <td className="py-3 px-3 font-semibold">
                        {vf.adminCommissionPct}% / {vf.hospitalCommissionPct ?? 5}%
                      </td>
                      <td className="py-3 px-3">
                        <StatusPill status={vf.active !== false ? 'Active' : 'Inactive'} />
                      </td>
                      <td className="py-3 px-3 text-right space-x-1.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onSaveConfig(
                                  {
                                    ...config,
                                    vehicleFares: (config.vehicleFares || []).map((x) =>
                                      x.id === vf.id ? fareEditDraft : x
                                    ),
                                  },
                                  `Fare updated for ${vf.vehicleName}`
                                )
                                setEditingFareId(null)
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingFareId(null)}
                              className="px-2 py-1 rounded border border-slate-300 font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFareId(vf.id)
                                setFareEditDraft({ ...vf })
                              }}
                              className="px-2.5 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                            >
                              Edit Fare
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSaveConfig(
                                  {
                                    ...config,
                                    vehicleFares: (config.vehicleFares || []).map((x) =>
                                      x.id === vf.id ? { ...x, active: x.active === false } : x
                                    ),
                                  },
                                  'Vehicle fare toggled'
                                )
                              }
                              className="px-2 py-1 rounded bg-slate-100 text-slate-700 font-bold cursor-pointer"
                            >
                              {vf.active !== false ? 'Hide' : 'Show'}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Ride Now / Ride Later Category Rules */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <h3 className="font-display font-bold text-sm text-slate-800">
            Category Price Type Rules (Ride Now / Ride Later / Outstation)
          </h3>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
            <select
              value={newPrice.vehicleType}
              onChange={(e) => setNewPrice((p) => ({ ...p, vehicleType: e.target.value }))}
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white col-span-2 sm:col-span-2"
            >
              {(config.vehicleTypes || []).map((v) => (
                <option key={v.id} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
            <select
              value={newPrice.priceType}
              onChange={(e) => setNewPrice((p) => ({ ...p, priceType: e.target.value }))}
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="Ride Now">Ride Now</option>
              <option value="Ride Later">Ride Later</option>
              <option value="Outstation">Outstation</option>
              <option value="Rental">Rental</option>
            </select>
            <input
              type="number"
              value={newPrice.baseFare}
              onChange={(e) => setNewPrice((p) => ({ ...p, baseFare: Number(e.target.value) }))}
              placeholder="Base ₹"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
            />
            <input
              type="number"
              value={newPrice.perKm}
              onChange={(e) => setNewPrice((p) => ({ ...p, perKm: Number(e.target.value) }))}
              placeholder="₹ / km"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
            />
            <input
              type="number"
              value={newPrice.adminCommissionPct}
              onChange={(e) =>
                setNewPrice((p) => ({ ...p, adminCommissionPct: Number(e.target.value) }))
              }
              placeholder="Comm %"
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
            />
            <button
              type="button"
              onClick={() => {
                onSaveConfig(
                  {
                    ...config,
                    pricingRules: [
                      ...(config.pricingRules || []),
                      {
                        id: `PR-${Date.now().toString().slice(-4)}`,
                        ...newPrice,
                        status: 'Active',
                      },
                    ],
                  },
                  'Price rule added'
                )
              }}
              className="px-3 py-2 rounded-lg bg-[#6366F1] text-white font-bold cursor-pointer"
            >
              + Add Price
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-3">S.No</th>
                  <th className="py-2.5 px-3">Vehicle Type</th>
                  <th className="py-2.5 px-3">Price Type</th>
                  <th className="py-2.5 px-3">Base Fare</th>
                  <th className="py-2.5 px-3">Per Km</th>
                  <th className="py-2.5 px-3">Waiting / Min</th>
                  <th className="py-2.5 px-3">Commission %</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((pr, idx) => (
                  <tr key={pr.id}>
                    <td className="py-3 px-3">{idx + 1}</td>
                    <td className="py-3 px-3 font-bold text-slate-900">{pr.vehicleType}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2.5 py-1 rounded text-[11px] font-bold text-white ${
                          pr.priceType === 'Ride Later' ? 'bg-rose-500' : 'bg-[#2dd4bf]'
                        }`}
                      >
                        {pr.priceType}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-bold">{formatINR(pr.baseFare)}</td>
                    <td className="py-3 px-3">{formatINR(pr.perKm)}/km</td>
                    <td className="py-3 px-3">{formatINR(pr.waitingPerMin)}/min</td>
                    <td className="py-3 px-3 font-bold text-indigo-700">{pr.adminCommissionPct}%</td>
                    <td className="py-3 px-3">
                      <StatusPill status={pr.status} />
                    </td>
                    <td className="py-3 px-3 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveConfig(
                            {
                              ...config,
                              pricingRules: config.pricingRules.map((x) =>
                                x.id === pr.id
                                  ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                                  : x
                              ),
                            },
                            'Price status toggled'
                          )
                        }
                        className="px-2.5 py-1 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                      >
                        Toggle
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveConfig(
                            {
                              ...config,
                              pricingRules: config.pricingRules.filter((x) => x.id !== pr.id),
                            },
                            'Price rule deleted'
                          )
                        }
                        className="px-2.5 py-1 rounded bg-rose-50 text-rose-600 font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )
  }

  // Trip Requests & Hospital/Rehab Beds (with Total / Completed / Scheduled / Cancelled counts + Full Audit Timeline)
  if (subView.startsWith('trips_')) {
    const totalAll = customerBookings.length
    const completedCount = customerBookings.filter((b) => b.status === 'Completed').length
    const cancelledCount = customerBookings.filter((b) => b.status === 'Cancelled').length
    const scheduledCount = customerBookings.filter(
      (b) => b.status !== 'Completed' && b.status !== 'Cancelled'
    ).length

    const filteredBookings = customerBookings.filter((b) => {
      if (subView === 'trips_completed' && b.status !== 'Completed') return false
      if (subView === 'trips_cancelled' && b.status !== 'Cancelled') return false
      if (subView === 'trips_scheduled' && (b.status === 'Completed' || b.status === 'Cancelled'))
        return false
      if (subView === 'trips_beds' && (!b.kind || b.kind === 'Ambulance')) return false
      if (keyword.trim()) {
        const q = keyword.toLowerCase()
        return (
          String(b.customer_name || '').toLowerCase().includes(q) ||
          String(b.driver_name || '').toLowerCase().includes(q) ||
          String(b.id || '').toLowerCase().includes(q) ||
          String(b.vehicle_name || '').toLowerCase().includes(q)
        )
      }
      return true
    })

    const titleMap = {
      trips_all: 'All Trip Requests & Bookings',
      trips_completed: 'Completed Rides',
      trips_scheduled: 'Scheduled / Ongoing Rides',
      trips_cancelled: 'Cancellation Rides',
      trips_beds: 'Hospital & Rehab / Physiotherapy Bed Reservations',
    }

    const fmtDateTime = (iso, fallback) => {
      if (!iso) return fallback || '—'
      try {
        return new Date(iso).toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      } catch {
        return fallback || iso
      }
    }

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-slate-500 font-semibold">Total Trip Requests</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{totalAll}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-slate-500 font-semibold">Completed Rides</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-1">{completedCount}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-slate-500 font-semibold">Scheduled / Active</div>
            <div className="text-2xl font-extrabold text-blue-600 mt-1">{scheduledCount}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-slate-500 font-semibold">Cancelled / Rejected</div>
            <div className="text-2xl font-extrabold text-rose-600 mt-1">{cancelledCount}</div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-slate-800">
              {titleMap[subView]} ({filteredBookings.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Search customer / driver / ID"
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    `saiseva-${subView}.csv`,
                    filteredBookings.map((b) => ({
                      ID: b.id,
                      Kind: b.kind,
                      Vehicle: b.vehicle_name,
                      Customer: b.customer_name,
                      Phone: b.customer_phone,
                      Pickup: b.pickup,
                      Drop: b.drop_location,
                      Fare: b.fare,
                      Status: b.status,
                      Driver: b.driver_name,
                      CreatedAt: b.created_at || b.date_label,
                      UpdatedAt: b.updated_at || '',
                    }))
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
          </div>

        {filteredBookings.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs font-semibold">
            No bookings in this category
          </div>
        ) : (
          <div className="space-y-3">
            {filteredBookings.map((b) => (
              <div
                key={b.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold">
                      {b.id}
                    </span>
                    <span className="px-2.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                      {b.kind} {b.category ? `• ${b.category}` : ''}
                    </span>
                    {b.otp && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                        OTP: {b.otp}
                      </span>
                    )}
                    {b.shifting_boys > 0 && (
                      <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                        Shifting Boys: {b.shifting_boys}
                      </span>
                    )}
                    {b.patient_age && (
                      <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                        Age: {b.patient_age} yrs
                      </span>
                    )}
                    {b.freezer_box && (
                      <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                        Freezer Box
                      </span>
                    )}
                  </div>
                  <span className="font-display font-extrabold text-base text-slate-900">
                    {b.fare > 0 ? formatINR(b.fare) : b.payment_mode}
                  </span>
                </div>

                <div className="text-sm font-bold text-slate-900">{b.vehicle_name}</div>
                <div className="text-xs text-slate-600">
                  Ordered By User: <strong>{b.customer_name}</strong> ({b.customer_phone}) •{' '}
                  {b.pickup} → {b.drop_location}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-white p-2.5 rounded-lg border border-slate-200/70">
                  <div>
                    <span className="text-slate-400 block">Order Placed Date</span>
                    <strong className="text-slate-800">{fmtDateTime(b.created_at, b.date_label)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Driver Taken / Assigned</span>
                    <strong className="text-slate-800">
                      {b.driver_name || 'Unassigned'} {b.driver_id ? `(${b.driver_id})` : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">
                      {b.status === 'Completed'
                        ? 'Completed Date'
                        : b.status === 'Cancelled'
                        ? 'Rejected / Cancelled Date'
                        : 'Last Action / Accepted Date'}
                    </span>
                    <strong className="text-slate-800">{fmtDateTime(b.updated_at, b.date_label)}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-2 flex-wrap">
                    <span>
                      Status: <span className="text-blue-700">{b.status}</span> • Assigned:{' '}
                      {b.driver_name || 'Unassigned'}
                    </span>
                    <select
                      value={b.driver_id || ''}
                      onChange={(e) => {
                        const drv = drivers.find((d) => d.id === e.target.value)
                        if (drv) onAssignDriverToBooking(b.id, drv)
                      }}
                      className="px-2 py-1 rounded border border-slate-300 bg-white text-[11px]"
                    >
                      <option value="">Assign Specific Driver...</option>
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.vehicle_number || d.id})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateBookingStatus(b.id, 'Confirmed')}
                      className="px-3 py-1.5 rounded bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Approve / Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateBookingStatus(b.id, 'Completed')}
                      className="px-3 py-1.5 rounded bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateBookingStatus(b.id, 'Cancelled')}
                      className="px-3 py-1.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                    >
                      Disapprove / Cancel
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        </div>
      </div>
    )
  }

  // Users (Customers) Directory & Wallet History (matching Video Frame f_058/f_063)
  if (subView === 'users_list') {
    if (selectedUserForHistory) {
      const cust = customers.find((c) => c.id === selectedUserForHistory.id) || selectedUserForHistory
      const userTxns = transactions.filter(
        (t) => t.owner_type === 'customer' && t.owner_id === cust.id
      )
      const userBookings = customerBookings.filter((b) => b.customer_id === cust.id)
      const spent = userBookings
        .filter((b) => b.status !== 'Cancelled')
        .reduce((s, b) => s + Number(b.fare || 0), 0)

      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelectedUserForHistory(null)}
            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            ← Back to User Details
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-semibold">Total Amount</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {formatINR(Number(cust.wallet_balance || 0) + spent)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-semibold">Spend Amount</div>
              <div className="text-2xl font-extrabold text-rose-600 mt-1">{formatINR(spent)}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-semibold">Balance Amount</div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-1">
                {formatINR(cust.wallet_balance)}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <div className="text-xs font-bold text-slate-700">Credit Amount to Customer Wallet *</div>
            <div className="flex gap-2">
              <input
                type="number"
                value={userWalletAmt}
                onChange={(e) => setUserWalletAmt(e.target.value)}
                placeholder="Enter Amount"
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs flex-1 max-w-md"
              />
              <button
                type="button"
                onClick={() => {
                  const amt = Number(userWalletAmt || 0)
                  if (amt <= 0) return
                  onAdjustCustomerWallet(cust, amt)
                  setUserWalletAmt('')
                }}
                className="px-4 py-2 rounded-lg bg-[#6366F1] text-white text-xs font-bold cursor-pointer"
              >
                Submit
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3 overflow-x-auto">
            <h3 className="font-bold text-sm text-slate-800">Wallet History ({userTxns.length})</h3>
            <table className="w-full text-xs text-left border-collapse min-w-[460px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-3">S.No</th>
                  <th className="py-2 px-3">Transaction ID</th>
                  <th className="py-2 px-3">Title</th>
                  <th className="py-2 px-3">Amount</th>
                  <th className="py-2 px-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {userTxns.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No wallet transactions found
                    </td>
                  </tr>
                ) : (
                  userTxns.map((tx, idx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 px-3">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-mono">{tx.id}</td>
                      <td className="py-2.5 px-3 font-semibold">{tx.title}</td>
                      <td className="py-2.5 px-3 font-bold text-emerald-700">
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">{tx.txn_date}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )
    }

    const filteredCustomers = customers.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(keyword.toLowerCase()) ||
        String(c.mobile || '').toLowerCase().includes(keyword.toLowerCase()) ||
        String(c.email || '').toLowerCase().includes(keyword.toLowerCase())
    )

    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Enter Keyword"
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'saiseva-customers.csv',
                  customers.map((c) => ({
                    ID: c.id,
                    Name: c.name,
                    Email: c.email,
                    Mobile: c.mobile,
                    Wallet: c.wallet_balance,
                  }))
                )
              }
              className="px-3 py-2 rounded-lg bg-[#2dd4bf] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Users CSV
            </button>
          </div>
          <button
            type="button"
            onClick={() => setAddUserOpen(true)}
            className="px-4 py-2 rounded-lg bg-[#6366F1] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add User
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[480px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">S.No</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Mobile</th>
                <th className="py-2.5 px-3">Wallet</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.map((c, idx) => {
                const phone10 = String(c.mobile || '').replace(/\D/g, '').slice(-10)
                const authEntry = portalAuthAccounts?.customers?.[phone10]
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3">{idx + 1}</td>
                    <td className="py-3 px-3 font-bold text-slate-900">{c.name}</td>
                    <td className="py-3 px-3 text-slate-600">{c.email || '—'}</td>
                    <td className="py-3 px-3 font-semibold">
                      <div>{c.mobile}</div>
                      {authEntry?.password && (
                        <div className="text-[10px] text-indigo-700 font-bold mt-0.5">
                          Pass: {authEntry.password}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-bold text-emerald-700">
                      {formatINR(c.wallet_balance)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusPill status="Active" />
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedUserForHistory(c)}
                        className="px-3 py-1.5 rounded bg-[#0B4DD8] text-white font-bold cursor-pointer"
                      >
                        User Payment History
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {addUserOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 shadow-xl text-xs">
              <h3 className="font-bold text-base text-slate-900">Add New Customer</h3>
              <input
                value={newUser.name}
                onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))}
                placeholder="Customer Name *"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                value={newUser.mobile}
                onChange={(e) => setNewUser((p) => ({ ...p, mobile: e.target.value }))}
                placeholder="Mobile Number *"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                value={newUser.email}
                onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))}
                placeholder="Email"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                value={newUser.address}
                onChange={(e) => setNewUser((p) => ({ ...p, address: e.target.value }))}
                placeholder="City / Pickup Address"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddUserOpen(false)}
                  className="px-3 py-2 rounded-lg border border-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!newUser.name.trim() || !newUser.mobile.trim()) return
                    onAddCustomer(newUser)
                    setAddUserOpen(false)
                    setNewUser({ name: '', mobile: '', email: '', address: '' })
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0B4DD8] text-white font-bold cursor-pointer"
                >
                  Save User
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // Emergency Number (SOS)
  if (subView === 'emergency_sos') {
    return (
      <div className="space-y-5">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-slate-800">
              Emergency SOS &amp; Helpline Numbers
            </h2>
            <button
              type="button"
              onClick={() =>
                onSaveConfig(
                  {
                    ...config,
                    sosAlerts: [
                      {
                        id: `ALERT-${Date.now().toString().slice(-4)}`,
                        senderName: 'Emergency Test Alert',
                        senderType: 'Customer',
                        phone: config.systemSettings.app.helpline,
                        location: 'Civil Hospital, Indore',
                        time: 'Just now',
                        status: 'Active',
                      },
                      ...(config.sosAlerts || []),
                    ],
                  },
                  'SOS test alert logged'
                )
              }
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
            >
              + Log Test SOS Alert
            </button>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <input
              value={newSos.name}
              onChange={(e) => setNewSos((p) => ({ ...p, name: e.target.value }))}
              placeholder="Contact Name (e.g., Trauma Helpline)"
              className="px-3 py-2 rounded-lg border border-slate-300 flex-1 min-w-[180px]"
            />
            <input
              value={newSos.number}
              onChange={(e) => setNewSos((p) => ({ ...p, number: e.target.value }))}
              placeholder="SOS Phone Number"
              className="px-3 py-2 rounded-lg border border-slate-300 w-48"
            />
            <button
              type="button"
              onClick={() => {
                if (!newSos.name.trim() || !newSos.number.trim()) return
                onSaveConfig(
                  {
                    ...config,
                    sosNumbers: [
                      ...(config.sosNumbers || []),
                      {
                        id: `SOS-${Date.now().toString().slice(-4)}`,
                        name: newSos.name.trim(),
                        number: newSos.number.trim(),
                        status: 'Active',
                      },
                    ],
                  },
                  'SOS number added'
                )
                setNewSos({ name: '', number: '' })
              }}
              className="px-4 py-2 rounded-lg bg-[#6366F1] text-white font-bold cursor-pointer"
            >
              + Add SOS
            </button>
          </div>

          <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[480px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">S.No</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">SOS Number</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(config.sosNumbers || []).map((s, idx) => (
                <tr key={s.id}>
                  <td className="py-3 px-3">{idx + 1}</td>
                  <td className="py-3 px-3 font-bold text-slate-900">{s.name}</td>
                  <td className="py-3 px-3 font-bold text-rose-600">{s.number}</td>
                  <td className="py-3 px-3">
                    <StatusPill status={s.status} />
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveConfig(
                          {
                            ...config,
                            sosNumbers: config.sosNumbers.filter((x) => x.id !== s.id),
                          },
                          'SOS number removed'
                        )
                      }
                      className="text-rose-600 font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </div>
    )
  }

  // Chat
  if (subView === 'chat') {
    const chats = config.chats || []
    const current = chats.find((c) => c.id === activeChatId) || chats[0]
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs grid grid-cols-1 md:grid-cols-12 min-h-[420px] overflow-hidden">
        <div className="md:col-span-4 border-r border-slate-200 p-4 space-y-2 bg-slate-50/50">
          <h2 className="font-display font-bold text-sm text-slate-800 mb-3">Conversation List</h2>
          {chats.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveChatId(c.id)}
              className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                current?.id === c.id
                  ? 'bg-blue-50 border-blue-400'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="font-bold text-xs text-slate-900">{c.participantName}</div>
              <div className="text-[11px] text-slate-500">
                {c.participantType} • {c.mobile}
              </div>
            </button>
          ))}
        </div>
        <div className="md:col-span-8 flex flex-col">
          {current ? (
            <>
              <div className="p-4 border-b border-slate-200 font-bold text-sm text-slate-800">
                {current.participantName} ({current.mobile})
              </div>
              <div className="flex-1 p-4 space-y-2.5 overflow-y-auto max-h-80">
                {current.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[75%] p-3 rounded-xl text-xs ${
                      m.sender === 'admin'
                        ? 'ml-auto bg-[#0B4DD8] text-white'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div>{m.text}</div>
                    <div className="text-[10px] opacity-70 mt-1">{m.time}</div>
                  </div>
                ))}
              </div>
              <div className="p-3 border-t border-slate-200 flex gap-2">
                <input
                  value={chatReply}
                  onChange={(e) => setChatReply(e.target.value)}
                  placeholder="Type reply to driver/customer..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!chatReply.trim()) return
                    onSaveConfig(
                      {
                        ...config,
                        chats: chats.map((c) =>
                          c.id === current.id
                            ? {
                                ...c,
                                messages: [
                                  ...c.messages,
                                  {
                                    id: `M-${Date.now()}`,
                                    sender: 'admin',
                                    text: chatReply.trim(),
                                    time: 'Just now',
                                  },
                                ],
                              }
                            : c
                        ),
                      },
                      'Message sent'
                    )
                    setChatReply('')
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0B4DD8] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-400 text-xs">
              No Conversations
            </div>
          )}
        </div>
      </div>
    )
  }

  // Promo Code
  if (subView === 'promo_code') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <h2 className="font-display font-bold text-base text-slate-800">Promo Codes &amp; Discounts</h2>
        <div className="flex flex-wrap gap-2 text-xs">
          <input
            value={newPromo.code}
            onChange={(e) => setNewPromo((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
            placeholder="CODE (e.g. CARE20)"
            className="px-3 py-2 rounded-lg border border-slate-300"
          />
          <select
            value={newPromo.discountType}
            onChange={(e) => setNewPromo((p) => ({ ...p, discountType: e.target.value }))}
            className="px-3 py-2 rounded-lg border border-slate-300"
          >
            <option value="Percent">Percent (%)</option>
            <option value="Flat">Flat (₹)</option>
          </select>
          <input
            type="number"
            value={newPromo.value}
            onChange={(e) => setNewPromo((p) => ({ ...p, value: Number(e.target.value) }))}
            placeholder="Discount Value"
            className="px-3 py-2 rounded-lg border border-slate-300 w-32"
          />
          <button
            type="button"
            onClick={() => {
              if (!newPromo.code.trim()) return
              onSaveConfig(
                {
                  ...config,
                  promoCodes: [
                    ...(config.promoCodes || []),
                    { id: `PRM-${Date.now().toString().slice(-4)}`, ...newPromo, maxDiscount: 500, status: 'Active' },
                  ],
                },
                'Promo code created'
              )
              setNewPromo({ code: '', value: 10, discountType: 'Percent', validTill: '31 Dec 2026' })
            }}
            className="px-4 py-2 rounded-lg bg-[#6366F1] text-white font-bold cursor-pointer"
          >
            + Add Promo
          </button>
        </div>

        <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse min-w-[480px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2.5 px-3">Code</th>
              <th className="py-2.5 px-3">Discount</th>
              <th className="py-2.5 px-3">Valid Till</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(config.promoCodes || []).map((p) => (
              <tr key={p.id}>
                <td className="py-3 px-3 font-extrabold text-indigo-700">{p.code}</td>
                <td className="py-3 px-3">
                  {p.discountType === 'Percent' ? `${p.value}%` : formatINR(p.value)}
                </td>
                <td className="py-3 px-3">{p.validTill}</td>
                <td className="py-3 px-3">
                  <StatusPill status={p.status} />
                </td>
                <td className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveConfig(
                        {
                          ...config,
                          promoCodes: config.promoCodes.filter((x) => x.id !== p.id),
                        },
                        'Promo removed'
                      )
                    }
                    className="text-rose-600 font-bold cursor-pointer"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    )
  }

  // Custom Notifications
  if (subView === 'custom_notifications') {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
          <h2 className="font-display font-bold text-base text-slate-800">
            Send Custom Push Notification
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <select
              value={notifForm.target}
              onChange={(e) => setNotifForm((p) => ({ ...p, target: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300"
            >
              <option value="All Drivers">All Drivers</option>
              <option value="All Users">All Customers / Users</option>
              <option value="Both Drivers & Users">Both Drivers &amp; Users</option>
            </select>
            <input
              value={notifForm.title}
              onChange={(e) => setNotifForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Notification Title"
              className="px-3 py-2 rounded-lg border border-slate-300 sm:col-span-2"
            />
          </div>
          <textarea
            rows={2}
            value={notifForm.message}
            onChange={(e) => setNotifForm((p) => ({ ...p, message: e.target.value }))}
            placeholder="Notification Message..."
            className="w-full p-3 rounded-lg border border-slate-300 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (!notifForm.title.trim()) return
              onSaveConfig(
                {
                  ...config,
                  customNotifications: [
                    {
                      id: `NTF-${Date.now().toString().slice(-4)}`,
                      ...notifForm,
                      sentAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
                    },
                    ...(config.customNotifications || []),
                  ],
                },
                `Notification broadcast to ${notifForm.target}`
              )
              setNotifForm({ target: 'All Drivers', title: '', message: '' })
            }}
            className="px-4 py-2 rounded-lg bg-[#0B4DD8] text-white text-xs font-bold cursor-pointer"
          >
            Send Notification
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-2">
          <h3 className="font-bold text-sm text-slate-800">Sent Notifications History</h3>
          {(config.customNotifications || []).map((n) => (
            <div key={n.id} className="p-3 rounded-lg border border-slate-100 bg-slate-50 text-xs">
              <div className="flex justify-between font-bold text-slate-900">
                <span>{n.title}</span>
                <span className="text-blue-700">{n.target} • {n.sentAt}</span>
              </div>
              <div className="text-slate-600 mt-0.5">{n.message}</div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // Cancellation Rules & Complaints
  if (subView === 'cancellation' || subView === 'complaints') {
    if (subView === 'cancellation') {
      const rules = config.cancellationRules || {}
      return (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <h2 className="font-display font-bold text-base text-slate-800">
            Cancellation Charges &amp; Reasons
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">User Cancel Charge</span>
              <span className="font-extrabold text-base text-slate-900">
                {formatINR(rules.userCancelFee)}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Driver Cancel Penalty</span>
              <span className="font-extrabold text-base text-rose-600">
                {formatINR(rules.driverCancelPenalty)}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Free Cancel Window</span>
              <span className="font-extrabold text-base text-emerald-700">
                {rules.freeCancelWindowMin} mins
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[480px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Cancellation Reason</th>
                <th className="py-2.5 px-3">Charge Applicable</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(rules.reasons || []).map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-3 font-bold">{r.role}</td>
                  <td className="py-3 px-3">{r.reason}</td>
                  <td className="py-3 px-3">{r.chargeApplicable ? 'Yes' : 'No'}</td>
                  <td className="py-3 px-3">
                    <StatusPill status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )
    }

    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <h2 className="font-display font-bold text-base text-slate-800">
          Customer &amp; Driver Complaints
        </h2>
        <div className="space-y-2.5">
          {(config.complaints || []).map((c) => (
            <div
              key={c.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-slate-900">
                  {c.subject} ({c.fromType}: {c.fromName})
                </div>
                <div className="text-slate-600 mt-0.5">{c.details}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{c.date}</div>
              </div>
              <div className="flex items-center gap-2">
                <StatusPill status={c.status} />
                {c.status !== 'Resolved' && (
                  <button
                    type="button"
                    onClick={() =>
                      onSaveConfig(
                        {
                          ...config,
                          complaints: config.complaints.map((x) =>
                            x.id === c.id ? { ...x, status: 'Resolved' } : x
                          ),
                        },
                        'Complaint marked resolved'
                      )
                    }
                    className="px-3 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    Resolve
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // Reports & CSV Export
  const commissionPct = config.pricingRules?.[0]?.adminCommissionPct ?? 10
  const totalRevenue = customerBookings
    .filter((b) => b.status !== 'Cancelled')
    .reduce((s, b) => s + Number(b.fare || 0), 0)
  const adminComm = Math.round((totalRevenue * commissionPct) / 100)

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-base text-slate-800">
            Financial, Trip &amp; Driver Approval Reports
          </h2>
          <p className="text-xs text-slate-500">
            Export live Supabase records to CSV for accounting &amp; audits
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'saiseva-drivers-report.csv',
                drivers.map((d) => ({
                  ID: d.id,
                  Name: d.name,
                  Mobile: d.mobile,
                  Vehicle: d.vehicle_name,
                  VehicleNumber: d.vehicle_number,
                  Status: d.status,
                  Wallet: d.wallet_balance,
                  TodayEarnings: d.today_earnings,
                }))
              )
            }
            className="px-3.5 py-2 rounded-lg bg-[#0B4DD8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> Driver Report CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'saiseva-bookings-report.csv',
                customerBookings.map((b) => ({
                  ID: b.id,
                  Kind: b.kind,
                  Customer: b.customer_name,
                  Phone: b.customer_phone,
                  Pickup: b.pickup,
                  Drop: b.drop_location,
                  Fare: b.fare,
                  PaymentMode: b.payment_mode,
                  Status: b.status,
                }))
              )
            }
            className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Bookings Report CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="text-slate-500">Gross Revenue</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1">{formatINR(totalRevenue)}</div>
        </div>
        <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200">
          <div className="text-indigo-700">Admin Commission ({commissionPct}%)</div>
          <div className="text-xl font-extrabold text-indigo-900 mt-1">{formatINR(adminComm)}</div>
        </div>
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="text-emerald-700">Driver Net Payout</div>
          <div className="text-xl font-extrabold text-emerald-900 mt-1">
            {formatINR(totalRevenue - adminComm)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
          <div className="text-amber-800">Total Bookings</div>
          <div className="text-xl font-extrabold text-amber-900 mt-1">
            {customerBookings.length}
          </div>
        </div>
      </div>
    </div>
  )
}
