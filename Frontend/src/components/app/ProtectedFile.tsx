import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, FileText, X } from 'lucide-react'
import { api } from '../../lib/api'

type ProtectedFileProps = {
  path: string   // API path, e.g. /admin/reports/{id}/documents/{doc}
  label: string  // shown under the thumbnail, used as alt text
  size?: 'sm' | 'lg'
}

/**
 * Shows a PRIVATE file (ID card, birth certificate, pending photo) to an admin.
 * The file is downloaded with the admin token (api.blob), then shown from a temporary blob: URL.
 * Image → thumbnail (click = big view). PDF → "open" button. Missing file (404) → nothing.
 */
export default function ProtectedFile({ path, label, size = 'sm' }: ProtectedFileProps) {
  const { t } = useTranslation()
  const [file, setFile] = useState<{ url: string; type: string } | null>(null)
  const [missing, setMissing] = useState(false)
  const [isZoomed, setIsZoomed] = useState(false)

  useEffect(() => {
    let url: string | null = null
    let cancelled = false
    api
      .blob(path)
      .then((result) => {
        url = result.url
        if (cancelled) URL.revokeObjectURL(result.url)
        else setFile(result)
      })
      .catch(() => !cancelled && setMissing(true))
    // Cleanup: forget the file when the page closes (an ID card must not stay in memory)
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [path])

  if (missing) return null

  const box = size === 'lg' ? 'size-40' : 'size-24'

  if (!file) return <div className={`${box} animate-pulse rounded-lg bg-line`} aria-hidden="true" />

  if (!file.type.startsWith('image/')) {
    return (
      <a href={file.url} target="_blank" rel="noreferrer" className={`${box} grid place-items-center rounded-lg border-2 border-teal-deep bg-white p-2 text-center text-teal-deep hover:bg-cream`}>
        <span>
          <FileText className="mx-auto size-8" aria-hidden="true" />
          <span className="mt-1 flex items-center justify-center gap-1 text-xs font-semibold">
            {t('app.files.open')} <ExternalLink className="size-3" aria-hidden="true" />
          </span>
          <span className="block truncate text-[0.65rem] text-muted">{label}</span>
        </span>
      </a>
    )
  }

  return (
    <>
      <button type="button" onClick={() => setIsZoomed(true)} className={`${box} overflow-hidden rounded-lg border-2 border-teal-deep`} aria-label={`${t('app.files.zoom')}: ${label}`}>
        <img src={file.url} alt={label} className="size-full object-cover" />
      </button>

      {isZoomed && (
        <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[2000] grid place-items-center bg-teal-deep/80 p-4" onClick={() => setIsZoomed(false)}>
          <button type="button" className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white text-teal-deep" aria-label={t('app.files.close')}>
            <X className="size-5" aria-hidden="true" />
          </button>
          <img src={file.url} alt={label} className="max-h-[85vh] max-w-full rounded-lg border-2 border-white" />
        </div>
      )}
    </>
  )
}
