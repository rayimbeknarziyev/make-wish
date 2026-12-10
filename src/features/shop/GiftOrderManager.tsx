import { useState } from 'react'
import type { Redemption, Fulfillment } from '../../types/economy'
import GiftImage from '../../components/economy/GiftImage'
import { rpc } from '../../services/adventure'
import { economyError } from '../../services/economy'
import { Dialog, Notice } from '../../components/ui'
const labels = {
  chosen: 'Выбран ребёнком',
  purchased: 'Куплен',
  wrapped: 'Упакован',
  ready: 'Готов к празднику',
  delivered: 'Подарен',
  cancelled: 'Отменён',
}
export default function GiftOrderManager({
  order,
  fulfillment,
  childName,
  refresh,
}: {
  order: Redemption
  fulfillment: Fulfillment
  childName: string
  refresh: () => Promise<unknown>
}) {
  const [status, setStatus] = useState(fulfillment.private_status),
    [notes, setNotes] = useState(fulfillment.private_notes),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('')
  async function save() {
    setBusy(true)
    try {
      await rpc('set_gift_fulfillment', {
        p_redemption: order.id,
        p_status: status,
        p_notes: notes,
      })
      await refresh()
      setMessage('Подготовка сохранена. Ребёнок видит только волшебный статус.')
    } catch (e) {
      setMessage(economyError(e))
    } finally {
      setBusy(false)
    }
  }
  async function cancel() {
    setBusy(true)
    try {
      await rpc('cancel_gift_redemption', { p_redemption: order.id })
      await refresh()
      setConfirm(false)
      setMessage('Выбор отменён, конфетки возвращены один раз.')
    } catch (e) {
      setMessage(economyError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <article className="parent-gift-order panel">
      <GiftImage
        path={order.gift_image_snapshot}
        alt={order.gift_name_snapshot}
      />
      <div>
        <span className="eyebrow">
          {childName} · {new Date(order.redeemed_at).toLocaleString('ru-RU')}
        </span>
        <h2>{order.gift_name_snapshot}</h2>
        <p>
          Выбран за {order.candy_price_paid} конфеток ·{' '}
          {order.delivery_occasion}
        </p>
        <p>
          Снимок описания: {order.gift_description_snapshot || 'Без описания'}
        </p>
        <label>
          Подготовка · только для родителя
          <select
            aria-label="Подготовка · только для родителя"
            value={status}
            disabled={
              order.public_status === 'received' || !!order.cancelled_at
            }
            onChange={(e) =>
              setStatus(e.target.value as Fulfillment['private_status'])
            }
          >
            {Object.entries(labels)
              .filter(([key]) => key !== 'cancelled' || !!order.cancelled_at)
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </select>
        </label>
        <label>
          Личная заметка
          <textarea
            value={notes}
            maxLength={4000}
            disabled={!!order.cancelled_at}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="button-row">
          <button
            className="gold-btn"
            disabled={busy || !!order.cancelled_at}
            onClick={() => void save()}
          >
            Сохранить подготовку
          </button>
          {!order.cancelled_at && order.public_status !== 'received' && (
            <button
              className="danger-btn"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              Отменить и вернуть конфетки
            </button>
          )}
        </div>
        {message && <Notice>{message}</Notice>}
      </div>
      {confirm && (
        <Dialog title="Отменить выбор подарка?" close={() => setConfirm(false)}>
          <p>
            Вернётся {order.candy_price_paid} конфеток, количество
            восстановится. История выбора сохранится. Ребёнок не увидит ваши
            личные причины.
          </p>
          <button
            className="danger-btn"
            disabled={busy}
            onClick={() => void cancel()}
          >
            Да, отменить и вернуть
          </button>
        </Dialog>
      )}
    </article>
  )
}
