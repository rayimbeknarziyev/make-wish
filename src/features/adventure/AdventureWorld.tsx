import EnhancedImage from '../../components/EnhancedImage'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Home, Sparkles, Star } from 'lucide-react'
import { motion } from 'motion/react'
import { characters } from '../../data/characters'
import { rooms } from '../../data/room-manifest'
import { cinematicThemes } from '../../data/cinematic-themes'
import type { AdventureState } from '../../types/domain'
import { useEconomy } from '../../hooks/useEconomy'
import { useVisualQuality } from '../../hooks/useVisualQuality'
import CharacterSprite from '../../components/cinematic/CharacterSprite'
import RoomEnvironment from '../../components/cinematic/RoomEnvironment'
import CinematicPortal from '../../components/cinematic/CinematicPortal'
import CandyBalanceCounter from '../../components/economy/CandyBalanceCounter'
import CandyRewardAnimation from '../../components/economy/CandyRewardAnimation'
import CandyIcon from '../../components/economy/CandyIcon'
import scenes from '../../data/room-scenes.json'
import panoramas from '../../data/panorama-manifest.json'
import Dialogue from './Dialogue'
import { rpc } from '../../services/adventure'
import { Notice } from '../../components/ui'
import { unlockAudio } from '../../lib/audio'
export default function AdventureWorld({
  state,
  day,
  parent,
  refresh,
}: {
  state: AdventureState
  day: number
  parent: boolean
  refresh: () => Promise<unknown>
}) {
  const c = characters[day - 1],
    theme = cinematicThemes[day - 1],
    mission = state.missions.find((m) => m.day === day)!,
    completed = mission.status === 'completed',
    quality = useVisualQuality(),
    economy = useEconomy(parent ? state.child.id : undefined),
    navigate = useNavigate()
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [celebrating, setCelebrating] = useState(false),
    [replay, setReplay] = useState(0),
    [leaving, setLeaving] = useState(false),
    [speaking, setSpeaking] = useState(true)
  const [roomTarget, setRoomTarget] = useState<{
    number: number
    x: number
    y: number
  } | null>(null)
  const [skipEntry, setSkipEntry] = useState(false)
  const previous = useRef<string | null | undefined>(undefined),
    closeCelebration = useCallback(() => setCelebrating(false), [])
  const transaction = economy.data?.transactions.find(
    (t) =>
      t.completion_event_id === mission.completion_event_id &&
      (t.transaction_type === 'mission_reward' ||
        t.transaction_type === 'migration_reward'),
  )
  const reward = transaction?.signed_amount ?? 0,
    perRoom =
      transaction?.reward_per_room ??
      economy.data?.overrides.find((o) => o.day === day)?.reward_per_room ??
      economy.data?.settings.reward_per_room ??
      0
  useEffect(() => {
    const event = mission.completion_event_id
    if (!event) {
      previous.current = null
      setCelebrating(false)
      return
    }
    const key = `celebration:${event}`
    if (previous.current === null && !localStorage.getItem(key)) {
      setReplay(0)
      setCelebrating(true)
      localStorage.setItem(key, 'shown')
    } else if (previous.current === undefined)
      localStorage.setItem(key, 'shown')
    previous.current = event
  }, [mission.completion_event_id])
  useEffect(() => {
    setSpeaking(true)
    const id = setTimeout(() => setSpeaking(false), 4500)
    return () => clearTimeout(id)
  }, [mission.dialogue_text, mission.thank_you_text, completed])
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => navigate('/'), quality.reduced ? 0 : 750)
    return () => clearTimeout(id)
  }, [leaving, navigate, quality.reduced])
  useEffect(() => {
    if (!roomTarget) return
    const room = panoramas.find(
      (p) => p.characterId === day && p.roomNumber === roomTarget.number,
    )
    const variant =
      room?.variants.find((v) => v.width === (quality.light ? 2048 : 4096)) ??
      room?.variants[0]
    if (variant) {
      const image = new Image()
      image.src = variant.path
    }
    void import('../../components/panorama/PanoramaViewer').catch(() => {
      // Preloading is optional; navigation still proceeds if the request fails.
    })
    const timer = setTimeout(
      () =>
        navigate(
          `/adventure/${day}/room/${roomTarget.number}${parent ? `?child=${state.child.id}` : ''}`,
          { state: { skipRoomIntro: skipEntry } },
        ),
      quality.reduced || skipEntry ? 0 : 1050,
    )
    return () => clearTimeout(timer)
  }, [
    roomTarget,
    navigate,
    day,
    parent,
    state.child.id,
    quality.reduced,
    quality.light,
    skipEntry,
  ])
  async function submit() {
    void unlockAudio()
    setBusy(true)
    try {
      await rpc('submit_mission', { p_child: state.child.id, p_day: day })
      await refresh()
    } catch {
      setError(
        'Не получилось отправить доброе дело. Проверьте подключение и попробуйте снова.',
      )
    } finally {
      setBusy(false)
    }
  }
  const query = parent ? `?child=${state.child.id}` : ''
  return (
    <main
      className={`adventure-page cinematic-adventure theme-${theme.atmosphere} ${celebrating ? 'celebrating' : ''}`}
      style={
        {
          '--character-color': theme.color,
          '--scene-color': theme.color,
          '--scene-shade': theme.roomBackground,
        } as React.CSSProperties
      }
    >
      <div className="adventure-world-backdrop">
        <EnhancedImage src={rooms[day - 1].rooms[0].path} alt="" />
        <div className="adventure-world-haze" />
      </div>
      <div className="world-topbar">
        <button className="text-btn" onClick={() => setLeaving(true)}>
          <Home size={17} />К волшебной ёлке
        </button>
        {economy.data && (
          <Link to={`/wallet${query}`}>
            <CandyBalanceCounter balance={economy.data.wallet.balance} />
          </Link>
        )}
      </div>
      <div className="adventure-heading">
        <div className="eyebrow">
          ГЛАВА {day} ИЗ 31 · {c.description}
        </div>
        <h1>
          В гостях у героя <em>{c.name}</em>
        </h1>
      </div>
      {parent && (
        <Notice>
          Просмотр родителя: отправка задания отключена. Подтвердить работу
          можно в кабинете.
        </Notice>
      )}
      <section className="character-story storybook-stage">
        <div className="character-frame sprite-stage">
          <div className="character-entrance-cloud" />
          <CharacterSprite
            day={day}
            mood={
              celebrating
                ? 'rewarding'
                : completed
                  ? speaking
                    ? 'thanking'
                    : 'happy'
                  : mission.status === 'pending'
                    ? 'waiting'
                    : speaking
                      ? 'speaking'
                      : 'listening'
            }
          />
        </div>
        <div className="storybook-conversation">
          <span className="eyebrow">{state.child.name}, ТЕБЯ ЖДАЛИ!</span>
          <Dialogue
            onSpeakingChange={setSpeaking}
            text={`${state.child.name}, ${completed ? mission.thank_you_text : mission.dialogue_text}`}
            animated={quality.animate && state.settings.animations_enabled}
            voiceEnabled={state.settings.voice_enabled}
          />
          <div className="mission-card storybook-mission">
            <span className="eyebrow">
              <Star size={15} />
              ТВОЁ ДОБРОЕ ДЕЛО
            </span>
            <h2>{mission.mission_text}</h2>
            {completed ? (
              <p className="success-line">
                <Check />
                Мама подтвердила: чудо свершилось!
              </p>
            ) : mission.status === 'pending' ? (
              <Notice>
                Покажи маме, как ты выполнил задание. Волшебство уже близко!
              </Notice>
            ) : (
              !parent && (
                <button
                  className="gold-btn"
                  disabled={busy}
                  onClick={() => void submit()}
                >
                  {busy ? 'Отправляем…' : 'Я выполнил задание!'}
                </button>
              )
            )}
            {error && <Notice>{error}</Notice>}
          </div>
        </div>
      </section>
      <section className="rooms-section room-portal-gallery">
        <div className="eyebrow">В КАЖДОЙ КОМНАТЕ ЖИВЁТ СВОЁ ЧУДО</div>
        <h2>{completed ? 'Домик снова сияет' : 'Давай вернём домику свет'}</h2>
        <p className="muted">
          Загляни в волшебные комнаты своего нового друга.
        </p>
        <div className="rooms-grid">
          {rooms[day - 1].rooms.map((room, i) => {
            const scene = scenes.find(
              (s) => s.day === day && s.number === i + 1,
            )!
            return (
              <motion.article
                key={`${room.number}:${replay}`}
                className={`room-card room-portal ${completed ? 'restored' : 'dimmed'} ${celebrating ? 'restoring-room' : ''}`}
                style={{ '--room-delay': `${i * 1.8}s` } as React.CSSProperties}
                initial={false}
                animate={{
                  filter: completed
                    ? 'brightness(1) saturate(1)'
                    : 'brightness(.5) saturate(.25)',
                }}
                transition={{
                  duration: quality.reduced ? 0 : 1.4,
                  delay: celebrating && !quality.reduced ? i * 1.8 : 0,
                }}
              >
                <Link
                  to={`/adventure/${day}/room/${room.number}${query}`}
                  className="room-portal-art"
                  onClick={(event) => {
                    if (
                      !quality.animate ||
                      event.ctrlKey ||
                      event.metaKey ||
                      event.shiftKey
                    )
                      return
                    event.preventDefault()
                    const rect = event.currentTarget.getBoundingClientRect()
                    setRoomTarget({
                      number: room.number,
                      x: rect.x + rect.width / 2,
                      y: rect.y + rect.height / 2,
                    })
                  }}
                  aria-label={`Войти в комнату: ${mission.room_titles[i] || room.title}`}
                >
                  <EnhancedImage
                    src={room.path}
                    sizes="(max-width: 600px) 90vw, 360px"
                    alt={mission.room_titles[i] || room.title}
                    loading="lazy"
                  />
                  <RoomEnvironment
                    environment={scene.environment}
                    restored={completed}
                    day={day}
                    room={i + 1}
                  />
                  <span className="room-portal-door">
                    <Sparkles />
                    Войти в комнату
                  </span>
                  {celebrating && <div className="restoration-energy" />}
                </Link>
                <div className="room-portal-caption">
                  <h3>{mission.room_titles[i] || room.title}</h3>
                  <span>
                    {completed
                      ? mission.room_messages[i] || 'Наполнена волшебством'
                      : 'Ждёт искорку добра'}
                  </span>
                  <span className="room-candy-label">
                    <CandyIcon size={23} />
                    {completed
                      ? `${perRoom} конфеток за восстановление`
                      : `Награда за комнату: ${perRoom}`}
                  </span>
                </div>
              </motion.article>
            )
          })}
        </div>
        {completed && (
          <div className="button-row celebration-replay">
            <button
              className="outline-btn"
              onClick={() => {
                setReplay((v) => v + 1)
                setCelebrating(true)
              }}
            >
              Ещё раз посмотреть волшебство
            </button>
            <Link className="gold-btn" to={`/shop${query}`}>
              Заглянуть в лавку Деда Мороза
            </Link>
            <small>
              Повтор только показывает анимацию. Награда уже сохранена.
            </small>
          </div>
        )}
      </section>
      {celebrating && transaction && (
        <CandyRewardAnimation
          key={replay}
          amount={reward}
          replay={replay > 0}
          animated={economy.data?.settings.celebrations}
          onClose={closeCelebration}
          sound={
            economy.data?.settings.candy_sound &&
            state.settings.sound_effects_enabled
          }
        />
      )}
      {celebrating && replay === 0 && (
        <div className="flying-star" aria-live="polite">
          <Star fill="currentColor" />
          +1 звезда добра!
        </div>
      )}
      {leaving && <CinematicPortal day={day} reverse />}
      {roomTarget && (
        <CinematicPortal
          day={day}
          origin={roomTarget}
          onSkip={() => setSkipEntry(true)}
        />
      )}
    </main>
  )
}
