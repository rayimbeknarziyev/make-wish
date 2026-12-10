import { useState } from 'react'
import type { Mission } from '../../types/domain'
import { rpc } from '../../services/adventure'
import { Notice } from '../../components/ui'
export default function MissionEditor({
  childId,
  mission,
  saved,
}: {
  childId: string
  mission: Mission
  saved: () => void
}) {
  const [text, setText] = useState(mission.mission_text),
    [dialogue, setDialogue] = useState(mission.dialogue_text),
    [thanks, setThanks] = useState(mission.thank_you_text),
    [titles, setTitles] = useState(mission.room_titles),
    [messages, setMessages] = useState(mission.room_messages),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try {
      await rpc('edit_mission', {
        p_child: childId,
        p_day: mission.day,
        p_mission: text,
        p_dialogue: dialogue,
        p_thanks: thanks,
        p_titles: titles,
        p_messages: messages,
      })
      saved()
    } catch {
      setError(
        'Сохранить не получилось. Проверьте подключение и повторите попытку.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <label>
        Доброе дело
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          required
          maxLength={2000}
        />
      </label>
      <p className="muted">
        Выбирайте посильные дела: рисунок, уборка игрушек, чтение вместе.
        Ребёнок всегда может попросить помощи.
      </p>
      <label>
        Слова героя
        <textarea
          value={dialogue}
          onChange={(e) => setDialogue(e.target.value)}
          required
          maxLength={4000}
        />
      </label>
      <label>
        Благодарность после подтверждения
        <textarea
          value={thanks}
          onChange={(e) => setThanks(e.target.value)}
          required
          maxLength={4000}
        />
      </label>
      {[0, 1, 2].map((i) => (
        <fieldset key={i}>
          <legend>Комната {i + 1}</legend>
          <label>
            Название
            <input
              value={titles[i] ?? ''}
              onChange={(e) =>
                setTitles(titles.map((t, j) => (j === i ? e.target.value : t)))
              }
              maxLength={100}
              required
            />
          </label>
          <label>
            Сообщение после восстановления
            <input
              value={messages[i] ?? ''}
              onChange={(e) =>
                setMessages(
                  messages.map((m, j) => (j === i ? e.target.value : m)),
                )
              }
              maxLength={500}
            />
          </label>
        </fieldset>
      ))}
      {error && <Notice>{error}</Notice>}
      <button className="gold-btn" disabled={busy}>
        {busy ? 'Сохраняем…' : 'Сохранить историю'}
      </button>
    </form>
  )
}
