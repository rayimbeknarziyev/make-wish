import { useState } from 'react'
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom'
import { Bell, Gift as GiftIcon, Plus, ShieldCheck } from 'lucide-react'
import { useChildren } from '../hooks/useAdventure'
import { useEconomy } from '../hooks/useEconomy'
import { Dialog, Loading, Notice } from '../components/ui'
import CandyBalanceCounter from '../components/economy/CandyBalanceCounter'
import GiftImage from '../components/economy/GiftImage'
import GiftEditor from '../features/shop/GiftEditor'
import GiftOrderManager from '../features/shop/GiftOrderManager'
import RewardSettingsForm from '../features/shop/RewardSettingsForm'
import { giftBudget, priceAnalysis } from '../utils/candy-calculator'
import type { Gift } from '../types/economy'
import { rpc } from '../services/adventure'
import { economyError } from '../services/economy'
export default function ParentEconomyPage() {
  const children = useChildren(),
    [params, setParams] = useSearchParams(),
    childId = params.get('child') || children.data?.[0]?.id,
    query = useEconomy(childId),
    { pathname } = useLocation(),
    [editor, setEditor] = useState<Gift | 'new' | null>(null),
    [message, setMessage] = useState('')
  if (children.isLoading || query.isLoading) return <Loading />
  const state = query.data,
    suffix = childId ? `?child=${childId}` : '',
    rewards = pathname === '/admin/rewards',
    orders = pathname === '/admin/gift-orders'
  async function markRead() {
    if (!childId) return
    try {
      await rpc('read_parent_notifications', { p_child: childId })
      await query.refetch()
    } catch (e) {
      setMessage(economyError(e))
    }
  }
  const budget = state ? giftBudget(state.wallet, state.gifts) : null,
    unread = state?.notifications.filter((n) => !n.read_at) ?? []
  return (
    <main className="admin-page parent-economy-page">
      <div className="admin-top">
        <div>
          <span className="eyebrow">
            <ShieldCheck size={16} />
            СЕМЕЙНЫЕ ЧУДЕСА ПОД ВАШИМ КОНТРОЛЕМ
          </span>
          <h1>
            {rewards
              ? 'Волшебные конфетки'
              : orders
                ? 'Выбранные подарки'
                : 'Магазин подарков'}
          </h1>
        </div>
        {state && <CandyBalanceCounter balance={state.wallet.balance} />}
      </div>
      <nav className="admin-nav">
        <Link to="/admin">Задания и дети</Link>
        <NavLink to={`/admin/gifts${suffix}`}>Управление подарками</NavLink>
        <NavLink to={`/admin/gift-orders${suffix}`}>
          Выбранные подарки{' '}
          {unread.filter((n) => n.notification_type === 'gift_selected')
            .length > 0 && (
            <b className="notification-badge">
              {
                unread.filter((n) => n.notification_type === 'gift_selected')
                  .length
              }
            </b>
          )}
        </NavLink>
        <NavLink to={`/admin/rewards${suffix}`}>Волшебные конфетки</NavLink>
        {state && <Link to={`/shop${suffix}`}>Просмотр лавки</Link>}
      </nav>
      <label className="economy-child-picker">
        Приключение
        <select
          value={childId ?? ''}
          onChange={(e) => {
            setParams({ child: e.target.value })
            setEditor(null)
          }}
        >
          {children.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {message && <Notice>{message}</Notice>}
      {query.error && (
        <Notice>
          Не удалось открыть семейную лавку. Проверьте подключение и настройку
          базы.
        </Notice>
      )}
      {!childId && (
        <div className="empty-state panel">
          <h2>Сначала создайте приключение ребёнка</h2>
          <Link className="gold-btn" to="/admin/children">
            К профилям детей
          </Link>
        </div>
      )}
      {state && (
        <>
          {unread.length > 0 && (
            <section className="parent-gift-notifications panel">
              <div className="section-toolbar">
                <h2>
                  <Bell size={20} />
                  Новые семейные чудеса
                </h2>
                <button className="text-btn" onClick={() => void markRead()}>
                  Отметить прочитанными
                </button>
              </div>
              {unread.map((n) => (
                <p key={n.id}>
                  {n.notification_type === 'gift_selected'
                    ? `${state.child.name} выбрал подарок: ${state.redemptions.find((r) => r.id === n.related_redemption_id)?.gift_name_snapshot ?? 'Семейное чудо'}.`
                    : `Цена подарка «${state.gifts.find((g) => g.id === n.gift_id)?.name ?? 'Подарок'}» стала недостижимой. Можно изменить цену или оставить ребёнку выбор.`}
                </p>
              ))}
            </section>
          )}
          {rewards ? (
            <section className="settings-grid">
              <div className="panel">
                <h2>Будущие награды и праздник</h2>
                <RewardSettingsForm
                  key={
                    JSON.stringify(state.settings) +
                    JSON.stringify(state.overrides)
                  }
                  state={state}
                  saved={() => {
                    void query.refetch()
                    setMessage(
                      'Будущие награды сохранены. История не пересчитана.',
                    )
                  }}
                />
              </div>
              <div className="panel">
                <h2>Подробная история конфеток</h2>
                <p>
                  Доступно: {state.wallet.balance} · получено с отменами:{' '}
                  {state.wallet.earned} · потрачено с возвратами:{' '}
                  {state.wallet.spent}
                </p>
                <div className="parent-ledger">
                  {state.transactions.length === 0 ? (
                    <p>Наград пока нет.</p>
                  ) : (
                    state.transactions.map((t) => (
                      <div key={t.id}>
                        <span>
                          {t.description}
                          <small>
                            {new Date(t.created_at).toLocaleString('ru-RU')}
                          </small>
                        </span>
                        <strong>
                          {t.signed_amount > 0 ? '+' : ''}
                          {t.signed_amount}
                        </strong>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          ) : orders ? (
            <section className="parent-orders">
              {state.redemptions.length === 0 ? (
                <div className="empty-state panel">
                  <GiftIcon size={40} />
                  <h2>Здесь появятся выбранные подарки</h2>
                  <p>Выбор ребёнка придёт сразу через Realtime.</p>
                </div>
              ) : (
                state.redemptions.map((order) => {
                  const fulfillment = state.fulfillment.find(
                    (f) => f.redemption_id === order.id,
                  )
                  return fulfillment ? (
                    <GiftOrderManager
                      key={
                        order.id +
                        fulfillment.private_status +
                        order.public_status
                      }
                      order={order}
                      fulfillment={fulfillment}
                      childName={state.child.name}
                      refresh={query.refetch}
                    />
                  ) : null
                })
              )}
            </section>
          ) : (
            <>
              <section className="gift-budget-panel panel">
                <h2>План семейной лавки</h2>
                <div className="wallet-stats">
                  <span>
                    Стоимость доступных подарков
                    <strong>
                      {budget?.unlimited ? 'От ' + budget.total : budget?.total}
                    </strong>
                  </span>
                  <span>
                    Сейчас в кошельке<strong>{state.wallet.balance}</strong>
                  </span>
                  <span>
                    Ещё можно получить
                    <strong>
                      {state.wallet.future.reduce(
                        (sum, r) => sum + r.amount,
                        0,
                      )}
                    </strong>
                  </span>
                  <span>
                    Максимально накопить<strong>{budget?.maximum}</strong>
                  </span>
                </div>
                <p>
                  {budget?.choiceRequired
                    ? 'Ребёнку нужно будет выбрать между подарками. Это допустимо: каждый подарок проверяется отдельно.'
                    : 'При текущих настройках можно накопить на все доступные подарки.'}
                  {budget?.unlimited
                    ? ' В лавке есть повторяемый подарок без ограничения количества.'
                    : ''}
                </p>
              </section>
              <div className="section-toolbar">
                <h2>Подарки для {state.child.name}</h2>
                <button className="gold-btn" onClick={() => setEditor('new')}>
                  <Plus size={17} />
                  Добавить подарок
                </button>
              </div>
              <div className="parent-gifts-grid">
                {state.gifts.length === 0 && (
                  <div className="empty-state panel">
                    <h2>Создайте первое семейное чудо</h2>
                    <p>
                      Игрушка, творческий набор или совместная прогулка — выбор
                      за вами. До публикации подарок останется черновиком.
                    </p>
                  </div>
                )}
                {state.gifts.map((g) => {
                  const analysis = priceAnalysis(
                    state.wallet,
                    g.candy_price,
                    g.available_until,
                  )
                  return (
                    <article className="panel parent-gift-card" key={g.id}>
                      <GiftImage path={g.image_path} alt={g.name} />
                      <span className="status-pill">
                        {
                          {
                            draft: 'Черновик',
                            active: 'В лавке',
                            hidden: 'Скрыт',
                            archived: 'В архиве',
                          }[g.status]
                        }
                      </span>
                      <h3>{g.name}</h3>
                      <p>
                        {g.candy_price} конфеток · количество:{' '}
                        {g.available_quantity ?? 'не ограничено'}
                      </p>
                      {!analysis.attainable && g.status === 'active' && (
                        <Notice>
                          Сейчас цена недостижима. Подарок не скрыт
                          автоматически; вы можете изменить его.
                        </Notice>
                      )}
                      <button
                        className="outline-btn"
                        onClick={() => setEditor(g)}
                      >
                        Изменить подарок
                      </button>
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </>
      )}
      {editor && state && (
        <Dialog
          title={editor === 'new' ? 'Новое семейное чудо' : 'Изменить подарок'}
          close={() => setEditor(null)}
        >
          <GiftEditor
            key={editor === 'new' ? 'new' : editor.id}
            state={state}
            gift={editor === 'new' ? undefined : editor}
            saved={() => {
              setEditor(null)
              void query.refetch()
              setMessage('Подарок сохранён.')
            }}
          />
        </Dialog>
      )}
    </main>
  )
}
