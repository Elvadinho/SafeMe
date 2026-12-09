import type { ReactNode } from 'react'

// Small building blocks shared by every app page (public forms and admin pages).

/** A labelled form field with its error message under it (red-amber, like everywhere). */
export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label-mono mb-1 block text-teal-deep">{label}</span>
      {children}
      {error && (
        <span data-field-error className="mt-1 block text-sm font-semibold text-amber-deep">
          {error}
        </span>
      )}
    </label>
  )
}

/** An amber message box for errors (validation summary, 409 conflicts, network…). */
export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="mb-4 rounded-md border-2 border-amber-deep bg-amber-soft p-3 text-sm font-semibold text-amber-deep">
      {message}
    </p>
  )
}

/** "12 nov. 2026, 14:05" in the current language. */
export function formatDate(iso: string | null | undefined, language: string): string {
  if (!iso) return '–'
  return new Date(iso).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' })
}

/** Now, as "YYYY-MM-DDTHH:mm" in local time, for <input type="datetime-local">. */
export function nowLocal(date: Date = new Date()): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

/** Brings the first field with an error into view (call after setting the errors). */
export function scrollToFirstError(): void {
  requestAnimationFrame(() => document.querySelector('[data-field-error]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
}
