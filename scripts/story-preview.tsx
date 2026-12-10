// Development-only art review. Not a Vite build entry and never copied into dist.
import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import StoryCinema from '../src/features/story/StoryCinema'
import StoryGate from '../src/features/story/StoryGate'
import type { AdventureState } from '../src/types/domain'
import '../src/styles/global.css'
const params = new URLSearchParams(location.search)
function Preview() {
  const [open, setOpen] = useState(true)
  const [child, setChild] = useState('00000000-0000-0000-0000-000000000001')
  const state: AdventureState = {
    child: {
      id: child,
      name: child.endsWith('1') ? 'Алиса' : 'Тимур',
      parent_id: '',
      adventure_start_date: '2026-12-01',
      timezone: 'Asia/Tashkent',
    },
    server_now: new Date().toISOString(),
    current_day: 1,
    next_unlock_at: null,
    completed: 0,
    unlocked_days: [1],
    missions: [],
    settings: {
      music_enabled: true,
      sound_effects_enabled: true,
      animations_enabled: true,
      voice_enabled: true,
    },
  }
  return (
    <main className="panel">
      <h1>Мастерская сказки</h1>
      <p>Проверка иллюстраций. Учётные записи и награды не создаются.</p>
      <button
        onClick={() =>
          setChild((c) =>
            c.endsWith('1') ? c.slice(0, -1) + '2' : c.slice(0, -1) + '1',
          )
        }
      >
        Другой ребёнок
      </button>
      <button onClick={() => setOpen(true)}>Открыть сказку</button>
      {params.has('gate') ? (
        <StoryGate
          key={child}
          state={state}
          preview={params.get('gate') === 'preview'}
        />
      ) : (
        open && (
          <StoryCinema
            kind={params.get('kind') === 'finale' ? 'finale' : 'intro'}
            preview
            state={state}
            close={() => setOpen(false)}
          />
        )
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient()}>
    <BrowserRouter>
      <Preview />
    </BrowserRouter>
  </QueryClientProvider>,
)
