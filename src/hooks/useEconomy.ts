import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../features/auth/AuthProvider'
import { useChildren } from './useAdventure'
import { useSearchParams } from 'react-router-dom'
import { rpc } from '../services/adventure'
import { supabase } from '../lib/supabase'
export function useEconomy(explicitChild?: string) {
  const { user, parent, loading } = useAuth(),
    children = useChildren(),
    [params] = useSearchParams(),
    cache = useQueryClient()
  const childId =
    explicitChild ||
    (parent ? params.get('child') || children.data?.[0]?.id : undefined)
  const query = useQuery({
    queryKey: ['economy', user?.id, childId],
    queryFn: () => rpc('shop_state', childId ? { p_child: childId } : {}),
    enabled: !loading && !!user && (!parent || !!childId),
    staleTime: 10000,
    refetchInterval: 30000,
    retry: false,
  })
  const id = query.data?.child.id
  useEffect(() => {
    if (!id) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        void cache.invalidateQueries({ queryKey: ['economy'] })
      }, 120)
    }
    // Supabase reuses channels by topic. Each mounted consumer owns its listener
    // so a cinematic preview cannot modify or remove the dashboard's channel.
    const channel = supabase.channel(`economy:${id}:${crypto.randomUUID()}`)
    for (const table of [
      'candy_transactions',
      'candy_reward_settings',
      'mission_candy_rewards',
      'gifts',
      'gift_redemptions',
      'favorite_gifts',
      'parent_notifications',
    ])
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `child_id=eq.${id}` },
        refresh,
      )
    if (parent)
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'gift_fulfillment' },
        refresh,
      )
    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'child_sessions',
        filter: `child_id=eq.${id}`,
      },
      refresh,
    )
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') refresh()
    })
    window.addEventListener('online', refresh)
    return () => {
      clearTimeout(timer)
      void supabase.removeChannel(channel)
      window.removeEventListener('online', refresh)
    }
  }, [id, parent, cache])
  return query
}
