import { test, expect, type Page } from '@playwright/test'
import { characters } from '../../src/data/characters'
import type { AdventureState, Mission } from '../../src/types/domain'

test.skip(
  process.env.TEST_PRODUCTION === '1',
  'Uses development modules to seed mock Auth sessions',
)

for (const width of [390, 1280]) {
  test(`parent unlocks several missions and child receives them at ${width}px`, async ({
    browser,
  }) => {
    const parentContext = await browser.newContext({
      viewport: { width, height: 900 },
    })
    const childContext = await browser.newContext({
      viewport: { width, height: 900 },
    })
    const unlocked = new Set([1])
    const child = {
      id: '00000000-0000-0000-0000-000000000010',
      parent_id: '00000000-0000-0000-0000-000000000001',
      name: 'Миша',
      adventure_start_date: '2026-12-11',
      timezone: 'Asia/Tashkent',
    }
    const missions: Mission[] = characters.map((c) => ({
      day: c.day,
      mission_text: 'Помоги украсить дом',
      dialogue_text: 'Добро пожаловать!',
      thank_you_text: 'Спасибо за добро!',
      manual_unlock: false,
      status: c.day === 1 ? 'completed' : 'not_started',
      completion_event_id: c.day === 1 ? 'completed-first' : null,
      approved_at: c.day === 1 ? '2026-12-11T00:00:00Z' : null,
      room_titles: ['Первая комната', 'Вторая комната', 'Третья комната'],
      room_messages: ['Спасибо', 'Спасибо', 'Спасибо'],
    }))
    async function prepare(page: Page, parent: boolean) {
      const user = {
        id: parent ? child.parent_id : '00000000-0000-0000-0000-000000000002',
        aud: 'authenticated',
        role: 'authenticated',
        is_anonymous: !parent,
        email_confirmed_at: parent ? '2026-12-01T00:00:00Z' : undefined,
        app_metadata: {},
        user_metadata: {},
        created_at: '2026-12-01T00:00:00Z',
      }
      await page.route('**/auth/v1/user', (route) =>
        route.fulfill({ json: user }),
      )
      await page.route('**/rest/v1/rpc/**', async (route) => {
        const fn = route.request().url().split('/').at(-1)
        if (fn === 'is_parent') return route.fulfill({ json: parent })
        if (fn === 'list_children') return route.fulfill({ json: [child] })
        if (fn === 'unlock_day') {
          expect(parent).toBe(true)
          unlocked.add(route.request().postDataJSON().p_day)
          return route.fulfill({ status: 204, body: '' })
        }
        if (fn === 'adventure_state') {
          const state: AdventureState = {
            child,
            server_now: '2026-12-11T01:00:00Z',
            current_day: 1,
            next_unlock_at: '2026-12-11T19:00:00Z',
            completed: 1,
            unlocked_days: [...unlocked],
            missions: missions
              .filter((m) => parent || unlocked.has(m.day))
              .map((m) => ({
                ...m,
                manual_unlock: m.day !== 1 && unlocked.has(m.day),
              })),
            settings: {
              music_enabled: false,
              sound_effects_enabled: false,
              animations_enabled: false,
              voice_enabled: false,
            },
          }
          return route.fulfill({ json: state })
        }
        if (fn === 'story_state')
          return route.fulfill({
            json: { intro_seen: true, finale_seen: false, complete: false },
          })
        // Shop is outside this fixture; availability does not depend on it.
        return route.fulfill({ status: 200, json: null })
      })
      await page.goto('/login')
      await page.evaluate(
        async ({ user }) => {
          const storagePath = '/src/lib/auth-storage.ts'
          const envPath = '/src/lib/env.ts'
          const { authStorage } = await import(storagePath)
          const { env } = await import(envPath)
          const host = new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]
          const payload = btoa(
            JSON.stringify({
              sub: user.id,
              exp: Math.floor(Date.now() / 1000) + 3600,
            }),
          )
          await authStorage.setItem(
            `sb-${host}-auth-token`,
            JSON.stringify({
              access_token: `eyJhbGciOiJIUzI1NiJ9.${payload}.mock`,
              refresh_token: 'mock-refresh',
              token_type: 'bearer',
              expires_at: Math.floor(Date.now() / 1000) + 3600,
              user,
            }),
          )
        },
        { user },
      )
    }
    try {
      const parent = await parentContext.newPage()
      const childPage = await childContext.newPage()
      await prepare(parent, true)
      await prepare(childPage, false)
      await parent.goto('/admin')
      await childPage.goto('/')
      const next = parent.getByRole('button', {
        name: 'Открыть следующего героя',
      })
      await expect(next).toBeEnabled()
      for (const day of [2, 3, 4]) {
        await next.click()
        await expect(parent.locator('.unlock-next')).toContainText(
          characters[day].name,
        )
        await expect(
          parent.locator('.admin-mission').nth(day - 1),
        ).toContainText('Открыто родителем')
      }
      await childPage.evaluate(() => window.dispatchEvent(new Event('online')))
      await childPage.locator('.accessible-days summary').click()
      await expect(childPage.locator('.day-list a')).toHaveCount(4)
      await childPage.locator('.day-list a').nth(2).click()
      await expect(childPage).toHaveURL(/\/adventure\/3$/)
      const art = childPage.locator('.character-full-art > img')
      await expect(art).toBeVisible()
      await expect(art).toHaveJSProperty('naturalWidth', 133)
      await childPage.screenshot({
        path: `artifacts/hero-3-full-${width}.png`,
        animations: 'disabled',
      })
      await parent.screenshot({
        path: `artifacts/admin-unlocks-${width}.png`,
        fullPage: true,
        animations: 'disabled',
      })
      expect(
        await parent.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
      await parent.reload()
      await expect(parent.locator('.unlock-next')).toContainText(
        characters[4].name,
      )
      expect([...unlocked]).toEqual([1, 2, 3, 4])
    } finally {
      await parentContext.close()
      await childContext.close()
    }
  })
}
