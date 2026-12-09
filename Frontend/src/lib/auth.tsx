import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, getToken, setToken } from './api'
import type { User } from './types'

// The logged-in user, shared with every page through React "context".
// Any component can call useAuth() to read the user or log in / out.

type AuthState = {
  user: User | null
  isLoading: boolean // true while we check a saved token at startup
  login: (email: string, password: string) => Promise<User>
  register: (data: RegisterData) => Promise<User>
  logout: () => Promise<void>
}

export type RegisterData = { name: string; email: string; phone?: string; password: string; password_confirmation: string }

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(() => getToken() !== null)

  // A token saved from last time? Ask the API who we are.
  useEffect(() => {
    if (!getToken()) return
    api
      .get<{ user: User }>('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setToken(null)) // expired or invalid → forget it
      .finally(() => setIsLoading(false))
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const data = await api.post<{ user: User; token: string }>('/auth/login', { email, password })
    setToken(data.token)
    setUser(data.user)
    return data.user
  }, [])

  const register = useCallback(async (data: RegisterData) => {
    const res = await api.post<{ user: User; token: string }>('/auth/register', data)
    setToken(res.token)
    setUser(res.user)
    return res.user
  }, [])

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined) // even if it fails, we log out locally
    setToken(null)
    setUser(null)
  }, [])

  // useMemo: the object only changes when the user changes → fewer re-renders
  const value = useMemo(() => ({ user, isLoading, login, register, logout }), [user, isLoading, login, register, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth() must be used inside <AuthProvider>')
  return context
}
