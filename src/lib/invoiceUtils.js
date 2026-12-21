import { maskPhoneToVirtual } from '../hospital/hospitalStore'

export function maskPersonName(name) {
  const clean = String(name || 'Patient').trim()
  if (!clean) return 'Pa****t'
  return clean
    .split(/\s+/)
    .map((part) => {
      if (part.length <= 2) return `${part[0] || '*'}*`
      return `${part.slice(0, 2)}${'*'.repeat(Math.min(5, part.length - 2))}${part.slice(-1)}`
    })
    .join(' ')
}

export function buildTripInvoiceData(booking) {
  if (!booking) return null
  const fare = Number(booking.fare || 0)
  const shiftingCount = Number(booking.shiftingBoys || 0)
  const shiftingCost = shiftingCount * 300
  const baseEstimate = Math.max(0, fare - shiftingCost)
  const customerVirtual = maskPhoneToVirtual(booking.customerPhone)
  const driverVirtual = maskPhoneToVirtual(booking.driverPhone || '8658941501')

  return {
    invoiceNo: `INV-${String(booking.id || 'AMB').replace(/[^A-Z0-9-]/gi, '')}`,
    tripId: booking.id || 'AMB-0000',
    dateLabel: booking.dateLabel || new Date().toLocaleString('en-IN'),
    status: booking.status || 'Completed',
    paymentMode: booking.paymentMode || booking.paymentScheme || 'Paid via UPI',
    vehicleName: booking.vehicleName || 'Sai Seva Ambulance',
    vehicleNumber: booking.vehicleNumber || 'MP09AB1234',
    category: booking.category || booking.kind || 'Ambulance',
    pickup: booking.pickup || 'Pickup Location',
    drop: booking.drop || 'Drop Location',
    distanceKm: booking.distanceKm || 0,
    durationMin: booking.durationMin || 0,
    driverName: booking.driverName || 'Sai Seva Driver',
    driverVirtual,
    customerName: booking.customerName || booking.patientName || 'Valued Customer',
    customerVirtual,
    baseEstimate,
    shiftingCount,
    shiftingCost,
    freezerBox: !!booking.freezerBox,
    deadBodySupport: !!booking.deadBodySupport,
    totalFare: fare,
  }
}

export function buildInvoiceText(booking) {
  const inv = buildTripInvoiceData(booking)
  if (!inv) return ''
  return [
    `SAI SEVA AMBULANCE SERVICE - OFFICIAL TRIP BILL`,
    `Invoice No: ${inv.invoiceNo} | Trip ID: ${inv.tripId}`,
    `Date: ${inv.dateLabel}`,
    `Customer: ${inv.customerName} (Virtual: ${inv.customerVirtual})`,
    `Ambulance: ${inv.vehicleName} (${inv.vehicleNumber})`,
    `Driver: ${inv.driverName} (Virtual: ${inv.driverVirtual})`,
    `Pickup: ${inv.pickup}`,
    `Drop: ${inv.drop}`,
    `Distance/Duration: ${inv.distanceKm} km • ${inv.durationMin} min`,
    `Payment Status: ${inv.status} (${inv.paymentMode})`,
    `Total Amount: Rs. ${inv.totalFare.toLocaleString('en-IN')}`,
    `24x7 Helpline: 8658941501 | Privacy Mode: Personal numbers masked`,
  ].join('\n')
}

