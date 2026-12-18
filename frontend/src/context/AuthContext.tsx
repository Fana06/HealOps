import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { getStoredToken, setStoredToken } from '../services/apiClient'
import { authApi } from '../services/healopsApi'
import type { User } from '../types'

type AuthContextValue = {
  user: User | null
  loading: boolean
  hasUsers: boolean | null
  login: (username: string, password: string) => Promise<void>
  registerBootstrap: (payload: {
    username: string
    email: string
    password: string
    full_name?: string
  }) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasUsers, setHasUsers] = useState<boolean | null>(null)

  const refreshSession = useCallback(async () => {
    setLoading(true)
    try {
      const setup = await authApi.setupStatus()
      setHasUsers(setup.has_users)
    } catch {
      setHasUsers(null)
    }

    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }

    try {
      const me = await authApi.me()
      setUser(me)
    } catch {
      setStoredToken(null)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshSession()
  }, [refreshSession])

  const login = useCallback(async (username: string, password: string) => {
    const res = await authApi.login(username, password)
    setStoredToken(res.access_token)
    setUser(res.user)
    setHasUsers(true)
  }, [])

  const registerBootstrap = useCallback(
    async (payload: { username: string; email: string; password: string; full_name?: string }) => {
      const res = await authApi.register(payload)
      setStoredToken(res.access_token)
      setUser(res.user)
      setHasUsers(true)
    },
    [],
  )

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // Ignore network errors on logout
    }
    setStoredToken(null)
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, hasUsers, login, registerBootstrap, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
