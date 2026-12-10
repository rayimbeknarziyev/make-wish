import { describe, expect, it } from 'vitest'
import {
  automaticStory,
  storyCacheKey,
  storyCues,
  type StoryState,
} from '../../src/features/story/story'
const initial: StoryState = {
  intro_seen: false,
  finale_seen: false,
  complete: false,
  completion_signature: null,
  deeds: 0,
  rooms: 0,
  friends: 0,
  stars: 0,
}
describe('cinematic decisions', () => {
  it('opens the first introduction and does not repeat it for a returning child', () => {
    expect(automaticStory(initial)).toBe('intro')
    expect(automaticStory({ ...initial, intro_seen: true })).toBeNull()
  })
  it('requires server completion for finale and prioritizes it for existing finishers', () => {
    expect(
      automaticStory({ ...initial, intro_seen: true, deeds: 31 }),
    ).toBeNull()
    expect(automaticStory({ ...initial, complete: true })).toBe('finale')
    expect(
      automaticStory({ ...initial, complete: true, finale_seen: true }),
    ).toBeNull()
  })
  it('isolates fallback state by child and by approved adventure events', () => {
    expect(storyCacheKey('one', 'intro')).not.toBe(
      storyCacheKey('two', 'intro'),
    )
    expect(storyCacheKey('one', 'finale', 'first')).not.toBe(
      storyCacheKey('one', 'finale', 'second'),
    )
  })
  it('personalizes subtitles without treating profile names as HTML', () => {
    expect(
      storyCues('intro', 'София').some((c) => c.text.includes('София')),
    ).toBe(true)
    expect(storyCues('finale', '<Мария>').at(-1)?.title).toContain('<Мария>')
  })
  it('keeps the silent stories within the requested duration', () => {
    expect(storyCues('intro', '').at(-1)!.at).toBeGreaterThanOrEqual(30)
    expect(storyCues('finale', '').at(-1)!.at).toBeLessThanOrEqual(60)
  })
})
