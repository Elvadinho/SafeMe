import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Ban, Search, ShieldMinus, ShieldPlus, UserCheck, UserPlus } from 'lucide-react'
import { api, ApiError, errorMessage } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { Paginated, User } from '../../lib/types'
import AdminLayout, { ErrorBox, formatDate } from './AdminLayout'

type UserRow = User & { phone: string | null; created_at: string; suspended_at: string | null }

/** /admin/users — SUPER ADMIN only: police/admin accounts. */
export default function AdminUsersPage() {
  const { t, i18n } = useTranslation()
  const { user: me } = useAuth()
  const [role, setRole] = useState('')
  const [search, setSearch] = useState('')
  const [list, setList] = useState<Paginated<UserRow> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [formErrors, setFormErrors] = useState<Record<string, string[]>>({})
  const [created, setCreated] = useState<string | null>(null)

  const load = useCallback(() => {
    const params = new URLSearchParams()
    if (role) params.set('role', role)
    if (search.trim()) params.set('search', search.trim())
    api
      .get<Paginated<UserRow>>(`/admin/users?${params}`)
      .then(setList)
      .catch((err) => setError(errorMessage(err, t('app.common.network'), t('app.common.error'))))
  }, [role, search, t])

  // Wait 300 ms after the last key before searching
  useEffect(() => {
    const timer = setTimeout(load, 300)
    return () => clearTimeout(timer)
  }, [load])

  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setFormErrors({})
    setCreated(null)
    try {
      const { user } = await api.post<{ user: UserRow }>('/admin/users/admins', {
        name: form.get('name'),
        email: form.get('email'),
        phone: form.get('phone') || null,
        password: form.get('password'),
      })
      formElement.reset()
      setCreated(user.email)
      load()
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) setFormErrors(err.errors)
      else setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    }
  }

  async function changeRole(user: UserRow, newRole: 'admin' | 'citizen') {
    if (!window.confirm(t(newRole === 'admin' ? 'app.admin.users.confirmPromote' : 'app.admin.users.confirmDemote', { name: user.name }))) return
    setError(null)
    try {
      await api.patch(`/admin/users/${user.id}/role`, { role: newRole })
    } catch (err) {
      setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    }
    load()
  }

  async function setSuspended(user: UserRow, suspended: boolean) {
    if (!window.confirm(t(suspended ? 'app.admin.users.confirmSuspend' : 'app.admin.users.confirmRestore', { name: user.name }))) return
    setError(null)
    try {
      await api.patch(`/admin/users/${user.id}/suspend`, { suspended })
    } catch (err) {
      setError(errorMessage(err, t('app.common.network'), t('app.common.error')))
    }
    load()
  }

  const fieldError = (name: string) => formErrors[name]?.[0]

  return (
    <AdminLayout title={t('app.admin.users.title')}>
      <ErrorBox message={error} />

      {/* ── Create a police / admin account ── */}
      <form onSubmit={createAdmin} className="card mb-6 grid gap-3 p-5 sm:grid-cols-2" noValidate>
        <h2 className="flex items-center gap-2 text-2xl text-teal-deep sm:col-span-2">
          <UserPlus className="size-5" aria-hidden="true" />
          {t('app.admin.users.create')}
        </h2>
        {(['name', 'email', 'phone', 'password'] as const).map((field) => (
          <label key={field} className="block">
            <span className="label-mono text-teal-deep">{t(`app.admin.users.fields.${field}`)}</span>
            <input
              name={field}
              type={field === 'password' ? 'password' : field === 'email' ? 'email' : field === 'phone' ? 'tel' : 'text'}
              required={field !== 'phone'}
              autoComplete={field === 'password' ? 'new-password' : 'off'}
              className="field mt-1"
            />
            {fieldError(field) && <span className="mt-1 block text-sm font-semibold text-amber-deep">{fieldError(field)}</span>}
          </label>
        ))}
        <p className="text-xs text-muted sm:col-span-2">{t('app.admin.users.passwordHint')}</p>
        {created && <p role="status" className="rounded-md bg-teal-soft p-2 text-sm font-semibold text-teal-deep sm:col-span-2">{t('app.admin.users.created', { email: created })}</p>}
        <button type="submit" className="btn-primary sm:col-span-2 sm:w-fit">
          {t('app.admin.users.createButton')}
        </button>
      </form>

      {/* ── The list ── */}
      <div className="mb-3 flex flex-wrap gap-2">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">{t('app.admin.users.search')}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('app.admin.users.search')} className="field pl-9" />
        </label>
        <select value={role} onChange={(e) => setRole(e.target.value)} className="field w-auto" aria-label={t('app.admin.users.role')}>
          <option value="">{t('app.admin.users.allRoles')}</option>
          {(['super_admin', 'admin', 'citizen'] as const).map((r) => (
            <option key={r} value={r}>
              {t(`app.admin.roles.${r}`)}
            </option>
          ))}
        </select>
      </div>

      {!list ? (
        <p className="text-muted">{t('app.common.loading')}</p>
      ) : (
        <ul className="card divide-y-2 divide-line p-0">
          {list.data.map((user) => {
            // The API refuses to change the super admin or yourself: we hide those buttons too.
            const canChange = user.role !== 'super_admin' && user.id !== me?.id
            return (
              <li key={user.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-teal-deep">{user.name}</p>
                  <p className="truncate text-sm text-muted">
                    {user.email} {user.phone && `· ${user.phone}`} · {formatDate(user.created_at, i18n.language)}
                  </p>
                </div>
                <span className={`label-mono rounded-md px-2 py-1 text-[0.65rem] ${user.role === 'citizen' ? 'bg-cream text-muted' : 'bg-teal text-white'}`}>
                  {t(`app.admin.roles.${user.role}`)}
                </span>
                {user.suspended_at && (
                  <span className="label-mono rounded-md bg-red-50 px-2 py-1 text-[0.65rem] text-red-800">{t('app.admin.users.suspended')}</span>
                )}
                {canChange &&
                  (user.suspended_at ? (
                    <button type="button" onClick={() => void setSuspended(user, false)} className="btn-secondary px-3">
                      <UserCheck className="size-4" aria-hidden="true" />
                      {t('app.admin.users.restore')}
                    </button>
                  ) : (
                    <button type="button" onClick={() => void setSuspended(user, true)} className="btn-secondary px-3">
                      <Ban className="size-4" aria-hidden="true" />
                      {t('app.admin.users.suspend')}
                    </button>
                  ))}
                {canChange && user.role === 'citizen' && (
                  <button type="button" onClick={() => void changeRole(user, 'admin')} className="btn-secondary px-3">
                    <ShieldPlus className="size-4" aria-hidden="true" />
                    {t('app.admin.users.promote')}
                  </button>
                )}
                {canChange && user.role === 'admin' && (
                  <button type="button" onClick={() => void changeRole(user, 'citizen')} className="btn-secondary px-3">
                    <ShieldMinus className="size-4" aria-hidden="true" />
                    {t('app.admin.users.demote')}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </AdminLayout>
  )
}
