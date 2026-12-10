import {
  Cloud,
  Diamond,
  Droplet,
  Feather,
  Flame,
  Leaf,
  Music2,
  Sparkles,
  Star,
  Sun,
  Wind,
  Flower2,
} from 'lucide-react'
const icons = {
  clouds: Cloud,
  crystals: Diamond,
  water: Droplet,
  feathers: Feather,
  sparks: Flame,
  earth: Diamond,
  leaves: Leaf,
  bells: Music2,
  stars: Star,
  light: Sun,
  wind: Wind,
  flowers: Flower2,
  snow: Sparkles,
  rainbow: Sparkles,
  sand: Diamond,
}
export default function ParticleField({
  type,
  color,
}: {
  type: string
  color: string
}) {
  const Icon = icons[type as keyof typeof icons] ?? Sparkles
  return (
    <div
      className={`character-particles particles-${type}`}
      aria-hidden="true"
      style={{ color }}
    >
      {Array.from({ length: 12 }, (_, i) => (
        <span
          key={i}
          style={{
            left: `${7 + ((i * 23) % 88)}%`,
            top: `${7 + ((i * 17) % 85)}%`,
            animationDelay: `${-i * 1.1}s`,
            animationDuration: `${6 + (i % 4)}s`,
          }}
        >
          <Icon size={i % 3 === 0 ? 17 : 11} />
        </span>
      ))}
    </div>
  )
}
