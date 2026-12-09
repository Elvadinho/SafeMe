import QRCode from 'qrcode'
import type { MissingReport } from './types'

// The shareable poster of an alert: 1080 x 1350 px (4:5, the format WhatsApp, Facebook and
// Instagram show without cropping). Drawn in the browser, so no server work and no delay.
//
//  ┌────────────────────────────┐
//  │ ENFANT DISPARU   (amber)   │
//  │        [ photo ]           │
//  │ Name, 10 ans               │
//  │ Last seen: place, date     │
//  │ [QR]  Vous l'avez vu(e) ?  │  ← the QR opens the tip form directly
//  │       link · Police 117    │
//  └────────────────────────────┘

const W = 1080
const H = 1350
const TEAL_DEEP = '#08394b'
const TEAL = '#0e4d64'
const AMBER = '#f2a33a'
const AMBER_DEEP = '#c2660e'
const CREAM = '#f7f4ee'

export type PosterText = {
  missing: string // "ENFANT DISPARU"
  verified: string // "Alerte vérifiée par la police"
  age: string // "10 ans"
  lastSeen: string // "Vu(e) pour la dernière fois"
  date: string // formatted last-seen date
  cta: string // "Vous l'avez vu(e) ? Scannez ou ouvrez :"
  police: string // "Danger immédiat : Police 117"
}

/** The link printed on the poster: it opens the alert WITH the tip form ready. */
export function alertShareUrl(publicId: string): string {
  const base = (import.meta.env.VITE_PUBLIC_URL as string | undefined) ?? `${window.location.origin}${import.meta.env.BASE_URL}`
  return `${base.replace(/\/$/, '')}/alerts/${publicId}?tip=1`
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous' // the API sends CORS headers, so the canvas stays exportable
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

/** Draws `text` on several lines inside `maxWidth`; returns the y after the last line. */
function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines = 2): number {
  const words = text.split(/\s+/)
  let line = ''
  let lines = 0
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i]
    if (ctx.measureText(test).width > maxWidth && line) {
      lines++
      if (lines === maxLines) {
        ctx.fillText(`${line}…`, x, y)
        return y + lineHeight
      }
      ctx.fillText(line, x, y)
      line = words[i]
      y += lineHeight
    } else {
      line = test
    }
  }
  ctx.fillText(line, x, y)
  return y + lineHeight
}

export async function drawPoster(alert: MissingReport, text: PosterText): Promise<HTMLCanvasElement> {
  await document.fonts?.ready // the brand fonts must be loaded before drawing
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const display = '"Archivo", system-ui, sans-serif'
  const sans = '"Plus Jakarta Sans", system-ui, sans-serif'

  // Background
  ctx.fillStyle = CREAM
  ctx.fillRect(0, 0, W, H)

  // ── Top band: what this is, readable from far away ──
  ctx.fillStyle = AMBER_DEEP
  ctx.fillRect(0, 0, W, 170)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.font = `900 88px ${display}`
  ctx.fillText(text.missing.toUpperCase(), W / 2, 104)
  ctx.font = `600 30px ${sans}`
  ctx.fillText(`✓ ${text.verified}`, W / 2, 148)

  // ── Photo (square, cover-cropped) ──
  const size = 620
  const px = (W - size) / 2
  const py = 210
  ctx.fillStyle = TEAL_DEEP
  ctx.fillRect(px - 10, py - 10, size + 20, size + 20)
  try {
    const img = await loadImage(alert.photo_url)
    const side = Math.min(img.width, img.height)
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, px, py, size, size)
  } catch {
    ctx.fillStyle = '#e4eff2'
    ctx.fillRect(px, py, size, size)
  }

  // ── Who, where, when ──
  ctx.fillStyle = TEAL_DEEP
  ctx.font = `800 72px ${display}`
  let y = wrap(ctx, alert.child_name, W / 2, py + size + 92, W - 120, 78, 1)
  ctx.font = `600 38px ${sans}`
  ctx.fillStyle = TEAL
  ctx.fillText(text.age, W / 2, y - 18)
  ctx.font = `500 32px ${sans}`
  ctx.fillStyle = '#3d5560'
  y = wrap(ctx, `${text.lastSeen} : ${alert.last_seen_place ?? '–'}`, W / 2, y + 30, W - 140, 42, 2)
  ctx.fillText(text.date, W / 2, y)

  // ── Bottom band: the action ──
  const bandY = H - 250
  ctx.fillStyle = TEAL_DEEP
  ctx.fillRect(0, bandY, W, 250)

  const url = alertShareUrl(alert.public_id)
  const qr = document.createElement('canvas')
  await QRCode.toCanvas(qr, url, { width: 200, margin: 1, color: { dark: TEAL_DEEP, light: '#ffffff' }, errorCorrectionLevel: 'M' })
  ctx.fillStyle = '#fff'
  ctx.fillRect(48, bandY + 25, 200, 200)
  ctx.drawImage(qr, 48, bandY + 25, 200, 200)

  ctx.textAlign = 'left'
  ctx.fillStyle = AMBER
  ctx.font = `800 44px ${display}`
  wrap(ctx, text.cta, 288, bandY + 78, W - 330, 50, 2)
  ctx.fillStyle = '#fff'
  ctx.font = `500 26px ${sans}`
  // Only the site address: the full link is in the QR code and in the message that goes with the image
  ctx.fillText(new URL(url).host, 288, bandY + 178)
  ctx.font = `700 28px ${sans}`
  ctx.fillText(`${text.police}  ·  SafeMe`, 288, bandY + 220)

  return canvas
}

export function canvasToFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], name, { type: 'image/png' })) : reject(new Error('poster'))), 'image/png'),
  )
}
