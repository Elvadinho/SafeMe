import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'

// The browser QR reader (Chrome / Edge / Android, Safari 17+). No extra library to download.
type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
declare global {
  interface Window {
    BarcodeDetector?: new (options: { formats: string[] }) => Detector
  }
}

export const canScanQr = typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia

/** "SAFEME:SM-7F3K-92QD:ABCD2345" (the sticker QR) → serial + claim code. null if it is not ours. */
export function parseDeviceQr(text: string): { serial: string; claimCode: string } | null {
  const match = /^SAFEME:(SM-[A-Z2-9]{4}-[A-Z2-9]{4}):([A-Z2-9]{8})$/.exec(text.trim().toUpperCase())
  return match ? { serial: match[1], claimCode: match[2] } : null
}

/** Full-screen camera that reads the QR on the device sticker. The video never leaves the phone. */
export default function QrScanner({ onResult, onClose }: { onResult: (value: { serial: string; claimCode: string }) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const video = useRef<HTMLVideoElement>(null)
  const [message, setMessage] = useState<string>(t('app.me.devices.scanHint'))

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer = 0
    let stopped = false

    async function start() {
      if (!window.BarcodeDetector) return
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      } catch {
        setMessage(t('app.me.devices.scanNoCamera'))
        return
      }
      if (stopped || !video.current) return
      video.current.srcObject = stream
      await video.current.play().catch(() => undefined)
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })

      const tick = async () => {
        if (stopped || !video.current) return
        const codes = await detector.detect(video.current).catch(() => [])
        for (const code of codes) {
          const parsed = parseDeviceQr(code.rawValue)
          if (parsed) return onResult(parsed)
          setMessage(t('app.me.devices.scanWrong'))
        }
        timer = window.setTimeout(() => void tick(), 300)
      }
      void tick()
    }
    void start()

    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop()) // camera light off
    }
  }, [onResult, t])

  return (
    <div role="dialog" aria-modal="true" aria-label={t('app.me.devices.scan')} className="fixed inset-0 z-[2000] flex flex-col bg-black">
      <video ref={video} playsInline muted className="min-h-0 flex-1 object-cover" />
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="size-60 rounded-xl border-4 border-amber" />
      </div>
      <div className="flex items-center justify-between gap-3 bg-teal-deep p-4 text-white">
        <p className="text-sm">{message}</p>
        <button type="button" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-md bg-white/10" aria-label={t('app.me.cancel')}>
          <X className="size-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
