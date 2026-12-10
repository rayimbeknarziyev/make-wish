import { Link, Outlet, useLocation } from 'react-router-dom'
import {
  Bell,
  BellOff,
  Settings2,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useAuth } from '../../features/auth/AuthProvider'
import { useEffect, useRef, useState } from 'react'
import { characters } from '../../data/characters'
import { unlockAudio } from '../../lib/audio'
export default function Shell() {
  const { parent, user } = useAuth()
  const { pathname } = useLocation()
  const immersive = /\/room\/\d+$/.test(pathname)
  const [sound, setSound] = useState(false)
  const [mutedEffects, setMutedEffects] = useState(
    () => localStorage.getItem('sound-effects-muted') === 'true',
  )
  const audio = useRef<AudioContext | null>(null)
  const notes = useRef<number | null>(null)
  const [notification, setNotification] = useState<number | null>(null)
  useEffect(() => {
    const notify = (event: Event) => {
      const { day } = (event as CustomEvent<{ day: number }>).detail
      if (!parent && pathname !== `/adventure/${day}`) setNotification(day)
    }
    window.addEventListener('magic-completion', notify)
    return () => window.removeEventListener('magic-completion', notify)
  }, [parent, pathname])
  useEffect(() => {
    document
      .querySelector('meta[name="robots"]')
      ?.setAttribute(
        'content',
        pathname === '/' && !user ? 'index,follow' : 'noindex,nofollow',
      )
    document.title = pathname.startsWith('/admin')
      ? 'Кабинет родителя — Звезда желаний'
      : 'Потерявшаяся звезда желаний — новогоднее приключение'
    window.scrollTo(0, 0)
  }, [pathname, user])
  useEffect(
    () => () => {
      if (notes.current) clearInterval(notes.current)
      void audio.current?.close()
    },
    [],
  )
  function toggleSound() {
    if (sound) {
      if (notes.current) clearInterval(notes.current)
      void audio.current?.suspend()
      setSound(false)
      return
    }
    const context = audio.current ?? new AudioContext()
    audio.current = context
    void context.resume()
    let step = 0
    const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 783.99]
    const play = () => {
      const osc = context.createOscillator()
      const gain = context.createGain()
      osc.type = 'sine'
      osc.frequency.value = melody[step++ % melody.length]
      gain.gain.setValueAtTime(0, context.currentTime)
      gain.gain.linearRampToValueAtTime(0.035, context.currentTime + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 1.2)
      osc.connect(gain)
      gain.connect(context.destination)
      osc.start()
      osc.stop(context.currentTime + 1.3)
    }
    play()
    notes.current = window.setInterval(play, 1400)
    setSound(true)
  }
  return (
    <div className={`app-shell ${immersive ? 'cinema-mode' : ''}`}>
      <div className="sky-stars" aria-hidden="true" />
      <div className="snow" aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${i * 4.7}%`,
              animationDelay: `${-i * 1.7}s`,
              animationDuration: `${12 + (i % 7)}s`,
            }}
          />
        ))}
      </div>
      <header className="site-header">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Star fill="currentColor" />
          </span>
          <span>
            Звезда желаний<small>МАЛЕНЬКИЕ ДЕЛА. БОЛЬШОЕ ВОЛШЕБСТВО.</small>
          </span>
        </Link>
        <nav>
          <button
            className="icon-btn"
            aria-label={mutedEffects ? 'Включить звуки' : 'Выключить звуки'}
            aria-pressed={!mutedEffects}
            onClick={() => {
              const next = !mutedEffects
              setMutedEffects(next)
              localStorage.setItem('sound-effects-muted', String(next))
              if (!next) void unlockAudio()
            }}
          >
            {mutedEffects ? <BellOff size={17} /> : <Bell size={17} />}
          </button>
          <button
            className="icon-btn"
            onClick={toggleSound}
            aria-label={sound ? 'Выключить музыку' : 'Включить музыку'}
            aria-pressed={sound}
          >
            {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
          </button>
          <Link
            className="parent-link"
            aria-label="Родителям"
            to={parent ? '/admin' : '/login'}
          >
            <Settings2 size={17} />
            <span>Родителям</span>
          </Link>
        </nav>
      </header>
      <Outlet />
      {notification !== null && (
        <div className="magic-notification" role="status">
          <Star className="gold" />
          <span>
            Ещё одно доброе дело засияло!
            <Link
              to={`/adventure/${notification}`}
              onClick={() => setNotification(null)}
            >
              {characters[notification - 1].name} хочет сказать спасибо
            </Link>
          </span>
          <button
            className="text-btn"
            aria-label="Закрыть уведомление"
            onClick={() => setNotification(null)}
          >
            ×
          </button>
        </div>
      )}
      <footer>
        <Sparkles size={14} />
        <span>Чудеса начинаются с добрых дел</span>
        <span className="footer-year">31 день семейного волшебства</span>
      </footer>
    </div>
  )
}
