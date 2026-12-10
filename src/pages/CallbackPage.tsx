import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Loading } from '../components/ui'
export default function CallbackPage() {
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error || !data.session) setFailed(true)
      else navigate('/admin', { replace: true })
    })
    return () => {
      active = false
    }
  }, [navigate])
  return failed ? (
    <main className="narrow panel">
      <h1>Ссылка больше не действует</h1>
      <p>Откройте последнее письмо на том устройстве, где начали вход.</p>
      <Link to="/login">Вернуться ко входу</Link>
    </main>
  ) : (
    <Loading />
  )
}
