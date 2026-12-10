import { createClient } from '@supabase/supabase-js'
import { env } from './env'
import type { Database } from '../types/database.types'
import { authStorage } from './auth-storage'
// Supabase manages refresh tokens. No application roles or progress live in localStorage.
export const supabase = createClient<Database>(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY,
  {
    auth: { flowType: 'pkce', detectSessionInUrl: true, storage: authStorage },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: init?.signal
            ? AbortSignal.any([init.signal, AbortSignal.timeout(20000)])
            : AbortSignal.timeout(20000),
        }),
    },
  },
)
