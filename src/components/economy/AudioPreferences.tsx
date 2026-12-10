import { useState } from 'react'
import { Volume2 } from 'lucide-react'
import {
  useVisualQuality,
  type VisualQuality,
} from '../../hooks/useVisualQuality'
export default function AudioPreferences() {
  const [voice, setVoice] = useState(
      localStorage.getItem('voice-muted') !== 'true',
    ),
    quality = useVisualQuality()
  return (
    <details className="child-audio-preferences">
      <summary>
        <Volume2 size={17} />
        Голос и движение
      </summary>
      <div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={voice}
            onChange={(e) => {
              setVoice(e.target.checked)
              localStorage.setItem('voice-muted', String(!e.target.checked))
              window.dispatchEvent(new Event('audio-preferences-change'))
            }}
          />
          Предлагать озвучку героя
        </label>
        <label>
          Качество эффектов
          <select
            value={quality.quality}
            onChange={(e) =>
              quality.setQuality(e.target.value as VisualQuality)
            }
          >
            <option value="auto">Автоматически</option>
            <option value="light">Лёгкие эффекты</option>
            <option value="high">Высокая детализация</option>
          </select>
        </label>
        <small>
          Голос включается только нажатием «Послушать». Музыка и звуки
          регулируются отдельно вверху.
        </small>
      </div>
    </details>
  )
}
