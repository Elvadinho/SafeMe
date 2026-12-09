import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { FileWarning, Phone, Search } from 'lucide-react'
import AppLayout from '../components/app/AppLayout'
import CaseSteps from '../components/app/CaseSteps'
import FilePreviewInput from '../components/app/FilePreviewInput'
import { ErrorBox, Field, formatDate } from '../components/app/ui'
import { api, ApiError, errorMessage } from '../lib/api'
import type { DocumentType, FoundDocument, LostDeclaration, MissingReport, ReportDocument, Sighting } from '../lib/types'
import { StatusTabs } from './admin/AdminLayout'

type CaseType = 'report' | 'lost' | 'found'
const CASE_TYPES: CaseType[] = ['report', 'lost', 'found']

type Contact = { name: string; phone: string; place?: string | null }
type ReportView = { report: MissingReport; documents: ReportDocument[]; missing_documents: DocumentType[]; rejection_reason: string | null; sightings: Sighting[] }
type LostView = { declaration: LostDeclaration; matches: { status: string; document: FoundDocument; finder: Contact | null }[] }
type FoundView = { document: FoundDocument; matches: { status: string; owner: Contact | null }[] }

/**
 * /suivi — "Follow my case", without an account: the follow code (given after sending)
 * + the phone number used. A wrong pair answers 404, so nobody can read someone else's case.
 */
export default function FollowPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams() // ?type=lost&code=… from a success screen
  const initialType = (CASE_TYPES.find((c) => c === params.get('type')) ?? 'report') as CaseType

  const [type, setType] = useState<CaseType>(initialType)
  const [code, setCode] = useState(params.get('code') ?? '')
  const [phone, setPhone] = useState('')
  const [view, setView] = useState<ReportView | LostView | FoundView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  async function load() {
    const id = code.trim()
    // Each kind of case has its own endpoint (and its own name for the phone field)
    const request =
      type === 'report'
        ? api.post<ReportView>(`/reports/${id}/follow`, { reporter_phone: phone })
        : api.post<LostView | FoundView>(`/${type === 'lost' ? 'lost' : 'found'}-documents/${id}/follow`, { phone })

    setError(null)
    setIsLoading(true)
    try {
      setView(await request)
    } catch (err) {
      setView(null)
      setError(err instanceof ApiError && (err.status === 404 || err.status === 422) ? t('app.follow.notFound') : errorMessage(err, t('app.common.network'), t('app.common.error')))
    } finally {
      setIsLoading(false)
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void load()
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl px-4 py-10">
        <p className="label-mono text-amber-deep">{t('app.follow.eyebrow')}</p>
        <h1 className="mt-1 text-5xl text-balance text-teal-deep">{t('app.follow.title')}</h1>
        <p className="mt-3 max-w-prose text-pretty">{t('app.follow.text')}</p>

        <div className="mt-6">
          <StatusTabs
            value={type}
            options={CASE_TYPES.map((c) => ({ value: c, label: t(`app.follow.types.${c}`) }))}
            onChange={(next) => {
              setType(next)
              setView(null)
              setError(null)
            }}
          />
        </div>

        <form onSubmit={onSubmit} className="card grid gap-3 p-5 sm:grid-cols-[1fr_14rem_auto] sm:items-end">
          <Field label={t('app.common.followCode')}>
            <input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="9f1c2b3a-…" className="field font-mono" />
          </Field>
          <Field label={t('app.follow.phone')}>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" required autoComplete="tel" placeholder="6 90 00 00 00" className="field" />
          </Field>
          <button type="submit" disabled={isLoading || !code.trim() || !phone.trim()} className="btn-primary">
            <Search className="size-4" aria-hidden="true" />
            {t('app.follow.see')}
          </button>
        </form>

        <div className="mt-6" aria-live="polite">
          <ErrorBox message={error} />
          {view && type === 'report' && <ReportCase view={view as ReportView} code={code.trim()} phone={phone} onChange={load} />}
          {view && type === 'lost' && <LostCase view={view as LostView} />}
          {view && type === 'found' && <FoundCase view={view as FoundView} />}
        </div>
      </div>
    </AppLayout>
  )
}

// ── Missing child report ───────────────────────────────

