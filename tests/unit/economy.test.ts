import { describe, it, expect } from 'vitest'
import {
  priceAnalysis,
  priceSuggestions,
  giftBudget,
} from '../../src/utils/candy-calculator'
import type { CandyPotential, Gift } from '../../src/types/economy'
import scenes from '../../src/data/room-scenes.json'
import { rooms } from '../../src/data/room-manifest'
import { existsSync } from 'node:fs'
const potential = (
  balance = 0,
  completed = 0,
  reward = 50,
): CandyPotential => ({
  balance,
  earned: completed * reward * 3,
  spent: completed * reward * 3 - balance,
  completed,
  reward_per_room: reward,
  daily_reward: reward * 3,
  future: Array.from({ length: 31 - completed }, (_, i) => ({
    day: i + completed + 1,
    amount: reward * 3,
    available_on: `2026-12-${String(10 + i).padStart(2, '0')}`,
  })),
})
describe('authoritative-data price calculator', () => {
  it('50 per room, 150 per mission, 4650 maximum', () => {
    const p = potential()
    expect(p.daily_reward).toBe(150)
    expect(priceAnalysis(p, 4650).maximum).toBe(4650)
  })
  it('1500 price, 900 balance needs four missions', () =>
    expect(priceAnalysis(potential(900, 6), 1500).additionalMissions).toBe(4))
  it('unattainable by 500', () => {
    const p = potential(900, 27)
    const a = priceAnalysis(p, 2000)
    expect(a.maximum).toBe(1500)
    expect(a.excess).toBe(500)
    expect(a.attainable).toBe(false)
  })
  it('does not count completed missions again', () =>
    expect(priceAnalysis(potential(0, 30), 450).remaining).toBe(150))
  it('keeps recorded history when future rates change', () => {
    const p = potential(900, 6, 100)
    p.earned = 900
    expect(priceAnalysis(p, 1000).additionalMissions).toBe(1)
    expect(p.earned).toBe(900)
  })
  it('handles variable rewards and earliest possible point', () => {
    const p = potential(0, 28)
    p.future = p.future.map((r, i) => ({ ...r, amount: [0, 100, 500][i] }))
    expect(priceAnalysis(p, 300).additionalMissions).toBe(3)
  })
  it('uses gift deadlines', () => {
    const p = potential()
    expect(priceAnalysis(p, 500, '2026-12-11').maximum).toBe(300)
  })
  it('handles zero rewards', () => {
    const p = potential(0, 0, 0)
    expect(priceAnalysis(p, 1).attainable).toBe(false)
    expect(priceAnalysis(p, 1).additionalMissions).toBeNull()
  })
  it.each([-1, 0, 1.5, NaN, Infinity, 100000001])(
    'rejects unsafe price %s',
    (value) => expect(priceAnalysis(potential(), value).valid).toBe(false),
  )
  it('price suggestions follow configured reward', () =>
    expect(
      priceSuggestions(potential(0, 0, 20)).find((s) => s.missions === 10)
        ?.price,
    ).toBe(600))
  it('multiple individually attainable gifts can exceed total', () => {
    const p = potential()
    const gifts = [
      {
        status: 'active',
        candy_price: 3000,
        available_quantity: 1,
        allow_multiple_redemptions: false,
      },
      {
        status: 'active',
        candy_price: 3000,
        available_quantity: 1,
        allow_multiple_redemptions: false,
      },
    ] as Gift[]
    expect(priceAnalysis(p, 3000).attainable).toBe(true)
    expect(giftBudget(p, gifts).choiceRequired).toBe(true)
  })
  it('includes repeated stock and unlimited choice warning', () => {
    const gift = {
      status: 'active',
      candy_price: 150,
      available_quantity: 3,
      allow_multiple_redemptions: true,
    } as Gift
    expect(giftBudget(potential(), [gift]).total).toBe(450)
    expect(
      giftBudget(potential(), [{ ...gift, available_quantity: null }])
        .unlimited,
    ).toBe(true)
  })
})
describe('original artwork cinematic scene audit', () => {
  it('all 93 scenes retain verified original room paths', () => {
    expect(scenes).toHaveLength(93)
    for (const scene of scenes) {
      expect(rooms[scene.day - 1].rooms[scene.number - 1].path).toBe(
        scene.image,
      )
      expect(existsSync('public' + scene.image)).toBe(true)
    }
  })
  it('Tilli titles match living room, bedroom, observatory', () =>
    expect(scenes.filter((s) => s.day === 1).map((s) => s.title)).toEqual([
      'Гостиная чудес',
      'Комната звёздных снов',
      'Звёздная обсерватория',
    ]))
  it('only audited fireplace living scenes receive flame overlays', () => {
    for (const s of scenes)
      if ('fireplace' in s.environment) expect(s.number).toBe(1)
  })
  it('character positions stay inside all 93 illustrations', () => {
    for (const s of scenes) {
      expect(s.character.x).toBeGreaterThan(10)
      expect(s.character.x).toBeLessThan(90)
      expect(s.character.width).toBeLessThan(30)
    }
  })
})
