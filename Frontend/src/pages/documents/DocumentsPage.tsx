import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ArrowRight, FileQuestion, FileSearch, HandHeart, Search } from 'lucide-react'
import AppLayout from '../../components/app/AppLayout'
import { ErrorBox, Field } from '../../components/app/ui'
import { api, ApiError, errorMessage } from '../../lib/api'
import type { DocKind, FoundDocument } from '../../lib/types'

export const DOC_KINDS: DocKind[] = ['national_id', 'passport', 'birth_certificate', 'driving_licence', 'diploma', 'student_card', 'other']

/** /documents — lost & found: post a found document, declare a lost one, or search by name. */
export default function DocumentsPage() {
  const { t, i18n } = useTranslation()
  const [results, setResults] = useState<FoundDocument[] | null>(null)
  const [searched, setSearched] = useState<{ name: string; type: string }>({ name: '', type: '' })
  const [error, setError] = useState<string | null>(null)
  const [isSearching, setIsSearching] = useState(false)

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const type = String(form.get('doc_type') ?? '')
    const params = new URLSearchParams({ name })
    if (type) params.set('doc_type', type)

    setError(null)
    setIsSearching(true)
    try {
      const res = await api.get<{ data: FoundDocument[] }>(`/found-documents?${params}`)
      setResults(res.data)
      setSearched({ name, type })
    } catch (err) {
      setError(err instanceof ApiError && err.status === 422 ? t('app.documents.nameTooShort') : errorMessage(err, t('app.common.network'), t('app.common.error')))
    } finally {
      setIsSearching(false)
    }
  }

  // "Declare it lost" with the name and type already filled in
  const lostLink = `/documents/lost?${new URLSearchParams({ name: searched.name, type: searched.type })}`

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <p className="label-mono text-amber-deep">{t('app.documents.eyebrow')}</p>
        <h1 className="mt-1 text-5xl text-balance text-teal-deep">{t('app.documents.title')}</h1>
        <p className="mt-3 max-w-prose text-pretty">{t('app.documents.text')}</p>

        {/* ── The 2 main actions ── */}
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <ChoiceCard to="/documents/found" Icon={HandHeart} title={t('app.documents.foundTitle')} text={t('app.documents.foundText')} cta={t('app.documents.foundCta')} />
          <ChoiceCard to="/documents/lost" Icon={FileQuestion} title={t('app.documents.lostTitle')} text={t('app.documents.lostText')} cta={t('app.documents.lostCta')} />
        </div>

        {/* ── Search ── */}
        <section className="card mt-8 p-5">
          <h2 className="flex items-center gap-2 text-3xl text-teal-deep">
            <FileSearch className="size-6 text-amber-deep" aria-hidden="true" />
            {t('app.documents.searchTitle')}
          </h2>
          <p className="mt-1 text-sm text-pretty text-muted">{t('app.documents.searchText')}</p>

          <form onSubmit={search} className="mt-4 grid gap-3 sm:grid-cols-[1fr_14rem_auto] sm:items-end">
            <Field label={t('app.documents.fields.owner_name')}>
              <input name="name" required minLength={3} maxLength={120} placeholder="TEMGOUA Anantia" className="field" />
            </Field>
            <Field label={t('app.documents.fields.doc_type')}>
              <select name="doc_type" defaultValue="" className="field">
                <option value="">{t('app.documents.allTypes')}</option>
                {DOC_KINDS.map((kind) => (
                  <option key={kind} value={kind}>{t(`app.admin.docKind.${kind}`)}</option>
                ))}
              </select>
            </Field>
            <button type="submit" disabled={isSearching} className="btn-primary">
              <Search className="size-4" aria-hidden="true" />
              {t('app.documents.searchButton')}
            </button>
          </form>

          <div className="mt-4" aria-live="polite">
            <ErrorBox message={error} />
            {results && results.length === 0 && (
              <p className="rounded-md bg-cream p-4 text-sm text-pretty">
                {t('app.documents.noResult')}{' '}
                <Link to={lostLink} className="font-semibold text-teal underline">{t('app.documents.declareLost')}</Link>
              </p>
            )}
            {results && results.length > 0 && (
              <>
                <ul className="divide-y-2 divide-line rounded-md border-2 border-line">
                  {results.map((doc) => (
                    <li key={doc.public_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3 text-sm">
                      <span className="font-semibold text-teal-deep">{t(`app.admin.docKind.${doc.doc_type}`)}</span>
                      <span className="font-mono">{doc.owner_name}</span>
                      <span className="text-muted">{doc.found_city} · {new Date(doc.found_at).toLocaleDateString(i18n.language)}</span>
                    </li>
                  ))}
                </ul>
                {/* Privacy: we never give the finder's number here. The owner declares the loss, an agent checks, then contacts are shared. */}
                <p className="mt-3 text-sm text-pretty">
                  {t('app.documents.isItYours')}{' '}
                  <Link to={lostLink} className="font-semibold text-teal underline">{t('app.documents.declareLost')}</Link>
                </p>
              </>
            )}
          </div>
        </section>
      </div>
    </AppLayout>
  )
}

function ChoiceCard({ to, Icon, title, text, cta }: { to: string; Icon: typeof HandHeart; title: string; text: string; cta: string }) {
  return (
    <Link to={to} className="card group flex flex-col p-6 hover:bg-cream">
      <Icon className="size-8 text-amber-deep" aria-hidden="true" />
      <h2 className="mt-3 text-3xl text-teal-deep">{title}</h2>
      <p className="mt-2 flex-1 text-pretty">{text}</p>
      <span className="label-mono mt-4 inline-flex items-center gap-1 text-teal group-hover:text-amber-deep">
        {cta} <ArrowRight className="size-4" aria-hidden="true" />
      </span>
    </Link>
  )
}
