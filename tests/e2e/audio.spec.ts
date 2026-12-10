import { test, expect, type Page } from '@playwright/test'

async function installAudio(page: Page, allowed = false) {
  await page.addInitScript(
    ({ allowed }) => {
      const audio = {
        allowed,
        attempts: 0,
        notes: 0,
        contexts: [] as MockAudioContext[],
      }
      Object.assign(window, { audioTest: audio })
      class MockNode {
        frequency = {
          value: 0,
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        }
        gain = {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        }
        connect(node: MockNode) {
          return node
        }
        disconnect() {}
        start() {
          audio.notes++
        }
        stop() {}
      }
      class MockAudioContext extends EventTarget {
        state = 'suspended'
        currentTime = 0
        sampleRate = 44100
        destination = new MockNode()
        constructor() {
          super()
          audio.contexts.push(this)
        }
        resume() {
          audio.attempts++
          if (!audio.allowed)
            return Promise.reject(new Error('Autoplay blocked'))
          this.state = 'running'
          this.dispatchEvent(new Event('statechange'))
          return Promise.resolve()
        }
        suspend() {
          this.state = 'suspended'
          this.dispatchEvent(new Event('statechange'))
          return Promise.resolve()
        }
        close() {
          this.state = 'closed'
          this.dispatchEvent(new Event('statechange'))
          return Promise.resolve()
        }
        createOscillator() {
          return new MockNode()
        }
        createGain() {
          return new MockNode()
        }
      }
      Object.assign(window, { AudioContext: MockAudioContext })
    },
    { allowed },
  )
}
const audioState = (page: Page) =>
  page.evaluate(() => {
    const audio = (
      window as unknown as {
        audioTest: {
          attempts: number
          notes: number
          contexts: { state: string }[]
        }
      }
    ).audioTest
    return {
      attempts: audio.attempts,
      notes: audio.notes,
      running: audio.contexts.filter((c) => c.state === 'running').length,
    }
  })

test('tree music defaults ON, tries autoplay, and recovers on first interaction', async ({
  page,
}) => {
  await installAudio(page)
  await page.goto('/')
  const music = page.getByRole('button', {
    name: 'Выключить музыку',
    exact: true,
  })
  await expect(music).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(async () => (await audioState(page)).attempts)
    .toBeGreaterThan(0)
  expect((await audioState(page)).notes).toBe(0)
  await page.evaluate(() => {
    ;(
      window as unknown as { audioTest: { allowed: boolean } }
    ).audioTest.allowed = true
  })
  await page.getByRole('heading', { level: 1 }).click()
  await expect
    .poll(async () => (await audioState(page)).notes)
    .toBeGreaterThan(0)
  await expect(music).toHaveAttribute('aria-pressed', 'true')
  await music.click()
  await expect(
    page.getByRole('button', { name: 'Включить музыку', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Включить музыку', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false')
  expect((await audioState(page)).notes).toBe(0)
  await page
    .getByRole('button', { name: 'Включить музыку', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Выключить музыку', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('permitted autoplay plays without a gesture and cleans up on mute', async ({
  page,
}) => {
  await installAudio(page, true)
  await page.goto('/')
  await expect
    .poll(async () => (await audioState(page)).notes)
    .toBeGreaterThan(0)
  await page
    .getByRole('button', { name: 'Выключить музыку', exact: true })
    .click()
  await expect
    .poll(async () => (await audioState(page)).running)
    .toBeLessThanOrEqual(1) // Shared effects context may remain unlocked.
  const notes = (await audioState(page)).notes
  await page.getByRole('heading', { level: 1 }).click()
  expect((await audioState(page)).notes).toBe(notes)
})

test('missing Web Audio keeps navigation and ON control usable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, { AudioContext: undefined })
  })
  await page.goto('/')
  await expect(
    page.getByRole('button', { name: 'Выключить музыку', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page
    .getByRole('button', { name: 'День 1. Тилли. Закрыто', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('cinematic sound defaults ON and touch or keyboard can recover blocked playback', async ({
  page,
}) => {
  test.skip(
    process.env.TEST_PRODUCTION === '1',
    'Development cinematic harness',
  )
  await installAudio(page)
  await page.goto('/scripts/story-preview.html')
  const sound = page.getByRole('button', {
    name: 'Выключить звук сказки',
    exact: true,
  })
  await expect(sound).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(async () => (await audioState(page)).attempts)
    .toBeGreaterThan(0)
  await page.evaluate(() => {
    ;(
      window as unknown as { audioTest: { allowed: boolean } }
    ).audioTest.allowed = true
    document.dispatchEvent(new Event('touchend', { bubbles: true }))
  })
  await expect
    .poll(async () => (await audioState(page)).notes)
    .toBeGreaterThan(0)
  await sound.click()
  await expect(
    page.getByRole('button', { name: 'Включить звук сказки', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(async () => (await audioState(page)).running).toBe(0)
  await page.keyboard.press('Tab')
  expect((await audioState(page)).running).toBe(0)
})
