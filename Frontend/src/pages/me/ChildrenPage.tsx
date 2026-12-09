import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Pencil, Plus, Siren, Trash2 } from 'lucide-react'
import ParentLayout from '../../components/app/ParentLayout'
import { ErrorBox, Field } from '../../components/app/ui'
import { ApiError, api, errorMessage } from '../../lib/api'
import type { Child, ChildListItem } from '../../lib/types'
import { ChildAvatar } from './MeHomePage'

/** /me/children: add, edit and remove child profiles. Alerts and devices are linked to them. */
export default function ChildrenPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState<ChildListItem[] | null>(null)
  const [editing, setEditing] = useState<Child | 'new' | null>(params.get('new') ? 'new' : null)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const showError = useCallback((err: unknown) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))), [t])

  const load = useCallback(
    () => api.get<{ data: ChildListItem[] }>('/my/children').then((res) => setItems(res.data)).catch(showError),
    [showError],
  )
  useEffect(() => void load(), [load])

  function close() {
    setEditing(null)
    setErrors({})
    setParams({}, { replace: true })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const photo = form.get('photo')
    if (photo instanceof File && photo.size === 0) form.delete('photo') // no new photo chosen
    setIsSaving(true)
    setErrors({})
    setError(null)
    try {
      if (editing === 'new') await api.post('/my/children', form)
      else if (editing) await api.post(`/my/children/${editing.public_id}/update`, form)
      close()
      await load()
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) setErrors(err.errors)
      showError(err)
    } finally {
      setIsSaving(false)
    }
  }

  async function remove(child: Child) {
    if (!window.confirm(t('app.me.children.confirmDelete', { name: child.name }))) return
    try {
      await api.del(`/my/children/${child.public_id}`)
      await load()
    } catch (err) {
      showError(err)
    }
  }

  const fieldError = (name: string) => errors[name]?.[0]
  const current = editing !== 'new' ? editing : null

  return (
    <ParentLayout
      title={t('app.me.children.title')}
      actions={
        !editing && (
          <button type="button" onClick={() => setEditing('new')} className="btn-secondary">
            <Plus className="size-4" aria-hidden="true" />
            {t('app.me.children.add')}
          </button>
        )
      }
    >
      <ErrorBox message={error} />

      {editing && (
        <form onSubmit={(e) => void save(e)} className="card mb-6 space-y-4 p-5" noValidate>
          <h2 className="text-2xl text-teal-deep">{current ? t('app.me.children.edit', { name: current.name }) : t('app.me.children.add')}</h2>
          <Field label={t('app.me.children.name')} error={fieldError('name')}>
            <input name="name" required defaultValue={current?.name ?? ''} className="field" autoComplete="off" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('app.me.children.birthDate')} error={fieldError('birth_date')}>
              <input name="birth_date" type="date" defaultValue={current?.birth_date ?? ''} className="field" />
            </Field>
            <Field label={t('app.report.childGender')} error={fieldError('gender')}>
              <select name="gender" defaultValue={current?.gender ?? ''} className="field">
                <option value="">–</option>
                <option value="female">{t('app.report.female')}</option>
                <option value="male">{t('app.report.male')}</option>
              </select>
            </Field>
          </div>
          <Field label={t('app.me.children.photo')} error={fieldError('photo')}>
            <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="field" />
          </Field>
          <p className="-mt-2 text-sm text-muted">{t('app.me.children.photoHint')}</p>
          <Field label={t('app.me.children.description')} error={fieldError('description')}>
            <textarea name="description" rows={3} maxLength={2000} defaultValue={current?.description ?? ''} className="field" placeholder={t('app.me.children.descriptionHint')} />
          </Field>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={isSaving} className="btn-primary">
              {isSaving ? t('app.common.sending') : t('app.me.save')}
            </button>
            <button type="button" onClick={close} className="btn-secondary">
              {t('app.me.cancel')}
            </button>
          </div>
        </form>
      )}

      {items === null ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : items.length === 0 ? (
        !editing && <p className="card p-6 text-muted">{t('app.me.children.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {items.map(({ child, devices, active_alert }) => (
            <li key={child.public_id} className="card flex flex-wrap items-center gap-4 p-4">
              <ChildAvatar child={child} size="size-14" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xl font-semibold text-teal-deep">{child.name}</p>
                <p className="text-sm text-muted">
                  {child.age !== null ? t('app.me.age', { count: child.age }) : '–'} · {t('app.me.children.devices', { count: devices.length })}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!active_alert && (
                  <Link to={`/me/children/${child.public_id}/alert`} className="btn-primary h-10 min-h-0 px-3 text-sm">
                    <Siren className="size-4" aria-hidden="true" />
                    {t('app.me.raiseAlert')}
                  </Link>
                )}
                <button type="button" onClick={() => setEditing(child)} className="btn-secondary h-10 min-h-0 px-3 text-sm" aria-label={t('app.me.children.edit', { name: child.name })}>
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => void remove(child)} className="btn-secondary h-10 min-h-0 px-3 text-sm" aria-label={t('app.me.children.delete', { name: child.name })}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ParentLayout>
  )
}
