import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { CheckCircle2, Clock, Eye, MapPin, MessageCircle, Share2 } from 'lucide-react'
import AppLayout from '../components/app/AppLayout'
import ViewSwitch from '../components/app/ViewSwitch'
import { ErrorBox, formatDate } from '../components/app/ui'
import { api, errorMessage } from '../lib/api'
import { alertShareUrl } from '../lib/poster'
import type { CursorPage, FeedItem } from '../lib/types'

/** "3 h ago" / "il y a 3 h" in the current language. */
function timeAgo(iso: string, language: string): string {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  const rtf = new Intl.RelativeTimeFormat(language, { numeric: 'auto' })
  if (minutes < 60) return rtf.format(-minutes, 'minute')
  if (minutes < 60 * 48) return rtf.format(-Math.round(minutes / 60), 'hour')
  return rtf.format(-Math.round(minutes / 1440), 'day')
}

/**
 * /feed: verified disappearances, newest first, loaded 10 by 10 while you scroll (like a social network).
 * Each card: photo, where and when the child was last seen, comments, share.
 */
export default function FeedPage() {
  const { t, i18n } = useTranslation()
  const [items, setItems] = useState<FeedItem[]>([])
  const [cursor, setCursor] = useState<string | null | undefined>(undefined) // undefined = first page not loaded
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const sentinel = useRef<HTMLDivElement>(null)

  const loadMore = useCallback(() => {
    if (isLoading || cursor === null) return
    setIsLoading(true)
    api
      .get<CursorPage<FeedItem>>(`/feed${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`)
      .then((page) => {
        setItems((current) => [...current, ...page.data.filter((p) => !current.some((c) => c.public_id === p.public_id))])
        setCursor(page.next_cursor)
        setError(null)
      })
      .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
      .finally(() => setIsLoading(false))
  }, [cursor, isLoading, t])

  // Load the next page when the bottom of the list comes into view
  useEffect(() => {
    const node = sentinel.current
    if (!node) return
    const observer = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), { rootMargin: '400px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [loadMore])

  async function share(item: FeedItem) {
    const url = alertShareUrl(item.public_id) // opens the tip form directly
    const text = t('app.feed.shareText', { name: item.child_name, place: item.last_seen_place ?? '' })
    try {
      if (navigator.share) await navigator.share({ title: t('app.feed.shareTitle'), text, url })
      else {
        await navigator.clipboard.writeText(`${text} ${url}`)
        setCopied(item.public_id)
        setTimeout(() => setCopied(null), 2500)
      }
    } catch {
      // share sheet closed by the user: nothing to do
    }
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-4xl text-balance text-teal-deep">{t('app.feed.title')}</h1>
          <ViewSwitch />
        </div>
        <p className="mt-2 text-pretty text-muted">{t('app.feed.intro')}</p>

        <div className="mt-6">
          <ErrorBox message={error} />
        </div>

        {cursor === null && items.length === 0 && <p className="card p-6 text-muted">{t('app.feed.empty')}</p>}

        <ul className="space-y-5">
          {items.map((item) => {
            const found = item.status === 'found'
            return (
              <li key={item.public_id}>
                <article className={`card overflow-hidden p-0 ${found ? 'border-teal' : ''}`}>
                  <header className="flex items-center justify-between gap-2 px-4 py-3">
                    <span className={`label-mono rounded-full px-2.5 py-1 text-[0.65rem] text-white ${found ? 'bg-teal' : 'bg-amber-deep'}`}>
                      {found ? t('app.feed.found') : t('app.feed.missing')}
                    </span>
                    <span className="flex items-center gap-1 font-mono text-xs text-muted">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {timeAgo(item.created_at, i18n.language)}
                    </span>
                  </header>

                  <Link to={`/alerts/${item.public_id}`} className="block">
                    <img
                      src={item.photo_url}
                      alt={t('app.feed.photoAlt', { name: item.child_name })}
                      loading="lazy"
                      className={`aspect-[4/3] w-full bg-teal-soft object-cover ${found ? 'grayscale-[40%]' : ''}`}
                    />
                  </Link>

                  <div className="space-y-2 px-4 py-4">
                    <h2 className="text-2xl text-teal-deep">
                      {item.child_name}, {t('app.me.age', { count: item.child_age })}
                    </h2>
                    {found ? (
                      <p className="flex items-center gap-2 font-semibold text-teal-deep">
                        <CheckCircle2 className="size-5" aria-hidden="true" />
                        {t('app.feed.foundText')}
                      </p>
                    ) : (
                      <>
                        <p className="flex items-start gap-2 text-sm">
                          <MapPin className="mt-0.5 size-4 shrink-0 text-amber-deep" aria-hidden="true" />
                          <span>
                            {t('app.feed.lastSeen')} <strong>{item.last_seen_place ?? t('app.feed.unknownPlace')}</strong>, {formatDate(item.last_seen_at, i18n.language)}
                          </span>
                        </p>
                        {item.description && <p className="line-clamp-3 text-sm text-pretty text-slate">{item.description}</p>}
                      </>
                    )}
                  </div>

                  <footer className="grid grid-cols-3 border-t-2 border-line text-sm font-semibold text-teal-deep">
                    <Link to={`/alerts/${item.public_id}#comments`} className="flex h-12 items-center justify-center gap-2 hover:bg-cream">
                      <MessageCircle className="size-4" aria-hidden="true" />
                      {item.comments_count}
                    </Link>
                    <button type="button" onClick={() => void share(item)} className="flex h-12 items-center justify-center gap-2 border-x-2 border-line hover:bg-cream">
                      <Share2 className="size-4" aria-hidden="true" />
                      {copied === item.public_id ? t('app.feed.copied') : t('app.feed.share')}
                    </button>
                    <Link to={`/alerts/${item.public_id}`} className={`flex h-12 items-center justify-center gap-2 ${found ? 'hover:bg-cream' : 'bg-amber hover:bg-amber-soft'}`}>
                      <Eye className="size-4" aria-hidden="true" />
                      {found ? t('app.feed.details') : t('app.feed.help')}
                    </Link>
                  </footer>
                </article>
              </li>
            )
          })}
        </ul>

        <div ref={sentinel} className="py-8 text-center text-sm text-muted" aria-live="polite">
          {isLoading ? t('app.common.loading') : cursor === null && items.length > 0 ? t('app.feed.end') : null}
        </div>
      </div>
    </AppLayout>
  )
}
