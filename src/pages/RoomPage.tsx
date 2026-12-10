import { lazy, Suspense } from 'react'
import panoramaData from '../data/panorama-manifest.json'
import type { PanoramaRoom } from '../types/panorama'
const PanoramaViewer = lazy(
  () => import('../components/panorama/PanoramaViewer'),
)
const panoramas = panoramaData as PanoramaRoom[]
import EnhancedImage from '../components/EnhancedImage'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { Home } from 'lucide-react'
import { useAuth } from '../features/auth/AuthProvider'
import { useAdventure, useChildren } from '../hooks/useAdventure'
import { useVisualQuality } from '../hooks/useVisualQuality'
import scenes from '../data/room-scenes.json'
import { cinematicThemes } from '../data/cinematic-themes'
import CharacterSprite from '../components/cinematic/CharacterSprite'
import RoomEnvironment from '../components/cinematic/RoomEnvironment'
import CinematicPortal from '../components/cinematic/CinematicPortal'
import Dialogue from '../features/adventure/Dialogue'
import { Loading } from '../components/ui'
import { useEconomy } from '../hooks/useEconomy'
import CandyBalanceCounter from '../components/economy/CandyBalanceCounter'
import CandyRewardAnimation from '../components/economy/CandyRewardAnimation'
export default function RoomPage() {
  const location = useLocation()
  const skipIntro = location.state?.skipRoomIntro === true
  const { day: dayText, roomNumber } = useParams(),
    day = Number(dayText),
    number = Number(roomNumber),
    { parent } = useAuth(),
    children = useChildren(),
    [params] = useSearchParams(),
    navigate = useNavigate()
  const childId = parent
    ? params.get('child') || children.data?.[0]?.id
    : undefined
  const query = useAdventure(childId),
    economy = useEconomy(childId),
    quality = useVisualQuality(),
    [leaving, setLeaving] = useState(false),
    [imageFailed, setImageFailed] = useState(false),
    [originalView, setOriginalView] = useState(false),
    [panoramaError, setPanoramaError] = useState(''),
    [speaking, setSpeaking] = useState(true)
  const scene = scenes.find((s) => s.day === day && s.number === number),
    state = query.data,
    mission = state?.missions.find((m) => m.day === day)
  const destination = `/adventure/${day}${parent && childId ? `?child=${childId}` : ''}`
  const previous = useRef<string | null | undefined>(undefined),
    [celebrating, setCelebrating] = useState(false),
    closeCelebration = useCallback(() => setCelebrating(false), [])
  useEffect(() => {
    if (!mission) return
    const event = mission.completion_event_id
    if (!event) {
      previous.current = null
      setCelebrating(false)
      return
    }
    const key = `celebration:${event}`
    if (previous.current === null && !localStorage.getItem(key)) {
      setCelebrating(true)
      localStorage.setItem(key, 'shown')
    } else if (previous.current === undefined)
      localStorage.setItem(key, 'shown')
    previous.current = event
  }, [mission?.completion_event_id])
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) setLeaving(true)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [destination, navigate])
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(
      () => navigate(destination),
      quality.reduced ? 0 : 750,
    )
    return () => clearTimeout(timer)
  }, [leaving, destination, navigate, quality.reduced])
  useEffect(() => {
    const timer = setTimeout(() => setSpeaking(false), 4200)
    return () => clearTimeout(timer)
  }, [day, number, mission?.status])
  useEffect(() => {
    setOriginalView(false)
    setPanoramaError('')
    setImageFailed(false)
    setLeaving(false)
  }, [day, number])
  if (query.isLoading || children.isLoading) return <Loading />
  if (
    !scene ||
    !state ||
    !mission ||
    query.error ||
    (!parent && !state.unlocked_days.includes(day))
  )
    return (
      <main className="narrow panel">
        <h1>Эта дверь пока закрыта</h1>
        <Link to="/">К волшебной ёлке</Link>
      </main>
    )
  const restored = mission.status === 'completed',
    theme = cinematicThemes[day - 1],
    roomTitle = mission.room_titles[number - 1] || scene.title
  const panorama = panoramas.find(
    (p) => p.characterId === day && p.roomNumber === number,
  )
  const panoramaAvailable =
    !!panorama?.panorama && panorama.status !== 'rejected'
  const showPanorama = panoramaAvailable && !originalView && !panoramaError
  const dialogue = restored
    ? (mission.room_messages[number - 1] || scene.restored_dialogue).replace(
        '{name}',
        state.child.name,
      )
    : `${state.child.name}, ${scene.dialogue.replace(scene.title, roomTitle)} Доброе дело поможет вернуть сюда свет.`
  return (
    <main
      className={`immersive-room quality-${quality.light ? 'light' : 'high'} ${quality.animate ? 'scene-motion' : 'scene-still'} ${restored ? 'scene-restored' : 'scene-unrestored'} ${showPanorama ? 'has-panorama' : 'has-illustration'}`}
      style={
        {
          '--scene-color': theme.color,
          '--scene-shade': theme.roomBackground,
        } as React.CSSProperties
      }
      aria-label={roomTitle}
    >
      <div className="scene-atmosphere">
        <i />
        <i />
        <i />
      </div>
      <header className="scene-controls">
        <button className="scene-back" onClick={() => setLeaving(true)}>
          <Home size={18} />К домику героя
        </button>
        <span>{roomTitle}</span>
        {economy.data && (
          <CandyBalanceCounter balance={economy.data.wallet.balance} />
        )}
      </header>
      <div className="room-view-switch">
        {!showPanorama && panoramaAvailable && (
          <button
            onClick={() => {
              setOriginalView(false)
              setPanoramaError('')
            }}
          >
            Смотреть вокруг · 360°
          </button>
        )}
        {!panoramaAvailable && (
          <span className="room-fallback-explanation">
            Иллюстрированный домик
          </span>
        )}
        {panoramaError && (
          <p className="room-fallback-explanation">{panoramaError}</p>
        )}
      </div>
      {showPanorama && panorama ? (
        <Suspense
          fallback={<CinematicPortal day={day} arrival skipIntro={skipIntro} />}
        >
          <PanoramaViewer
            key={panorama.id}
            room={panorama}
            restored={restored}
            dialogue={dialogue}
            voiceEnabled={state.settings.voice_enabled}
            celebrating={celebrating}
            skipIntro={skipIntro}
            onOriginal={() => setOriginalView(true)}
            onFallback={setPanoramaError}
          />
        </Suspense>
      ) : (
        <div
          className="scene-art-stage"
          onPointerMove={(e) => {
            if (quality.light || quality.reduced) return
            const r = e.currentTarget.getBoundingClientRect()
            e.currentTarget.style.setProperty(
              '--look-x',
              `${(e.clientX - r.x) / r.width - 0.5}`,
            )
            e.currentTarget.style.setProperty(
              '--look-y',
              `${(e.clientY - r.y) / r.height - 0.5}`,
            )
          }}
          onPointerLeave={(e) => {
            e.currentTarget.style.setProperty('--look-x', '0')
            e.currentTarget.style.setProperty('--look-y', '0')
          }}
        >
          <div className="room-world-camera">
            <div className="room-world-art">
              {!imageFailed ? (
                <EnhancedImage
                  className="room-world-original"
                  src={scene.image}
                  alt={roomTitle}
                  onError={() => setImageFailed(true)}
                  fetchPriority="high"
                />
              ) : (
                <div className="scene-image-error">
                  Окошко в комнату пока не открылось. Можно вернуться и
                  попробовать ещё раз.
                </div>
              )}
              <RoomEnvironment
                environment={scene.environment}
                restored={restored}
                day={day}
                room={number}
              />
              <div
                className="room-resident"
                style={{
                  left: `${scene.character.x}%`,
                  top: `${scene.character.y}%`,
                  width: `${scene.character.width}%`,
                  transform: `translate(-50%, -70%) rotate(${scene.character.rotation}deg)`,
                }}
              >
                <CharacterSprite
                  day={day}
                  entrance={scene.character.entrance}
                  mood={restored ? (speaking ? 'thanking' : 'idle') : 'waiting'}
                />
              </div>
            </div>
          </div>
          <div className="scene-foreground">
            <i />
            <i />
            <i />
          </div>
        </div>
      )}
      <div className="room-story-dialogue">
        <Dialogue
          onSpeakingChange={setSpeaking}
          text={dialogue}
          animated={quality.animate && state.settings.animations_enabled}
          voiceEnabled={state.settings.voice_enabled}
        />
      </div>
      <div className="scene-bottom-controls">
        <span>
          {restored
            ? 'Здесь снова живёт волшебство'
            : 'Комната ждёт твоего доброго дела'}
        </span>
        <label>
          Детализация
          <select
            aria-label="Качество изображения"
            value={quality.quality}
            onChange={(e) =>
              quality.setQuality(e.target.value as 'auto' | 'light' | 'high')
            }
          >
            <option value="auto">Автоматически</option>
            <option value="light">Лёгкая</option>
            <option value="high">Высокая</option>
          </select>
        </label>
      </div>
      {leaving && <CinematicPortal day={day} reverse />}
      {celebrating &&
        economy.data?.transactions.find(
          (t) =>
            t.completion_event_id === mission.completion_event_id &&
            (t.transaction_type === 'mission_reward' ||
              t.transaction_type === 'migration_reward'),
        ) && (
          <CandyRewardAnimation
            amount={
              economy.data.transactions.find(
                (t) =>
                  t.completion_event_id === mission.completion_event_id &&
                  (t.transaction_type === 'mission_reward' ||
                    t.transaction_type === 'migration_reward'),
              )!.signed_amount
            }
            onClose={closeCelebration}
            sound={economy.data.settings.candy_sound}
            animated={economy.data.settings.celebrations}
          />
        )}
    </main>
  )
}
