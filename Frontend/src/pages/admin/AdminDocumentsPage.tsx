import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { ArrowLeftRight, Check, PackageCheck, Phone, X } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import type { DocumentMatch, MatchStatus, Paginated } from '../../lib/types'
import AdminLayout, { ErrorBox, StatusTabs, formatDate } from './AdminLayout'

const STATUSES: MatchStatus[] = ['pending', 'confirmed', 'rejected']

/**
 * /admin/documents — the app matched a "I found" post with a "I lost" declaration.
 * The admin compares both sides, then confirms (contacts are shared) or rejects.
 */
export default function AdminDocumentsPage() {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const status = (STATUSES.find((s) => s === params.get('status')) ?? 'pending') as MatchStatus

  const [list, setList] = useState<Paginated<DocumentMatch> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const load = useCallback(() => {
    api
      .get<Paginated<DocumentMatch>>(`/admin/document-matches?status=${status}`)
      .then(setList)
      .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
  }, [status, t])

  useEffect(load, [load])

  async function act(path: string, confirmText: string) {
    if (!window.confirm(confirmText)) return
    setIsBusy(true)
    setError(null)
    try {
      await api.post(path)
    } catch (err) {
      setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    } finally {
      setIsBusy(false)
      load()
    }
  }

  return (
    <AdminLayout title={t('app.admin.documents.title')}>
      <StatusTabs
        value={status}
        options={STATUSES.map((s) => ({ value: s, label: t(`app.admin.matchStatus.${s}`) }))}
        onChange={(s) => setParams({ status: s })}
      />
      <ErrorBox message={error} />

      {!list ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : list.data.length === 0 ? (
        <p className="card p-6 text-muted">{t('app.admin.documents.empty')}</p>
      ) : (
        <ul className="space-y-4">
          {list.data.map((match) => {
            const found = match.found_document
            const lost = match.lost_declaration
            // Same last digits on both sides = strong sign it is the same document
            const digitsMatch = found.number_last_digits && lost.number_last_digits && found.number_last_digits === lost.number_last_digits

            return (
              <li key={match.id} className="card p-4">
                <div className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
                  <Side
                    title={t('app.admin.documents.found')}
                    rows={[
                      [t('app.admin.documents.type'), t(`app.admin.docKind.${found.doc_type}`)],
                      [t('app.admin.documents.name'), found.owner_name],
                      [t('app.admin.documents.digits'), found.number_last_digits ?? '–'],
                      [t('app.admin.documents.where'), [found.found_place, found.found_city].filter(Boolean).join(', ')],
                      [t('app.admin.documents.when'), new Date(found.found_at).toLocaleDateString(i18n.language)],
                      [t('app.admin.documents.person'), found.finder_name ?? '–'],
                    ]}
                    phone={found.finder_phone}
                  />
                  <ArrowLeftRight className="hidden size-6 self-center text-amber-deep md:block" aria-hidden="true" />
                  <Side
                    title={t('app.admin.documents.lost')}
                    rows={[
                      [t('app.admin.documents.type'), t(`app.admin.docKind.${lost.doc_type}`)],
                      [t('app.admin.documents.name'), lost.owner_name],
                      [t('app.admin.documents.digits'), lost.number_last_digits ?? '–'],
                      [t('app.admin.documents.where'), lost.lost_city ?? '–'],
                      [t('app.admin.documents.when'), formatDate(lost.created_at, i18n.language)],
                    ]}
                    phone={lost.owner_phone}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t-2 border-line pt-3">
                  {digitsMatch && (
                    <span className="label-mono mr-auto rounded-md bg-teal-soft px-2 py-1 text-[0.65rem] text-teal-deep">{t('app.admin.documents.digitsMatch')}</span>
                  )}
                  {match.status === 'pending' && (
                    <>
                      <button type="button" disabled={isBusy} onClick={() => void act(`/admin/document-matches/${match.id}/confirm`, t('app.admin.documents.confirmConfirm'))} className="btn bg-teal text-white hover:bg-teal-deep">
                        <Check className="size-4" aria-hidden="true" />
                        {t('app.admin.documents.confirm')}
                      </button>
                      <button type="button" disabled={isBusy} onClick={() => void act(`/admin/document-matches/${match.id}/reject`, t('app.admin.documents.confirmReject'))} className="btn-secondary">
                        <X className="size-4" aria-hidden="true" />
                        {t('app.admin.documents.reject')}
                      </button>
                    </>
                  )}
                  {match.status === 'confirmed' && found.status !== 'returned' && (
                    <button type="button" disabled={isBusy} onClick={() => void act(`/admin/found-documents/${found.public_id}/returned`, t('app.admin.documents.confirmReturned'))} className="btn-primary">
                      <PackageCheck className="size-4" aria-hidden="true" />
                      {t('app.admin.documents.returned')}
                    </button>
                  )}
                  {found.status === 'returned' && <span className="label-mono text-[0.7rem] text-teal">{t('app.admin.documents.isReturned')}</span>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </AdminLayout>
  )
}

function Side({ title, rows, phone }: { title: string; rows: [string, string][]; phone?: string }) {
  return (
    <div className="rounded-lg bg-cream p-3">
      <p className="label-mono text-[0.7rem] text-amber-deep">{title}</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold text-teal-deep">{value}</dd>
          </div>
        ))}
      </dl>
      {phone && (
        <a href={`tel:${phone}`} className="mt-2 inline-flex items-center gap-1 font-mono text-xs text-teal underline">
          <Phone className="size-3" aria-hidden="true" />
          {phone}
        </a>
      )}
    </div>
  )
}
