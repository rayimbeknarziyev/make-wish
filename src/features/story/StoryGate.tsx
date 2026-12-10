import { lazy, Suspense, useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { rpc } from '../../services/adventure'
import type { AdventureState } from '../../types/domain'
import { automaticStory, storyCacheKey, type StoryKind } from './story'

const StoryCinema = lazy(() => import('./StoryCinema'))
export function ChildStoryGate() {
  const { user, parent } = useAuth()
  // Share the page's cache without opening a second Realtime channel.
  const adventure = useQuery({
    queryKey: ['adventure', user?.id, undefined],
    queryFn: () => rpc('adventure_state', {}),
    enabled: !!user && !parent,
    staleTime: 10000,
    refetchInterval: 30000,
    retry: false,
  })
  return user && !parent && adventure.data ? (
    <StoryGate key={adventure.data.child.id} state={adventure.data} />
  ) : null
}
export default function StoryGate({
  state,
  preview = false,
}: {
  state: AdventureState
  preview?: boolean
}) {
  const cache = useQueryClient()
  const [playing, setPlaying] = useState<{
    kind: StoryKind
    automatic: boolean
  } | null>(null)
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const [saveError, setSaveError] = useState(false)
  const progress = state.missions
    .map((m) => m.completion_event_id || '')
    .join(':')
  const query = useQuery({
    queryKey: ['story', state.child.id, progress],
    queryFn: () => rpc('story_state', { p_child: state.child.id }),
    retry: false,
    refetchInterval: 30000,
    refetchOnMount: 'always',
  })
  useEffect(() => {
    if (preview || !query.data || query.isFetching || playing) return
    const kind = automaticStory(query.data)
    if (!kind) return
    const key = storyCacheKey(
      state.child.id,
      kind,
      query.data.completion_signature,
    )
    let locallySeen = false
    try {
      locallySeen = localStorage.getItem(key) === 'seen'
    } catch {
      /* Private browsing. */
    }
    if (locallySeen) {
      // Reconcile an offline dismissal once the server is reachable again.
      void rpc('mark_story_seen', { p_child: state.child.id, p_kind: kind })
        .then(() => {
          try {
            localStorage.removeItem(key)
          } catch {
            /* Optional fallback. */
          }
          setSaveError(false)
          void cache.invalidateQueries({ queryKey: ['story', state.child.id] })
        })
        .catch(() => setSaveError(true))
    } else if (!dismissed.has(key)) setPlaying({ kind, automatic: true })
  }, [
    query.data,
    query.isFetching,
    preview,
    playing,
    state.child.id,
    dismissed,
    cache,
  ])
  async function close() {
    if (!playing) return
    const { kind, automatic } = playing
    const key = storyCacheKey(
      state.child.id,
      kind,
      query.data?.completion_signature,
    )
    setDismissed((previous) => new Set(previous).add(key))
    setPlaying(null)
    if (!automatic || preview) return
    try {
      await rpc('mark_story_seen', { p_child: state.child.id, p_kind: kind })
      await cache.invalidateQueries({ queryKey: ['story', state.child.id] })
    } catch {
      setSaveError(true)
      try {
        localStorage.setItem(key, 'seen')
      } catch {
        /* Session dismissal still works. */
      }
    }
  }
  return (
    <>
      <div className="story-replay-controls">
        {preview && (
          <span className="muted">
            Предпросмотр сказки · прогресс не изменится
          </span>
        )}
        <button
          className="outline-btn"
          onClick={() => setPlaying({ kind: 'intro', automatic: false })}
        >
          {preview ? 'Посмотреть вступление' : 'Вспомнить начало сказки'}
        </button>
        {(preview || query.data?.complete) && (
          <button
            className="outline-btn"
            onClick={() => setPlaying({ kind: 'finale', automatic: false })}
          >
            {preview ? 'Посмотреть финал' : 'Посмотреть финал ещё раз'}
          </button>
        )}
        {(saveError || query.error) && (
          <small role="status">
            Не удалось синхронизировать просмотр сказки. Приключение доступно.{' '}
            <button onClick={() => void query.refetch()}>
              Повторить синхронизацию
            </button>
          </small>
        )}
      </div>
      {playing && (
        <Suspense
          fallback={
            <div className="story-loading">
              <p>Сказка открывается…</p>
              <button className="gold-btn" onClick={() => void close()}>
                Продолжить без просмотра
              </button>
            </div>
          }
        >
          <StoryCinema
            key={`${state.child.id}:${playing.kind}`}
            kind={playing.kind}
            state={state}
            verified={query.data}
            preview={preview}
            close={() => void close()}
          />
        </Suspense>
      )}
    </>
  )
}
