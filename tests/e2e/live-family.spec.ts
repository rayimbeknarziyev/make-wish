import { test, expect } from '@playwright/test'
import { randomBytes, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import type { AdventureState } from '../../src/types/domain'
import { verifyGiftFlow } from './helpers/gift-flow'
import { verifyRoomScenes } from './helpers/room-flow'

// Explicit opt-in: creates one disposable confirmed parent and two child Auth sessions,
// runs real network tests against the linked project, and removes only those generated IDs.
test.describe('live Supabase family workflow', () => {
  test.skip(
    process.env.RUN_LIVE_E2E !== '1',
    'Set RUN_LIVE_E2E=1 with the intended project linked for disposable live QA.',
  )
  test.setTimeout(300000)
  const parentId = randomUUID(),
    email = `magic-wish-qa-${parentId}@example.invalid`,
    password = randomBytes(24).toString('base64url')
  const userIds: string[] = []
  let childId: string | undefined
  let giftImagePath: string | undefined
  const url = 'https://qdisekipeetudbojdqsk.supabase.co',
    key = 'sb_publishable_rynL8TespyZh15scH6W_ww_p58z1lC5'
  const api = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  function sql(text: string) {
    mkdirSync('artifacts', { recursive: true })
    const path = `artifacts/qa-${randomUUID()}.sql`
    try {
      writeFileSync(path, text, { mode: 0o600 })
      return execFileSync(
        process.execPath,
        [
          'node_modules/supabase/dist/supabase.js',
          'db',
          'query',
          '--remote',
          '--file',
          path,
          '--yes',
        ],
        { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] },
      )
    } catch {
      throw new Error(
        'Disposable QA SQL operation failed; check the linked CLI session. Query and credentials are suppressed.',
      )
    } finally {
      unlinkSync(path)
    }
  }
  test.beforeAll(async () => {
    sql(`begin;
    insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,is_anonymous,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
    values('00000000-0000-0000-0000-000000000000','${parentId}','authenticated','authenticated','${email}',extensions.crypt('${password}',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',false,now(),now(),'','','','');
    insert into auth.identities(provider_id,user_id,identity_data,provider,created_at,updated_at) values('${parentId}','${parentId}','{"sub":"${parentId}","email":"${email}","email_verified":true}','email',now(),now());
    commit;`)
    const { error } = await api.auth.signInWithPassword({ email, password })
    expect(error?.message).toBeUndefined()
  })
  test.afterAll(async () => {
    const images = new Set<string>(giftImagePath ? [giftImagePath] : [])
    if (childId) {
      const { data } = await api.storage
        .from('gift-images')
        .list(`${parentId}/${childId}`)
      for (const item of data ?? [])
        if (item.name) images.add(`${parentId}/${childId}/${item.name}`)
    }
    // First remove only the generated family's references, then remove its immutable test image.
    sql(`delete from public.children where parent_id='${parentId}';`)
    if (images.size) await api.storage.from('gift-images').remove([...images])
    await api.auth.signOut()
    sql(
      `begin; delete from public.children where parent_id='${parentId}'; delete from auth.users where id in (${[parentId, ...userIds].map((id) => `'${id}'`).join(',')}); commit;`,
    )
  })
  test('pair, submit, receive real Realtime approval, restore, refresh, reverse and revoke', async ({
    browser,
  }) => {
    const parentContext = await browser.newContext(),
      childContext = await browser.newContext()
    const parent = await parentContext.newPage(),
      child = await childContext.newPage()
    parent.on('response', (response) => {
      if (response.url().includes('/rpc/is_parent'))
        console.log('Parent permission check HTTP', response.status())
    })
    parent.on('requestfailed', (request) => {
      if (
        request.url().includes('/supabase.co/') ||
        request.url().includes('.supabase.co/')
      )
        console.log(
          'Parent network request failed',
          new URL(request.url()).pathname,
          request.failure()?.errorText,
        )
    })
    child.on('response', async (response) => {
      if (response.url().includes('/auth/v1/signup') && response.ok()) {
        const body = await response.json()
        const id = body.user?.id
        if (id && !userIds.includes(id)) userIds.push(id)
      }
    })
    let realtimeCompletion = false
    child.on('websocket', (socket) =>
      socket.on('framereceived', (frame) => {
        const payload = String(frame.payload)
        if (
          payload.includes('postgres_changes') &&
          payload.includes('completed')
        )
          realtimeCompletion = true
      }),
    )
    await parent.goto('/login')
    await parent.getByLabel('Электронная почта').fill(email)
    await parent.getByLabel('Пароль', { exact: true }).fill(password)
    await parent.getByRole('button', { name: 'Открыть кабинет' }).click()
    await expect(
      parent.getByRole('heading', { name: 'Кабинет родителя' }),
    ).toBeVisible({ timeout: 20000 })
    await parent.getByRole('button', { name: 'Добавить ребёнка' }).click()
    await parent.getByLabel('Имя ребёнка').fill('Маленький волшебник')
    await parent
      .getByRole('button', { name: 'Создать приключение', exact: true })
      .click()
    await expect(parent.locator('.stat').first()).toContainText('31')
    const { data: families, error } = await api.rpc('list_children')
    expect(error).toBeNull()
    childId = families[0].id
    await parent.getByRole('link', { name: 'Устройства', exact: true }).click()
    await parent
      .getByRole('button', { name: 'Создать код на 10 минут' })
      .click()
    const code = (await parent.locator('output').innerText()).replaceAll(
      ' ',
      '',
    )
    await child.goto('/pair')
    await child.getByLabel('Волшебный код').fill(code)
    await child.getByRole('button', { name: 'Начать приключение' }).click()
    await expect(child.getByRole('heading', { level: 1 })).toContainText(
      'звезда желаний',
      { timeout: 20000 },
    )
    await child.screenshot({
      path: 'artifacts/v2-christmas-tree.png',
      fullPage: true,
    })
    await child
      .getByRole('link', { name: 'День 1. Тилли. Доступно', exact: true })
      .click()
    await expect(child.locator('.cinematic-portal')).toBeVisible()
    await child.screenshot({ path: 'artifacts/v2-character-portal.png' })
    await expect(child.locator('.character-frame img')).toBeVisible()
    await expect(child.locator('.room-card.dimmed')).toHaveCount(3, {
      timeout: 35000,
    })
    await verifyRoomScenes(child, false)
    await child.getByRole('button', { name: 'Я выполнил задание!' }).click()
    await expect(
      child.getByText(
        'Покажи маме, как ты выполнил задание. Волшебство уже близко!',
      ),
    ).toBeVisible()
    await parent.getByRole('link', { name: 'Задания', exact: true }).click()
    const first = parent.locator('.admin-mission').first()
    await expect(first).toContainText('Ждёт подтверждения')
    await first.getByRole('button', { name: 'Подтвердить выполнение' }).click()
    await expect(child.locator('.room-card.restored')).toHaveCount(3, {
      timeout: 15000,
    })
    expect(realtimeCompletion).toBe(true)
    await expect(
      child.getByText('Мама подтвердила: чудо свершилось!'),
    ).toBeVisible()
    await expect
      .poll(
        () =>
          child
            .locator('.room-card')
            .nth(2)
            .evaluate((element) => getComputedStyle(element).filter),
        { timeout: 10000 },
      )
      .toContain('brightness(1)')
    await child.screenshot({
      path: 'artifacts/live-adventure-restored.png',
      fullPage: true,
    })
    await verifyRoomScenes(child, true)
    await child.reload()
    await expect(child.locator('.room-card.restored')).toHaveCount(3)
    await expect(child.locator('.flying-star')).toHaveCount(0)
    await child.goto('/')
    await expect(child.locator('.star-count')).toContainText('1')
    await child
      .getByRole('link', { name: 'День 1. Тилли. Выполнено', exact: true })
      .click()
    await expect(child.locator('.room-card.restored')).toHaveCount(3)
    await child.goto('/adventure/31')
    await expect(
      child.getByRole('heading', { name: 'Эта дверь пока закрыта' }),
    ).toBeVisible()
    await child.goto('/adventure/1')
    await first.getByRole('button', { name: 'Отменить подтверждение' }).click()
    await parent.getByRole('button', { name: 'Да, подтверждаю' }).click()
    // Reload reconnects Realtime; permit the documented 30-second polling fallback.
    await expect(child.locator('.room-card.dimmed')).toHaveCount(3, {
      timeout: 35000,
    })
    // Direct parent approval works without a new child submission.
    await first.getByRole('button', { name: 'Подтвердить выполнение' }).click()
    await expect(child.locator('.room-card.restored')).toHaveCount(3)
    const { data: state } = await api.rpc('adventure_state', {
      p_child: childId,
    })
    expect((state as AdventureState).completed).toBe(1)
    giftImagePath = await verifyGiftFlow(parent, child, api, childId!)
    // Finish the disposable adventure through the same authenticated, validated RPCs.
    sql(`begin; select set_config('request.jwt.claim.sub','${parentId}',true); set local role authenticated;
      do $$ begin for i in 2..31 loop perform public.unlock_day('${childId}',i); perform public.approve_mission('${childId}',i); end loop; end $$; commit;`)
    await child.goto('/certificate')
    await expect(child.getByRole('heading', { level: 1 })).toContainText(
      'маленького волшебника',
      { timeout: 15000 },
    )
    await expect(child.locator('.certificate h2')).toHaveText(
      'Маленький волшебник',
    )
    await child.screenshot({
      path: 'artifacts/live-certificate.png',
      fullPage: true,
    })
    await child.setViewportSize({ width: 390, height: 844 })
    await child.screenshot({
      path: 'artifacts/live-certificate-mobile.png',
      fullPage: true,
    })
    const { error: resetError } = await api.rpc('reset_progress', {
      p_child: childId,
    })
    expect(resetError).toBeNull()
    await expect(
      child.getByRole('heading', { name: 'Диплом ещё ждёт своего героя' }),
    ).toBeVisible({ timeout: 15000 })
    await child.goto('/adventure/1')
    await parent.getByRole('link', { name: 'Устройства', exact: true }).click()
    await parent.getByRole('button', { name: 'Отключить', exact: true }).click()
    await expect(
      child.getByRole('heading', { name: 'Эта дверь пока закрыта' }),
    ).toBeVisible({ timeout: 35000 })
    await parentContext.close()
    await childContext.close()
  })
})