function ReportCase({ view, code, phone, onChange }: { view: ReportView; code: string; phone: string; onChange: () => Promise<void> }) {
  const { t, i18n } = useTranslation()
  const [message, setMessage] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const { report } = view

  // The parent can send the missing proof documents while the report is pending
  async function addDocuments(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = new FormData()
    body.append('reporter_phone', phone)
    let index = 0
    for (const type of view.missing_documents) {
      const file = form.get(`doc_${type}`)
      if (file instanceof File && file.size > 0) {
        body.append(`documents[${index}][type]`, type)
        body.append(`documents[${index}][file]`, file)
        index++
      }
    }
    if (index === 0) return

    setMessage(null)
    setIsSending(true)
    try {
      await api.post(`/reports/${code}/documents`, body)
      await onChange() // reload: the list of missing documents gets shorter
    } catch (err) {
      setMessage(errorMessage(err, t('app.common.network'), t('app.common.error')))
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="card p-5">
        <p className="label-mono text-[0.7rem] text-muted">{t('app.admin.report.status')}</p>
        <p className="text-2xl font-bold text-teal-deep">{t(`app.follow.reportStatus.${report.status}`)}</p>
        <div className="mt-3">
          <CaseSteps status={report.status} />
        </div>
        <p className="mt-3 text-sm text-pretty">{t(`app.follow.reportStatusText.${report.status}`)}</p>
        {view.rejection_reason && (
          <p className="mt-3 rounded-md bg-amber-soft p-3 text-sm">
            <strong>{t('app.admin.report.rejectionReason')} :</strong> {view.rejection_reason}
          </p>
        )}
      </section>

      {report.status === 'pending' && view.missing_documents.length > 0 && (
        <form onSubmit={addDocuments} className="card space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-2xl text-teal-deep">
            <FileWarning className="size-5 text-amber-deep" aria-hidden="true" />
            {t('app.follow.missingDocs')}
          </h2>
          {view.missing_documents.map((type) => (
            <Field key={type} label={t(`app.admin.docType.${type}`)}>
              <FilePreviewInput name={`doc_${type}`} accept="image/jpeg,image/png,application/pdf" />
            </Field>
          ))}
          <ErrorBox message={message} />
          <button type="submit" disabled={isSending} className="btn-primary">
            {isSending ? t('app.report.sending') : t('app.follow.sendDocs')}
          </button>
        </form>
      )}

      {view.sightings.length > 0 && (
        <section className="card p-5">
          <h2 className="text-2xl text-teal-deep">{t('app.admin.report.sightings')}</h2>
          <ul className="mt-3 space-y-2">
            {view.sightings.map((s) => (
              <li key={s.id} className="rounded-md border-l-4 border-amber-deep bg-cream px-3 py-2 text-sm">
                <p className="font-semibold">{formatDate(s.seen_at, i18n.language)} · {t(`app.admin.sightingStatus.${s.status}`)}</p>
                {s.note && <p className="text-pretty">{s.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

// ── Lost document (the owner) ──────────────────────────

function LostCase({ view }: { view: LostView }) {
  const { t } = useTranslation()
  return (
    <section className="card space-y-3 p-5">
      <p className="text-lg font-bold text-teal-deep">
        {t(`app.admin.docKind.${view.declaration.doc_type}`)} · {view.declaration.owner_name}
      </p>
      {view.matches.length === 0 ? (
        <p className="text-sm text-pretty">{t('app.follow.noMatchLost')}</p>
      ) : (
        view.matches.map((match, i) => (
          <MatchRow key={i} status={match.status} detail={`${match.document.found_city} · ${match.document.found_at}`} contact={match.finder} who={t('app.follow.finder')} />
        ))
      )}
    </section>
  )
}

// ── Found document (the finder) ────────────────────────

function FoundCase({ view }: { view: FoundView }) {
  const { t } = useTranslation()
  return (
    <section className="card space-y-3 p-5">
      <p className="text-lg font-bold text-teal-deep">
        {t(`app.admin.docKind.${view.document.doc_type}`)} · {view.document.owner_name}
      </p>
      {view.matches.length === 0 ? (
        <p className="text-sm text-pretty">{t('app.follow.noMatchFound')}</p>
      ) : (
        view.matches.map((match, i) => <MatchRow key={i} status={match.status} contact={match.owner} who={t('app.follow.owner')} />)
      )}
    </section>
  )
}

function MatchRow({ status, detail, contact, who }: { status: string; detail?: string; contact: Contact | null; who: string }) {
  const { t } = useTranslation()
  return (
    <div className="rounded-md bg-cream p-3 text-sm">
      <p className="font-semibold text-teal-deep">{t(`app.follow.matchStatus.${status as 'pending' | 'confirmed' | 'rejected'}`)}</p>
      {detail && <p className="text-muted">{detail}</p>}
      {/* The contact only exists in the answer once an agent confirmed the match */}
      {contact ? (
        <p className="mt-2">
          {who} : <strong>{contact.name}</strong>{' '}
          <a href={`tel:${contact.phone}`} className="inline-flex items-center gap-1 font-mono text-teal underline">
            <Phone className="size-3" aria-hidden="true" />
            {contact.phone}
          </a>
          {contact.place && <span className="block text-muted">{contact.place}</span>}
        </p>
      ) : (
        status === 'pending' && <p className="mt-1 text-pretty text-muted">{t('app.follow.waitingAgent')}</p>
      )}
    </div>
  )
}
