import EnhancedImage from '../components/EnhancedImage'
import { Link, useSearchParams } from 'react-router-dom'
import { Printer, Star } from 'lucide-react'
import { useAdventure, useChildren } from '../hooks/useAdventure'
import { useAuth } from '../features/auth/AuthProvider'
import { Loading } from '../components/ui'
import assets from '../data/asset-status.json'
import { characters } from '../data/characters'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../services/adventure'
export default function CertificatePage() {
  const [params] = useSearchParams()
  const { parent } = useAuth()
  const children = useChildren()
  const query = useAdventure(
    parent ? params.get('child') || children.data?.[0]?.id : undefined,
  )
  const childId = query.data?.child.id
  const achievements = useQuery({
    queryKey: ['certificate-achievements', childId, query.data?.server_now],
    queryFn: () => rpc('story_state', { p_child: childId! }),
    enabled: !!childId,
    retry: false,
  })
  if (query.isLoading || children.isLoading || achievements.isLoading)
    return <Loading />
  if (!query.data || !achievements.data?.complete)
    return (
      <main className="narrow panel">
        <h1>Диплом ещё ждёт своего героя</h1>
        <p>Собери 31 звезду добра — и он станет твоим!</p>
        <Link to="/">К ёлке</Link>
      </main>
    )
  const state = query.data
  const last = state.missions
    .map((m) => m.approved_at ?? '')
    .sort()
    .at(-1)
  return (
    <main className="certificate-page">
      <article className="certificate">
        <div className="certificate-stars">✦ ✧ ★ ✧ ✦</div>
        <div className="eyebrow">ЗВЕЗДА ЖЕЛАНИЙ СНОВА С НАМИ</div>
        <h1>
          Диплом
          <br />
          <em>Хранителя новогоднего волшебства</em>
        </h1>
        <p>Награждается</p>
        <h2>{state.child.name}</h2>
        <p>
          Ты помог всем героям, собрал {achievements.data.stars} волшебную
          звезду
          <br />и вернул потерявшуюся звезду желаний!
        </p>
        <div className="certificate-score">
          <Star fill="currentColor" />
          {achievements.data.deeds} доброе дело · {achievements.data.rooms}{' '}
          комнаты восстановлены
        </div>
        {assets.ready && (
          <div className="certificate-portraits">
            {[characters[0], characters[10], characters[30]].map((c) => (
              <EnhancedImage key={c.day} src={c.portrait} alt={c.name} />
            ))}
          </div>
        )}
        <p className="handwritten">
          Самое настоящее волшебство — твоя доброта.
        </p>
        <time>
          {last &&
            new Date(last).toLocaleDateString('ru-RU', {
              timeZone: state.child.timezone,
            })}
        </time>
      </article>
      <div className="print-controls">
        <button className="gold-btn" onClick={() => window.print()}>
          <Printer size={18} />
          Распечатать или сохранить PDF
        </button>
        <Link to="/">К волшебной ёлке</Link>
      </div>
    </main>
  )
}
