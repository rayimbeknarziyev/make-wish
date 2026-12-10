import { useEffect, useState } from 'react'
import CandyIcon from './CandyIcon'
import { useVisualQuality } from '../../hooks/useVisualQuality'
import { playMagicSound } from '../../lib/audio'
export default function CandyRewardAnimation({
  amount,
  onClose,
  sound = true,
  replay = false,
  animated = true,
}: {
  amount: number
  onClose: () => void
  sound?: boolean
  replay?: boolean
  animated?: boolean
}) {
  const quality = useVisualQuality(),
    reduced = quality.reduced || !animated
  const [target] = useState(() => {
    const rect = document
      .querySelector(
        '.world-topbar .candy-balance, .scene-controls .candy-balance, .child-magic-nav .candy-balance',
      )
      ?.getBoundingClientRect()
    return {
      x: rect ? rect.x + rect.width / 2 : innerWidth * 0.85,
      y: rect ? rect.y + rect.height / 2 : 65,
    }
  })
  useEffect(() => {
    const timers = [1500, 3300, 5100].map((delay) =>
      setTimeout(() => {
        if (sound) playMagicSound('candy')
      }, delay),
    )
    const end = setTimeout(onClose, reduced ? 2000 : 8500)
    return () => {
      timers.forEach(clearTimeout)
      clearTimeout(end)
    }
  }, [onClose, sound, reduced])
  return (
    <div
      className={`candy-celebration ${reduced ? 'candy-still' : ''}`}
      role="status"
    >
      <div className="candy-celebration-label">
        <CandyIcon size={44} />
        <h2>
          {replay
            ? `Снова смотрим волшебство · ${amount} конфеток уже в истории`
            : amount > 0
              ? `Ты получил ${amount} волшебных конфеток!`
              : 'Спасибо за твоё доброе дело!'}
        </h2>
        <span>
          {replay
            ? 'Это только повтор анимации, награда не начисляется.'
            : 'И ещё одна звезда добра засияла на ёлке'}
        </span>
        <button className="text-btn" onClick={onClose}>
          Пропустить волшебство
        </button>
      </div>
      {!reduced &&
        amount > 0 &&
        [0, 1, 2].map((room) => (
          <div
            key={room}
            className="candy-burst"
            style={
              {
                '--burst-delay': `${room * 1.8 + 1.5}s`,
                '--burst-x': `${20 + room * 30}%`,
                '--candy-end-x': `${target.x - innerWidth * (0.2 + room * 0.3)}px`,
                '--candy-end-y': `${target.y - innerHeight * 0.55}px`,
              } as React.CSSProperties
            }
          >
            <strong>+{amount / 3}</strong>
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} style={{ '--candy-i': i } as React.CSSProperties}>
                <CandyIcon size={34} />
              </span>
            ))}
          </div>
        ))}
    </div>
  )
}
