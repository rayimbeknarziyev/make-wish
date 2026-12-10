import { expect, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
export async function verifyGiftFlow(
  parent: Page,
  child: Page,
  api: SupabaseClient,
  childId: string,
) {
  const suffix = `?child=${childId}`
  let parentNotification = false
  parent.on('websocket', (socket) =>
    socket.on('framereceived', (frame) => {
      if (String(frame.payload).includes('gift_selected'))
        parentNotification = true
    }),
  )
  await parent.goto(`/admin/rewards${suffix}`)
  await parent.getByLabel('Лавка подарков открыта').check()
  await parent
    .getByRole('button', { name: 'Сохранить настройки', exact: true })
    .click()
  await parent
    .getByRole('button', { name: 'Да, сохранить', exact: true })
    .click()
  await expect(parent.getByRole('dialog')).toHaveCount(0)
  await parent.goto(`/admin/gifts${suffix}`)
  await parent
    .getByRole('button', { name: 'Добавить подарок', exact: true })
    .click()
  await parent
    .getByLabel('Название подарка', { exact: true })
    .fill('Семейная настольная игра')
  await parent
    .getByLabel('Описание для ребёнка')
    .fill('Вечер игры вместе с семьёй')
  await parent
    .getByLabel('Фотография', { exact: false })
    .setInputFiles('public/icon-192.png')
  await expect(parent.locator('.gift-upload-preview img')).toBeVisible({
    timeout: 20000,
  })
  await parent.getByLabel('Цена в конфетках', { exact: true }).fill('999999')
  await expect(parent.locator('.price-advice')).toContainText(
    'не сможет накопить',
  )
  await parent.screenshot({
    path: 'artifacts/v2-parent-calculator-unattainable.png',
    fullPage: false,
  })
  await parent
    .getByRole('button', { name: 'Сохранить подарок', exact: true })
    .click()
  await expect(parent.getByRole('dialog')).toHaveCount(0)
  await expect(parent.locator('.parent-gift-card')).toContainText('Черновик')
  await parent
    .getByRole('button', { name: 'Изменить подарок', exact: true })
    .click()
  await parent.getByLabel('Цена в конфетках', { exact: true }).fill('100')
  await parent
    .getByLabel('Я готов(а) предоставить этот подарок ребёнку')
    .check()
  await parent.getByLabel('Видимость', { exact: true }).selectOption('active')
  await expect(parent.locator('.price-advice')).toContainText(
    'уже может выбрать',
  )
  await parent.screenshot({
    path: 'artifacts/v2-parent-gift-editor.png',
    fullPage: false,
  })
  await parent.setViewportSize({ width: 390, height: 900 })
  await parent.getByRole('dialog').evaluate((el) => {
    el.scrollTop = 0
  })
  await expect(
    parent.getByLabel('Название подарка', { exact: true }),
  ).toBeInViewport()
  expect(
    await parent
      .getByRole('dialog')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true)
  await parent.screenshot({
    path: 'artifacts/v2-parent-gift-editor-mobile.png',
  })
  await parent.setViewportSize({ width: 1280, height: 900 })
  await parent
    .getByRole('button', { name: 'Сохранить и опубликовать', exact: true })
    .click()
  await expect(parent.getByRole('dialog')).toHaveCount(0)
  const { data: ownerState, error: ownerError } = await api.rpc('shop_state', {
    p_child: childId,
  })
  expect(ownerError).toBeNull()
  const gift = ownerState.gifts.find(
    (g: { name: string }) => g.name === 'Семейная настольная игра',
  )
  expect(gift.status).toBe('active')
  expect(gift.image_path).toBeTruthy()
  // A public client cannot download a family's private image.
  const outsider = createClient(
    'https://qdisekipeetudbojdqsk.supabase.co',
    'sb_publishable_rynL8TespyZh15scH6W_ww_p58z1lC5',
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  const denied = await outsider.storage
    .from('gift-images')
    .download(gift.image_path)
  expect(denied.error).not.toBeNull()
  await child.goto('/wallet')
  await expect(child.locator('.wallet-stats').first()).toContainText('150')
  await child.screenshot({ path: 'artifacts/v2-wallet.png', fullPage: true })
  await child.goto('/shop')
  await expect(child.getByRole('heading', { level: 1 })).toHaveText(
    'Лавка Деда Мороза',
  )
  await expect(child.locator('.magical-gift')).toHaveCount(1)
  await child.screenshot({
    path: 'artifacts/v2-santa-shop.png',
    fullPage: true,
  })
  await child.setViewportSize({ width: 390, height: 900 })
  expect(
    await child.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
  await child.screenshot({
    path: 'artifacts/v2-shop-mobile.png',
    fullPage: true,
  })
  await child.setViewportSize({ width: 1280, height: 900 })
  await child
    .getByRole('button', { name: 'Посмотреть подарок', exact: true })
    .click()
  await child
    .getByRole('button', { name: 'Сделать мечтой', exact: true })
    .click()
  await expect(
    child.getByRole('button', { name: 'Моя мечта', exact: true }),
  ).toBeVisible()
  await child.screenshot({
    path: 'artifacts/v2-gift-details.png',
    fullPage: false,
  })
  await child
    .getByRole('button', { name: 'Выбрать подарок', exact: true })
    .click()
  await child
    .getByRole('button', { name: 'Да, хочу этот подарок!', exact: true })
    .click()
  await expect(child.locator('.santa-cinematic')).toBeVisible({
    timeout: 15000,
  })
  await expect(child.locator('.santa-cinematic')).toHaveClass(
    /santa-stage-[23]/,
    { timeout: 10000 },
  )
  await child.screenshot({
    path: 'artifacts/v2-santa-appearance.png',
    fullPage: false,
  })
  await child.setViewportSize({ width: 390, height: 900 })
  await expect(
    child.getByRole('button', { name: 'Закрыть сказку', exact: true }),
  ).toBeInViewport()
  await child.screenshot({ path: 'artifacts/v2-santa-mobile.png' })
  await child.setViewportSize({ width: 1280, height: 900 })
  await child
    .getByRole('button', { name: 'Закрыть сказку', exact: true })
    .click()
  await expect(child).toHaveURL(/my-gifts/)
  const { data: afterChoice } = await api.rpc('shop_state', {
    p_child: childId,
  })
  expect(afterChoice.wallet.balance).toBe(50)
  expect(afterChoice.wallet.completed).toBe(1)
  expect(afterChoice.redemptions).toHaveLength(1)
  await expect.poll(() => parentNotification, { timeout: 15000 }).toBe(true)
  const order = afterChoice.redemptions[0]
  await parent.goto(`/admin/gift-orders${suffix}`)
  await expect(parent.locator('.parent-gift-order')).toHaveCount(1)
  await parent
    .getByLabel('Личная заметка')
    .fill('PRIVATE_GIFT_PREPARATION_TEST')
  await parent
    .getByLabel('Подготовка · только для родителя')
    .selectOption('wrapped')
  await parent
    .getByRole('button', { name: 'Сохранить подготовку', exact: true })
    .click()
  await expect(
    child.getByText('В волшебной мастерской', { exact: true }),
  ).toBeVisible({ timeout: 15000 })
  await expect(child.locator('body')).not.toContainText(
    'PRIVATE_GIFT_PREPARATION_TEST',
  )
  await parent.screenshot({
    path: 'artifacts/v2-parent-orders.png',
    fullPage: true,
  })
  // Identical retry and privacy probes use the real child's SDK session, kept in test memory only.
  const session = await child.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('magic-wish-auth', 1)
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    const values = await new Promise<string[]>((resolve, reject) => {
      const r = db.transaction('session').objectStore('session').getAll()
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    db.close()
    for (const value of values) {
      try {
        const data = JSON.parse(value)
        if (data.access_token)
          return {
            access_token: data.access_token as string,
            refresh_token: data.refresh_token as string,
          }
      } catch {
        /* PKCE verifier entries are not sessions. */
      }
    }
    throw new Error('No child session')
  })
  const childApi = createClient(
    'https://qdisekipeetudbojdqsk.supabase.co',
    'sb_publishable_rynL8TespyZh15scH6W_ww_p58z1lC5',
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  await childApi.auth.setSession(session)
  const { data: privateRows } = await childApi
    .from('gift_fulfillment')
    .select('*')
  expect(privateRows).toEqual([])
  const { error: writeError } = await childApi
    .from('candy_transactions')
    .insert({
      child_id: childId,
      transaction_type: 'mission_reward',
      signed_amount: 9999,
      idempotency_key: 'illegal',
      description: 'illegal',
    })
  expect(writeError).not.toBeNull()
  const { data: retry, error: retryError } = await childApi.rpc('redeem_gift', {
    p_child: childId,
    p_gift: gift.id,
    p_expected_price: 100,
    p_request: order.redemption_request_id,
  })
  expect(retryError).toBeNull()
  expect(retry.redemption.id).toBe(order.id)
  expect(retry.balance).toBe(50)
  const { error: reverseError } = await api.rpc('reverse_approval', {
    p_child: childId,
    p_day: 1,
  })
  expect(reverseError?.message).toContain('REWARD_ALREADY_SPENT')
  await parent
    .getByRole('button', { name: 'Отменить и вернуть конфетки', exact: true })
    .click()
  await parent
    .getByRole('button', { name: 'Да, отменить и вернуть', exact: true })
    .click()
  await expect(
    child.getByText('Выбор отменён, конфетки вернулись', { exact: true }),
  ).toBeVisible({ timeout: 15000 })
  const { data: afterRefund } = await api.rpc('shop_state', {
    p_child: childId,
  })
  expect(afterRefund.wallet.balance).toBe(150)
  expect(
    afterRefund.gifts.find((g: { id: string }) => g.id === gift.id)
      .available_quantity,
  ).toBe(1)
  // The image remains referenced in redemption history; remove it after exact QA-family cleanup.
  await parent.goto('/admin/missions')
  return gift.image_path as string
}
