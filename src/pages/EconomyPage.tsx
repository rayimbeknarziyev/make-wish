import EnhancedImage from '../components/EnhancedImage'
import { useState } from 'react'
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'
import { Gift as GiftIcon, Home, Heart, Sparkles } from 'lucide-react'
import { useEconomy } from '../hooks/useEconomy'
import { useAuth } from '../features/auth/AuthProvider'
import { Loading, Notice } from '../components/ui'
import ChildEconomyNav from '../components/economy/ChildEconomyNav'
import CandyBalanceCounter from '../components/economy/CandyBalanceCounter'
import CandyIcon from '../components/economy/CandyIcon'
import GiftImage from '../components/economy/GiftImage'
import GiftDetail from '../features/shop/GiftDetail'
import SantaEntrance from '../features/shop/SantaEntrance'
import { priceAnalysis } from '../utils/candy-calculator'
import type { Gift, Redemption } from '../types/economy'
import CharacterSprite from '../components/cinematic/CharacterSprite'
export default function EconomyPage() {
  const { parent } = useAuth(),
    query = useEconomy(),
    { pathname } = useLocation(),
    [params] = useSearchParams(),
    navigate = useNavigate(),
    [selected, setSelected] = useState<Gift | null>(null),
    [santa, setSanta] = useState<Redemption | null>(null)
  if (query.isLoading) return <Loading />
  const state = query.data
  if (!state || query.error)
    return (
      <main className="narrow panel">
        <h1>Волшебству нужна минутка</h1>
        <p>
          Не удалось открыть твоё приключение. Возможно, устройство отключено.
        </p>
        <Link to={parent ? '/admin' : '/pair'}>Подключиться снова</Link>
      </main>
    )
  const isWallet = pathname === '/wallet',
    isGifts = pathname === '/my-gifts',
    isHoliday = pathname === '/holiday',
    dream = params.get('dream') === '1',
    suffix = parent ? `?child=${state.child.id}` : ''
  const favorite = state.gifts.find((g) => g.id === state.favorite),
    shopOpen =
      state.settings.shop_enabled &&
      (!state.settings.shop_available_from ||
        state.settings.shop_available_from <= state.today)
  const list = dream
    ? state.gifts.filter((g) => g.id === state.favorite)
    : state.gifts.filter((g) => (parent ? g.status === 'active' : true))
  const statusLabel = {
    selected: 'Подарок выбран',
    workshop: 'В волшебной мастерской',
    received: 'Подарок получен',
    cancelled: 'Выбор отменён, конфетки вернулись',
  }
  return (
    <main
      className={`economy-page ${isWallet ? 'wallet-page' : isGifts ? 'my-gifts-page' : isHoliday ? 'holiday-page' : 'santa-shop-page'}`}
    >
      <div className="economy-scene-background">
        <EnhancedImage
          src={
            isWallet
              ? '/assets/rooms/01/room-3.webp'
              : '/assets/rooms/31/room-3.webp'
          }
          alt=""
        />
      </div>
      <Link className="back-link" to="/">
        <Home size={17} />К волшебной ёлке
      </Link>
      <ChildEconomyNav state={state} parent={parent} />
      <header className="economy-heading">
        <span className="eyebrow">
          {state.child.name}, ТВОИ ДОБРЫЕ ДЕЛА СТАНОВЯТСЯ ЧУДОМ
        </span>
        <h1>
          {isWallet
            ? 'Мои конфетки'
            : isGifts
              ? 'Мои подарки'
              : isHoliday
                ? 'Новогоднее чудо'
                : dream
                  ? 'Моя мечта'
                  : 'Лавка Деда Мороза'}
        </h1>
        <CandyBalanceCounter balance={state.wallet.balance} />
      </header>
      {isWallet ? (
        <>
          <section className="magic-wallet-bag">
            <CandyIcon size={82} />
            <h2>Твой мешочек добрых чудес</h2>
            <div className="wallet-stats">
              <span>
                Доступно<strong>{state.wallet.balance}</strong>
              </span>
              <span>
                Получено с учётом отмен<strong>{state.wallet.earned}</strong>
              </span>
              <span>
                Потрачено с учётом возвратов
                <strong>{state.wallet.spent}</strong>
              </span>
            </div>
            <Link className="gold-btn" to={`/shop${suffix}`}>
              Заглянуть в лавку
            </Link>
          </section>
          {favorite && (
            <section className="saving-goal panel">
              <Heart className="gold" />
              <div>
                <h2>Моя мечта: {favorite.name}</h2>
                <div className="gift-saving-track">
                  <i
                    style={{
                      width: `${priceAnalysis(state.wallet, favorite.candy_price, favorite.available_until).progress}%`,
                    }}
                  />
                </div>
                <p>
                  Осталось{' '}
                  {Math.max(0, favorite.candy_price - state.wallet.balance)}{' '}
                  конфеток
                </p>
              </div>
              <button
                className="outline-btn"
                onClick={() => setSelected(favorite)}
              >
                Посмотреть мечту
              </button>
            </section>
          )}
          <section className="candy-history panel">
            <h2>История маленьких чудес</h2>
            {state.transactions.length === 0 ? (
              <p>Первое доброе дело наполнит твой мешочек конфетками.</p>
            ) : (
              state.transactions.slice(0, 30).map((t) => (
                <div className="candy-history-row" key={t.id}>
                  <CandyIcon size={27} />
                  <span>
                    {t.description}
                    <small>
                      {new Date(t.created_at).toLocaleDateString('ru-RU')}
                    </small>
                  </span>
                  <strong>
                    {t.signed_amount > 0 ? '+' : ''}
                    {t.signed_amount}
                  </strong>
                </div>
              ))
            )}
          </section>
        </>
      ) : isGifts || isHoliday ? (
        <>
          {isHoliday && (
            <section className="holiday-santa">
              <EnhancedImage
                className="holiday-original-tree"
                src="/assets/backgrounds/christmas-tree.webp"
                alt="Нарядная новогодняя ёлка"
              />
              <CharacterSprite
                day={31}
                mood={
                  state.today >= state.settings.holiday_date
                    ? 'happy'
                    : 'waiting'
                }
              />
              <div>
                <h2>
                  {state.today >= state.settings.holiday_date
                    ? `С праздником, ${state.child.name}!`
                    : 'Праздничное чудо уже в пути'}
                </h2>
                <p>
                  {state.today >= state.settings.holiday_date
                    ? 'Пусть этот день будет наполнен радостью и семейным теплом.'
                    : `Ваш семейный праздник: ${new Date(state.settings.holiday_date + 'T12:00:00').toLocaleDateString('ru-RU')}`}
                </p>
              </div>
            </section>
          )}
          <div className="selected-gifts-grid">
            {state.redemptions.length === 0 ? (
              <div className="empty-state panel">
                <GiftIcon size={50} />
                <h2>Твои подарки появятся здесь</h2>
                <Link className="gold-btn" to={`/shop${suffix}`}>
                  Посмотреть волшебную лавку
                </Link>
              </div>
            ) : (
              state.redemptions.map((r) => (
                <article
                  className={`selected-present ${r.public_status === 'received' ? 'present-delivered' : ''}`}
                  key={r.id}
                >
                  <div className="present-bow" />
                  <GiftImage
                    path={r.gift_image_snapshot}
                    alt={r.gift_name_snapshot}
                  />
                  <h2>{r.gift_name_snapshot}</h2>
                  <span className="gift-price">
                    <CandyIcon size={23} />
                    {r.candy_price_paid}
                  </span>
                  <p className="gift-safe-status">
                    {statusLabel[r.public_status]}
                  </p>
                  <small>
                    Выбран {new Date(r.redeemed_at).toLocaleDateString('ru-RU')}
                  </small>
                  <p>
                    {r.public_status === 'received'
                      ? 'Пусть подарок принесёт тебе радость!'
                      : r.cancelled_at
                        ? 'Можно выбрать новую мечту.'
                        : r.delivery_occasion}
                  </p>
                </article>
              ))
            )}
          </div>
          <Link className="text-link" to={`/holiday${suffix}`}>
            Наш семейный праздник
          </Link>
        </>
      ) : (
        <>
          <section className="santa-workshop-welcome">
            <CharacterSprite day={31} mood="idle" />
            <div>
              <h2>Здесь хранятся семейные чудеса</h2>
              <p>
                Собирай конфетки за добрые дела и выбирай подарок, который
                приготовили для тебя взрослые.
              </p>
            </div>
            <Sparkles className="gold" />
          </section>
          {!shopOpen ? (
            <div className="empty-state panel">
              <GiftIcon size={50} />
              <h2>Волшебная лавка скоро наполнится подарками!</h2>
              <p>
                А пока можно заглянуть к героям и помочь их домикам засиять.
              </p>
            </div>
          ) : list.length === 0 ? (
            <div className="empty-state panel">
              <Heart size={45} />
              <h2>
                {dream
                  ? 'Выбери свою мечту в лавке'
                  : 'Волшебная лавка скоро наполнится подарками!'}
              </h2>
              {dream && (
                <Link className="gold-btn" to={`/shop${suffix}`}>
                  Посмотреть подарки
                </Link>
              )}
            </div>
          ) : (
            <div className="gift-shelf-grid">
              {list.map((g) => {
                const analysis = priceAnalysis(
                  state.wallet,
                  g.candy_price,
                  g.available_until,
                )
                return (
                  <article className="magical-gift" key={g.id}>
                    <button
                      className="gift-art-button"
                      onClick={() => setSelected(g)}
                      aria-label={`Посмотреть подарок: ${g.name}`}
                    >
                      <GiftImage path={g.image_path} alt={g.name} />
                      {state.favorite === g.id && (
                        <Heart className="favorite-heart" fill="currentColor" />
                      )}
                    </button>
                    <h2>{g.name}</h2>
                    <p>{g.description}</p>
                    <div className="gift-price">
                      <CandyIcon />
                      {g.candy_price.toLocaleString('ru-RU')}
                    </div>
                    <div className="gift-saving-track">
                      <i style={{ width: `${analysis.progress}%` }} />
                    </div>
                    <span>
                      {g.available_quantity === 0
                        ? 'Новые подарки скоро появятся'
                        : analysis.needed > 0
                          ? `Осталось ${analysis.needed} конфеток`
                          : 'Конфеток уже хватает!'}
                    </span>
                    <button className="gold-btn" onClick={() => setSelected(g)}>
                      Посмотреть подарок
                    </button>
                    <div className="wooden-gift-shelf" />
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}
      {parent && (
        <Notice>
          Это просмотр родителя. Выбрать мечту и обменять конфетки можно только
          на устройстве ребёнка.
        </Notice>
      )}
      {selected && (
        <GiftDetail
          key={selected.id}
          gift={selected}
          state={state}
          parent={parent}
          close={() => setSelected(null)}
          refresh={query.refetch}
          redeemed={(r) => {
            setSelected(null)
            setSanta(r)
          }}
        />
      )}
      {santa && (
        <SantaEntrance
          redemption={santa}
          childName={state.child.name}
          close={() => {
            setSanta(null)
            navigate(`/my-gifts${suffix}`)
          }}
        />
      )}
    </main>
  )
}
