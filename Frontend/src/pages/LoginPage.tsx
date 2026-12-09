import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import AppLayout, { canModerate } from '../components/app/AppLayout'
import { ErrorBox, Field } from '../components/app/ui'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'

type Mode = 'login' | 'register'

/** /login: log in OR create a parent account, on the same page (two tabs). */
export default function LoginPage() {
  const { t } = useTranslation()
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as { from?: string; mode?: Mode } | null
  const [mode, setMode] = useState<Mode>(state?.mode ?? 'login')
  const [error, setError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [isSending, setIsSending] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    setError(null)
    setErrors({})
    setIsSending(true)
    try {
      if (mode === 'login') {
        const user = await login(value('email'), String(form.get('password')))
        navigate(state?.from ?? (canModerate(user) ? '/admin' : '/me'), { replace: true })
      } else {
        await register({
          name: value('name'),
          email: value('email'),
          phone: value('phone') || undefined,
          password: String(form.get('password')),
          password_confirmation: String(form.get('password_confirmation')),
        })
        // A new parent starts with an empty space that explains the 3 steps
        navigate(state?.from ?? '/me', { replace: true })
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) setError(t('app.common.network'))
      else if (mode === 'register' && err instanceof ApiError && err.status === 422) setErrors(err.errors)
      else if (err instanceof ApiError && err.status === 429) setError(t('app.common.tooMany'))
      else setError(mode === 'login' ? t('app.login.wrong') : t('app.common.error'))
    } finally {
      setIsSending(false)
    }
  }

  const fieldError = (name: string) => errors[name]?.[0]
  const tab = (value: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === value}
      onClick={() => {
        setMode(value)
        setError(null)
        setErrors({})
      }}
      className={`h-11 flex-1 rounded-md text-sm font-semibold transition-colors ${mode === value ? 'bg-teal text-white' : 'text-teal-deep hover:bg-teal-soft'}`}
    >
      {label}
    </button>
  )

  return (
    <AppLayout>
      <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
        <div role="tablist" aria-label={t('app.login.title')} className="mb-4 flex gap-1 rounded-lg border-2 border-teal-deep bg-white p-1">
          {tab('login', t('app.login.tabLogin'))}
          {tab('register', t('app.login.tabRegister'))}
        </div>

        <form onSubmit={(e) => void onSubmit(e)} className="card space-y-4 p-6 sm:p-8" noValidate key={mode}>
          <div>
            <h1 className="text-3xl text-teal-deep">{mode === 'login' ? t('app.login.title') : t('app.login.registerTitle')}</h1>
            <p className="mt-2 text-pretty text-muted">{mode === 'login' ? t('app.login.text') : t('app.login.registerText')}</p>
          </div>

          {mode === 'register' && (
            <Field label={t('app.login.name')} error={fieldError('name')}>
              <input name="name" required autoComplete="name" className="field" />
            </Field>
          )}
          <Field label={t('app.login.email')} error={fieldError('email')}>
            <input name="email" type="email" required autoComplete="email" className="field" />
          </Field>
          {mode === 'register' && (
            <Field label={t('app.login.phone')} error={fieldError('phone')}>
              <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="6 90 00 00 00" className="field" />
            </Field>
          )}
          <Field label={t('app.login.password')} error={fieldError('password')}>
            <input name="password" type="password" required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="field" />
          </Field>
          {mode === 'register' && (
            <>
              <p className="-mt-2 text-xs text-muted">{t('app.login.passwordRule')}</p>
              <Field label={t('app.login.passwordConfirm')} error={fieldError('password_confirmation')}>
                <input name="password_confirmation" type="password" required autoComplete="new-password" className="field" />
              </Field>
            </>
          )}

          <ErrorBox message={error} />

          <button type="submit" disabled={isSending} className="btn-primary w-full">
            {isSending ? t('app.common.sending') : mode === 'login' ? t('app.login.submit') : t('app.login.registerSubmit')}
          </button>
        </form>
      </div>
    </AppLayout>
  )
}
