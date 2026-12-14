import { create } from 'zustand'
import type { User } from '../api/types'
import { authApi } from '../api/client'

interface AuthState {
  user: User | null
  token: string | null
  setAuth: (token: string, refreshToken: string, user: User) => void
  setUser: (user: User) => void
  logout: () => void
  hydrate: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  user: (() => {
    try {
      const raw = localStorage.getItem('brewflow_user')
      return raw ? (JSON.parse(raw) as User) : null
    } catch {
      return null
    }
  })(),
  token: localStorage.getItem('brewflow_access_token'),

  setAuth: (token, refreshToken, user) => {
    localStorage.setItem('brewflow_access_token', token)
    localStorage.setItem('brewflow_refresh_token', refreshToken)
    localStorage.setItem('brewflow_user', JSON.stringify(user))
    set({ token, user })
  },

  setUser: (user) => {
    localStorage.setItem('brewflow_user', JSON.stringify(user))
    set({ user })
  },

  logout: () => {
    localStorage.removeItem('brewflow_access_token')
    localStorage.removeItem('brewflow_refresh_token')
    localStorage.removeItem('brewflow_user')
    set({ token: null, user: null })
  },

  hydrate: async () => {
    const token = localStorage.getItem('brewflow_access_token')
    if (!token) return
    try {
      const profile = await authApi.me()
      localStorage.setItem('brewflow_user', JSON.stringify(profile))
      set({ user: profile })
    } catch {
      localStorage.removeItem('brewflow_access_token')
      localStorage.removeItem('brewflow_refresh_token')
      localStorage.removeItem('brewflow_user')
      set({ token: null, user: null })
    }
  },
}))
