import type { Scene, Camera } from 'three'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Viewer } from '@photo-sphere-viewer/core'
import {
  MarkersPlugin,
  type MarkerConfig,
} from '@photo-sphere-viewer/markers-plugin'
import { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin'
import {
  Expand,
  RotateCcw,
  Plus,
  Minus,
  Compass,
  Volume2,
  Image as ImageIcon,
} from 'lucide-react'
import '@photo-sphere-viewer/core/index.css'
import '@photo-sphere-viewer/markers-plugin/index.css'
import '../../styles/panorama.css'
import CharacterSprite from '../cinematic/CharacterSprite'
import CinematicPortal from '../cinematic/CinematicPortal'
import Dialogue from '../../features/adventure/Dialogue'
import { characters } from '../../data/characters'
import { useVisualQuality } from '../../hooks/useVisualQuality'
import { playMagicSound } from '../../lib/audio'
import type { PanoramaRoom } from '../../types/panorama'

const radians = (degrees: number) => (degrees * Math.PI) / 180
const directions = [
  ['Спереди', 0, 0],
  ['Сзади', 180, 0],
  ['Слева', -90, 0],
  ['Справа', 90, 0],
  ['Потолок', 0, 85],
  ['Пол', 0, -85],
] as const
type Targets = {
  character: HTMLElement
  speech: HTMLElement
  environment: HTMLElement[]
  hotspots: HTMLElement[]
}

export default function PanoramaViewer({
  room,
  restored,
  dialogue,
  voiceEnabled,
  onFallback,
  onOriginal,
  celebrating,
  skipIntro = false,
}: {
  room: PanoramaRoom
  restored: boolean
  dialogue: string
  voiceEnabled: boolean
  onFallback: (message: string) => void
  onOriginal: () => void
  celebrating: boolean
  skipIntro?: boolean
}) {
  const host = useRef<HTMLDivElement>(null),
    shell = useRef<HTMLDivElement>(null),
    viewer = useRef<Viewer | null>(null)
  const callbacks = useRef({ onFallback })
  callbacks.current = { onFallback }
  const quality = useVisualQuality(),
    qualityRef = useRef(quality)
  qualityRef.current = quality
  const [targets, setTargets] = useState<Targets | null>(null),
    [ready, setReady] = useState(false)
  const [started, setStarted] = useState(false)
  const [replay, setReplay] = useState(0),
    [speaking, setSpeaking] = useState(false),
    [feedback, setFeedback] = useState('')
  const [gyro, setGyro] = useState(false),
    [gyroSupported, setGyroSupported] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const previousPosition = useRef<{
    yaw: number
    pitch: number
    zoom: number
  } | null>(null)
  const positionRoom = useRef(room.id)
  const variant =
    room.variants.find((v) => v.width === (quality.light ? 2048 : 4096)) ??
    room.variants[0]
  const src = variant?.path
  useEffect(() => {
    if (!host.current || !src) return
    const container = host.current
    // A different room must use its own authored camera, even when this component is reused.
    if (positionRoom.current !== room.id) {
      previousPosition.current = null
      positionRoom.current = room.id
    }
    let disposed = false
    let failed = false
    let frame = 0
    let deadline: number | undefined
    let mountedViewer: Viewer | undefined
    setReady(false)
    setStarted(false)
    setTargets(null)
    const fail = () => {
      if (disposed || failed) return
      failed = true
      window.clearTimeout(deadline)
      callbacks.current.onFallback(
        'Панорама пока не открылась. Показываем оригинальную иллюстрацию.',
      )
    }
    const start = () => {
      if (
        disposed ||
        failed ||
        mountedViewer ||
        !container.clientWidth ||
        !container.clientHeight
      )
        return
      try {
        setStarted(true)
        const initial = previousPosition.current ?? {
          yaw: radians(room.initial.yaw),
          pitch: radians(room.initial.pitch),
          zoom: room.initial.zoom,
        }
        const instance = new Viewer({
          container,
          navbar: false,
          defaultYaw: initial.yaw,
          defaultPitch: initial.pitch,
          defaultZoomLvl:
            qualityRef.current.animate && !previousPosition.current
              ? Math.max(0, initial.zoom - 6)
              : initial.zoom,
          minFov: 40,
          maxFov: 100,
          moveInertia: qualityRef.current.reduced ? false : 0.75,
          keyboard: false,
          touchmoveTwoFingers: false,
          mousewheelCtrlKey: false,
          loadingTxt: '',
          canvasBackground: '#122b3b',
          rendererParameters: {
            antialias: !qualityRef.current.light,
            powerPreference: 'low-power',
          },
          plugins: [
            MarkersPlugin.withConfig({
              markers: [],
              clickEventOnMarker: false,
            }),
            GyroscopePlugin.withConfig({ roll: false, touchmove: true }),
          ],
        })
        mountedViewer = instance
        viewer.current = instance
        const v = instance
        v.renderer.setCustomRenderer((renderer) => {
          renderer.setPixelRatio(
            Math.min(devicePixelRatio, qualityRef.current.light ? 1 : 1.5),
          )
          return {
            render: (scene: Scene, camera: Camera) =>
              renderer.render(scene, camera),
          }
        })
        v.addEventListener('panorama-error', fail)
        v.addEventListener('position-updated', () => {
          if (!host.current || disposed) return
          const p = v.getPosition()
          host.current.dataset.yaw = String(p.yaw)
          host.current.dataset.pitch = String(p.pitch)
        })
        v.addEventListener('zoom-updated', () => {
          if (host.current) host.current.dataset.zoom = String(v.getZoomLevel())
        })
        v.addEventListener(
          'ready',
          () => {
            if (disposed || failed) return
            const plugin = v.getPlugin<MarkersPlugin>(MarkersPlugin)
            const target: Targets = {
              character: document.createElement('div'),
              speech: document.createElement('div'),
              environment: room.environment.map(() =>
                document.createElement('div'),
              ),
              hotspots: room.hotspots.map(() => document.createElement('div')),
            }
            const markers: MarkerConfig[] = [
              {
                id: 'resident',
                element: target.character,
                position: {
                  yaw: radians(room.character.yaw),
                  pitch: radians(room.character.pitch),
                },
                anchor: 'bottom center',
                size: {
                  width: room.character.width,
                  height: room.character.height,
                },
                scale: { zoom: [0.65, 1.4] },
                zIndex: 5,
              },
              {
                id: 'speech',
                element: target.speech,
                position: {
                  yaw: radians(room.character.yaw + 22),
                  pitch: radians(room.character.pitch + 34),
                },
                anchor: 'bottom center',
                size: { width: 300, height: 170 },
                scale: { zoom: [0.8, 1.15] },
                zIndex: 6,
              },
              ...room.environment.map((e, i) => ({
                id: `effect-${e.id}`,
                element: target.environment[i],
                position: { yaw: radians(e.yaw), pitch: radians(e.pitch) },
                size: { width: e.width, height: e.height },
                scale: { zoom: [0.7, 1.4] },
                zIndex: 2,
              })),
              ...room.hotspots.map((h, i) => ({
                id: `hotspot-${h.id}`,
                element: target.hotspots[i],
                position: { yaw: radians(h.yaw), pitch: radians(h.pitch) },
                size: { width: 48, height: 48 },
                zIndex: 7,
              })),
            ]
            markers.forEach((m) => plugin.addMarker(m))
            setTargets(target)
            window.clearTimeout(deadline)
            setReady(true)
            container.dataset.yaw = String(v.getPosition().yaw)
            container.dataset.pitch = String(v.getPosition().pitch)
            container.dataset.zoom = String(v.getZoomLevel())
            host.current?.querySelector('canvas')?.addEventListener(
              'webglcontextlost',
              (event) => {
                event.preventDefault()
                fail()
              },
              { once: true },
            )
            void v
              .getPlugin<GyroscopePlugin>(GyroscopePlugin)
              .isSupported()
              .then((supported) => {
                if (!disposed) setGyroSupported(supported)
              })
            if (!previousPosition.current && qualityRef.current.animate) {
              v.rotate({
                yaw: initial.yaw - radians(8),
                pitch: initial.pitch - radians(3),
              })
              void v.animate({
                yaw: initial.yaw,
                pitch: initial.pitch,
                zoom: initial.zoom,
                speed: 1600,
              })
            }
          },
          { once: true },
        )
        // Register listeners before loading the texture, including cached assets.
        void v
          .setPanorama(src, { transition: false })
          .then((loaded) => {
            if (disposed || failed) return
            if (!loaded) {
              fail()
              return
            }
            v.autoSize()
            v.needsUpdate()
          })
          .catch(fail)
      } catch {
        fail()
      }
    }
    const measure = () => {
      if (disposed || failed) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!container.clientWidth || !container.clientHeight) return
        if (!mountedViewer) start()
        else mountedViewer.autoSize()
      })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    deadline = window.setTimeout(fail, 25000)
    measure()
    return () => {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.clearTimeout(deadline)
      if (mountedViewer) {
        // PSV may already have destroyed its services after a failed WebGL startup.
        try {
          previousPosition.current = {
            ...mountedViewer.getPosition(),
            zoom: mountedViewer.getZoomLevel(),
          }
        } catch {
          previousPosition.current = null
        }
        try {
          mountedViewer.destroy()
        } catch {
          /* Already destroyed by PSV's failure path. */
        }
      }
      viewer.current = null
    }
  }, [src, room])
  useEffect(() => {
    const v = viewer.current
    if (!v) return
    v.setOption('moveInertia', quality.reduced ? false : 0.75)
    if (!quality.animate) void v.stopAnimation()
    const pause = () => {
      if (document.hidden) {
        void v.stopAnimation()
        v.getPlugin<GyroscopePlugin>(GyroscopePlugin).stop()
        setGyro(false)
      }
    }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [quality.animate, quality.reduced])
  useEffect(() => {
    if (!active) return
    const t = setTimeout(() => setActive(null), 2400)
    return () => clearTimeout(t)
  }, [active])
  function look(yaw: number, pitch: number) {
    const v = viewer.current
    if (!v) return
    if (quality.reduced) v.rotate({ yaw: radians(yaw), pitch: radians(pitch) })
    else
      void v.animate({ yaw: radians(yaw), pitch: radians(pitch), speed: 700 })
  }
  function replaySpeech() {
    setReplay((v) => v + 1)
    look(room.character.yaw, room.initial.pitch)
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await shell.current?.requestFullscreen()
    } catch {
      setFeedback('Полный экран недоступен на этом устройстве.')
    }
  }
  async function toggleGyro() {
    try {
      const g = viewer.current?.getPlugin<GyroscopePlugin>(GyroscopePlugin)
      if (!g) return
      if (g.isEnabled()) {
        g.stop()
        setGyro(false)
      } else {
        await g.start()
        setGyro(true)
      }
    } catch {
      setFeedback(
        'Датчик движения недоступен. Можно поворачивать комнату пальцем.',
      )
    }
  }
  return (
    <div
      ref={shell}
      className={`panorama-shell ${restored ? 'pano-awake' : 'pano-asleep'} ${quality.animate ? '' : 'pano-paused'} ${celebrating ? 'pano-restoring' : ''}`}
    >
      <div
        ref={host}
        className="panorama-viewer"
        data-ready={ready}
        data-projection="equirectangular"
        data-room={room.id}
        tabIndex={0}
        role="region"
        aria-label="Волшебная комната: осмотр на 360 градусов"
        onKeyDown={(e) => {
          const v = viewer.current
          if (!v) return
          const p = v.getPosition(),
            step = radians(15)
          if (
            ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
          ) {
            e.preventDefault()
            void v.stopAnimation()
            v.rotate({
              yaw:
                p.yaw +
                (e.key === 'ArrowLeft'
                  ? -step
                  : e.key === 'ArrowRight'
                    ? step
                    : 0),
              pitch: Math.max(
                -Math.PI / 2,
                Math.min(
                  Math.PI / 2,
                  p.pitch +
                    (e.key === 'ArrowUp'
                      ? step
                      : e.key === 'ArrowDown'
                        ? -step
                        : 0),
                ),
              ),
            })
          } else if (e.key === 'Home') {
            e.preventDefault()
            look(room.initial.yaw, room.initial.pitch)
          } else if (e.key === '+' || e.key === '=')
            v.zoom(Math.min(100, v.getZoomLevel() + 10))
          else if (e.key === '-') v.zoom(Math.max(0, v.getZoomLevel() - 10))
        }}
      />
      {started && (
        <CinematicPortal
          key={`${room.id}:${src}`}
          day={room.characterId}
          arrival
          ready={ready}
          skipIntro={skipIntro}
        />
      )}
      {ready && (
        <>
          <div className="panorama-hint">
            Потяни, чтобы оглядеться · двумя пальцами можно приблизить
          </div>
          <div className="panorama-toolbar" aria-label="Управление комнатой">
            <button
              onClick={() => look(room.initial.yaw, room.initial.pitch)}
              aria-label="Вернуть направление"
            >
              <RotateCcw size={18} />
            </button>
            <button
              onClick={() =>
                viewer.current?.zoom(
                  Math.min(100, (viewer.current?.getZoomLevel() ?? 0) + 10),
                )
              }
              aria-label="Приблизить"
            >
              <Plus size={18} />
            </button>
            <button
              onClick={() =>
                viewer.current?.zoom(
                  Math.max(0, (viewer.current?.getZoomLevel() ?? 0) - 10),
                )
              }
              aria-label="Отдалить"
            >
              <Minus size={18} />
            </button>
            <button onClick={() => void fullscreen()} aria-label="Полный экран">
              <Expand size={18} />
            </button>
            {gyroSupported && (
              <button
                onClick={() => void toggleGyro()}
                aria-label="Управлять движением телефона"
                aria-pressed={gyro}
              >
                <Compass size={18} />
              </button>
            )}
            <button onClick={replaySpeech} aria-label="Позвать героя">
              <Volume2 size={18} />
            </button>
            <details className="panorama-directions">
              <summary>Оглядеться</summary>
              <div>
                {directions.map(([label, yaw, pitch]) => (
                  <button
                    key={label}
                    onClick={(e) => {
                      look(yaw, pitch)
                      e.currentTarget
                        .closest('details')
                        ?.removeAttribute('open')
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </details>
            <button onClick={onOriginal} aria-label="Оригинальная иллюстрация">
              <ImageIcon size={18} />
            </button>
            <select
              aria-label="Качество панорамы"
              value={quality.quality}
              onChange={(e) =>
                quality.setQuality(e.target.value as 'auto' | 'light' | 'high')
              }
            >
              <option value="auto">Авто</option>
              <option value="light">Лёгкое</option>
              <option value="high">Высокое</option>
            </select>
          </div>
          <details className="panorama-art-note">
            <summary>Об этом домике</summary>
            <p>
              {room.provenance.startsWith('Procedural')
                ? 'Это обзорная 360° галерея с оригинальной иллюстрацией в волшебном окне, а не точная реконструкция домика.'
                : 'Новые стороны домика созданы по мотивам оригинальной иллюстрации. Оригинал тоже можно посмотреть.'}
            </p>
          </details>
        </>
      )}
      {targets && (
        <>
          {createPortal(
            <button
              className="pano-resident"
              onClick={replaySpeech}
              aria-label={`Поговорить с героем ${characters[room.characterId - 1].name}`}
            >
              <CharacterSprite
                day={room.characterId}
                mood={
                  celebrating
                    ? 'rewarding'
                    : speaking
                      ? 'speaking'
                      : restored
                        ? 'idle'
                        : 'waiting'
                }
              />
            </button>,
            targets.character,
          )}
          {createPortal(
            <div className="pano-speech">
              <Dialogue
                key={replay}
                text={dialogue}
                animated={quality.animate}
                voiceEnabled={voiceEnabled}
                onSpeakingChange={setSpeaking}
              />
            </div>,
            targets.speech,
          )}
          {room.environment.map((e, i) =>
            createPortal(
              <div
                className={`pano-world-effect pano-${e.kind} ${active === e.id ? 'effect-touched' : ''}`}
                aria-hidden="true"
              >
                {Array.from({ length: quality.light ? 7 : 15 }, (_, n) => (
                  <i
                    key={n}
                    style={
                      {
                        '--i': n,
                        left: `${(n * 31) % 100}%`,
                        animationDelay: `${-n * 0.7}s`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>,
              targets.environment[i],
              e.id,
            ),
          )}
          {room.hotspots.map((h, i) =>
            createPortal(
              <button
                className={`pano-hotspot ${active === h.id ? 'hotspot-touched' : ''}`}
                aria-label={h.label}
                onClick={() => {
                  setActive(h.id)
                  setFeedback('В домике стало ещё чуточку волшебнее!')
                  playMagicSound(h.kind === 'warmth' ? 'entrance' : 'candy')
                }}
              >
                ✧
              </button>,
              targets.hotspots[i],
              h.id,
            ),
          )}
        </>
      )}
      {celebrating && (
        <div className="pano-restoration-journey" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}
      {feedback && (
        <div
          className="panorama-feedback"
          role="status"
          onClick={() => setFeedback('')}
        >
          {feedback}
        </div>
      )}
    </div>
  )
}
