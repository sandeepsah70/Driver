// Safe JavaScript bridge to native Android APK services (SaiSevaNative)
// All calls are harmless no-ops when running in a standard web browser.

const SUPABASE_URL = 'https://bqnuiqqyprvrrwedrnts.supabase.co'
const SUPABASE_KEY = 'sb_publishable_4H-2ySk0Xlv7Oqq3eXWf-g_VhsPqNIV'

export function isNativeDriverApk() {
  try {
    return Boolean(typeof window !== 'undefined' && window.SaiSevaNative?.isNativeApp?.())
  } catch {
    return false
  }
}

export function startNativeDutyService(driverId) {
  if (!isNativeDriverApk()) return false
  try {
    window.SaiSevaNative.startDutyService(String(driverId || ''), SUPABASE_URL, SUPABASE_KEY)
    return true
  } catch {
    return false
  }
}

export function stopNativeDutyService() {
  if (!isNativeDriverApk()) return false
  try {
    window.SaiSevaNative.stopDutyService()
    return true
  } catch {
    return false
  }
}

export function triggerNativeOrderAlarm({ id, pickup, drop, fare }) {
  if (!isNativeDriverApk()) return false
  try {
    window.SaiSevaNative.triggerOrderAlarm(
      String(id || 'NEW'),
      String(pickup || 'Pickup'),
      String(drop || 'Drop'),
      String(fare || 0)
    )
    return true
  } catch {
    return false
  }
}

export function stopNativeOrderAlarm() {
  if (!isNativeDriverApk()) return false
  try {
    window.SaiSevaNative.stopOrderAlarm()
    return true
  } catch {
    return false
  }
}

export function getNativeLastLocation() {
  if (!isNativeDriverApk()) return null
  try {
    const raw = window.SaiSevaNative.getLastNativeLocation()
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
      return { lat: parsed.lat, lng: parsed.lng, ts: parsed.ts || Date.now() }
    }
    return null
  } catch {
    return null
  }
}

export function requestNativeBatteryExemption() {
  if (!isNativeDriverApk()) return false
  try {
    window.SaiSevaNative.requestBatteryOptimizationExemption()
    return true
  } catch {
    return false
  }
}

export function startNativeHospitalService(hospitalId) {
  if (!isNativeDriverApk()) return false
  try {
    window.SaiSevaNative.startHospitalService(String(hospitalId || ''), SUPABASE_URL, SUPABASE_KEY)
    return true
  } catch {
    return false
  }
}

export function stopNativeHospitalService() {
  if (!isNativeDriverApk()) return false
  try {
    window.SaiSevaNative.stopHospitalService()
    return true
  } catch {
    return false
  }
}
