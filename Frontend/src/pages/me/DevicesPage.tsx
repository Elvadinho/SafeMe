import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { BatteryMedium, KeyRound, MapPin, QrCode, ShieldCheck, Unlink } from 'lucide-react'
import ParentLayout, { StateBadge, deviceState } from '../../components/app/ParentLayout'
import QrScanner, { canScanQr, parseDeviceQr } from '../../components/app/QrScanner'
import { ErrorBox, Field, formatDate } from '../../components/app/ui'
import { ApiError, api, errorMessage } from '../../lib/api'
import type { ChildListItem, TrackerListItem } from '../../lib/types'

/**
 * /me/devices: link a new SafeMe tracker (serial + claim code from the sticker in the box),
 * give it to a child, renew its secret, or unpair it.
 */
export default function DevicesPage() {
  const { t, i18n } = useTranslation()
  const [devices, setDevices] = useState<TrackerListItem[] | null>(null)
  const [children, setChildren] = useState<ChildListItem[] | null>(null) // null = still loading
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [secret, setSecret] = useState<{ serial: string | null; value: string } | null>(null)
  const [isClaiming, setIsClaiming] = useState(false)
  const [serial, setSerial] = useState('')
  const [claimCode, setClaimCode] = useState('')
  const [isScanning, setIsScanning] = useState(false)

  const fillFromQr = useCallback((value: { serial: string; claimCode: string }) => {
    setSerial(value.serial)
    setClaimCode(value.claimCode)
    setIsScanning(false)
  }, [])

  const showError = useCallback((err: unknown) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))), [t])

  const load = useCallback(() => {
    api.get<{ data: TrackerListItem[] }>('/my/trackers').then((res) => setDevices(res.data)).catch(showError)
    api.get<{ data: ChildListItem[] }>('/my/children').then((res) => setChildren(res.data)).catch(showError)
  }, [showError])
  useEffect(load, [load])

  async function claim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setIsClaiming(true)
    setErrors({})
    setError(null)
    setSuccess(null)
    try {
      await api.post('/my/trackers/claim', {
        serial: serial.trim(),
        claim_code: claimCode.replace(/\s/g, ''),
        child_id: form.get('child_id'),
      })
      formElement.reset()
      setSerial('')
      setClaimCode('')
      setSuccess(t('app.me.devices.claimed'))
      load()
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && Object.keys(err.errors).length) setErrors(err.errors)
      showError(err)
    } finally {
      setIsClaiming(false)
    }
  }

  async function assign(item: TrackerListItem, childId: string) {
    try {
      await api.patch(`/my/trackers/${item.tracker.public_id}`, { child_id: childId })
      load()
    } catch (err) {
      showError(err)
    }
  }

  async function rotate(item: TrackerListItem) {
    if (!window.confirm(t('app.me.devices.confirmRotate'))) return
    try {
      const res = await api.post<{ device_secret: string }>(`/my/trackers/${item.tracker.public_id}/rotate-token`)
      setSecret({ serial: item.tracker.serial, value: res.device_secret })
    } catch (err) {
      showError(err)
    }
  }

  async function unpair(item: TrackerListItem) {
    if (!window.confirm(t('app.me.devices.confirmUnpair'))) return
    try {
      await api.del(`/my/trackers/${item.tracker.public_id}`)
      load()
    } catch (err) {
      showError(err)
    }
  }

  const fieldError = (name: string) => errors[name]?.[0]

  return (
    <ParentLayout title={t('app.me.devices.title')}>
      {isScanning && <QrScanner onResult={fillFromQr} onClose={() => setIsScanning(false)} />}
      <ErrorBox message={error} />
      {success && (
        <p role="status" className="mb-4 rounded-md border-2 border-teal bg-teal-soft p-3 text-sm font-semibold text-teal-deep">
          {success}
        </p>
      )}

      {secret && (
        <div role="alert" className="mb-4 rounded-md border-2 border-amber-deep bg-amber-soft p-4">
          <p className="font-semibold text-amber-deep">{t('app.me.devices.newSecret', { serial: secret.serial ?? '' })}</p>
          <code className="mt-2 block break-all rounded bg-white p-3 font-mono text-sm text-teal-deep select-all">{secret.value}</code>
          <button type="button" onClick={() => setSecret(null)} className="btn-secondary mt-3 h-10 min-h-0 px-3 text-sm">
            {t('app.me.devices.secretSaved')}
          </button>
        </div>
      )}

      <form onSubmit={(e) => void claim(e)} className="card mb-6 space-y-4 p-5" noValidate>
        <div>
          <h2 className="text-2xl text-teal-deep">{t('app.me.devices.claimTitle')}</h2>
          <p className="mt-1 text-sm text-muted text-pretty">{t('app.me.devices.claimHint')}</p>
        </div>
        {children === null ? (
          <p className="text-sm text-muted">{t('app.common.loading')}</p>
        ) : children.length === 0 ? (
          <p className="text-sm">
            {t('app.me.devices.needChild')}{' '}
            <Link to="/me/children?new=1" className="font-semibold text-teal underline underline-offset-4">
              {t('app.me.children.add')}
            </Link>
          </p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('app.me.devices.serial')} error={fieldError('serial')}>
                <input
                  name="serial"
                  required
                  value={serial}
                  onChange={(e) => {
                    // The full QR text pasted here ("SAFEME:SM-...:CODE") fills both fields
                    const parsed = parseDeviceQr(e.target.value)
                    if (parsed) fillFromQr(parsed)
                    else setSerial(e.target.value)
                  }}
                  placeholder="SM-7F3K-92QD"
                  autoComplete="off"
                  autoCapitalize="characters"
                  className="field font-mono uppercase"
                />
              </Field>
              <Field label={t('app.me.devices.claimCode')} error={fieldError('claim_code')}>
                <input name="claim_code" required value={claimCode} onChange={(e) => setClaimCode(e.target.value)} placeholder="XXXXXXXX" autoComplete="off" autoCapitalize="characters" className="field font-mono uppercase" />
              </Field>
              <Field label={t('app.me.devices.child')} error={fieldError('child_id')}>
                <select name="child_id" required className="field">
                  {children.map(({ child }) => (
                    <option key={child.public_id} value={child.public_id}>
                      {child.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="flex flex-wrap gap-3">
              {canScanQr && (
                <button type="button" onClick={() => setIsScanning(true)} className="btn-secondary">
                  <QrCode className="size-4" aria-hidden="true" />
                  {t('app.me.devices.scan')}
                </button>
              )}
              <button type="submit" disabled={isClaiming} className="btn-primary">
                <ShieldCheck className="size-4" aria-hidden="true" />
                {isClaiming ? t('app.common.sending') : t('app.me.devices.claimButton')}
              </button>
            </div>
          </>
        )}
      </form>

      {devices === null ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : devices.length === 0 ? (
        <p className="card p-6 text-muted">{t('app.me.devices.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {devices.map((item) => {
            const { tracker } = item
            return (
              <li key={tracker.public_id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xl font-semibold text-teal-deep">{tracker.child?.name ?? tracker.child_name ?? '–'}</p>
                    <p className="font-mono text-xs text-muted">{tracker.serial ?? t('app.me.devices.demo')}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StateBadge state={deviceState(item)} />
                    <span className="flex items-center gap-1 font-mono text-xs text-muted tabular-nums">
                      <BatteryMedium className="size-4" aria-hidden="true" />
                      {tracker.battery ?? '–'}%
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-sm text-muted">
                  {t('app.me.devices.lastSignal')}: {formatDate(tracker.last_seen_at, i18n.language)} · {t('app.me.devices.zones', { count: tracker.zones?.length ?? 0 })}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Link to={`/tracker?id=${tracker.public_id}`} className="btn-secondary h-10 min-h-0 px-3 text-sm">
                    <MapPin className="size-4" aria-hidden="true" />
                    {t('app.me.devices.mapAndZones')}
                  </Link>
                  {!tracker.is_demo && children && children.length > 1 && (
                    <label className="flex items-center gap-2 text-sm">
                      <span className="sr-only">{t('app.me.devices.child')}</span>
                      <select
                        value={tracker.child?.public_id ?? ''}
                        onChange={(e) => void assign(item, e.target.value)}
                        className="field h-10 min-h-0 py-0 text-sm"
                      >
                        {children.map(({ child }) => (
                          <option key={child.public_id} value={child.public_id}>
                            {child.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!tracker.is_demo && (
                    <>
                      <button type="button" onClick={() => void rotate(item)} className="btn-secondary h-10 min-h-0 px-3 text-sm">
                        <KeyRound className="size-4" aria-hidden="true" />
                        {t('app.me.devices.rotate')}
                      </button>
                      <button type="button" onClick={() => void unpair(item)} className="btn-secondary h-10 min-h-0 px-3 text-sm">
                        <Unlink className="size-4" aria-hidden="true" />
                        {t('app.me.devices.unpair')}
                      </button>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </ParentLayout>
  )
}
