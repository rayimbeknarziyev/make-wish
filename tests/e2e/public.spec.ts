import { test, expect } from '@playwright/test'
for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
  test(`public tree and overlay at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'звезда желаний',
    )
    await expect(page.locator('.ornament')).toHaveCount(31)
    await expect(page.locator('.progress-ornament')).toHaveCount(0)
    // The two upper rows contain actual heroes, not a decorative empty slot.
    const layout = await page
      .locator('.ornament')
      .evaluateAll((ornaments) =>
        ornaments.map((el) => ({
          x: parseFloat((el as HTMLElement).style.left),
          y: parseFloat((el as HTMLElement).style.top),
        })),
      )
    const upper = layout
      .filter((p) => p.y > 20 && p.y < 29)
      .sort((a, b) => a.x - b.x)
    const next = layout
      .filter((p) => p.y > 30 && p.y < 40)
      .sort((a, b) => a.x - b.x)
    expect(upper).toHaveLength(2)
    expect(next).toHaveLength(3)
    expect((upper[0].x + upper[1].x) / 2).toBeCloseTo(49.0625, 1)
    expect(next[1].x - next[0].x).toBeCloseTo(next[2].x - next[1].x, 1)
    await expect
      .poll(() =>
        page
          .locator('.tree-original')
          .evaluate((img: HTMLImageElement) => img.currentSrc),
      )
      .toContain('/assets/enhanced/tree/')
    await expect
      .poll(() =>
        page
          .locator('.ornament-portrait img')
          .first()
          .evaluate((img: HTMLImageElement) => img.currentSrc),
      )
      .toContain('/assets/enhanced/characters/')
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    const canvas = await page.locator('.tree-canvas').boundingBox()
    expect(canvas).not.toBeNull()
    for (const day of [1, 7, 8, 30, 31]) {
      const ornament = await page
        .locator('.ornament')
        .nth(day - 1)
        .boundingBox()
      expect(ornament).not.toBeNull()
      expect(ornament!.x).toBeGreaterThanOrEqual(canvas!.x - 1)
      expect(ornament!.x + ornament!.width).toBeLessThanOrEqual(
        canvas!.x + canvas!.width + 1,
      )
    }
    await page.screenshot({
      path: `artifacts/home-${width}.png`,
      fullPage: true,
    })
  })
}

test('missing enhanced tree falls back to preserved original', async ({
  page,
}) => {
  await page.route('**/assets/enhanced/tree/**', (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('.tree-original')).toHaveAttribute(
    'src',
    '/assets/backgrounds/christmas-tree.webp',
  )
  await expect
    .poll(() =>
      page
        .locator('.tree-original')
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0)
})
test('locked ornament opens an accessible dialog', async ({ page }) => {
  await page.goto('/')
  await page
    .getByRole('button', { name: 'День 1. Тилли. Закрыто', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('promoted upper-right hero retains its locked interaction', async ({ page }) => {
  await page.goto('/')
  const promoted = page.getByRole('button', { name: /^День 29\./ })
  const name = await promoted.locator('.ornament-tooltip').textContent()
  await expect(promoted.locator('.ornament-status svg')).toBeVisible()
  await promoted.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('heading')).toHaveText(name!)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
test('private route gates unauthenticated visitors', async ({ page }) => {
  await page.goto('/adventure/31')
  await expect(page).toHaveURL(/\/pair/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ключик')
})
test('parent route gates unauthenticated visitors', async ({ page }) => {
  await page.goto('/admin/missions')
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByLabel('Электронная почта')).toBeVisible()
})
test('registration and password recovery routes', async ({ page }) => {
  await page.goto('/register')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Создадим вашу сказку',
  )
  await expect(page.getByLabel('Пароль')).toHaveAttribute('minlength', '10')
  await page.goto('/forgot-password')
  await expect(
    page.getByRole('button', { name: 'Получить письмо' }),
  ).toBeVisible()
})
test('Russian not-found page', async ({ page }) => {
  await page.goto('/lost-in-snow')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'затерялась в снегу',
  )
})
test('reduced motion disables snow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.snow')).toBeHidden()
})

test('restored hero 3 loads with full framing and contained portraits', async ({ page }) => {
  await page.goto('/')
  const portrait = page.locator('img[src="/assets/characters/03-zvenka-full.svg"]')
  await portrait.scrollIntoViewIfNeeded()
  await expect(portrait).toHaveJSProperty('naturalWidth', 133)
  await expect(portrait).toHaveJSProperty('naturalHeight', 158)
  for (const img of await page.locator('.ornament-portrait img').all()) {
    await expect(img).toHaveCSS('object-fit', 'contain')
    await expect(img).toHaveCSS('object-position', '50% 0%')
  }
})
