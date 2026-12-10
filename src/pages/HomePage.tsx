import { Link } from 'react-router-dom'
import { BookOpen, Check, Clock3, Heart, Sparkles, Star } from 'lucide-react'
import { useAuth } from '../features/auth/AuthProvider'
import { useAdventure, useChildren, useCountdown } from '../hooks/useAdventure'
import { Tree } from '../components/christmas/Tree'
import { Loading, Notice } from '../components/ui'
import { progressPercent } from '../utils/calendar'
import { characters } from '../data/characters'
import { useEffect, useState } from 'react'
import confetti from 'canvas-confetti'
import assets from '../data/asset-status.json'
import { useEconomy } from '../hooks/useEconomy'
import ChildEconomyNav from '../components/economy/ChildEconomyNav'
export default function HomePage() {
  const { user, parent, loading } = useAuth()
  const children = useChildren()
  const [selected, setSelected] = useState('')
  const query = useAdventure(
    parent ? selected || children.data?.[0]?.id : undefined,
  )
  const state = query.data
  const economy = useEconomy(
    parent ? selected || children.data?.[0]?.id : undefined,
  )
  const countdown = useCountdown(state?.next_unlock_at, state?.server_now)
  useEffect(() => {
    if (state?.completed !== 31) return
    const event = state.missions
      .map((m) => m.completion_event_id)
      .filter(Boolean)
      .sort()
      .join(':')
    const key = `final-celebration:${event}`
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, 'shown')
    if (state.settings.animations_enabled)
      void confetti({
        particleCount: 180,
        spread: 120,
        colors: ['#efd393', '#ffffff', '#b9d6d9'],
        disableForReducedMotion: true,
      })
  }, [state])
  if (loading || (user && query.isLoading && !parent)) return <Loading />
  const active = state?.missions.find(
    (m) => state.unlocked_days.includes(m.day) && m.status !== 'completed',
  )
  return (
    <main
      className={`home ${state?.completed === 31 ? 'final-adventure' : ''}`}
    >
      <section className="hero-heading">
        <div className="eyebrow">
          <span /> НОВОГОДНЯЯ СКАЗКА, В КОТОРОЙ ТЫ — ГЕРОЙ <span />
        </div>
        <h1>
          Потерявшаяся
          <br />
          <em>звезда желаний</em>
        </h1>
        <p>
          {state
            ? `${state.child.name}, маленький волшебник, тебя уже ждут!`
            : 'У одной волшебной ёлки пропала самая важная звезда.'}
          <br />
          31 герой. 31 доброе дело. И чудо, которое создаёте вы.
        </p>
      </section>
      {economy.data && <ChildEconomyNav state={economy.data} parent={parent} />}
      {parent && children.data && children.data.length > 0 && (
        <label className="child-picker">
          Приключение
          <select
            value={selected || children.data[0].id}
            onChange={(e) => setSelected(e.target.value)}
          >
            {children.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <span className="muted">Просмотр родителя</span>
        </label>
      )}
      {query.error && user && (
        <div className="narrow">
          <Notice>
            Приключение недоступно. Устройство могло быть отключено или база ещё
            не настроена.{' '}
            <Link to={parent ? '/admin' : '/pair'}>
              {parent ? 'Открыть кабинет' : 'Подключить заново'}
            </Link>
          </Notice>
        </div>
      )}
      <section className="story-stage">
        <aside className="story-note">
          <span className="note-spark">✦</span>
          <span className="eyebrow">ОДНА МАЛЕНЬКАЯ ЛЕГЕНДА</span>
          <h2>
            Большое волшебство
            <br />
            живёт в добрых делах
          </h2>
          <p>
            У каждого героя погас свет в домике. Только твоё доброе дело поможет
            зажечь его снова.
          </p>
          <div className="handwritten">Начнём с маленького чуда?</div>
          <div className="note-line" />
        </aside>
        <Tree state={state} preview={!state} />
        <aside className="journey-card">
          <span className="eyebrow">ТВОЯ ИСКОРКА ВОЛШЕБСТВА</span>
          <div className="big-star">
            <Star size={38} fill="currentColor" />
          </div>
          <div className="star-count">
            {state?.completed ?? 0}
            <span> / 31</span>
          </div>
          <p>звёзд добра собрано</p>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Звёзды добра"
            aria-valuenow={state?.completed ?? 0}
            aria-valuemin={0}
            aria-valuemax={31}
          >
            <div
              style={{ width: `${progressPercent(state?.completed ?? 0)}%` }}
            />
          </div>
          <div className="card-rule" />
          <div className="next-adventure">
            <Clock3 size={18} />
            <span>
              {state?.next_unlock_at ? (
                <>
                  Следующее чудо через<strong>{countdown}</strong>
                </>
              ) : state ? (
                <>
                  Твоё приключение
                  <strong>
                    {state.completed === 31
                      ? 'Звезда вернулась!'
                      : `День ${state.current_day} из 31`}
                  </strong>
                </>
              ) : (
                <>
                  Каждый новый день<strong>ещё немного волшебства</strong>
                </>
              )}
            </span>
          </div>
          {state?.completed === 31 ? (
            <Link
              className="gold-btn"
              to={`/certificate${parent && state ? `?child=${state.child.id}` : ''}`}
            >
              Диплом волшебника
            </Link>
          ) : active ? (
            <Link
              className="gold-btn"
              to={`/adventure/${active.day}${parent && state ? `?child=${state.child.id}` : ''}`}
            >
              {characters[active.day - 1].name} ждёт тебя
            </Link>
          ) : (
            !state && (
              <Link
                className="gold-btn"
                to={user && parent ? '/admin' : '/pair'}
              >
                {user && parent ? 'Настроить приключение' : 'У меня есть код'}
              </Link>
            )
          )}
        </aside>
      </section>
      <div className="ornament-legend">
        <span>
          <i className="legend-light" />
          Доступно
        </span>
        <span>
          <i className="legend-wait" />
          Ждёт подтверждения
        </span>
        <span>
          <Check size={14} />
          Чудо свершилось
        </span>
      </div>
      {state && (
        <details className="accessible-days panel">
          <summary>Все герои и задания — удобный список</summary>
          <div className="day-list">
            {characters.map((c) =>
              state.unlocked_days.includes(c.day) ? (
                <Link
                  key={c.day}
                  to={`/adventure/${c.day}${parent ? `?child=${state.child.id}` : ''}`}
                >
                  {c.day}. {c.name}
                </Link>
              ) : (
                <span key={c.day}>
                  {c.day}. {c.name} · Закрыто
                </span>
              ),
            )}
          </div>
        </details>
      )}
      {!state && (
        <section className="how-it-works">
          <div>
            <BookOpen />
            <h3>Открывай сказку</h3>
            <p>
              Каждый день знакомься
              <br />с новым волшебным другом.
            </p>
          </div>
          <div>
            <Heart />
            <h3>Твори добро</h3>
            <p>
              Выполни маленькое задание,
              <br />
              которое приготовили родители.
            </p>
          </div>
          <div>
            <Sparkles />
            <h3>Возвращай волшебство</h3>
            <p>
              Домики засияют, а на ёлке
              <br />
              станет на одну звезду больше.
            </p>
          </div>
        </section>
      )}
      {!state && (
        <p className="family-entry">
          Сказку создают взрослые.{' '}
          <Link to="/register">Начать семейное приключение</Link>
        </p>
      )}
      {!assets.ready && (
        <p className="asset-note">
          Оригинальные иллюстрации ещё не добавлены. Их места сохранены;
          оформление ёлки предварительное.
        </p>
      )}
    </main>
  )
}
