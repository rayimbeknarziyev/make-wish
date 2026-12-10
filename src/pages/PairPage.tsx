import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { WandSparkles } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { rpc } from '../services/adventure'
import { useAuth } from '../features/auth/AuthProvider'
import { Notice } from '../components/ui'
export default function PairPage() {
  const [code, setCode] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false)
  const { parent } = useAuth()
  const navigate = useNavigate()
  async function pair() {
    setBusy(true)
    setMessage('')
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session) {
        const { error } = await supabase.auth.signInAnonymously()
        if (error) throw error
      }
      const child = await rpc('redeem_pairing_code', { p_code: code })
      if (!child) {
        setMessage(
          'Код не подошёл, истёк или уже использован. Попросите новый код у родителя. После нескольких попыток нужно подождать 10 минут.',
        )
        return
      }
      navigate('/')
    } catch {
      setMessage(
        'Подключение не удалось. Проверьте интернет. Родитель также должен включить анонимный вход в настройках Supabase.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="narrow auth-page">
      <WandSparkles size={38} className="gold" />
      <h1>Ключик от твоей сказки</h1>
      <p className="muted">
        Попроси взрослого открыть «Устройства» в кабинете и создать код. Он
        действует 10 минут.
      </p>
      <form
        className="panel form-stack"
        onSubmit={(e) => {
          e.preventDefault()
          void pair()
        }}
      >
        <label>
          Волшебный код
          <input
            className="pair-code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="20 символов"
            autoComplete="one-time-code"
            maxLength={30}
            minLength={20}
            required
          />
        </label>
        {parent ? (
          <Notice>
            Сейчас открыт кабинет родителя. Подключите ребёнка в другом браузере
            или на его устройстве.
          </Notice>
        ) : (
          <button className="gold-btn" disabled={busy}>
            {busy ? 'Открываем дверь…' : 'Начать приключение'}
          </button>
        )}
        {message && <Notice>{message}</Notice>}
      </form>
      <Link to="/">К волшебной ёлке</Link>
    </main>
  )
}
