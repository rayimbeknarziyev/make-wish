import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { KeyRound, Mail, Star } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Notice } from '../components/ui'
const schema = z.object({
  email: z.email('Укажите корректный адрес почты'),
  password: z.string(),
})
type Fields = z.infer<typeof schema>
export default function AuthPage() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [message, setMessage] = useState('')
  const reset = pathname === '/reset-password',
    forgot = pathname === '/forgot-password',
    register = pathname === '/register'
  const {
    register: field,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: reset ? 'reset@example.invalid' : '',
      password: '',
    },
  })
  const title = reset
    ? 'Новый пароль'
    : forgot
      ? 'Вернём ключ от сказки'
      : register
        ? 'Создадим вашу сказку'
        : 'Вход для родителей'
  async function submit(values: Fields) {
    setMessage('')
    if ((register || reset) && values.password.length < 10) {
      setMessage('Пароль должен содержать не менее 10 символов.')
      return
    }
    try {
      const redirect = `${location.origin}/auth/callback`
      if (reset) {
        const { error } = await supabase.auth.updateUser({
          password: values.password,
        })
        if (error) throw error
        setMessage('Пароль сохранён. Теперь можно войти.')
        navigate('/login')
      } else if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(
          values.email,
          { redirectTo: `${location.origin}/reset-password` },
        )
        if (error) throw error
        setMessage(
          'Если такой адрес зарегистрирован, письмо со ссылкой уже в пути.',
        )
      } else if (register) {
        const { error } = await supabase.auth.signUp({
          ...values,
          options: { emailRedirectTo: redirect },
        })
        if (error) throw error
        setMessage(
          'Проверьте почту и подтвердите адрес, затем войдите в кабинет.',
        )
      } else {
        const { error } = await supabase.auth.signInWithPassword(values)
        if (error) throw error
        navigate('/admin')
      }
    } catch {
      setMessage(
        'Не удалось выполнить запрос. Проверьте данные, почту и подключение; попробуйте ещё раз.',
      )
    }
  }
  return (
    <main className="narrow auth-page">
      <div className="eyebrow">
        <Star size={15} /> ДЛЯ ТЕХ, КТО СОЗДАЁТ ЧУДЕСА
      </div>
      <h1>{title}</h1>
      <p className="muted">
        Вы придумываете добрые дела.
        <br />
        Мы превращаем их в волшебное приключение.
      </p>
      <form className="panel form-stack" onSubmit={handleSubmit(submit)}>
        {!reset && (
          <label>
            <span>
              <Mail size={16} /> Электронная почта
            </span>
            <input
              type="email"
              autoComplete="email"
              {...field('email')}
              required
            />
            {errors.email && (
              <small className="error-text">{errors.email.message}</small>
            )}
          </label>
        )}
        {!forgot && (
          <label>
            <span>
              <KeyRound size={16} /> Пароль
            </span>
            <input
              type="password"
              autoComplete={
                register || reset ? 'new-password' : 'current-password'
              }
              minLength={register || reset ? 10 : 1}
              {...field('password')}
              required
            />
          </label>
        )}
        {message && <Notice>{message}</Notice>}
        <button className="gold-btn" disabled={isSubmitting}>
          {isSubmitting
            ? 'Секундочку…'
            : reset
              ? 'Сохранить пароль'
              : forgot
                ? 'Получить письмо'
                : register
                  ? 'Создать аккаунт'
                  : 'Открыть кабинет'}
        </button>
        {!forgot && !reset && <Link to="/forgot-password">Забыли пароль?</Link>}
      </form>
      <p>
        {register ? 'Уже есть аккаунт? ' : 'Ещё не знакомы? '}
        <Link to={register ? '/login' : '/register'}>
          {register ? 'Войти' : 'Зарегистрироваться'}
        </Link>
      </p>
      <Link to="/pair" className="text-link">
        Подключить устройство ребёнка
      </Link>
    </main>
  )
}
