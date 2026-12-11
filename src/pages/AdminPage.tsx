import EnhancedImage from '../components/EnhancedImage'
import StoryGate from '../features/story/StoryGate'
import { useEconomy } from '../hooks/useEconomy'
import { economyError } from '../services/economy'
import { useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  ClipboardList,
  Home,
  LogOut,
  Pencil,
  Plus,
  Settings2,
  ShieldCheck,
  Smartphone,
  UnlockKeyhole,
  Star,
  Users,
  X,
} from 'lucide-react'
import { useAdventure, useChildren } from '../hooks/useAdventure'
import { rpc } from '../services/adventure'
import { supabase } from '../lib/supabase'
import { characters } from '../data/characters'
import { rooms } from '../data/room-manifest'
import assets from '../data/asset-status.json'
import { unlockDate } from '../utils/calendar'
import { Dialog, Loading, Notice } from '../components/ui'
import ChildForm from '../features/parent/ChildForm'
import MissionEditor from '../features/parent/MissionEditor'
import type { Mission } from '../types/domain'
type Action =
  'approve_mission' | 'reverse_approval' | 'unlock_day' | 'reset_progress'
export default function AdminPage() {
  const children = useChildren(),
    cache = useQueryClient(),
    navigate = useNavigate(),
    { pathname } = useLocation()
  const [selected, setSelected] = useState(''),
    [create, setCreate] = useState(false),
    [editChild, setEditChild] = useState(false),
    [editing, setEditing] = useState<Mission | null>(null),
    [filter, setFilter] = useState('all'),
    [notification, setNotification] = useState(''),
    [code, setCode] = useState(''),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState<{ action: Action; day?: number } | null>(
      null,
    )
  const childId = selected || children.data?.[0]?.id
  const economy = useEconomy(childId)
  const query = useAdventure(childId),
    state = query.data
  const devices = useQuery({
    queryKey: ['devices', childId],
    queryFn: () => rpc('list_devices', { p_child: childId! }),
    enabled: !!childId && pathname === '/admin/devices',
  })
  async function refresh() {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['children'] }),
      cache.invalidateQueries({ queryKey: ['adventure'] }),
      cache.invalidateQueries({ queryKey: ['devices'] }),
      cache.invalidateQueries({ queryKey: ['economy'] }),
    ])
  }
  async function act(action: Action, day?: number) {
    if (!childId || busy) return
    setBusy(true)
    try {
      if (action === 'reset_progress') await rpc(action, { p_child: childId })
      else await rpc(action, { p_child: childId, p_day: day! })
      setNotification(
        action === 'approve_mission'
          ? 'Готово! Звезда и свет в комнатах уже отправились к ребёнку.'
          : action === 'unlock_day'
            ? `${characters[day! - 1].name}: миссия открыта для ${state?.child.name}. Можно выполнить сегодня.`
            : 'Изменения сохранены.',
      )
      setConfirm(null)
      await refresh()
    } catch (error) {
      setNotification(economyError(error))
    } finally {
      setBusy(false)
    }
  }
  async function pairCode() {
    if (!childId) return
    setBusy(true)
    try {
      setCode(await rpc('generate_pairing_code', { p_child: childId }))
    } catch {
      setNotification('Не удалось создать код. Попробуйте позже.')
    } finally {
      setBusy(false)
    }
  }
  async function revoke(id: string) {
    setBusy(true)
    try {
      await rpc('revoke_device', { p_device: id })
      await refresh()
      setNotification('Устройство отключено.')
    } catch {
      setNotification('Не удалось отключить устройство.')
    } finally {
      setBusy(false)
    }
  }
  async function saveSettings(form: HTMLFormElement) {
    if (!childId) return
    const data = new FormData(form)
    setBusy(true)
    try {
      await rpc('save_settings', {
        p_child: childId,
        p_music: data.has('music'),
        p_sound: data.has('sound'),
        p_animations: data.has('animations'),
        p_voice: data.has('voice'),
      })
      await refresh()
      setNotification(
        'Настройки сохранены. Звук включается на устройстве ребёнка нажатием кнопки.',
      )
    } catch {
      setNotification('Не удалось сохранить настройки.')
    } finally {
      setBusy(false)
    }
  }
  if (children.isLoading) return <Loading />
  const tab = pathname.split('/')[2] || 'overview'
  const pending =
    state?.missions.filter((m) => m.status === 'pending').length ?? 0
  const locked =
    state?.missions.filter((m) => !state.unlocked_days.includes(m.day)) ?? []
  const available =
    state?.missions.filter(
      (m) => state.unlocked_days.includes(m.day) && m.status !== 'completed',
    ) ?? []
  const nextLocked = locked[0]
  const visible =
    state?.missions.filter(
      (m) =>
        filter === 'all' ||
        (filter === 'locked'
          ? !state.unlocked_days.includes(m.day)
          : filter === 'available'
            ? state.unlocked_days.includes(m.day) && m.status === 'not_started'
            : m.status === filter),
    ) ?? []
  return (
    <main className="admin-page">
      <div className="admin-top">
        <div>
          <div className="eyebrow">
            <ShieldCheck size={15} /> ЗДЕСЬ РОЖДАЁТСЯ СКАЗКА
          </div>
          <h1>Кабинет родителя</h1>
          <p className="muted">
            Маленькие дела ребёнка. Большая радость для всей семьи.
          </p>
        </div>
        <button
          className="text-btn"
          onClick={() =>
            void supabase.auth.signOut().then(() => navigate('/login'))
          }
        >
          <LogOut size={17} />
          Выйти
        </button>
      </div>
      <nav className="admin-nav">
        <Link to={`/admin/gifts${childId ? `?child=${childId}` : ''}`}>
          Подарки
        </Link>
        <Link to={`/admin/gift-orders${childId ? `?child=${childId}` : ''}`}>
          Выбранные подарки{' '}
          {economy.data?.notifications.some((n) => !n.read_at) && (
            <b className="notification-badge">
              {economy.data.notifications.filter((n) => !n.read_at).length}
            </b>
          )}
        </Link>
        <Link to={`/admin/rewards${childId ? `?child=${childId}` : ''}`}>
          Конфетки
        </Link>
        {[
          { path: '/admin', label: 'Обзор', icon: Home },
          { path: '/admin/children', label: 'Дети', icon: Users },
          { path: '/admin/missions', label: 'Задания', icon: ClipboardList },
          { path: '/admin/devices', label: 'Устройства', icon: Smartphone },
          { path: '/admin/settings', label: 'Настройки', icon: Settings2 },
        ].map((n) => (
          <NavLink end key={n.path} to={n.path}>
            <n.icon size={17} />
            {n.label}
          </NavLink>
        ))}
      </nav>
      {notification && (
        <Notice>
          {notification}
          <button
            className="text-btn"
            onClick={() => setNotification('')}
            aria-label="Закрыть сообщение"
          >
            <X size={16} />
          </button>
        </Notice>
      )}
      {children.error && (
        <Notice>
          Не удалось загрузить профили. Убедитесь, что миграция применена, и
          повторите запрос.
          <button onClick={() => void children.refetch()}>Повторить</button>
        </Notice>
      )}
      <div className="admin-toolbar">
        <label>
          Приключение
          <select
            value={childId ?? ''}
            onChange={(e) => {
              setSelected(e.target.value)
              setCode('')
              setNotification('')
            }}
          >
            <option value="" disabled>
              Выберите ребёнка
            </option>
            {children.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button className="outline-btn" onClick={() => setCreate(true)}>
          <Plus size={17} />
          Добавить ребёнка
        </button>
      </div>
      {!childId && !children.error && (
        <section className="empty-state panel">
          <Star size={42} className="gold" />
          <h2>У каждой сказки есть свой герой</h2>
          <p>
            Создайте профиль ребёнка, выберите день начала и придумайте первые
            добрые дела.
          </p>
          <button className="gold-btn" onClick={() => setCreate(true)}>
            Создать первое приключение
          </button>
        </section>
      )}
      {query.isLoading && childId && <Loading />}
      {query.error && (
        <Notice>
          Не удалось открыть приключение. Проверьте настройку базы и
          подключение.
        </Notice>
      )}
      {state && (
        <>
          <StoryGate key={state.child.id} state={state} preview />
          {tab === 'children' ? (
            <section className="panel">
              <h2>{state.child.name}</h2>
              <p>
                Начало: {state.child.adventure_start_date} ·{' '}
                {state.child.timezone}
              </p>
              <button
                className="outline-btn"
                onClick={() => setEditChild(true)}
              >
                <Pencil size={16} />
                Изменить профиль
              </button>
            </section>
          ) : tab === 'devices' ? (
            <section className="panel form-stack">
              <h2>Ключик для устройства ребёнка</h2>
              <p>
                Создайте одноразовый код и введите его на странице «Подключить
                устройство» на планшете или телефоне ребёнка.
              </p>
              <button
                className="gold-btn"
                disabled={busy}
                onClick={() => void pairCode()}
              >
                Создать код на 10 минут
              </button>
              {code && (
                <div className="pairing-result">
                  <output>{code.match(/.{1,5}/g)?.join(' ')}</output>
                  <p>
                    Код действует 10 минут и используется один раз. Новый код
                    заменяет предыдущий.
                  </p>
                  <button
                    onClick={() =>
                      void navigator.clipboard.writeText(code).then(
                        () => setNotification('Код скопирован.'),
                        () =>
                          setNotification(
                            'Не удалось скопировать. Выделите код вручную.',
                          ),
                      )
                    }
                  >
                    Скопировать
                  </button>
                </div>
              )}
              <h3>Подключённые устройства</h3>
              {devices.isLoading && <Loading />}
              {devices.error && (
                <Notice>
                  Список устройств недоступен. Попробуйте обновить страницу.
                </Notice>
              )}
              {devices.data?.length === 0 && <p>Пока ни одного устройства.</p>}
              {devices.data?.map((d, i) => (
                <div className="device-row" key={d.id}>
                  <Smartphone />
                  <span>
                    Устройство {i + 1}
                    <small>
                      {new Date(d.created_at).toLocaleString('ru-RU')} ·{' '}
                      {d.revoked_at ? 'Отключено' : 'Подключено'}
                    </small>
                  </span>
                  {!d.revoked_at && (
                    <button
                      className="outline-btn"
                      disabled={busy}
                      onClick={() => void revoke(d.id)}
                    >
                      Отключить
                    </button>
                  )}
                </div>
              ))}
            </section>
          ) : tab === 'settings' ? (
            <section className="settings-grid">
              <div className="panel">
                <h2>Профиль и календарь</h2>
                <ChildForm
                  key={state.child.id}
                  child={state.child}
                  saved={() => {
                    void refresh()
                    setNotification('Профиль сохранён.')
                  }}
                />
              </div>
              <div className="panel">
                <h2>Звук и движение</h2>
                <form
                  key={state.child.id + JSON.stringify(state.settings)}
                  className="form-stack"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void saveSettings(e.currentTarget)
                  }}
                >
                  {[
                    {
                      key: 'music',
                      label: 'Музыка',
                      value: state.settings.music_enabled,
                    },
                    {
                      key: 'sound',
                      label: 'Звуки волшебства',
                      value: state.settings.sound_effects_enabled,
                    },
                    {
                      key: 'animations',
                      label: 'Анимации',
                      value: state.settings.animations_enabled,
                    },
                    {
                      key: 'voice',
                      label: 'Предлагать озвучку',
                      value: state.settings.voice_enabled,
                    },
                  ].map((s) => (
                    <label className="checkbox" key={s.key}>
                      <input
                        name={s.key}
                        type="checkbox"
                        defaultChecked={s.value}
                      />
                      {s.label}
                    </label>
                  ))}
                  <button className="gold-btn" disabled={busy}>
                    Сохранить настройки
                  </button>
                </form>
                <hr />
                <h3>Начать заново</h3>
                <p className="muted">
                  Сброс уберёт подтверждения и ручные открытия только у
                  выбранного ребёнка. Тексты заданий сохранятся.
                </p>
                <button
                  className="danger-btn"
                  onClick={() => setConfirm({ action: 'reset_progress' })}
                >
                  Сбросить прогресс
                </button>
              </div>
            </section>
          ) : (
            <>
              <div className="stats-grid">
                {[
                  { label: 'Всего заданий', value: 31 },
                  { label: 'Выполнено', value: state.completed },
                  { label: 'Ждут подтверждения', value: pending },
                  { label: 'Осталось', value: 31 - state.completed },
                  { label: 'Собрано звёзд', value: state.completed },
                ].map((s) => (
                  <div className="panel stat" key={s.label}>
                    <span>{s.label}</span>
                    <strong>{s.value}</strong>
                  </div>
                ))}
              </div>
              <section
                className="panel mission-unlocks"
                aria-labelledby="mission-unlocks-title"
              >
                <div>
                  <div className="eyebrow">
                    <UnlockKeyhole size={16} /> БОЛЬШЕ ВОЛШЕБСТВА СЕГОДНЯ
                  </div>
                  <h2 id="mission-unlocks-title">
                    Открывайте героев в своём темпе
                  </h2>
                  <p>
                    По календарю открывается один герой в день. Вы можете
                    открыть несколько дополнительных миссий сегодня — по одной
                    или выбрать героя в списке ниже.
                  </p>
                  <p className="muted">
                    Доступны:{' '}
                    {available.length
                      ? available
                          .map((m) => characters[m.day - 1].name)
                          .join(', ')
                      : 'нет незавершённых миссий'}{' '}
                    · Закрыто: {locked.length}
                  </p>
                </div>
                <div className="unlock-next">
                  {nextLocked ? (
                    <>
                      <span>
                        Следующий: {characters[nextLocked.day - 1].name} · День{' '}
                        {nextLocked.day}
                      </span>
                      <button
                        className="gold-btn"
                        disabled={busy || query.isFetching}
                        onClick={() => void act('unlock_day', nextLocked.day)}
                      >
                        <UnlockKeyhole size={17} /> Открыть следующего героя
                      </button>
                      <small className="muted">
                        Миссия станет доступна сразу. Выполнение подтверждается
                        отдельно.
                      </small>
                    </>
                  ) : (
                    <strong className="gold">Все герои уже открыты</strong>
                  )}
                </div>
              </section>
              <div className="section-toolbar">
                <h2>
                  {tab === 'overview'
                    ? 'Дела, из которых складывается чудо'
                    : 'Все истории и задания'}
                </h2>
                <label>
                  Показать
                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="all">Все задания</option>
                    <option value="pending">Ждут подтверждения</option>
                    <option value="completed">Выполнены</option>
                    <option value="available">Доступны</option>
                    <option value="locked">Закрыты</option>
                  </select>
                </label>
              </div>
              <div className="mission-list">
                {visible.length === 0 && (
                  <Notice>Таких заданий пока нет.</Notice>
                )}
                {visible.map((m) => {
                  const c = characters[m.day - 1],
                    unlocked = state.unlocked_days.includes(m.day)
                  return (
                    <article className="panel admin-mission" key={m.day}>
                      <div
                        className="admin-portrait"
                        style={{ background: c.secondary }}
                      >
                        {assets.ready ? (
                          <EnhancedImage
                            src={c.portrait}
                            alt=""
                            loading="lazy"
                          />
                        ) : (
                          <span>{m.day}</span>
                        )}
                      </div>
                      <div className="mission-body">
                        <div className="mission-meta">
                          <span>
                            День {m.day} ·{' '}
                            {unlockDate(
                              state.child.adventure_start_date,
                              m.day,
                            )}
                          </span>
                          <span className={`status-pill ${m.status}`}>
                            {m.status === 'completed'
                              ? 'Выполнено'
                              : m.status === 'pending'
                                ? 'Ждёт подтверждения'
                                : unlocked
                                  ? 'Доступно'
                                  : 'Закрыто'}
                          </span>
                        </div>
                        {m.manual_unlock && (
                          <small className="manual-unlock-label">
                            <UnlockKeyhole size={13} /> Открыто родителем
                          </small>
                        )}
                        <h3>{c.name}</h3>
                        <p>{m.mission_text}</p>
                        <details>
                          <summary>Диалог и комнаты</summary>
                          <p>{m.dialogue_text}</p>
                          <p>Благодарность: {m.thank_you_text}</p>
                          <div className="admin-room-thumbs">
                            {rooms[m.day - 1].rooms.map((r, i) => (
                              <div key={r.number}>
                                {assets.ready && (
                                  <EnhancedImage
                                    src={r.path}
                                    alt={m.room_titles[i]}
                                    loading="lazy"
                                  />
                                )}
                                <span>{m.room_titles[i]}</span>
                              </div>
                            ))}
                          </div>
                        </details>
                        <div className="mission-actions">
                          <button
                            className="text-btn"
                            onClick={() => setEditing(m)}
                          >
                            <Pencil size={15} />
                            Изменить
                          </button>
                          <Link
                            className="text-link"
                            to={`/adventure/${m.day}?child=${state.child.id}`}
                          >
                            Просмотр
                          </Link>
                          {m.status === 'completed' ? (
                            <button
                              className="outline-btn"
                              disabled={busy}
                              onClick={() =>
                                setConfirm({
                                  action: 'reverse_approval',
                                  day: m.day,
                                })
                              }
                            >
                              Отменить подтверждение
                            </button>
                          ) : unlocked ? (
                            <button
                              className="gold-btn"
                              disabled={busy}
                              onClick={() => void act('approve_mission', m.day)}
                            >
                              <Check size={16} />
                              Подтвердить выполнение
                            </button>
                          ) : (
                            <button
                              className="outline-btn"
                              disabled={busy || query.isFetching}
                              onClick={() => void act('unlock_day', m.day)}
                            >
                              Открыть миссию
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </>
      )}
      {create && (
        <Dialog
          title="Новое семейное приключение"
          close={() => setCreate(false)}
        >
          <ChildForm
            saved={() => {
              setCreate(false)
              void refresh()
            }}
          />
        </Dialog>
      )}
      {editChild && state && (
        <Dialog
          title="Профиль маленького героя"
          close={() => setEditChild(false)}
        >
          <ChildForm
            child={state.child}
            saved={() => {
              setEditChild(false)
              void refresh()
            }}
          />
        </Dialog>
      )}
      {editing && childId && (
        <Dialog
          title={`История: ${characters[editing.day - 1].name}`}
          close={() => setEditing(null)}
        >
          <MissionEditor
            childId={childId}
            mission={editing}
            saved={() => {
              setEditing(null)
              void refresh()
            }}
          />
        </Dialog>
      )}
      {confirm && (
        <Dialog
          title={
            confirm.action === 'reset_progress'
              ? 'Начать приключение заново?'
              : 'Отменить подтверждение?'
          }
          close={() => setConfirm(null)}
        >
          <p>
            {confirm.action === 'reset_progress'
              ? `Все 31 задания для ${state?.child.name} снова станут невыполненными. Собранные звёзды и ручные открытия будут сброшены.`
              : 'Звезда исчезнет, а три комнаты снова будут ждать света.'}
          </p>
          <div className="button-row">
            <button
              className="danger-btn"
              disabled={busy}
              onClick={() => void act(confirm.action, confirm.day)}
            >
              Да, подтверждаю
            </button>
            <button className="outline-btn" onClick={() => setConfirm(null)}>
              Оставить как есть
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
