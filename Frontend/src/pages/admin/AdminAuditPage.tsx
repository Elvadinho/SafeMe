import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, errorMessage } from '../../lib/api'
import type { AuditEntry, Paginated } from '../../lib/types'
import AdminLayout, { ErrorBox, StatusTabs, formatDate } from './AdminLayout'

const FILTERS = ['', 'device.', 'tracker.', 'comment.', 'devices.'] as const
type Filter = (typeof FILTERS)[number]
const FILTER_LABEL = { '': 'all', 'device.': 'device', 'tracker.': 'tracker', 'comment.': 'comment', 'devices.': 'devices' } as const

/** /admin/audit (super admin): who did what, when, from where. Read-only, never edited. */
export default function AdminAuditPage() {
  const { t, i18n } = useTranslation()
  const [filter, setFilter] = useState<Filter>('')
  const [page, setPage] = useState<Paginated<AuditEntry> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .get<Paginated<AuditEntry>>(`/admin/audit-logs?action=${encodeURIComponent(filter)}&page=${pageNumber}`)
      .then(setPage)
      .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
  }, [filter, pageNumber, t])
  useEffect(load, [load])

  return (
    <AdminLayout title={t('app.admin.audit.title')}>
      <p className="-mt-3 mb-4 max-w-prose text-sm text-muted text-pretty">{t('app.admin.audit.intro')}</p>
      <ErrorBox message={error} />
      <StatusTabs
        value={filter}
        options={FILTERS.map((f) => ({ value: f, label: t(`app.admin.audit.filter.${FILTER_LABEL[f]}`) }))}
        onChange={(value) => {
          setFilter(value)
          setPageNumber(1)
        }}
      />
      {!page ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : page.data.length === 0 ? (
        <p className="card p-6 text-muted">{t('app.admin.audit.empty')}</p>
      ) : (
        <>
          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="label-mono bg-teal-soft text-[0.65rem] text-teal-deep">
                <tr>
                  <th className="px-3 py-2">{t('app.admin.audit.when')}</th>
                  <th className="px-3 py-2">{t('app.admin.audit.who')}</th>
                  <th className="px-3 py-2">{t('app.admin.audit.action')}</th>
                  <th className="px-3 py-2">{t('app.admin.audit.subject')}</th>
                  <th className="px-3 py-2">IP</th>
                </tr>
              </thead>
              <tbody>
                {page.data.map((entry) => (
                  <tr key={entry.id} className="border-t-2 border-line">
                    <td className="whitespace-nowrap px-3 py-2 text-xs">{formatDate(entry.created_at, i18n.language)}</td>
                    <td className="px-3 py-2">{entry.user ? `${entry.user.name} (${entry.user.email})` : '–'}</td>
                    <td className="px-3 py-2 font-mono text-xs text-teal-deep">{entry.action}</td>
                    <td className="px-3 py-2 font-mono text-xs">{entry.subject_type ? `${entry.subject_type} ${entry.subject_id?.slice(0, 8)}` : entry.meta ? JSON.stringify(entry.meta) : '–'}</td>
                    <td className="px-3 py-2 font-mono text-xs text-muted">{entry.ip ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {page.last_page > 1 && (
            <div className="mt-4 flex items-center justify-between gap-2">
              <button type="button" disabled={pageNumber <= 1} onClick={() => setPageNumber((n) => n - 1)} className="btn-secondary h-10 min-h-0 px-3 text-sm">
                ←
              </button>
              <span className="font-mono text-sm tabular-nums">
                {page.current_page} / {page.last_page}
              </span>
              <button type="button" disabled={pageNumber >= page.last_page} onClick={() => setPageNumber((n) => n + 1)} className="btn-secondary h-10 min-h-0 px-3 text-sm">
                →
              </button>
            </div>
          )}
        </>
      )}
    </AdminLayout>
  )
}
