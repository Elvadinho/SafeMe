import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileText, ImagePlus, X } from 'lucide-react'

type FilePreviewInputProps = {
  name: string // the field name sent in the FormData (e.g. "child_photo")
  accept: string
  required?: boolean
}

/** 2_500_000 → "2.4 Mo" (fr) / "2.4 MB" (en); small files in Ko / KB. */
function fileSize(bytes: number, language: string): string {
  const [kb, mb] = language === 'fr' ? ['Ko', 'Mo'] : ['KB', 'MB']
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} ${kb}` : `${(bytes / 1024 / 1024).toFixed(1)} ${mb}`
}

/**
 * A file field with a small square preview: the photo itself, or a file icon for a PDF.
 * The <input> keeps its `name`, so the form reads it with FormData like any other field.
 */
export default function FilePreviewInput({ name, accept, required = false }: FilePreviewInputProps) {
  const { t, i18n } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  // createObjectURL gives a temporary "blob:" link to the chosen image.
  // We revoke it in the cleanup, otherwise each new choice keeps the old image in memory.
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function clear() {
    if (inputRef.current) inputRef.current.value = ''
    setFile(null)
  }

  return (
    <div className="flex items-center gap-3">
      {/* The square preview (80×80). Clicking it opens the file picker. */}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        aria-label={t('app.files.choose')}
        className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border-2 border-dashed border-line bg-cream text-muted transition-colors hover:border-teal"
      >
        {previewUrl ? (
          <img src={previewUrl} alt="" className="size-full object-cover outline outline-1 -outline-offset-1 outline-black/10" />
        ) : file ? (
          <FileText className="size-8 text-teal" aria-hidden="true" />
        ) : (
          <ImagePlus className="size-7" aria-hidden="true" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <input
          ref={inputRef}
          name={name}
          type="file"
          accept={accept}
          required={required}
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="block w-full text-sm file:mr-3 file:cursor-pointer file:rounded-md file:border-2 file:border-teal-deep file:bg-white file:px-3 file:py-1.5 file:font-mono file:text-xs file:font-bold file:uppercase file:text-teal-deep hover:file:bg-cream"
        />
        {file && (
          <p className="mt-1 flex items-center gap-2 text-xs text-muted">
            <span className="truncate">
              {file.name} · {fileSize(file.size, i18n.language)}
            </span>
            <button type="button" onClick={clear} className="inline-flex items-center gap-1 font-semibold text-amber-deep hover:underline">
              <X className="size-3" aria-hidden="true" />
              {t('app.files.remove')}
            </button>
          </p>
        )}
      </div>
    </div>
  )
}
