import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Pause, Play, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { characters } from '../../data/characters'
import { ornamentPositions } from '../../data/ornament-positions'
import { useVisualQuality } from '../../hooks/useVisualQuality'
import { useEconomy } from '../../hooks/useEconomy'
import type { AdventureState } from '../../types/domain'
import { storyCues, type StoryKind, type StoryState } from './story'
import { createStoryAudio } from './audio'
import { audioMuted, saveAudioMuted } from '../../lib/audio-autoplay'
import '../../styles/story.css'

function Artwork({
  name,
  className,
  alt,
}: {
  name: string
  className: string
  alt: string
}) {
  const [failed, setFailed] = useState(false)
  return failed ? (
    <span className={`${className} story-art-unavailable`}>{alt}</span>
  ) : (
    <img
      className={className}
      src={`/assets/cinematics/${name}.webp`}
      alt={alt}
      onError={() => setFailed(true)}
      draggable={false}
    />
  )
}
export default function StoryCinema({
  kind,
  state,
  verified,
  preview,
  close,
}: {
  kind: StoryKind
  state: AdventureState
  verified?: StoryState
  preview: boolean
  close: () => void
}) {
  const visualQuality = useVisualQuality()
  const quality = {
    ...visualQuality,
    reduced: visualQuality.reduced || !state.settings.animations_enabled,
    animate: visualQuality.animate && state.settings.animations_enabled,
  }
  const economy = useEconomy(state.child.id)
  const cues = useMemo(
    () => storyCues(kind, state.child.name),
    [kind, state.child.name],
  )
  const [time, setTime] = useState(0)
  const [paused, setPaused] = useState(false)
  const [sound, setSound] = useState(() => !audioMuted('story-sound-muted'))
  const [leaving, setLeaving] = useState(false)
  const [replay, setReplay] = useState(0)
  const [visible, setVisible] = useState(!document.hidden)
  const audio = useRef<ReturnType<typeof createStoryAudio> | null>(null)
  const narrationUntil = useRef(0)
  const narrating = useRef(false)
  const container = useRef<HTMLDivElement>(null)
  const exitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const finale = kind === 'finale'
  const end = cues.at(-1)!.at
  const index = cues.findLastIndex((cue) => time >= cue.at)
  const cue = cues[Math.max(0, index)]
  const storm = !finale && time >= 6 && time < 22
  const theft = !finale && time >= 11
  const dark = !finale && time >= 17 && time < 22
  const santa = finale ? time >= 34 : time >= 22
  const yaga = finale ? time >= 27 && time < 39 : time >= 11 && time < 17
  const victory = finale && time >= end
  const running = !paused && quality.animate
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  useEffect(() => {
    if (paused || !visible || time >= end || leaving) return
    let previous = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const delta = Math.min(0.3, (now - previous) / 1000)
      if (!document.hidden)
        setTime((t) => {
          const nextCue = cues.find((c) => c.at > t)
          const limit =
            narrating.current && now < narrationUntil.current && nextCue
              ? nextCue.at - 0.01
              : end
          return Math.min(limit, t + delta)
        })
      previous = now
    }, 100)
    return () => clearInterval(timer)
  }, [paused, visible, time >= end, end, leaving, replay, cues])
  useEffect(() => {
    const oldFocus = document.activeElement as HTMLElement | null
    const siblings = [...document.body.children].filter(
      (el) => el !== container.current?.parentElement && el.id === 'root',
    ) as HTMLElement[]
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    siblings.forEach((el) => (el.inert = true))
    container.current?.focus()
    window.dispatchEvent(new CustomEvent('story-active', { detail: true }))
    return () => {
      document.body.style.overflow = overflow
      siblings.forEach((el) => (el.inert = false))
      oldFocus?.focus()
      clearTimeout(exitTimer.current)
      audio.current?.stop()
      window.speechSynthesis?.cancel()
      window.dispatchEvent(new CustomEvent('story-active', { detail: false }))
    }
  }, [])
  useEffect(() => {
    const allowed = sound && !paused && visible
    audio.current?.stop()
    audio.current = null
    if (!allowed) return
    audio.current = createStoryAudio(state.settings, finale, false)
    return () => {
      audio.current?.stop()
    }
  }, [sound, paused, visible, state.settings, finale])
  useEffect(() => {
    audio.current?.setStorm(storm)
  }, [storm, sound, paused, visible, state.settings, finale])
  useEffect(() => {
    narrating.current = false
    window.speechSynthesis?.cancel()
    if (!sound || paused || !visible) return
    if (
      state.settings.voice_enabled &&
      localStorage.getItem('voice-muted') !== 'true' &&
      'speechSynthesis' in window
    ) {
      const voice = speechSynthesis
        .getVoices()
        .find((v) => v.lang.startsWith('ru'))
      if (voice) {
        const speech = new SpeechSynthesisUtterance(cue.text)
        speech.voice = voice
        speech.lang = 'ru-RU'
        speech.rate = 1.05
        speech.volume = 0.85
        narrating.current = true
        narrationUntil.current = performance.now() + 18000
        speech.onend = speech.onerror = () => {
          narrating.current = false
        }
        speechSynthesis.speak(speech)
      }
    }
    return () => {
      window.speechSynthesis?.cancel()
    }
  }, [
    sound,
    paused,
    index,
    replay,
    visible,
    state.settings,
    finale,
    storm,
    cue.text,
  ])
  function finish() {
    if (leaving) return
    audio.current?.stop()
    window.speechSynthesis?.cancel()
    setLeaving(true)
    exitTimer.current = setTimeout(close, quality.reduced ? 0 : 1000)
  }
  const group =
    time < 16
      ? characters.slice(0, 10)
      : time < 21
        ? characters.slice(10, 20)
        : characters.slice(20)
  const showFriends = finale && time >= 11 && time < 27
  return createPortal(
    <div
      ref={container}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={finale ? 'Финал волшебной сказки' : 'Начало волшебной сказки'}
      className={`story-cinema ${finale ? 'story-finale' : 'story-intro'} ${storm ? 'story-storm' : ''} ${dark ? 'story-dark' : ''} ${theft ? 'story-stolen' : ''} ${quality.reduced ? 'story-reduced' : ''} ${!running ? 'story-paused' : ''} ${leaving ? 'story-leaving' : ''}`}
      data-scene={index}
      onPointerMove={(event) => {
        if (quality.reduced || event.pointerType !== 'mouse') return
        event.currentTarget.style.setProperty(
          '--look-x',
          `${(event.clientX / innerWidth - 0.5) * 10}px`,
        )
        event.currentTarget.style.setProperty(
          '--look-y',
          `${(event.clientY / innerHeight - 0.5) * 6}px`,
        )
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') finish()
        if (event.key === 'Tab') {
          const controls = [
            ...container.current!.querySelectorAll<HTMLElement>(
              'button, a[href]',
            ),
          ].filter((el) => el.getClientRects().length)
          const first = controls[0],
            last = controls.at(-1)
          if (
            event.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === container.current)
          ) {
            event.preventDefault()
            last?.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first?.focus()
          }
        }
      }}
    >
      <div className="story-atmosphere" aria-hidden="true">
        <div className="story-aurora" />
        <div className="story-cloud cloud-one" />
        <div className="story-cloud cloud-two" />
      </div>
      <div className="story-camera" aria-hidden="true">
        <div className="story-tree">
          <img
            src="/assets/enhanced/tree/christmas-tree-960.webp"
            alt=""
            onError={(e) => {
              e.currentTarget.style.visibility = 'hidden'
            }}
          />
          <div className="story-tree-glow" />
          {ornamentPositions.map((p, i) => (
            <div
              key={p.day}
              className={`story-house ${finale && time < 6 && i === 30 ? 'last-house' : ''}`}
              style={
                {
                  left: `${p.x - p.width / 2}%`,
                  top: `${p.y - p.height / 2}%`,
                  width: `${p.width}%`,
                  height: `${p.height}%`,
                  '--delay': `${(i % 8) * 0.19}s`,
                  '--lift-x': `${(50 - p.x) * 6}px`,
                  '--lift-y': `${-200 - p.y * 4}px`,
                } as CSSProperties
              }
            >
              <img
                src="/assets/cinematics/magic-house.webp"
                alt=""
                onError={(e) => {
                  e.currentTarget.style.visibility = 'hidden'
                }}
              />
              <span className="house-spark" />
            </div>
          ))}
          {finale && time >= 6 && <div className="story-golden-wave" />}
        </div>
        {storm && (
          <div className="story-vortex">
            <i />
            <i />
            <i />
          </div>
        )}
        {yaga && !finale && (
          <svg
            className="story-spell"
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="spell-light">
                <stop stopColor="#d2b5ff" />
                <stop offset="1" stopColor="#ffe2a1" />
              </linearGradient>
            </defs>
            <path
              d="M 820 240 Q 660 60 550 160 T 480 280"
              fill="none"
              stroke="url(#spell-light)"
              strokeWidth="3"
            />
          </svg>
        )}
        {yaga && (
          <Artwork
            name={finale ? 'baba-yaga-kind' : 'baba-yaga'}
            className={`story-yaga ${finale ? 'yaga-kind' : ''}`}
            alt="Баба-яга в волшебной ступе"
          />
        )}
        {santa && (
          <>
            <div className="story-rays" />
            <Artwork
              name="ded-moroz"
              className="story-santa"
              alt="Дед Мороз с волшебным посохом"
            />
          </>
        )}
        <Artwork
          name={dark ? 'wishing-star-sad' : 'wishing-star'}
          className={`story-companion ${dark ? 'star-sad' : ''} ${time >= end - 7 ? 'star-radiant' : ''} ${finale && time >= 47 ? 'star-crowned' : ''}`}
          alt="Маленькая звезда желаний"
        />
        {showFriends && (
          <div className="story-friends" key={group[0].day}>
            {group.map((c, i) => (
              <div
                className="story-friend"
                key={c.day}
                style={{ '--i': i } as CSSProperties}
              >
                <img
                  src={c.portrait}
                  alt=""
                  onError={(e) => {
                    e.currentTarget.style.visibility = 'hidden'
                  }}
                />
                <span>{c.name}</span>
              </div>
            ))}
          </div>
        )}
        {!finale && time >= end && <div className="story-gold-portal" />}
        {finale && time >= 47 && (
          <div className="story-fireworks">
            {Array.from({ length: quality.light ? 4 : 8 }, (_, i) => (
              <i key={i} style={{ '--i': i } as CSSProperties} />
            ))}
          </div>
        )}
      </div>
      <div className="story-snow" aria-hidden="true">
        {Array.from({ length: quality.particles }, (_, i) => (
          <i
            key={i}
            style={
              {
                left: `${(i * 17) % 100}%`,
                '--i': i,
                animationDelay: `${-i * 0.7}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="story-vignette" aria-hidden="true" />
      <header className="story-controls">
        <span>
          {preview ? 'ПРЕДПРОСМОТР · БЕЗ НАГРАД' : 'ЗВЕЗДА ЖЕЛАНИЙ'}
          <small>
            {finale
              ? 'Эпилог · Волшебство возвращается'
              : 'Пролог · Похищенное волшебство'}
          </small>
        </span>
        <div>
          <button
            aria-label={paused ? 'Продолжить сказку' : 'Приостановить сказку'}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? <Play /> : <Pause />}
          </button>
          <button
            aria-label={
              sound ? 'Выключить звук сказки' : 'Включить звук сказки'
            }
            aria-pressed={sound}
            onClick={() =>
              setSound((s) => {
                saveAudioMuted('story-sound-muted', s)
                return !s
              })
            }
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            className="story-skip"
            onClick={finale && !victory ? () => setTime(end) : finish}
          >
            <SkipForward size={17} />
            Пропустить
          </button>
        </div>
      </header>
      {victory ? (
        <section className="story-victory">
          <Artwork
            name="guardian-medal"
            className="story-medal"
            alt="Золотая медаль Хранителя новогоднего волшебства"
          />
          <p className="eyebrow">ХРАНИТЕЛЬ НОВОГОДНЕГО ВОЛШЕБСТВА</p>
          <h1>{cue.title}</h1>
          <p>{cue.text}</p>
          {preview ? (
            <p className="story-preview-note">
              Предпросмотр финала. Достижения и диплом появятся после
              подтверждения всех 31 добрых дел.
            </p>
          ) : (
            verified?.complete && (
              <>
                <dl className="story-stats">
                  {[
                    ['Добрых дел', verified.deeds],
                    ['Комнат восстановлено', verified.rooms],
                    ['Друзей получили помощь', verified.friends],
                    ['Звёзд собрано', verified.stars],
                    ...(economy.data
                      ? [
                          [
                            'Конфет заработано всего',
                            economy.data.wallet.earned,
                          ],
                          ['Конфет сейчас', economy.data.wallet.balance],
                        ]
                      : []),
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <Link className="gold-btn" to="/certificate" onClick={close}>
                  Получить диплом героя
                </Link>
              </>
            )
          )}
          <div className="button-row">
            <button className="gold-btn" onClick={finish}>
              Вернуться в волшебный мир
            </button>
            <button
              className="outline-btn"
              onClick={() => {
                setTime(0)
                setPaused(false)
                setReplay((r) => r + 1)
              }}
            >
              Посмотреть финал ещё раз
            </button>
          </div>
        </section>
      ) : (
        <section
          className="story-caption"
          aria-live="polite"
          aria-atomic="true"
        >
          <p className="eyebrow">
            {String(index + 1).padStart(2, '0')} /{' '}
            {String(cues.length).padStart(2, '0')}
          </p>
          <h1>{cue.title}</h1>
          <p>{cue.text}</p>
          {!finale && time >= end && (
            <button className="gold-btn" onClick={finish}>
              Начать волшебное приключение
            </button>
          )}
        </section>
      )}
      <div className="story-timeline" aria-hidden="true">
        <i style={{ transform: `scaleX(${time / end})` }} />
      </div>
      <div className="story-light-exit" aria-hidden="true" />
    </div>,
    document.body,
  )
}
