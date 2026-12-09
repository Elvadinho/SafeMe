import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ArrowRight, CheckCircle2, Cpu, Eye, FileSearch, MessageSquareWarning, ShieldCheck, Siren, Wifi } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import type { AdminStats, DocumentMatch, Paginated } from '../../lib/types'
import AdminLayout, { ErrorBox } from './AdminLayout'

/** /admin: what is waiting for the police right now, and the health of the device fleet. */
export default function AdminHomePage() {
  const { t } = useTranslation()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [matches, setMatches] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fail = (err: unknown) => setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    api.get<AdminStats>('/admin/stats').then(setStats).catch(fail)
    api.get<Paginated<DocumentMatch>>('/admin/document-matches?status=pending').then((res) => setMatches(res.total)).catch(fail)
  }, [t])

  // "To do" first (amber when something waits), then the situation.
  type Card = {
    key: 'pendingReports' | 'tipsPending' | 'commentsFlagged' | 'pendingMatches' | 'activeAlerts' | 'foundMonth' | 'devicesClaimed' | 'devicesOnline'
    value: number | undefined
    to: string
    Icon: typeof Siren
  }
  const todo: Card[] = [
    { key: 'pendingReports', value: stats?.alerts.pending, to: '/admin/reports', Icon: Siren },
    { key: 'tipsPending', value: stats?.tips_pending, to: '/admin/reports?status=approved', Icon: Eye },
    { key: 'commentsFlagged', value: stats?.comments_flagged, to: '/admin/comments', Icon: MessageSquareWarning },
    { key: 'pendingMatches', value: matches ?? undefined, to: '/admin/documents', Icon: FileSearch },
  ]
  const situation: Card[] = [
    { key: 'activeAlerts', value: stats?.alerts.active, to: '/admin/reports?status=approved', Icon: ShieldCheck },
    { key: 'foundMonth', value: stats?.alerts.found_month, to: '/admin/reports?status=found', Icon: CheckCircle2 },
    { key: 'devicesClaimed', value: stats?.devices.claimed, to: '/admin/devices?state=claimed', Icon: Cpu },
    { key: 'devicesOnline', value: stats?.devices.online, to: '/admin/devices?state=claimed', Icon: Wifi },
  ]

  const card = ({ key, value, to, Icon }: Card, urgent: boolean) => {
    const highlight = urgent && (value ?? 0) > 0
    return (
      <Link key={key} to={to} className={`card group flex flex-col gap-3 p-5 ${highlight ? 'bg-amber-soft' : ''}`}>
        <Icon className={`size-6 ${highlight ? 'text-amber-deep' : 'text-teal'}`} aria-hidden="true" />
        <span className="font-display text-5xl font-extrabold text-teal-deep tabular-nums [font-stretch:75%]">{value ?? '…'}</span>
        <span className="text-sm font-semibold">{t(`app.admin.overview.${key}`)}</span>
        <span className="label-mono mt-auto inline-flex items-center gap-1 text-[0.65rem] text-teal group-hover:text-amber-deep">
          {t('app.admin.overview.open')} <ArrowRight className="size-3" aria-hidden="true" />
        </span>
      </Link>
    )
  }

  return (
    <AdminLayout title={t('app.admin.overview.title')}>
      <ErrorBox message={error} />
      <h2 className="label-mono mb-3 text-amber-deep">{t('app.admin.overview.todo')}</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{todo.map((c) => card(c, true))}</div>
      <h2 className="label-mono mb-3 mt-8 text-teal-deep">{t('app.admin.overview.situation')}</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{situation.map((c) => card(c, false))}</div>
      <p className="mt-6 max-w-prose text-sm text-pretty text-muted">{t('app.admin.overview.hint')}</p>
    </AdminLayout>
  )
}
