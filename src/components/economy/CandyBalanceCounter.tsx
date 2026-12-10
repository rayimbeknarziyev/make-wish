import { useEffect, useState } from 'react'
import CandyIcon from './CandyIcon'
export default function CandyBalanceCounter({ balance }: { balance: number }) {
  const [shown, setShown] = useState(balance)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
      setShown(balance)
      return
    }
    let id: number
    const from = shown,
      start = performance.now()
    const frame = (now: number) => {
      const p = Math.min(1, (now - start) / 800)
      setShown(Math.round(from + (balance - from) * (1 - (1 - p) ** 3)))
      if (p < 1) id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [balance])
  return (
    <span
      className="candy-balance"
      aria-label={`${balance} волшебных конфеток`}
    >
      <CandyIcon size={29} />
      <strong>{shown.toLocaleString('ru-RU')}</strong>
    </span>
  )
}
