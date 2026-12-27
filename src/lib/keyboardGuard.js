// Mobile-friendly keyboard guard for BOTH Android APKs and mobile web browsers (Chrome/Safari).
// 1. Toggles `body.kb-open` while any input/textarea/select is focused so bottom fixed nav bars hide cleanly.
// 2. Smoothly scrolls the focused field into the visible viewport center so the soft keyboard never covers it.

let kbInstalled = false

export function installKeyboardUiGuard() {
  if (kbInstalled || typeof window === 'undefined' || typeof document === 'undefined') return
  kbInstalled = true

  let blurTimer = null
  const isField = (el) => {
    if (!el || !el.tagName) return false
    const tag = el.tagName.toUpperCase()
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true
    if (tag === 'INPUT') {
      const t = String(el.type || 'text').toLowerCase()
      return !['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'hidden'].includes(t)
    }
    return Boolean(el.isContentEditable)
  }

  document.addEventListener('focusin', (e) => {
    const target = e.target
    if (!isField(target)) return
    if (blurTimer) {
      window.clearTimeout(blurTimer)
      blurTimer = null
    }
    document.body.classList.add('kb-open')
    window.setTimeout(() => {
      try {
        if (document.activeElement === target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ block: 'center', behavior: 'smooth' })
        }
      } catch {
        // ignore
      }
    }, 240)
  })

  document.addEventListener('focusout', () => {
    if (blurTimer) window.clearTimeout(blurTimer)
    blurTimer = window.setTimeout(() => {
      if (!isField(document.activeElement)) {
        document.body.classList.remove('kb-open')
      }
    }, 120)
  })
}
