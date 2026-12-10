import { describe, it, expect } from 'vitest'
import {
  calendarDay,
  localDate,
  unlockDate,
  progressPercent,
} from '../../src/utils/calendar'
import { characters } from '../../src/data/characters'
import { rooms } from '../../src/data/room-manifest'
import { ornamentPositions } from '../../src/data/ornament-positions'
describe('calendar display (authorization remains in PostgreSQL)', () => {
  it.each([
    ['2026-12-09', '2026-12-08T18:59:59Z', 'Asia/Tashkent', 0],
    ['2026-12-09', '2026-12-08T19:00:00Z', 'Asia/Tashkent', 1],
    ['2026-12-09', '2026-12-09T19:00:00Z', 'Asia/Tashkent', 2],
    ['2026-12-09', '2027-02-01T00:00:00Z', 'Asia/Tashkent', 31],
    ['2026-03-08', '2026-03-09T03:59:59Z', 'America/New_York', 1],
    ['2026-03-08', '2026-03-09T04:00:00Z', 'America/New_York', 2],
  ])('%s at %s in %s is day %i', (start, now, tz, want) =>
    expect(calendarDay(start, now, tz)).toBe(want),
  )
  it('handles leap years and month boundaries', () => {
    expect(unlockDate('2028-02-28', 2)).toBe('2028-02-29')
    expect(unlockDate('2026-12-09', 31)).toBe('2027-01-08')
  })
  it('does not substitute device timezone', () =>
    expect(localDate('2026-12-08T20:00:00Z', 'Asia/Tashkent')).toBe(
      '2026-12-09',
    ))
  it('rejects an invalid timezone', () =>
    expect(() => localDate(new Date(), 'bad/timezone')).toThrow())
})
describe('catalog and manifests', () => {
  it('has exactly 31 unique ordered characters', () => {
    expect(characters).toHaveLength(31)
    expect(new Set(characters.map((c) => c.slug)).size).toBe(31)
    expect(characters.map((c) => c.day)).toEqual(
      Array.from({ length: 31 }, (_, i) => i + 1),
    )
    expect(characters[30].name).toBe('Дед Мороз')
    for (const c of characters) expect(c.name).not.toContain('?')
  })
  it('reserves exactly three distinct rooms per character', () => {
    expect(rooms).toHaveLength(31)
    expect(rooms.flatMap((r) => r.rooms)).toHaveLength(93)
    expect(new Set(rooms.flatMap((r) => r.rooms.map((v) => v.path))).size).toBe(
      93,
    )
  })
  it('has 30 circular positions plus the top star', () => {
    expect(ornamentPositions).toHaveLength(31)
    expect(ornamentPositions.at(-1)?.day).toBe(31)
    for (const p of ornamentPositions) {
      expect(p.x - p.width / 2).toBeGreaterThan(0)
      expect(p.x + p.width / 2).toBeLessThan(100)
      expect(p.y).toBeGreaterThan(0)
      expect(p.y + p.height / 2).toBeLessThan(100)
    }
  })
  it('places characters bottom-left to right, then up within hand-drawn row tolerance', () => {
    for (let i = 1; i < 30; i++) {
      const a = ornamentPositions[i - 1],
        b = ornamentPositions[i]
      expect(Math.abs(b.y - a.y) < 2 ? b.x > a.x : b.y < a.y).toBe(true)
    }
  })
  it.each([
    [0, 0],
    [1, 3],
    [15, 48],
    [31, 100],
    [40, 100],
    [-1, 0],
  ])('shows %i stars as %i percent', (n, p) =>
    expect(progressPercent(n)).toBe(p),
  )
})
