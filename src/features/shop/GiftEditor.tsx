import { useState } from 'react'
import type { Gift, GiftDraft, ShopState } from '../../types/economy'
import PriceCalculator from '../../components/economy/PriceCalculator'
import GiftImage from '../../components/economy/GiftImage'
import { uploadGiftImage, economyError } from '../../services/economy'
import { rpc } from '../../services/adventure'
import { Notice } from '../../components/ui'
import { priceAnalysis } from '../../utils/candy-calculator'
export default function GiftEditor({
  state,
  gift,
  saved,
}: {
  state: ShopState
  gift?: Gift
  saved: () => void
}) {
  const [data, setData] = useState<GiftDraft>(
    gift ?? {
      name: '',
      description: '',
      image_path: null,
      candy_price: state.wallet.daily_reward || 150,
      available_quantity: 1,
      allow_multiple_redemptions: false,
      status: 'draft',
      available_from: null,
      available_until: null,
      delivery_occasion: state.settings.delivery_occasion,
      parent_committed: false,
    },
  )
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState<string | null>(null)
  const change = <K extends keyof GiftDraft>(key: K, value: GiftDraft[K]) =>
    setData((current) => ({ ...current, [key]: value }))
  async function upload(file: File) {
    setBusy(true)
    setError('')
    const objectUrl = URL.createObjectURL(file)
    setPreview(objectUrl)
    try {
      change(
        'image_path',
        await uploadGiftImage(file, state.child.parent_id, state.child.id),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : economyError(e))
      setPreview(null)
    } finally {
      setPreview(null)
      URL.revokeObjectURL(objectUrl)
      setBusy(false)
    }
  }
  async function save() {
    setBusy(true)
    setError('')
    try {
      await rpc('save_gift', {
        p_child: state.child.id,
        p_data: data,
        ...(gift ? { p_gift: gift.id } : {}),
      })
      saved()
    } catch (e) {
      setError(economyError(e))
    } finally {
      setBusy(false)
    }
  }
  const attainable = priceAnalysis(
    state.wallet,
    data.candy_price,
    data.available_until,
  ).attainable
  return (
    <form
      className="gift-editor-layout"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="form-stack">
        <label>
          Название подарка
          <input
            value={data.name}
            onChange={(e) => change('name', e.target.value)}
            maxLength={120}
            required
          />
        </label>
        <label>
          Описание для ребёнка
          <textarea
            value={data.description}
            onChange={(e) => change('description', e.target.value)}
            maxLength={2000}
          />
        </label>
        <div className="gift-upload-preview">
          {preview ? (
            <img src={preview} alt="Предпросмотр подарка" />
          ) : (
            <GiftImage
              path={data.image_path}
              alt={data.name || 'Будущий подарок'}
            />
          )}
        </div>
        <label>
          Фотография · JPG, PNG или WebP до 5 МБ
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              if (e.target.files?.[0]) void upload(e.target.files[0])
            }}
          />
        </label>
        <label>
          Цена в конфетках
          <input
            type="number"
            min={1}
            max={100000000}
            step={1}
            value={data.candy_price}
            onChange={(e) => change('candy_price', Number(e.target.value))}
            required
          />
        </label>
        <label>
          Количество · пусто означает без ограничения
          <input
            type="number"
            min={0}
            max={10000}
            value={data.available_quantity ?? ''}
            onChange={(e) =>
              change(
                'available_quantity',
                e.target.value === '' ? null : Number(e.target.value),
              )
            }
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={data.allow_multiple_redemptions}
            onChange={(e) =>
              change('allow_multiple_redemptions', e.target.checked)
            }
          />
          Можно выбрать несколько раз
        </label>
        <div className="two-fields">
          <label>
            Доступен с
            <input
              type="date"
              value={data.available_from ?? ''}
              onChange={(e) => change('available_from', e.target.value || null)}
            />
          </label>
          <label>
            Доступен до
            <input
              type="date"
              value={data.available_until ?? ''}
              onChange={(e) =>
                change('available_until', e.target.value || null)
              }
            />
          </label>
        </div>
        <label>
          К какому событию
          <input
            value={data.delivery_occasion}
            maxLength={120}
            onChange={(e) => change('delivery_occasion', e.target.value)}
            required
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={data.parent_committed}
            onChange={(e) => change('parent_committed', e.target.checked)}
          />
          Я готов(а) предоставить этот подарок ребёнку
        </label>
        <label>
          Видимость
          <select
            aria-label="Видимость"
            value={data.status}
            onChange={(e) =>
              change('status', e.target.value as GiftDraft['status'])
            }
          >
            <option value="draft">Черновик</option>
            <option value="active">Опубликовать в лавке</option>
            <option value="hidden">Временно скрыт</option>
            <option value="archived">В архиве</option>
          </select>
        </label>
        {!attainable && data.status === 'active' && (
          <Notice>
            Пока можно сохранить только черновик: цена недостижима до выбранного
            срока.
          </Notice>
        )}
        {error && <Notice>{error}</Notice>}
        <button
          className="gold-btn"
          disabled={
            busy ||
            (data.status === 'active' &&
              (!attainable || !data.parent_committed))
          }
        >
          {busy
            ? 'Сохраняем…'
            : data.status === 'active'
              ? 'Сохранить и опубликовать'
              : 'Сохранить подарок'}
        </button>
      </div>
      <PriceCalculator
        potential={state.wallet}
        price={data.candy_price}
        deadline={data.available_until}
        onPrice={(price) => change('candy_price', price)}
      />
    </form>
  )
}
