import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../features/auth/AuthProvider'
import { rpc } from '../services/adventure'
import { supabase } from '../lib/supabase'
export function useChildren() {
  const { parent, user, loading } = useAuth()
  return useQuery({
    queryKey: ['children', user?.id],
    queryFn: () => rpc('list_children', {}),
    enabled: !loading && parent,
  })
}
export function useAdventure(childId?: string) {
  const { user, parent, loading } = useAuth()
  const cache = useQueryClient()
  const query = useQuery({
    queryKey: ['adventure', user?.id, childId],
    queryFn: () => rpc('adventure_state', childId ? { p_child: childId } : {}),
    enabled: !loading && !!user && (!parent || !!childId),
    refetchInterval: 30000,
    staleTime: 10000,
    retry: false,
  })
  const currentChild = query.data?.child.id
  const previousEvents = useRef<{ child: string; events: Set<string> } | null>(
    null,
  )
  useEffect(() => {
    if (!query.data || parent) return
    const completions = query.data.missions.filter((m) => m.completion_event_id)
    const previous = previousEvents.current
    if (previous?.child === query.data.child.id) {
      for (const mission of completions) {
        if (!previous.events.has(mission.completion_event_id!))
          window.dispatchEvent(
            new CustomEvent('magic-completion', {
              detail: { day: mission.day, childId: query.data.child.id },
            }),
          )
      }
    }
    previousEvents.current = {
      child: query.data.child.id,
      events: new Set(completions.map((m) => m.completion_event_id!)),
    }
  }, [query.data, parent])
  const animationsEnabled = query.data?.settings.animations_enabled
  useEffect(() => {
    if (animationsEnabled === undefined) return
    document.documentElement.dataset.animations = animationsEnabled
      ? 'on'
      : 'off'
    return () => {
      delete document.documentElement.dataset.animations
    }
  }, [animationsEnabled])
  useEffect(() => {
    if (!currentChild) return
    let pendingRefresh: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(pendingRefresh)
      pendingRefresh = setTimeout(() => {
        void cache.invalidateQueries({ queryKey: ['adventure'] })
        void cache.invalidateQueries({ queryKey: ['devices'] })
        void cache.invalidateQueries({ queryKey: ['children'] })
        void cache.invalidateQueries({ queryKey: ['economy'] })
      }, 100)
    }
    // Independent consumers and StrictMode remounts must not share a channel
    // that has already subscribed or is still completing asynchronous cleanup.
    const channel = supabase.channel(
      `adventure:${currentChild}:${crypto.randomUUID()}`,
    )
    for (const table of [
      'mission_progress',
      'daily_missions',
      'child_settings',
    ])
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `child_id=eq.${currentChild}`,
        },
        refresh,
      )
    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'children',
        filter: `id=eq.${currentChild}`,
      },
      refresh,
    )
    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'child_sessions',
        filter: `child_id=eq.${currentChild}`,
      },
      refresh,
    )
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') refresh()
    })
    window.addEventListener('online', refresh)
    return () => {
      clearTimeout(pendingRefresh)
      void supabase.removeChannel(channel)
      window.removeEventListener('online', refresh)
    }
  }, [currentChild, cache])
  return query
}
export function useCountdown(
  target: string | null | undefined,
  serverNow?: string,
) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!target || !serverNow) return
    const remaining = Date.parse(target) - Date.parse(serverNow)
    const started = performance.now()
    const tick = () =>
      setSeconds(
        Math.max(
          0,
          Math.floor((remaining - (performance.now() - started)) / 1000),
        ),
      )
    tick()
    const id = window.setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [target, serverNow])
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
