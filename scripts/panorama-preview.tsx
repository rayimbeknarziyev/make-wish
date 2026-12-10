// Development-only art review harness. Vite does not copy this tool into dist.
import { createRoot } from 'react-dom/client'
import { StrictMode, useState } from 'react'
import PanoramaViewer from '../src/components/panorama/PanoramaViewer'
import manifest from '../src/data/panorama-manifest.json'
import type { PanoramaRoom } from '../src/types/panorama'
import '../src/styles/global.css'
import '../src/styles/cinematic.css'
function Preview() {
  const [error, setError] = useState(''),
    [restored, setRestored] = useState(
      new URLSearchParams(location.search).get('restored') !== '0',
    )
  const room = (manifest as PanoramaRoom[]).find(
    (r) =>
      r.characterId ===
        Number(new URLSearchParams(location.search).get('hero') || 1) &&
      r.roomNumber ===
        Number(new URLSearchParams(location.search).get('room') || 1),
  )!
  const [shown, setShown] = useState(
    !new URLSearchParams(location.search).has('deferred'),
  )
  return (
    <>
      <button
        style={{ position: 'fixed', zIndex: 200, top: 130, left: 12 }}
        onClick={() => setShown(true)}
      >
        Показать комнату
      </button>
      <main
        className="immersive-room has-panorama"
        style={
          shown
            ? undefined
            : {
                width: 0,
                height: 0,
                minHeight: 0,
                padding: 0,
                overflow: 'hidden',
              }
        }
      >
        <header className="scene-controls">
          <button onClick={() => history.back()}>К просмотру</button>
          <span>{room.title}</span>
          <button onClick={() => setRestored((v) => !v)}>
            Переключить свет
          </button>
        </header>
        {error ? (
          <div className="preview-fallback" role="status">
            {error}
          </div>
        ) : (
          <PanoramaViewer
            room={room}
            restored={restored}
            dialogue="Спасибо, маленький волшебник! Благодаря тебе мой домик снова сияет!"
            voiceEnabled={false}
            celebrating={false}
            onFallback={setError}
            onOriginal={() => setError('Оригинальная иллюстрация')}
          />
        )}
      </main>
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
)
