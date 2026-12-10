import type { CandyPotential, Gift } from '../types/economy'
export function priceAnalysis(
  potential: CandyPotential,
  price: number,
  deadline?: string | null,
) {
  const valid = Number.isSafeInteger(price) && price > 0 && price <= 100000000
  const future = potential.future
    .filter((r) => !deadline || r.available_on <= deadline)
    .toSorted(
      (a, b) => a.available_on.localeCompare(b.available_on) || a.day - b.day,
    )
  const remaining = future.reduce((sum, r) => sum + r.amount, 0)
  const maximum = potential.balance + remaining
  const needed = Math.max(0, price - potential.balance)
  let earned = 0,
    missions = 0
  for (const reward of future) {
    if (earned >= needed) break
    earned += reward.amount
    missions++
  }
  return {
    valid,
    remaining,
    maximum,
    needed,
    attainable: valid && price <= maximum,
    additionalMissions: earned >= needed ? missions : null,
    excess: Math.max(0, price - maximum),
    progress: valid
      ? Math.min(100, Math.floor((potential.balance / price) * 100))
      : 0,
  }
}
export function priceSuggestions(potential: CandyPotential) {
  return [1, 2, 3, 5, 7, 10, 15, 20, 31].map((missions) => ({
    missions,
    price: potential.daily_reward * missions,
  }))
}
export function giftBudget(potential: CandyPotential, gifts: Gift[]) {
  const active = gifts.filter(
    (g) =>
      g.status === 'active' &&
      (g.available_quantity === null || g.available_quantity > 0),
  )
  const total = active.reduce(
    (sum, g) => sum + g.candy_price * (g.available_quantity ?? 1),
    0,
  )
  const unlimited = active.some(
    (g) => g.allow_multiple_redemptions && g.available_quantity === null,
  )
  const maximum =
    potential.balance + potential.future.reduce((sum, r) => sum + r.amount, 0)
  return {
    total,
    maximum,
    unlimited,
    choiceRequired: unlimited || total > maximum,
  }
}
