import EnhancedImage from '../EnhancedImage'
import CinematicPortal from '../cinematic/CinematicPortal'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { Check, LockKeyhole, Hourglass, Star } from 'lucide-react'
import { characters } from '../../data/characters'
import {
  treeOrnamentPositions,
  retiredTreeSlots,
  relocatedTreeFrame,
} from '../../data/ornament-positions'
import assets from '../../data/asset-status.json'
import type { AdventureState } from '../../types/domain'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Dialog } from '../ui'
import { useAuth } from '../../features/auth/AuthProvider'
import { unlockDate } from '../../utils/calendar'
export function Tree({
  state,
  preview = false,
}: {
  state?: AdventureState
  preview?: boolean
}) {
  const { parent } = useAuth()
  const [locked, setLocked] = useState<number | null>(null)
  const [portal, setPortal] = useState<{
    x: number
    y: number
    day: number
  } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const navigate = useNavigate(),
    reduced = useReducedMotion()
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  function enter(event: MouseEvent<HTMLAnchorElement>, day: number) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      reduced ||
      state?.settings.animations_enabled === false
    )
      return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    const destination = event.currentTarget.getAttribute('href')!
    setPortal({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, day })
    timer.current = setTimeout(() => navigate(destination), 1050)
  }
  return (
    <>
      <div className={`tree-stage ${portal ? 'tree-travelling' : ''}`}>
        <div className="tree-halo" />
        <div className="tree-canvas">
          {assets.ready ? (
            <EnhancedImage
              className="tree-original"
              src="/assets/backgrounds/christmas-tree.webp"
              alt="Волшебная новогодняя ёлка"
              fetchPriority="high"
            />
          ) : (
            <div className="tree-outline" aria-hidden="true">
              <div className="tree-tier tier-1" />
              <div className="tree-tier tier-2" />
              <div className="tree-tier tier-3" />
              <div className="tree-tier tier-4" />
              <div className="tree-trunk" />
              <div className="garland garland-1" />
              <div className="garland garland-2" />
              <div className="garland garland-3" />
            </div>
          )}
          {assets.ready && (
            <div className="tree-layout-art" aria-hidden="true">
              {retiredTreeSlots.map((p) => (
                <img
                  key={p.day}
                  className="tree-retired-slot-foliage"
                  src="/assets/backgrounds/tree-slot-foliage.webp"
                  alt=""
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                />
              ))}
              <div
                className="tree-relocated-frame"
                style={{
                  left: `${relocatedTreeFrame.x}%`,
                  top: `${relocatedTreeFrame.y}%`,
                  width: `${relocatedTreeFrame.width}%`,
                  height: `${relocatedTreeFrame.height}%`,
                  backgroundSize: relocatedTreeFrame.backgroundSize,
                  backgroundPosition: relocatedTreeFrame.backgroundPosition,
                }}
              />
            </div>
          )}
          {treeOrnamentPositions.map((p) => {
            const c = characters[p.day - 1],
              mission = state?.missions.find((m) => m.day === p.day)
            const unlocked = !preview && !!state?.unlocked_days.includes(p.day)
            const completed = mission?.status === 'completed',
              pending = mission?.status === 'pending'
            const content = (
              <>
                <motion.span
                  layoutId={`portrait-${p.day}`}
                  className="ornament-portrait"
                >
                  {assets.ready ? (
                    <EnhancedImage src={c.portrait} alt="" loading="lazy" />
                  ) : p.day === 31 ? (
                    <Star fill="currentColor" />
                  ) : (
                    <span>{String(p.day).padStart(2, '0')}</span>
                  )}
                </motion.span>
                <span className="ornament-status">
                  {completed ? (
                    <Check size={12} />
                  ) : pending ? (
                    <Hourglass size={11} />
                  ) : !unlocked ? (
                    <LockKeyhole size={10} />
                  ) : (
                    <span>✦</span>
                  )}
                </span>
                <span className="ornament-tooltip">{c.name}</span>
              </>
            )
            const style = {
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: `${p.width}%`,
              height: `${p.height}%`,
              '--accent': c.primary,
            } as React.CSSProperties
            const label = `День ${p.day}. ${c.name}. ${completed ? 'Выполнено' : pending ? 'Ожидает подтверждения' : unlocked ? 'Доступно' : 'Закрыто'}`
            return unlocked ? (
              <Link
                key={p.day}
                to={`/adventure/${p.day}${parent && state ? `?child=${state.child.id}` : ''}`}
                onClick={(event) => enter(event, p.day)}
                aria-label={label}
                className={`ornament ${completed ? 'completed' : pending ? 'pending' : 'available'} ${p.day === 31 ? 'top-star' : ''}`}
                style={style}
              >
                {content}
              </Link>
            ) : (
              <button
                key={p.day}
                aria-label={label}
                className={`ornament locked ${p.day === 31 ? 'top-star' : ''}`}
                style={style}
                onClick={() => setLocked(p.day)}
              >
                {content}
              </button>
            )
          })}
        </div>
        <div className="tree-snow-ground" />
        <span className="tree-caption">
          {assets.ready
            ? 'У каждого героя есть своя маленькая история'
            : 'Место для вашей оригинальной иллюстрации'}
        </span>
      </div>
      {locked !== null && (
        <Dialog
          close={() => setLocked(null)}
          title={characters[locked - 1].name}
        >
          <p>
            {preview
              ? 'У этого героя будет своя история. Подключите устройство ребёнка, чтобы начать семейное приключение.'
              : `Новое приключение откроется ${state ? new Date(unlockDate(state.child.adventure_start_date, locked) + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : 'после подключения устройства'}.`}
          </p>
          <button className="gold-btn" onClick={() => setLocked(null)}>
            Буду ждать чуда
          </button>
        </Dialog>
      )}
      {portal && <CinematicPortal day={portal.day} origin={portal} />}
    </>
  )
}
