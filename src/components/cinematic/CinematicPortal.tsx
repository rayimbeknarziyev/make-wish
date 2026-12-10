import { useEffect, useState } from 'react'
import { playMagicSound } from '../../lib/audio'
import { createPortal } from 'react-dom'
import { cinematicThemes } from '../../data/cinematic-themes'
import { useVisualQuality } from '../../hooks/useVisualQuality'
import '../../styles/portal.css'

export default function CinematicPortal({
  day,
  origin,
  reverse = false,
  arrival = false,
  ready = false,
  onSkip,
  skipIntro = false,
}: {
  day: number
  origin?: { x: number; y: number }
  reverse?: boolean
  arrival?: boolean
  ready?: boolean
  onSkip?: () => void
  skipIntro?: boolean
}) {
  const theme = cinematicThemes[day - 1] ?? cinematicThemes[0]
  const quality = useVisualQuality()
  const [settled, setSettled] = useState(false)
  const [skipped, setSkipped] = useState(skipIntro)
  const [finished, setFinished] = useState(false)
  const reveal = arrival && ready && (settled || skipped || quality.reduced)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), 1100)
    if (!arrival && !quality.reduced)
      playMagicSound(
        theme.atmosphere === 'clouds'
          ? 'cloud'
          : theme.atmosphere === 'snow'
            ? 'snow'
            : 'portal',
      )
    return () => window.clearTimeout(timer)
  }, [arrival, quality.reduced, theme.atmosphere])
  useEffect(() => {
    if (!reveal) return
    const timer = window.setTimeout(
      () => setFinished(true),
      quality.reduced || skipped ? 120 : 950,
    )
    return () => window.clearTimeout(timer)
  }, [reveal, quality.reduced, skipped])
  if (finished || (!arrival && quality.reduced)) return null
  return createPortal(
    <div
      className={`cinematic-portal enchanted-portal portal-kind-${theme.entrance} atmosphere-${theme.atmosphere} ${arrival ? 'portal-arrival' : 'portal-departure'} ${reveal ? 'portal-reveal' : ''} ${reverse ? 'portal-reverse' : ''} ${quality.light ? 'portal-lightweight' : ''} ${quality.reduced || skipped ? 'portal-still' : ''}`}
      data-hero={day}
      style={
        {
          '--scene-color':
            theme.atmosphere === 'snow' ? '#bdeaff' : theme.color,
          '--portal-shade': theme.roomBackground,
          '--portal-x': `${origin?.x ?? innerWidth / 2}px`,
          '--portal-y': `${origin?.y ?? innerHeight / 2}px`,
        } as React.CSSProperties
      }
    >
      <div className="enchanted-light" />
      <div className="enchanted-halo halo-outer" />
      <div className="enchanted-halo halo-inner" />
      <div className="enchanted-rays" />
      <div className="enchanted-mist mist-left" />
      <div className="enchanted-mist mist-right" />
      <div className="enchanted-particles" aria-hidden="true">
        {Array.from(
          { length: quality.reduced ? 0 : quality.particles },
          (_, i) => (
            <i
              key={i}
              className={i % 3 === 0 ? 'snow-dust' : 'magic-spark'}
              style={
                {
                  '--i': i,
                  '--drift': `${(i % 2 ? 1 : -1) * (35 + i * 3)}px`,
                  left: `${(i * 37 + day * 11) % 100}%`,
                  top: `${(i * 23 + 7) % 100}%`,
                  animationDelay: `${-(i % 7) * 0.4}s`,
                } as React.CSSProperties
              }
            />
          ),
        )}
      </div>
      <div
        className="enchanted-caption"
        role={arrival && !ready ? 'status' : undefined}
      >
        <small>
          {reverse
            ? 'ВОЗВРАЩАЕМСЯ К СКАЗКЕ'
            : 'ДОБРО ПОЖАЛОВАТЬ В ВОЛШЕБНЫЙ МИР'}
        </small>
        <span>{theme.name}</span>
        {arrival && !ready && <p>Открываем волшебный домик…</p>}
      </div>
      {!reverse && !reveal && !skipped && (arrival || onSkip) && (
        <button
          className="portal-skip"
          onClick={() => {
            setSkipped(true)
            onSkip?.()
          }}
        >
          Пропустить вступление
        </button>
      )}
    </div>,
    document.body,
  )
}
