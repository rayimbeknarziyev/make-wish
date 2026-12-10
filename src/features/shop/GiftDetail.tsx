import { useRef, useState } from 'react'
import { Heart } from 'lucide-react'
import type { Gift, Redemption, ShopState } from '../../types/economy'
import { Dialog, Notice } from '../../components/ui'
import GiftImage from '../../components/economy/GiftImage'
import CandyBalanceCounter from '../../components/economy/CandyBalanceCounter'
import CandyIcon from '../../components/economy/CandyIcon'
import { priceAnalysis } from '../../utils/candy-calculator'
import { rpc } from '../../services/adventure'
import { economyError } from '../../services/economy'
import { unlockAudio } from '../../lib/audio'
export default function GiftDetail({
  gift,
  state,
  parent,
  close,
  refresh,
  redeemed,
}: {
  gift: Gift
  state: ShopState
  parent: boolean
  close: () => void
  refresh: () => Promise<unknown>
  redeemed: (r: Redemption) => void
}) {
  const [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [price, setPrice] = useState(gift.candy_price),
    request = useRef(crypto.randomUUID())
  const analysis = priceAnalysis(state.wallet, price, gift.available_until),
    already =
      !gift.allow_multiple_redemptions &&
      state.redemptions.some((r) => r.gift_id === gift.id && !r.cancelled_at),
    out = gift.available_quantity === 0
  async function choose() {
    void unlockAudio()
    setBusy(true)
    setError('')
    try {
      const result = await rpc('redeem_gift', {
        p_child: state.child.id,
        p_gift: gift.id,
        p_expected_price: price,
        p_request: request.current,
      })
      if (result.code === 'PRICE_CHANGED') {
        setPrice(result.price)
        request.current = crypto.randomUUID()
        setConfirm(false)
        setError(
          `Стоимость изменилась: теперь ${result.price} конфеток. Посмотри новую цену и подтверди выбор ещё раз.`,
        )
        await refresh()
        return
      }
      await refresh()
      redeemed(result.redemption)
    } catch (e) {
      setError(economyError(e))
    } finally {
      setBusy(false)
    }
  }
  async function favorite() {
    setBusy(true)
    try {
      await rpc('favorite_gift', {
        p_child: state.child.id,
        ...(state.favorite === gift.id ? {} : { p_gift: gift.id }),
      })
      await refresh()
    } catch (e) {
      setError(economyError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title={confirm ? 'Выбираем это чудо?' : gift.name} close={close}>
      <div className="gift-detail-scene">
        <GiftImage path={gift.image_path} alt={gift.name} />
        <p>{gift.description}</p>
        <div className="gift-price-large">
          <CandyIcon size={34} />
          {price.toLocaleString('ru-RU')}
        </div>
        <span>
          У тебя <CandyBalanceCounter balance={state.wallet.balance} />
        </span>
        <div className="gift-saving-track">
          <i style={{ width: `${analysis.progress}%` }} />
        </div>
        {analysis.needed > 0 && (
          <p>
            {analysis.attainable
              ? `Осталось собрать ${analysis.needed} конфеток · ещё ${analysis.additionalMissions} заданий`
              : 'Эта мечта пока далеко. Можно продолжить приключение или выбрать другое семейное чудо.'}
          </p>
        )}
        {confirm ? (
          <>
            <p>
              Ты выбираешь «{gift.name}» за {price} волшебных конфеток?
            </p>
            <p>
              После выбора останется {state.wallet.balance - price} конфеток.
            </p>
            <div className="button-row">
              <button
                className="gold-btn"
                disabled={busy}
                onClick={() => void choose()}
              >
                Да, хочу этот подарок!
              </button>
              <button
                className="outline-btn"
                disabled={busy}
                onClick={() => setConfirm(false)}
              >
                Я ещё подумаю
              </button>
            </div>
          </>
        ) : (
          <div className="button-row">
            <button
              className="gold-btn"
              disabled={parent || busy || already || out || analysis.needed > 0}
              onClick={() => setConfirm(true)}
            >
              {already
                ? 'Подарок уже выбран'
                : out
                  ? 'Пока нет в лавке'
                  : analysis.needed > 0
                    ? 'Пока не хватает конфеток'
                    : parent
                      ? 'Просмотр родителя'
                      : 'Выбрать подарок'}
            </button>
            <button
              className="outline-btn"
              disabled={parent || busy}
              onClick={() => void favorite()}
            >
              <Heart
                size={17}
                fill={state.favorite === gift.id ? 'currentColor' : 'none'}
              />
              {state.favorite === gift.id ? 'Моя мечта' : 'Сделать мечтой'}
            </button>
          </div>
        )}
        {error && <Notice>{error}</Notice>}
      </div>
    </Dialog>
  )
}
