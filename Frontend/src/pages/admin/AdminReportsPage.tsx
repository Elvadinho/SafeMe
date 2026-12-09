import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { FileWarning, Phone } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import type { MissingReport, Paginated, ReportStatus } from '../../lib/types'
import AdminLayout, { ErrorBox, StatusTabs, formatDate } from './AdminLayout'

const STATUSES: ReportStatus[] = ['pending', 'approved', 'rejected', 'found', 'closed']
const REQUIRED_DOCUMENTS = 2 // birth certificate (or guardianship order) + reporter ID

/** /admin/reports?status=pending: the list of missing child reports. */
export default function AdminReportsPage() {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const status = (STATUSES.find((s) => s === params.get('status')) ?? 'pending') as ReportStatus
  const page = Number(params.get('page') ?? 1)

  const [list, setList] = useState<Paginated<MissingReport> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setList(null)
    api
      .get<Paginated<MissingReport>>(`/admin/reports?status=${status}&page=${page}`)
      .then(setList)
      .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
  }, [status, page, t])

  return (
    <AdminLayout title={t('app.admin.reports.title')}>
      <StatusTabs
        value={status}
        options={STATUSES.map((s) => ({ value: s, label: t(`app.admin.status.${s}`) }))}
        onChange={(s) => setParams({ status: s })}
      />
      <ErrorBox message={error} />

      {!list ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : list.data.length === 0 ? (
        <p className="card p-6 text-muted">{t('app.admin.reports.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {list.data.map((report) => {
            const missingDocs = (report.documents_count ?? 0) < REQUIRED_DOCUMENTS
            return (
              <li key={report.public_id}>
                <Link to={`/admin/reports/${report.public_id}`} className="card flex flex-wrap items-center gap-x-6 gap-y-2 p-4 hover:bg-cream">
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-bold text-teal-deep">
                      {report.child_name} <span className="font-normal text-muted">· {t('app.admin.reports.age', { age: report.child_age })}</span>
                    </p>
                    <p className="text-sm text-muted">
                      {report.last_seen_place ?? '–'} · {formatDate(report.last_seen_at, i18n.language)}
                    </p>
                  </div>
                  <div className="text-sm">
                    <p className="font-semibold">{report.reporter_name}</p>
                    <p className="flex items-center gap-1 font-mono text-xs text-muted">
                      <Phone className="size-3" aria-hidden="true" />
                      {report.reporter_phone}
                    </p>
                  </div>
                  <span
                    className={`label-mono inline-flex items-center gap-1 rounded-md px-2 py-1 text-[0.65rem] ${
                      missingDocs ? 'bg-amber-soft text-amber-deep' : 'bg-teal-soft text-teal-deep'
                    }`}
                  >
                    {missingDocs && <FileWarning className="size-3" aria-hidden="true" />}
                    {t('app.admin.reports.documents', { count: report.documents_count ?? 0 })}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {list && list.last_page > 1 && (
        <div className="mt-4 flex items-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setParams({ status, page: String(page - 1) })} className="btn-secondary">
            ←
          </button>
          <span className="tabular-nums">
            {page} / {list.last_page}
          </span>
          <button type="button" disabled={page >= list.last_page} onClick={() => setParams({ status, page: String(page + 1) })} className="btn-secondary">
            →
          </button>
        </div>
      )}
    </AdminLayout>
  )
}
