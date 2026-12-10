import { useState } from 'react'
import type { ShopState, RewardOverride } from '../../types/economy'
import { rpc } from '../../services/adventure'
import { economyError } from '../../services/economy'
import { Dialog, Notice } from '../../components/ui'
import CandyIcon from '../../components/economy/CandyIcon'
export default function RewardSettingsForm({
  state,
  saved,
}: {
  state: ShopState
  saved: () => void
}) {
  const [settings, setSettings] = useState(state.settings),
    [overrides, setOverrides] = useState<RewardOverride[]>(state.overrides),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function save() {
    setBusy(true)
    try {
      await rpc('save_reward_settings', {
        p_child: state.child.id,
        p_settings: { ...settings, overrides },
      })
      setConfirm(false)
      saved()
    } catch (e) {
      setError(economyError(e))
      setConfirm(false)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <form
        className="form-stack reward-settings-form"
        onSubmit={(e) => {
          e.preventDefault()
          setConfirm(true)
        }}
      >
        <label>
          Конфеток за одну комнату
          <input
            type="number"
            min={0}
            max={1000000}
            step={1}
            value={settings.reward_per_room}
            onChange={(e) =>
              setSettings({
                ...settings,
                reward_per_room: Number(e.target.value),
              })
            }
            required
          />
        </label>
        <div className="reward-form-summary">
          <CandyIcon size={40} />
          <strong>{settings.reward_per_room * 3} за задание</strong>
          <span>
            {settings.reward_per_room * 93} за 31 задание по этой ставке
          </span>
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.shop_enabled}
            onChange={(e) =>
              setSettings({ ...settings, shop_enabled: e.target.checked })
            }
          />
          Лавка подарков открыта
        </label>
        <label>
          Открыть лавку не раньше
          <input
            type="date"
            value={settings.shop_available_from ?? ''}
            onChange={(e) =>
              setSettings({
                ...settings,
                shop_available_from: e.target.value || null,
              })
            }
          />
        </label>
        <label>
          Событие для подарков
          <input
            value={settings.delivery_occasion}
            maxLength={120}
            required
            onChange={(e) =>
              setSettings({ ...settings, delivery_occasion: e.target.value })
            }
          />
        </label>
        <label>
          Дата семейного праздника
          <input
            type="date"
            required
            value={settings.holiday_date}
            onChange={(e) =>
              setSettings({ ...settings, holiday_date: e.target.value })
            }
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.candy_sound}
            onChange={(e) =>
              setSettings({ ...settings, candy_sound: e.target.checked })
            }
          />
          Звуки конфеток
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.celebrations}
            onChange={(e) =>
              setSettings({ ...settings, celebrations: e.target.checked })
            }
          />
          Праздничные анимации наград
        </label>
        <details>
          <summary>Отдельная награда для выбранных дней</summary>
          <div className="reward-overrides">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
              <label key={day}>
                День {day}
                <input
                  aria-label={`Награда за комнату в день ${day}`}
                  type="number"
                  min={0}
                  max={1000000}
                  placeholder={`${settings.reward_per_room}`}
                  value={
                    overrides.find((o) => o.day === day)?.reward_per_room ?? ''
                  }
                  onChange={(e) =>
                    setOverrides((previous) => [
                      ...previous.filter((o) => o.day !== day),
                      ...(e.target.value === ''
                        ? []
                        : [{ day, reward_per_room: Number(e.target.value) }]),
                    ])
                  }
                />
              </label>
            ))}
          </div>
        </details>
        {error && <Notice>{error}</Notice>}
        <button className="gold-btn" disabled={busy}>
          Сохранить настройки
        </button>
      </form>
      {confirm && (
        <Dialog
          title="Изменить будущие награды?"
          close={() => setConfirm(false)}
        >
          <p>
            Уже заработанные конфетки сохранятся. Новые суммы применятся при
            будущих подтверждениях. Если подарки станут недостижимыми, вы
            получите уведомление.
          </p>
          <div className="button-row">
            <button
              className="gold-btn"
              disabled={busy}
              onClick={() => void save()}
            >
              Да, сохранить
            </button>
            <button className="outline-btn" onClick={() => setConfirm(false)}>
              Пока оставить
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
