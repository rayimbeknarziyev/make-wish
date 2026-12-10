import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { useQueryClient } from '@tanstack/react-query'
const Context = createContext<{
  user: User | null
  loading: boolean
  parent: boolean
}>({ user: null, loading: true, parent: false })
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [parent, setParent] = useState(false)
  const cache = useQueryClient()
  useEffect(() => {
    let active = true
    let generation = 0
    let identity: string | null | undefined
    const sync = async (next: User | null) => {
      if (!active) return
      // INITIAL_SESSION and getSession can report the same identity. Token refresh
      // and tab focus must not clear every query or interrupt active Realtime views.
      const key = next
        ? `${next.id}:${next.is_anonymous}:${next.email_confirmed_at ?? ''}`
        : null
      if (identity === key) {
        setUser(next)
        return
      }
      identity = key
      const ticket = ++generation
      setLoading(true)
      setParent(false)
      cache.clear()
      setUser(next)
      // An anonymous identity can never be a parent. This only avoids an extra
      // role read; all child access still requires an active server-side binding.
      if (next && !next.is_anonymous) {
        const { data } = await supabase.rpc('is_parent', {})
        if (active && ticket === generation) setParent(data === true)
      }
      if (active && ticket === generation) setLoading(false)
    }
    void supabase.auth
      .getSession()
      .then(({ data }) => sync(data.session?.user ?? null))
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      // Avoid calling Auth-dependent RPC synchronously inside the Auth lock.
      setTimeout(() => {
        void sync(session?.user ?? null)
      }, 0)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [cache])
  return (
    <Context.Provider value={{ user, loading, parent }}>
      {children}
    </Context.Provider>
  )
}
export function useAuth() {
  return useContext(Context)
}
