import { useEffect, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { playMagicSound } from '../../lib/audio'
export default function Dialogue({
  text,
  animated = true,
  voiceEnabled = true,
  onSpeakingChange,
}: {
  text: string
  animated?: boolean
  voiceEnabled?: boolean
  onSpeakingChange?: (speaking: boolean) => void
}) {
  const [count, setCount] = useState(0),
    [voiceError, setVoiceError] = useState('')
  const [voiceMuted, setVoiceMuted] = useState(
    localStorage.getItem('voice-muted') === 'true',
  )
  useEffect(() => {
    const update = () =>
      setVoiceMuted(localStorage.getItem('voice-muted') === 'true')
    window.addEventListener('audio-preferences-change', update)
    return () => window.removeEventListener('audio-preferences-change', update)
  }, [])
  useEffect(() => {
    onSpeakingChange?.(count < text.length)
  }, [count, text.length, onSpeakingChange])
  useEffect(() => {
    if (animated) playMagicSound('dialogue')
    if (!animated || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCount(text.length)
      return
    }
    setCount(0)
    const id = setInterval(
      () => setCount((c) => Math.min(c + 2, text.length)),
      28,
    )
    return () => clearInterval(id)
  }, [text, animated])
  useEffect(
    () => () => {
      if ('speechSynthesis' in window) speechSynthesis.cancel()
    },
    [],
  )
  function speak() {
    if (!('speechSynthesis' in window)) {
      setVoiceError('На этом устройстве пока нельзя послушать историю.')
      return
    }
    const voice = speechSynthesis
      .getVoices()
      .find((v) => v.lang.startsWith('ru'))
    if (!voice) {
      setVoiceError('Русский голос недоступен. Историю можно прочитать.')
      return
    }
    speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'ru-RU'
    utterance.voice = voice
    utterance.rate = 0.9
    utterance.onstart = () => onSpeakingChange?.(true)
    utterance.onend = () => onSpeakingChange?.(false)
    speechSynthesis.speak(utterance)
  }
  return (
    <div className="speech-bubble">
      <p aria-hidden="true">
        {text.slice(0, count)}
        <span className="type-cursor">{count < text.length ? '▍' : ''}</span>
      </p>
      <span className="sr-only">{text}</span>
      <div className="speech-actions">
        {count < text.length && (
          <button className="text-btn" onClick={() => setCount(text.length)}>
            Показать сразу
          </button>
        )}
        {voiceEnabled && !voiceMuted && (
          <button className="text-btn" onClick={speak}>
            <Volume2 size={15} />
            Послушать
          </button>
        )}
      </div>
      {voiceError && <small role="status">{voiceError}</small>}
    </div>
  )
}
