// One small helper to talk to the Laravel API. Every page uses api.get / api.post.
// - adds the base URL and the "Accept: application/json" header
// - adds the login token when there is one
// - turns Laravel errors (401, 422…) into an ApiError you can catch

import i18n from '../i18n'

const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000/api/v1'
const TOKEN_KEY = 'safeme-token'

/** Full URL of an API path, for <img src> of PUBLIC files (e.g. an approved alert's photo). */
export function apiUrl(path: string): string {
  return API_URL + path
}

export class ApiError extends Error {
  status: number
  // Laravel validation errors: { "child_name": ["The child name field is required."] }
  errors: Record<string, string[]>

  constructor(status: number, message: string, errors: Record<string, string[]> = {}) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // storage blocked: the user simply stays logged in until the tab closes
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  // Accept-Language: the API answers (validation messages…) in the language of the site
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': i18n.resolvedLanguage ?? 'fr' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  // FormData (files) → the browser sets the multipart header itself. Objects → JSON.
  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    payload = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(API_URL + path, { method, headers, body: payload })
  } catch {
    throw new ApiError(0, 'network') // server stopped, no internet…
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null)

  if (!response.ok) {
    if (response.status === 401) setToken(null) // expired token → logged out
    // No raw technical text ("Unprocessable Content") for the user: if the server did not send
    // a readable JSON message, the page shows its own translated message instead.
    throw new ApiError(response.status, data?.message ?? '', data?.errors ?? {})
  }

  return data as T
}

/**
 * A PRIVATE file (proof document, pending photo) as a temporary "blob:" URL.
 * A plain <img src="…"> cannot send our token, so we download the file ourselves.
 * Call URL.revokeObjectURL(url) when you no longer need it.
 */
async function blob(path: string): Promise<{ url: string; type: string }> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(API_URL + path, { headers }).catch(() => {
    throw new ApiError(0, 'network')
  })
  if (!response.ok) throw new ApiError(response.status, response.statusText)

  const file = await response.blob()
  return { url: URL.createObjectURL(file), type: file.type }
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
  blob,
}

/** The message to show for an error: network, Laravel's own message, or a generic one. */
export function errorMessage(error: unknown, network: string, fallback: string): string {
  if (error instanceof ApiError) return error.status === 0 ? network : error.message || fallback
  return fallback
}
