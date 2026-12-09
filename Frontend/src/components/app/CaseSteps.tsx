import { useTranslation } from 'react-i18next'
import { Check, X } from 'lucide-react'
import type { ReportStatus } from '../../lib/types'

const STEPS = ['received', 'public', 'found'] as const

/**
 * The life of a case in 3 steps, the SAME everywhere (parent, follow page, admin):
 *   Received (police checking)  →  Public (in the feed)  →  Found
 * Refused or cancelled cases show a clear end message instead.
 */
export default function CaseSteps({ status, compact = false }: { status: ReportStatus; compact?: boolean }) {
  const { t } = useTranslation()

  if (status === 'rejected' || status === 'closed') {
    return (
      <p className="flex items-center gap-2 rounded-md bg-cream px-3 py-2 text-sm font-semibold text-slate">
        <X className="size-4" aria-hidden="true" />
        {t(`app.steps.end.${status}`)}
      </p>
    )
  }

  const current = status === 'pending' ? 0 : status === 'approved' ? 1 : 2

  return (
    <ol className="grid grid-cols-3 gap-1" aria-label={t('app.steps.label')}>
      {STEPS.map((step, index) => {
        const done = index < current || status === 'found'
        const active = index === current && status !== 'found'
        return (
          <li key={step} className="flex flex-col gap-1.5" aria-current={active ? 'step' : undefined}>
            <span className={`h-1.5 rounded-full ${done ? 'bg-teal' : active ? 'bg-amber-deep' : 'bg-line'}`} aria-hidden="true" />
            <span className={`flex items-center gap-1 text-xs font-semibold ${done ? 'text-teal-deep' : active ? 'text-amber-deep' : 'text-muted'}`}>
              {done && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
              {t(`app.steps.${step}`)}
            </span>
            {!compact && active && <span className="text-xs text-pretty text-muted">{t(`app.steps.hint.${step}`)}</span>}
          </li>
        )
      })}
    </ol>
  )
}