export function renderInvoiceCanvasBlob(booking) {
  return new Promise((resolve) => {
    const inv = buildTripInvoiceData(booking)
    if (!inv || typeof document === 'undefined') {
      resolve(null)
      return
    }
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 840
      canvas.height = 1040
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(null)
        return
      }

      // Background
      ctx.fillStyle = '#F8FAFC'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      // Top Header Banner
      ctx.fillStyle = '#16A34A'
      ctx.fillRect(0, 0, canvas.width, 165)

      ctx.fillStyle = '#FFFFFF'
      ctx.font = 'bold 34px Inter, sans-serif'
      ctx.fillText('SAI SEVA AMBULANCE SERVICE', 48, 66)

      ctx.fillStyle = '#D9F99D'
      ctx.font = 'bold 20px Inter, sans-serif'
      ctx.fillText('TAX INVOICE & EMERGENCY TRIP RECEIPT', 48, 102)

      ctx.fillStyle = '#ECFDF5'
      ctx.font = '18px Inter, sans-serif'
      ctx.fillText(`Invoice: ${inv.invoiceNo}   |   Date: ${inv.dateLabel}`, 48, 136)

      // Main Card
      ctx.fillStyle = '#FFFFFF'
      ctx.strokeStyle = '#E2E8F0'
      ctx.lineWidth = 2
      ctx.fillRect(40, 195, 760, 720)
      ctx.strokeRect(40, 195, 760, 720)

      let y = 250
      const row = (label, value, highlight = false) => {
        ctx.fillStyle = '#64748B'
        ctx.font = '600 18px Inter, sans-serif'
        ctx.fillText(label, 72, y)

        ctx.fillStyle = highlight ? '#15803D' : '#0F172A'
        ctx.font = highlight ? 'bold 22px Inter, sans-serif' : 'bold 19px Inter, sans-serif'
        const text = String(value || '-').slice(0, 48)
        ctx.fillText(text, 290, y)
        y += 46
      }

      row('Trip ID', inv.tripId)
      row('Service Category', `${inv.category} • ${inv.vehicleName}`)
      row('Vehicle Number', inv.vehicleNumber)
      row('Patient / Customer', `${inv.customerName} (${inv.customerVirtual})`)
      row('Driver Partner', `${inv.driverName} (${inv.driverVirtual})`)
      row('Pickup Location', inv.pickup)
      row('Drop Location', inv.drop)
      row('Distance & Time', `${inv.distanceKm} km • ${inv.durationMin} min`)
      row('Payment Mode', inv.paymentMode, true)

      // Divider
      y += 10
      ctx.strokeStyle = '#CBD5E1'
      ctx.beginPath()
      ctx.moveTo(72, y)
      ctx.lineTo(768, y)
      ctx.stroke()
      y += 50

      // Fare Breakdown Box
      ctx.fillStyle = '#ECFDF5'
      ctx.fillRect(72, y - 34, 696, 130)
      ctx.fillStyle = '#065F46'
      ctx.font = 'bold 20px Inter, sans-serif'
      ctx.fillText('Fare Summary (Incl. Medical Support & Add-ons)', 96, y)
      y += 42

      ctx.fillStyle = '#0F172A'
      ctx.font = 'bold 42px Inter, sans-serif'
      ctx.fillText(`TOTAL PAID: ₹${inv.totalFare.toLocaleString('en-IN')}`, 96, y + 6)

      // Footer
      ctx.fillStyle = '#475569'
      ctx.font = '16px Inter, sans-serif'
      ctx.fillText(
        'Privacy Protected: Customer & Driver personal phone numbers are masked via Virtual Bridge.',
        56,
        965
      )
      ctx.fillText('24x7 Sai Seva Helpline: 8658941501 • Emergency SOS: 112', 56, 995)

      canvas.toBlob((blob) => resolve(blob), 'image/png')
    } catch {
      resolve(null)
    }
  })
}

export async function downloadTripInvoice(booking) {
  const inv = buildTripInvoiceData(booking)
  if (!inv) return false

  const blob = await renderInvoiceCanvasBlob(booking)
  if (blob) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${inv.invoiceNo}.png`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1500)
    return true
  }

  // Text/HTML fallback if canvas unavailable
  const textBlob = new Blob([buildInvoiceText(booking)], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(textBlob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${inv.invoiceNo}.txt`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1500)
  return true
}

export async function shareTripInvoice(booking) {
  const inv = buildTripInvoiceData(booking)
  if (!inv) return 'failed'
  const summaryText = buildInvoiceText(booking)

  try {
    const blob = await renderInvoiceCanvasBlob(booking)
    if (typeof navigator !== 'undefined' && navigator.share) {
      if (blob && typeof File !== 'undefined') {
        const file = new File([blob], `${inv.invoiceNo}.png`, { type: 'image/png' })
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `Sai Seva Bill - ${inv.invoiceNo}`,
            text: summaryText,
            files: [file],
          })
          return 'shared'
        }
      }
      await navigator.share({
        title: `Sai Seva Bill - ${inv.invoiceNo}`,
        text: summaryText,
      })
      return 'shared'
    }
  } catch (err) {
    if (err?.name === 'AbortError') return 'cancelled'
  }

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(summaryText)
      return 'copied'
    }
  } catch {
    // ignore
  }
  return 'whatsapp'
}
