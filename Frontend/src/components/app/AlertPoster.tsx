import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Copy, Download, Image as ImageIcon, Share2, X } from 'lucide-react'
import { alertShareUrl, canvasToFile, drawPoster } from '../../lib/poster'
import type { MissingReport } from '../../lib/types'
import { formatDate } from './ui'

/**
 * "Share the poster": a ready-made image (photo + details + QR code) and a caption that ALWAYS
 * carries the link. On WhatsApp the picture and the link travel together, so anyone who saw the
 * child is 2 taps away from the tip form.
 */
export default function AlertPoster({ alert, className = 'btn-primary' }: { alert: MissingReport; className?: string }) {
  const { t, i18n } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)

  const url = alertShareUrl(alert.public_id)
  const caption = t('app.poster.caption', {
    name: alert.child_name,
    age: alert.child_age,
    place: alert.last_seen_place ?? '–',
    date: formatDate(alert.last_seen_at, i18n.language),
    url,
  })

  useEffect(() => {
    if (!isOpen) return
    let objectUrl: string | null = null
    let cancelled = false
    setFailed(false)
    drawPoster(alert, {
      missing: t('app.poster.missing'),
      verified: t('app.poster.verified'),
      age: t('app.me.age', { count: alert.child_age }),
      lastSeen: t('app.poster.lastSeen'),
      date: formatDate(alert.last_seen_at, i18n.language),
      cta: t('app.poster.cta'),
      police: t('app.poster.police'),
    })
      .then((canvas) => canvasToFile(canvas, `safeme-${alert.child_name.replace(/\s+/g, '-').toLowerCase()}.png`))
      .then((f) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(f)
        setFile(f)
        setPreview(objectUrl)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [isOpen, alert, t, i18n.language])

  const canShareFile = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })

  async function share() {
    if (!file) return
    try {
      // Phones: one tap opens WhatsApp / Facebook with the image AND the caption + link
      await navigator.share({ files: [file], text: caption, title: t('app.poster.missing') })
    } catch {
      // closed by the user
    }
  }

  function download() {
    if (!preview || !file) return
    const link = document.createElement('a')
    link.href = preview
    link.download = file.name
    link.click()
  }

  async function copyCaption() {
    await navigator.clipboard.writeText(caption).catch(() => undefined)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className={className}>
        <ImageIcon className="size-4" aria-hidden="true" />
        {t('app.poster.open')}
      </button>

      {isOpen && (
        <div role="dialog" aria-modal="true" aria-label={t('app.poster.title')} className="fixed inset-0 z-[2000] grid place-items-center overflow-y-auto bg-teal-deep/80 p-4" onClick={() => setIsOpen(false)}>
          <div className="card w-full max-w-md space-y-4 p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-2xl text-teal-deep">{t('app.poster.title')}</h2>
              <button type="button" onClick={() => setIsOpen(false)} className="grid size-10 place-items-center rounded-md hover:bg-cream" aria-label={t('app.me.cancel')}>
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            {preview ? (
              <img src={preview} alt={t('app.poster.alt', { name: alert.child_name })} className="w-full rounded-md border-2 border-teal-deep" />
            ) : (
              <div className="grid aspect-[4/5] w-full place-items-center rounded-md bg-teal-soft text-sm text-muted">
                {failed ? t('app.common.error') : t('app.poster.drawing')}
              </div>
            )}

            <p className="text-sm text-pretty text-muted">{t('app.poster.hint')}</p>

            <div className="grid gap-2">
              {canShareFile && (
                <button type="button" onClick={() => void share()} className="btn-primary w-full">
                  <Share2 className="size-4" aria-hidden="true" />
                  {t('app.poster.share')}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={download} disabled={!preview} className="btn-secondary">
                  <Download className="size-4" aria-hidden="true" />
                  {t('app.poster.download')}
                </button>
                <button type="button" onClick={() => void copyCaption()} className="btn-secondary">
                  <Copy className="size-4" aria-hidden="true" />
                  {copied ? t('app.feed.copied') : t('app.poster.copy')}
                </button>
              </div>
            </div>
            <p className="break-all rounded-md bg-cream p-2 font-mono text-xs text-slate">{url}</p>
          </div>
        </div>
      )}
    </>
  )
}
