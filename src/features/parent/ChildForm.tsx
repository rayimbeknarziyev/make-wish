import { useState } from 'react'
import type { Child } from '../../types/domain'
import { rpc } from '../../services/adventure'
import { localDate } from '../../utils/calendar'
import { Notice } from '../../components/ui'
export default function ChildForm({
  child,
  saved,
}: {
  child?: Child
  saved: () => void
}) {
  const [name, setName] = useState(child?.name ?? ''),
    [start, setStart] = useState(
      child?.adventure_start_date ?? localDate(new Date(), 'Asia/Tashkent'),
    ),
    [timezone, setTimezone] = useState(child?.timezone ?? 'Asia/Tashkent'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function submit() {
    setBusy(true)
    setError('')
    try {
      new Intl.DateTimeFormat('ru', { timeZone: timezone }).format()
      if (child)
        await rpc('update_child', {
          p_child: child.id,
          p_name: name.trim(),
          p_start: start,
          p_timezone: timezone,
        })
      else
        await rpc('create_child', {
          p_name: name.trim(),
          p_start: start,
          p_timezone: timezone,
        })
      saved()
    } catch {
      setError(
        'Не удалось сохранить. Проверьте часовой пояс, подключение и применение SQL-настройки базы.',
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
        void submit()
      }}
    >
      <label>
        Имя ребёнка
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={60}
          autoComplete="off"
        />
      </label>
      <label>
        Дата начала приключения
        <input
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          required
        />
      </label>
      <p className="muted">
        Выберите удобный для вашей семьи день. В этот день откроется первый
        герой.
      </p>
      <label>
        Часовой пояс
        <input
          list="timezones"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          required
          maxLength={100}
        />
        <datalist id="timezones">
          {[
            'Asia/Tashkent',
            'Europe/Moscow',
            'Asia/Almaty',
            'Europe/Berlin',
            'America/New_York',
            'Australia/Sydney',
          ].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </datalist>
      </label>
      {error && <Notice>{error}</Notice>}
      <button className="gold-btn" disabled={busy}>
        {busy
          ? 'Сохраняем…'
          : child
            ? 'Сохранить изменения'
            : 'Создать приключение'}
      </button>
    </form>
  )
}
