import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, CheckCircle2, Copy } from 'lucide-react'

type SuccessCardProps = {
  title: string
  text: string
  code?: string        // the follow code (public_id) the person must keep
  children?: ReactNode // extra info and the next actions (links)
}

/** One look for every "it worked" screen: report sent, document posted, sighting sent… */
export default function SuccessCard({ title, text, code, children }: SuccessCardProps) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  async function copy() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard blocked: the code is selectable anyway (select-all)
    }
  }

  return (
    <div className="card p-6" role="status">
      <CheckCircle2 className="size-10 text-teal" aria-hidden="true" />
      <h1 className="mt-3 text-4xl text-balance text-teal-deep">{title}</h1>
      <p className="mt-2 text-pretty">{text}</p>

      {code && (
        <>
          <p className="label-mono mt-5 text-teal-deep">{t('app.common.followCode')}</p>
          <div className="mt-1 flex items-stretch gap-2">
            <p className="flex-1 select-all break-all rounded-md bg-teal-deep p-3 font-mono text-sm text-white">{code}</p>
            <button type="button" onClick={() => void copy()} className="btn-secondary shrink-0 px-3" aria-live="polite">
              {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
              {copied ? t('app.common.copied') : t('app.common.copy')}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">{t('app.common.keepCode')}</p>
        </>
      )}

      {children && <div className="mt-5 space-y-3">{children}</div>}
    </div>
  )
}
