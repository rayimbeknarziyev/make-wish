import { useVisualQuality } from '../../hooks/useVisualQuality'
export interface SceneEnvironment {
  kind: string
  window?: { x: number; y: number; width: number; height: number }
  fireplace?: { x: number; y: number; width: number; height: number }
  glows: { x: number; y: number; size: number }[]
}
export default function RoomEnvironment({
  environment,
  restored,
  day,
  room,
}: {
  environment: SceneEnvironment
  restored: boolean
  day: number
  room: number
}) {
  const quality = useVisualQuality()
  return (
    <div
      className={`room-environment environment-${environment.kind} ${restored ? 'lights-awake' : 'lights-asleep'} ${quality.animate ? '' : 'environment-paused'}`}
      aria-hidden="true"
    >
      {restored && environment.fireplace && (
        <div
          className="fireplace-glow"
          style={{
            left: `${environment.fireplace.x}%`,
            top: `${environment.fireplace.y}%`,
            width: `${environment.fireplace.width}%`,
            height: `${environment.fireplace.height}%`,
          }}
        >
          <i />
          <i />
          <i />
        </div>
      )}
      {restored &&
        environment.glows.map((light, i) => (
          <div
            className="scene-light-pool"
            key={i}
            style={{
              left: `${light.x}%`,
              top: `${light.y}%`,
              width: `${light.size}%`,
            }}
          />
        ))}
      {restored &&
        room === 1 &&
        [1, 2, 11, 17, 24, 29, 31].includes(day) &&
        environment.window && (
          <div
            className="window-snowfall"
            style={{
              left: `${environment.window.x - 16}%`,
              top: `${environment.window.y - 12}%`,
              width: `${environment.window.width}%`,
              height: `${environment.window.height}%`,
            }}
          >
            {Array.from({ length: quality.light ? 7 : 14 }, (_, i) => (
              <i
                key={i}
                style={{ left: `${i * 9}%`, animationDelay: `${-i * 0.6}s` }}
              />
            ))}
          </div>
        )}
      <div className={`environment-motes motes-${environment.kind}`}>
        {Array.from({ length: quality.particles }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 37 + 13) % 100}%`,
              top: `${(i * 31 + 7) % 100}%`,
              animationDelay: `${-i * 0.8}s`,
              animationDuration: `${6 + (i % 5)}s`,
            }}
          />
        ))}
      </div>
      {['water', 'rainbow'].includes(environment.kind) && (
        <div className="room-water-reflection" />
      )}
      {!restored && (
        <>
          <div className="scene-mist mist-one" />
          <div className="scene-mist mist-two" />
        </>
      )}
    </div>
  )
}
