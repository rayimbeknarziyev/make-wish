import EnhancedImage from '../EnhancedImage'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { playMagicSound } from '../../lib/audio'
import { characters } from '../../data/characters'
import { cinematicThemes } from '../../data/cinematic-themes'
import { useVisualQuality } from '../../hooks/useVisualQuality'
export type CharacterMood =
  | 'entering'
  | 'idle'
  | 'speaking'
  | 'listening'
  | 'waiting'
  | 'happy'
  | 'thanking'
  | 'rewarding'
  | 'leaving'
export default function CharacterSprite({
  day,
  mood = 'idle',
  className = '',
  entrance = 'left',
}: {
  day: number
  mood?: CharacterMood
  className?: string
  entrance?: string
}) {
  const c = characters[day - 1],
    theme = cinematicThemes[day - 1],
    { animate } = useVisualQuality(),
    [fallback, setFallback] = useState(false)
  useEffect(() => {
    playMagicSound('entrance')
  }, [day])
  const lively = ['happy', 'rewarding', 'thanking'].includes(mood)
  const movement = !animate
    ? { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }
    : mood === 'leaving'
      ? { x: 80, y: -20, opacity: 0 }
      : mood === 'entering'
        ? { x: 0, y: 0, opacity: 1, scale: 1 }
        : {
            x: 0,
            y: lively ? [0, -theme.float * 2, 0] : [0, -theme.float, 0],
            rotate: mood === 'speaking' ? [-1.3, 1.3, -1.3] : [-0.5, 0.5, -0.5],
            scale: mood === 'speaking' ? [1, 1.025, 1] : [1, 1.012, 1],
            opacity: 1,
          }
  return (
    <motion.div
      className={`living-character mood-${mood} ${fallback || day === 3 ? 'sprite-feathered-fallback' : ''} ${day === 3 ? 'character-full-art' : ''} ${className}`}
      data-character-state={mood}
      initial={
        animate
          ? {
              x: entrance === 'mist' ? 0 : -65,
              y: entrance === 'mist' ? 40 : 22,
              opacity: 0,
              scale: 0.8,
            }
          : false
      }
      animate={movement}
      transition={{
        duration: mood === 'entering' ? 0.9 : lively ? 1.3 : theme.duration,
        repeat:
          animate && !['entering', 'leaving'].includes(mood) ? Infinity : 0,
        ease: 'easeInOut',
        opacity: { duration: animate ? 0.6 : 0, repeat: 0 },
        x: { duration: animate ? 0.8 : 0, repeat: 0 },
      }}
    >
      <span className="character-contact-shadow" />
      <EnhancedImage
        src={
          fallback || day === 3
            ? c.portrait
            : `/assets/characters/transparent/${String(day).padStart(2, '0')}-${c.slug}.webp`
        }
        alt={c.name}
        onError={() => setFallback(true)}
        draggable={false}
      />
    </motion.div>
  )
}
