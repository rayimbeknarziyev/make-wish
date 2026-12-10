import { z } from 'zod'
export const env = z
  .object({
    VITE_SUPABASE_URL: z.url(),
    VITE_SUPABASE_ANON_KEY: z.string().min(20),
  })
  .parse(import.meta.env)
