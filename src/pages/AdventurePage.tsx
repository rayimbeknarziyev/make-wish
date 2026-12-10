import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthProvider'
import { useAdventure, useChildren } from '../hooks/useAdventure'
import { Loading } from '../components/ui'
import AdventureWorld from '../features/adventure/AdventureWorld'
import { characters } from '../data/characters'
export default function AdventurePage() {
  const { day: text } = useParams(),
    day = Number(text),
    [params] = useSearchParams(),
    { parent } = useAuth(),
    children = useChildren()
  const query = useAdventure(
      parent ? params.get('child') || children.data?.[0]?.id : undefined,
    ),
    state = query.data
  if (query.isLoading || children.isLoading) return <Loading />
  if (
    !characters[day - 1] ||
    !state ||
    query.error ||
    !state.missions.some((m) => m.day === day) ||
    (!parent && !state.unlocked_days.includes(day))
  )
    return (
      <main className="narrow panel">
        <h1>Эта дверь пока закрыта</h1>
        <p>Каждому чуду — своё время. Вернёмся к ёлке?</p>
        <Link className="gold-btn" to="/">
          К волшебной ёлке
        </Link>
      </main>
    )
  return (
    <AdventureWorld
      key={`${state.child.id}:${day}`}
      state={state}
      day={day}
      parent={parent}
      refresh={query.refetch}
    />
  )
}
