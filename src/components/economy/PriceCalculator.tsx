import type { CandyPotential } from '../../types/economy'
import { priceAnalysis, priceSuggestions } from '../../utils/candy-calculator'
import CandyIcon from './CandyIcon'
export default function PriceCalculator({
  potential,
  price,
  deadline,
  onPrice,
}: {
  potential: CandyPotential
  price: number
  deadline?: string | null
  onPrice: (price: number) => void
}) {
  const result = priceAnalysis(potential, price, deadline)
  return (
    <aside className="price-calculator" aria-live="polite">
      <div className="eyebrow">
        <CandyIcon size={25} />
        ЧЕСТНАЯ ЦЕНА ДОБРОГО ЧУДА
      </div>
      <h3>Сколько можно накопить?</h3>
      <dl className="calculator-values">
        <div>
          <dt>За одну комнату</dt>
          <dd>{potential.reward_per_room}</dd>
        </div>
        <div>
          <dt>За одно задание · 3 комнаты</dt>
          <dd>{potential.daily_reward}</dd>
        </div>
        <div>
          <dt>Все 31 задания по текущей ставке</dt>
          <dd>{potential.daily_reward * 31}</dd>
        </div>
        <div>
          <dt>Уже выполнено</dt>
          <dd>{potential.completed} / 31</dd>
        </div>
        <div>
          <dt>Осталось невыполненных</dt>
          <dd>{potential.future.length}</dd>
        </div>
        <div>
          <dt>Получено / потрачено с возвратами</dt>
          <dd>
            {potential.earned} / {potential.spent}
          </dd>
        </div>
        <div>
          <dt>Сейчас в кошельке</dt>
          <dd>{potential.balance}</dd>
        </div>
        <div>
          <dt>Ещё можно получить{deadline ? ' до срока' : ''}</dt>
          <dd>{result.remaining}</dd>
        </div>
        <div>
          <dt>Максимально доступно</dt>
          <dd>{result.maximum}</dd>
        </div>
      </dl>
      <div
        className={`price-advice ${result.attainable ? 'attainable' : 'unattainable'}`}
      >
        {!result.valid
          ? 'Укажите целое число от 1 до 100 000 000.'
          : result.needed === 0
            ? 'Ребёнок уже может выбрать этот подарок.'
            : result.attainable
              ? `Ребёнок сможет накопить на этот подарок, выполнив ещё ${result.additionalMissions} заданий.`
              : `Ребёнок не сможет накопить столько конфеток за оставшееся время. Максимально доступно: ${result.maximum}. Уменьшите стоимость на ${result.excess} конфеток.`}
      </div>
      <h4>Подсказка по стоимости подарков</h4>
      <div className="price-suggestions">
        {priceSuggestions(potential).map((s) => (
          <button
            type="button"
            key={s.missions}
            onClick={() => onPrice(s.price)}
            disabled={s.price === 0}
          >
            <strong>{s.price.toLocaleString('ru-RU')}</strong>
            <span>{s.missions} заданий</span>
          </button>
        ))}
      </div>
      <p className="muted">
        Подсказки используют текущую ставку. Уже полученные награды не
        пересчитываются. Возможности до срока учитывают отдельные настройки
        заданий.
      </p>
    </aside>
  )
}
