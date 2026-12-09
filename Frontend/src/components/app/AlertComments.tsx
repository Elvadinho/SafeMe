import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Flag, MessageCircle, Trash2 } from 'lucide-react'
import { ApiError, api, errorMessage } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { AlertComment, CursorPage } from '../../lib/types'
import { ErrorBox, formatDate } from './ui'

/**
 * PUBLIC comments under an alert. Reading is open to everyone; writing needs an account.
 * A clear reminder: real information (where the child was seen) goes in the PRIVATE tip form,
 * because the kidnapper can read the public comments too.
 */
export default function AlertComments({ alertId, canWrite }: { alertId: string; canWrite: boolean }) {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const [comments, setComments] = useState<AlertComment[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [flagged, setFlagged] = useState<Set<number>>(new Set())

  const showError = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 429) return setError(t('app.common.tooMany'))
    setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
  }, [t])

  const load = useCallback(
    (next: string | null) =>
      api
        .get<CursorPage<AlertComment>>(`/alerts/${alertId}/comments${next ? `?cursor=${encodeURIComponent(next)}` : ''}`)
        .then((page) => {
          setComments((current) => (next ? [...current, ...page.data] : page.data))
          setCursor(page.next_cursor)
        })
        .catch(showError),
    [alertId, showError],
  )
  useEffect(() => void load(null), [load])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (body.trim().length < 2) return
    setIsSending(true)
    setError(null)
    try {
      const res = await api.post<{ comment: AlertComment }>(`/alerts/${alertId}/comments`, { body: body.trim() })
      setComments((current) => [res.comment, ...current])
      setBody('')
    } catch (err) {
      showError(err)
    } finally {
      setIsSending(false)
    }
  }

  async function remove(comment: AlertComment) {
    if (!window.confirm(t('app.comments.confirmDelete'))) return
    try {
      await api.del(`/comments/${comment.id}`)
      setComments((current) => current.filter((c) => c.id !== comment.id))
    } catch (err) {
      showError(err)
    }
  }

  async function flag(comment: AlertComment) {
    try {
      await api.post(`/comments/${comment.id}/flag`)
      setFlagged((current) => new Set(current).add(comment.id))
    } catch (err) {
      showError(err)
    }
  }

  return (
    <section id="comments" className="card p-5">
      <h2 className="flex items-center gap-2 text-3xl text-teal-deep">
        <MessageCircle className="size-6 text-amber-deep" aria-hidden="true" />
        {t('app.comments.title')}
      </h2>
      <p className="mt-1 rounded-md bg-amber-soft p-3 text-sm font-semibold text-pretty text-amber-deep">{t('app.comments.warning')}</p>

      <ErrorBox message={error} />

      {canWrite &&
        (user ? (
          <form onSubmit={(e) => void send(e)} className="mt-4 space-y-2">
            <label htmlFor="comment-body" className="sr-only">{t('app.comments.placeholder')}</label>
            <textarea
              id="comment-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder={t('app.comments.placeholder')}
              className="field"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-muted tabular-nums">{body.length}/500</span>
              <button type="submit" disabled={isSending || body.trim().length < 2} className="btn-primary h-10 min-h-0 px-4 text-sm">
                {isSending ? t('app.common.sending') : t('app.comments.send')}
              </button>
            </div>
          </form>
        ) : (
          <p className="mt-4 text-sm">
            <Link to="/login" state={{ from: `/alerts/${alertId}` }} className="font-semibold text-teal underline underline-offset-4">
              {t('app.comments.login')}
            </Link>
          </p>
        ))}

      {comments.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t('app.comments.empty')}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {comments.map((c) => (
            <li key={c.id} className="rounded-md bg-cream p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-teal-deep">
                  {c.author} <span className="font-mono text-xs font-normal text-muted">· {formatDate(c.created_at, i18n.language)}</span>
                </p>
                {user && (
                  c.is_mine ? (
                    <button type="button" onClick={() => void remove(c)} className="grid size-9 place-items-center rounded text-muted hover:text-amber-deep" aria-label={t('app.comments.delete')}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void flag(c)}
                      disabled={flagged.has(c.id)}
                      className="grid size-9 place-items-center rounded text-muted hover:text-amber-deep disabled:opacity-40"
                      aria-label={flagged.has(c.id) ? t('app.comments.flagged') : t('app.comments.flag')}
                      title={flagged.has(c.id) ? t('app.comments.flagged') : t('app.comments.flag')}
                    >
                      <Flag className="size-4" aria-hidden="true" />
                    </button>
                  )
                )}
              </div>
              {/* React escapes text: a comment can never inject HTML */}
              <p className="mt-1 whitespace-pre-line text-pretty break-words">{c.body}</p>
            </li>
          ))}
        </ul>
      )}

      {cursor && (
        <button type="button" onClick={() => void load(cursor)} className="btn-secondary mt-4 w-full">
          {t('app.comments.more')}
        </button>
      )}
    </section>
  )
}
