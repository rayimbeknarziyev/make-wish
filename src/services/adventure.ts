import { supabase } from '../lib/supabase'
import type { RpcContract } from '../types/rpc.types'
type Functions = RpcContract['public']['Functions']
export async function rpc<N extends keyof Functions>(
  name: N,
  args: Functions[N]['Args'],
): Promise<Functions[N]['Returns']> {
  const { data, error } = await supabase.rpc(name as never, args as never)
  if (error) throw error
  return data as unknown as Functions[N]['Returns']
}
