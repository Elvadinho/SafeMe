import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Download, Lock, PackagePlus, RotateCcw, Search, Unlink, Unlock } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { AdminDevice, DeviceStats, FactoryDevice, Paginated } from '../../lib/types'
import AdminLayout, { ErrorBox, StatusTabs, formatDate } from './AdminLayout'

type State = '' | 'stock' | 'claimed' | 'locked'

/** Builds the CSV the factory needs (one line per device). Downloaded once, never stored by us. */
function downloadCsv(rows: FactoryDevice[]) {
  // qr_payload = the text to print as a QR code on the sticker (the parent scans it to link the device)
  const csv = ['serial,device_secret,claim_code,qr_payload', ...rows.map((r) => `${r.serial},${r.device_secret},${r.claim_code},${r.qr_payload}`)].join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `safeme-devices-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

/** /admin/devices: the whole fleet. Super admin: generate factory batches. Admins: lock, unpair. */
export default function AdminDevicesPage() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const state = (params.get('state') ?? '') as State
  const [search, setSearch] = useState('')
  const [page, setPage] = useState<Paginated<AdminDevice> | null>(null)
  const [stats, setStats] = useState<DeviceStats | null>(null)
  const [batch, setBatch] = useState<FactoryDevice[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)

  const showError = useCallback((err: unknown) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))), [t])

  const load = useCallback(
    (query: string) => {
      const qs = new URLSearchParams()
      if (state) qs.set('state', state)
      if (query) qs.set('search', query)
      api
        .get<{ devices: Paginated<AdminDevice>; stats: DeviceStats }>(`/admin/devices?${qs.toString()}`)
        .then((res) => {
          setPage(res.devices)
          setStats(res.stats)
        })
        .catch(showError)
    },
    [state, showError],
  )
  useEffect(() => load(''), [load])

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const count = Number(new FormData(event.currentTarget).get('count'))
    if (!window.confirm(t('app.admin.devices.confirmBatch', { count }))) return
    setIsGenerating(true)
    try {
      const res = await api.post<{ devices: FactoryDevice[] }>('/admin/devices/batch', { count })
      setBatch(res.devices)
      downloadCsv(res.devices)
      load(search)
    } catch (err) {
      showError(err)
    } finally {
      setIsGenerating(false)
    }
  }

  async function act(device: AdminDevice, action: 'lock' | 'unlock' | 'unpair' | 'reset-claim') {
    if (action === 'unpair' && !window.confirm(t('app.admin.devices.confirmUnpair', { serial: device.tracker.serial }))) return
    try {
      await api.post(`/admin/devices/${device.tracker.public_id}/${action}`)
      load(search)
    } catch (err) {
      showError(err)
    }
  }

  const tabs: { value: State; label: string }[] = [
    { value: '', label: `${t('app.admin.devices.all')} (${stats?.total ?? '…'})` },
    { value: 'claimed', label: `${t('app.admin.devices.claimed')} (${stats?.claimed ?? '…'})` },
    { value: 'stock', label: `${t('app.admin.devices.stock')} (${stats?.stock ?? '…'})` },
    { value: 'locked', label: `${t('app.admin.devices.locked')} (${stats?.locked ?? '…'})` },
  ]

  return (
    <AdminLayout title={t('app.admin.devices.title')}>
      <ErrorBox message={error} />

      {user?.role === 'super_admin' && (
        <form onSubmit={(e) => void generate(e)} className="card mb-6 flex flex-wrap items-end gap-3 p-4">
          <label className="block">
            <span className="label-mono mb-1 block text-teal-deep">{t('app.admin.devices.batchCount')}</span>
            <input name="count" type="number" min={1} max={500} defaultValue={10} className="field w-32" />
          </label>
          <button type="submit" disabled={isGenerating} className="btn-primary">
            <PackagePlus className="size-4" aria-hidden="true" />
            {isGenerating ? t('app.common.sending') : t('app.admin.devices.generate')}
          </button>
          <p className="w-full text-sm text-muted text-pretty">{t('app.admin.devices.batchHint')}</p>
        </form>
      )}

      {batch && (
        <div role="alert" className="mb-6 rounded-md border-2 border-amber-deep bg-amber-soft p-4">
          <p className="font-semibold text-amber-deep">{t('app.admin.devices.batchDone', { count: batch.length })}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => downloadCsv(batch)} className="btn-secondary h-10 min-h-0 px-3 text-sm">
              <Download className="size-4" aria-hidden="true" />
              {t('app.admin.devices.downloadAgain')}
            </button>
            <button type="button" onClick={() => setBatch(null)} className="btn-secondary h-10 min-h-0 px-3 text-sm">
              {t('app.admin.devices.batchSaved')}
            </button>
          </div>
        </div>
      )}

      <StatusTabs value={state} options={tabs} onChange={(value) => setParams(value ? { state: value } : {})} />

      <form
        onSubmit={(e) => {
          e.preventDefault()
          load(search)
        }}
        className="mb-4 flex gap-2"
        role="search"
      >
        <label htmlFor="device-search" className="sr-only">{t('app.admin.devices.search')}</label>
        <input id="device-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('app.admin.devices.search')} className="field max-w-xs font-mono uppercase" />
        <button type="submit" className="btn-secondary h-11 min-h-0 px-3" aria-label={t('app.admin.devices.search')}>
          <Search className="size-4" aria-hidden="true" />
        </button>
      </form>

      {!page ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : page.data.length === 0 ? (
        <p className="card p-6 text-muted">{t('app.admin.devices.empty')}</p>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="label-mono bg-teal-soft text-[0.65rem] text-teal-deep">
              <tr>
                <th className="px-3 py-2">{t('app.admin.devices.serial')}</th>
                <th className="px-3 py-2">{t('app.admin.devices.owner')}</th>
                <th className="px-3 py-2">{t('app.admin.devices.child')}</th>
                <th className="px-3 py-2">{t('app.admin.devices.lastSignal')}</th>
                <th className="px-3 py-2">{t('app.admin.devices.state')}</th>
                <th className="px-3 py-2 text-right">{t('app.admin.devices.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {page.data.map((device) => {
                const { tracker, owner } = device
                const wrongCodes = tracker.claim_failures ?? 0 // suspicious: someone tried to claim it
                return (
                  <tr key={tracker.public_id} className="border-t-2 border-line align-top">
                    <td className="px-3 py-3 font-mono text-teal-deep">
                      {owner ? (
                        <Link to={`/admin/devices/${tracker.public_id}`} className="font-semibold underline underline-offset-4 hover:text-amber-deep">
                          {tracker.serial}
                        </Link>
                      ) : (
                        tracker.serial
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {owner ? (
                        <>
                          <p className="font-semibold">{owner.name}</p>
                          <p className="text-xs text-muted">{owner.email}</p>
                        </>
                      ) : (
                        <span className="text-muted">{t('app.admin.devices.inStock')}</span>
                      )}
                    </td>
                    <td className="px-3 py-3">{tracker.child?.name ?? '–'}</td>
                    <td className="px-3 py-3 text-xs">
                      {formatDate(tracker.last_seen_at, i18n.language)}
                      {device.is_online && <span className="ml-1 font-semibold text-teal">● {t('app.admin.devices.online')}</span>}
                    </td>
                    <td className="px-3 py-3">
                      {tracker.locked_at ? (
                        <span className="font-semibold text-red-800">{t('app.admin.devices.locked')}</span>
                      ) : owner ? (
                        t('app.admin.devices.claimed')
                      ) : (
                        t('app.admin.devices.stock')
                      )}
                      {wrongCodes > 0 && <span className="mt-1 block text-xs font-semibold text-amber-deep">{t('app.admin.devices.wrongCodes', { count: wrongCodes })}</span>}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1">
                        {wrongCodes > 0 && (
                          <button type="button" onClick={() => void act(device, 'reset-claim')} className="btn-secondary h-9 min-h-0 px-2" title={t('app.admin.devices.resetClaim')}>
                            <RotateCcw className="size-4" aria-hidden="true" />
                            <span className="sr-only">{t('app.admin.devices.resetClaim')}</span>
                          </button>
                        )}
                        {tracker.locked_at ? (
                          <button type="button" onClick={() => void act(device, 'unlock')} className="btn-secondary h-9 min-h-0 px-2" title={t('app.admin.devices.unlock')}>
                            <Unlock className="size-4" aria-hidden="true" />
                            <span className="sr-only">{t('app.admin.devices.unlock')}</span>
                          </button>
                        ) : (
                          <button type="button" onClick={() => void act(device, 'lock')} className="btn-secondary h-9 min-h-0 px-2" title={t('app.admin.devices.lock')}>
                            <Lock className="size-4" aria-hidden="true" />
                            <span className="sr-only">{t('app.admin.devices.lock')}</span>
                          </button>
                        )}
                        {owner && (
                          <button type="button" onClick={() => void act(device, 'unpair')} className="btn-secondary h-9 min-h-0 px-2" title={t('app.admin.devices.unpair')}>
                            <Unlink className="size-4" aria-hidden="true" />
                            <span className="sr-only">{t('app.admin.devices.unpair')}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  )
}
