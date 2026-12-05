import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '../types'

interface AuthState {
  user: User | null
  isAuthenticated: boolean
  setAuth: (user: User) => void
  clearAuth: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      setAuth: user => set({ user, isAuthenticated: true }),
      clearAuth: () => {
        localStorage.removeItem('access_token')
        localStorage.removeItem('refresh_token')
        set({ user: null, isAuthenticated: false })
      },
    }),
    {
      name: 'v2l-auth',
      version: 1,
      partialize: state => ({ user: state.user, isAuthenticated: state.isAuthenticated }),
      migrate: (persistedState: unknown) => {
        const state = persistedState as Partial<AuthState>
        return { user: state.user ?? null, isAuthenticated: Boolean(state.isAuthenticated) }
      },
    }
  )
)
