import type { Page } from '@playwright/test'
import type { AdventureState } from '../../../src/types/domain'
import type { ShopState } from '../../../src/types/economy'
import { characters } from '../../../src/data/characters'

export async function prepareThemeFamily(page: Page) {
  const child = {
    id: '00000000-0000-0000-0000-000000000010',
    parent_id: '00000000-0000-0000-0000-000000000001',
    name: 'Миша',
    adventure_start_date: '2026-12-11',
    timezone: 'Asia/Tashkent',
  }
  const adventure: AdventureState = {
    child,
    server_now: '2026-12-11T01:00:00Z',
    current_day: 1,
    next_unlock_at: '2026-12-11T19:00:00Z',
    completed: 1,
    unlocked_days: [1, 2, 3, 4],
    missions: characters.map((c) => ({
      day: c.day,
      mission_text: 'Помоги украсить дом к празднику',
      dialogue_text: 'Миша, как хорошо, что ты пришёл!',
      thank_you_text: 'Спасибо за доброе дело!',
      manual_unlock: c.day > 1 && c.day <= 4,
      status: c.day === 1 ? 'completed' : 'not_started',
      completion_event_id: c.day === 1 ? 'completed-first' : null,
      approved_at: c.day === 1 ? '2026-12-11T00:00:00Z' : null,
      room_titles: ['Снежная гостиная', 'Комната чудес', 'Тёплая мастерская'],
      room_messages: ['Спасибо!', 'Свет вернулся!', 'Как уютно!'],
    })),
    settings: {
      music_enabled: false,
      sound_effects_enabled: false,
      animations_enabled: false,
      voice_enabled: false,
    },
  }
  const shop: ShopState = {
    child,
    server_now: adventure.server_now,
    today: '2026-12-11',
    settings: {
      reward_per_room: 50,
      shop_enabled: true,
      shop_available_from: null,
      delivery_occasion: 'Новогодний праздник',
      holiday_date: '2026-12-31',
      candy_sound: false,
      celebrations: false,
    },
    wallet: {
      balance: 900,
      earned: 900,
      spent: 0,
      completed: 1,
      reward_per_room: 50,
      daily_reward: 150,
      future: characters
        .slice(1)
        .map((c) => ({ day: c.day, amount: 150, available_on: '2026-12-31' })),
    },
    gifts: ['Набор для волшебного творчества', 'Семейная настольная игра'].map(
      (name, i) => ({
        id: `00000000-0000-0000-0000-00000000002${i}`,
        parent_id: child.parent_id,
        child_id: child.id,
        name,
        description: 'Маленькое новогоднее чудо для всей семьи',
        image_path: null,
        candy_price: 300 + i * 150,
        available_quantity: 1,
        allow_multiple_redemptions: false,
        status: 'active',
        available_from: null,
        available_until: null,
        delivery_occasion: 'Новогодний праздник',
        parent_committed: true,
        created_at: adventure.server_now,
      }),
    ),
    overrides: [],
    transactions: [],
    redemptions: [],
    fulfillment: [],
    notifications: [],
    favorite: null,
  }
  const user = {
    id: child.parent_id,
    aud: 'authenticated',
    role: 'authenticated',
    is_anonymous: false,
    email_confirmed_at: '2026-12-01T00:00:00Z',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-12-01T00:00:00Z',
  }
  await page.route('**/auth/v1/user', (route) => route.fulfill({ json: user }))
  await page.route('**/rest/v1/rpc/**', (route) => {
    const method = route.request().url().split('/').at(-1)
    const payload: Record<string, unknown> = {
      is_parent: true,
      list_children: [child],
      adventure_state: adventure,
      shop_state: shop,
      story_state: {
        intro_seen: true,
        finale_seen: false,
        complete: false,
        completion_signature: null,
        deeds: 1,
        rooms: 3,
        friends: 1,
        stars: 1,
      },
    }
    if (method && method in payload)
      return route.fulfill({ json: payload[method] })
    return route.fulfill({ status: 204, body: '' })
  })
  await page.goto('/login')
  await page.evaluate(
    async ({ user }) => {
      const storagePath = '/src/lib/auth-storage.ts'
      const envPath = '/src/lib/env.ts'
      const { authStorage } = await import(storagePath)
      const { env } = await import(envPath)
      const host = new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]
      const expires = Math.floor(Date.now() / 1000) + 3600
      const payload = btoa(JSON.stringify({ sub: user.id, exp: expires }))
      await authStorage.setItem(
        `sb-${host}-auth-token`,
        JSON.stringify({
          access_token: `eyJhbGciOiJIUzI1NiJ9.${payload}.mock`,
          refresh_token: 'mock-refresh',
          token_type: 'bearer',
          expires_at: expires,
          user,
        }),
      )
      localStorage.setItem('voice-muted', 'true')
    },
    { user },
  )
}
