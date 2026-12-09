import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Eye, EyeOff, Flag } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import type { AdminComment, Paginated } from '../../lib/types'
import AdminLayout, { ErrorBox, StatusTabs, formatDate } from './AdminLayout'

type Filter = 'flagged' | 'hidden'

/** /admin/comments: public comments reported by users (or hidden automatically after 3 reports). */
export default function AdminCommentsPage() {
  const { t, i18n } = useTranslation()
  const [filter, setFilter] = useState<Filter>('flagged')
  const [page, setPage] = useState<Paginated<AdminComment> | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .get<Paginated<AdminComment>>(`/admin/comments?filter=${filter}`)
      .then(setPage)
      .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
  }, [filter, t])
  useEffect(load, [load])

  async function act(comment: AdminComment, action: 'hide' | 'restore') {
    try {
      await api.post(`/admin/comments/${comment.id}/${action}`)
      load()
    } catch (err) {
      setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    }
  }

  return (
    <AdminLayout title={t('app.admin.comments.title')}>
      <ErrorBox message={error} />
      <StatusTabs
        value={filter}
        options={[
          { value: 'flagged', label: t('app.admin.comments.flagged') },
          { value: 'hidden', label: t('app.admin.comments.hidden') },
        ]}
        onChange={setFilter}
      />
      {!page ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : page.data.length === 0 ? (
        <p className="card p-6 text-muted">{t('app.admin.comments.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {page.data.map((c) => (
            <li key={c.id} className="card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p>
                  <strong className="text-teal-deep">{c.author}</strong> <span className="text-muted">({c.author_email})</span> ·{' '}
                  {c.alert.public_id ? (
                    <Link to={`/alerts/${c.alert.public_id}`} className="font-semibold text-teal underline underline-offset-4">
                      {c.alert.child_name}
                    </Link>
                  ) : (
                    '–'
                  )}
                </p>
                <span className="flex items-center gap-1 font-mono text-xs text-amber-deep">
                  <Flag className="size-3.5" aria-hidden="true" />
                  {c.flags} · {formatDate(c.created_at, i18n.language)}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-line break-words rounded-md bg-cream p-3">{c.body}</p>
              <div className="mt-3 flex gap-2">
                {c.status === 'visible' ? (
                  <>
                    <button type="button" onClick={() => void act(c, 'hide')} className="btn-primary h-10 min-h-0 px-3 text-sm">
                      <EyeOff className="size-4" aria-hidden="true" />
                      {t('app.admin.comments.hide')}
                    </button>
                    <button type="button" onClick={() => void act(c, 'restore')} className="btn-secondary h-10 min-h-0 px-3 text-sm">
                      {t('app.admin.comments.keep')}
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => void act(c, 'restore')} className="btn-secondary h-10 min-h-0 px-3 text-sm">
                    <Eye className="size-4" aria-hidden="true" />
                    {t('app.admin.comments.restore')}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </AdminLayout>
  )
}
