import { test, expect, type Page } from '@playwright/test'
// Scene-clock assertions use the subtitle timing, independent of installed voices.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('voice-muted', 'true'))
})
test.skip(process.env.TEST_PRODUCTION === '1', 'Development-only story harness')
async function mockStory(
  page: Page,
  options: { complete?: boolean; seen?: boolean } = {},
) {
  const seen = new Set<string>()
  const writes: string[] = []
  await page.route('**/rest/v1/rpc/story_state', async (route) => {
    const id = route.request().postDataJSON().p_child
    await route.fulfill({
      json: {
        intro_seen: options.seen || seen.has(id + ':intro'),
        finale_seen: seen.has(id + ':finale'),
        complete: !!options.complete,
        completion_signature: options.complete ? 'approved-events' : null,
        deeds: options.complete ? 31 : 0,
        rooms: options.complete ? 93 : 0,
        friends: options.complete ? 31 : 0,
        stars: options.complete ? 31 : 0,
      },
    })
  })
  await page.route('**/rest/v1/rpc/mark_story_seen', async (route) => {
    const data = route.request().postDataJSON()
    seen.add(data.p_child + ':' + data.p_kind)
    writes.push(data.p_kind)
    await route.fulfill({ status: 204, body: '' })
  })
  return writes
}
test('first intro, personalized name, pause, skip, returning child, independent profiles and reward-free replay', async ({
  page,
}) => {
  await page.clock.install()
  const writes = await mockStory(page)
  await page.goto('/scripts/story-preview.html?gate=auto')
  const cinema = page.getByRole('dialog')
  await expect(cinema).toBeVisible()
  await page.getByRole('button', { name: 'Приостановить сказку' }).click()
  await expect(cinema).toHaveClass(/story-paused/)
  await page.getByRole('button', { name: 'Продолжить сказку' }).click()
  await page.clock.runFor(24500)
  await expect(page.locator('.story-caption')).toContainText('Алиса')
  await page.getByRole('button', { name: 'Пропустить', exact: true }).click()
  await page.clock.runFor(1200)
  await expect(cinema).toHaveCount(0)
  // Dismissal hides the cinema before the asynchronous persistence request lands.
  await expect.poll(() => writes).toEqual(['intro'])
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Вспомнить начало сказки' }),
  ).toBeVisible()
  await expect(cinema).toHaveCount(0)
  await page.getByRole('button', { name: 'Вспомнить начало сказки' }).click()
  await expect(cinema).toBeVisible()
  await page.keyboard.press('Escape')
  await page.clock.runFor(1200)
  expect(writes).toEqual(['intro'])
  await page.getByRole('button', { name: 'Другой ребёнок' }).click()
  await expect(cinema).toBeVisible()
})
test('finale needs verified completion; skip shows verified statistics', async ({
  page,
}) => {
  const writes = await mockStory(page, { complete: true })
  await page.goto('/scripts/story-preview.html?gate=auto')
  await expect(page.getByRole('dialog')).toHaveAttribute(
    'aria-label',
    'Финал волшебной сказки',
  )
  await page.getByRole('button', { name: 'Пропустить', exact: true }).click()
  await expect(page.locator('.story-stats')).toContainText('93')
  await expect(
    page.getByRole('link', { name: 'Получить диплом героя' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Вернуться в волшебный мир' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(writes).toEqual(['finale'])
})
test('returning unfinished child has no finale and parent previews write no state or rewards', async ({
  page,
}) => {
  const writes = await mockStory(page, { seen: true })
  await page.goto('/scripts/story-preview.html?gate=auto')
  await expect(
    page.getByRole('button', { name: 'Вспомнить начало сказки' }),
  ).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Посмотреть финал ещё раз' }),
  ).toHaveCount(0)
  await page.goto('/scripts/story-preview.html?gate=preview')
  await page
    .getByRole('button', { name: 'Посмотреть финал', exact: true })
    .click()
  await page.getByRole('button', { name: 'Пропустить', exact: true }).click()
  await expect(page.locator('.story-victory')).toContainText(
    'Предпросмотр финала',
  )
  await expect(page.locator('.story-stats')).toHaveCount(0)
  await expect(
    page.getByRole('link', { name: 'Получить диплом героя' }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: 'Вернуться в волшебный мир' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(writes).toEqual([])
})
for (const size of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1440, height: 900 },
]) {
  test(`cinematic layout and failed assets at ${size.width}x${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size)
    await page.route('**/assets/cinematics/wishing-star.webp', (route) =>
      route.abort(),
    )
    await page.goto('/scripts/story-preview.html')
    await expect(page.locator('.story-art-unavailable')).toBeVisible()
    await expect(page.locator('.story-caption')).toBeInViewport()
    await expect(
      page.getByRole('button', { name: 'Пропустить', exact: true }),
    ).toBeInViewport()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({ path: `artifacts/story/intro-${size.width}.png` })
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}
test('reduced motion preserves subtitles, final action and keyboard escape', async ({
  page,
}) => {
  await page.clock.install()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/scripts/story-preview.html')
  await expect(page.getByRole('dialog')).toHaveClass(/story-reduced/)
  await page.clock.runFor(37000)
  await expect(
    page.getByRole('button', { name: 'Начать волшебное приключение' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await page.clock.runFor(100)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
test('finale celebrates every original friend and reaches the reconciliation and medal', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/scripts/story-preview.html?kind=finale')
  const sources = new Set<string>()
  for (const elapsed of [11500, 5000, 5000]) {
    await page.clock.runFor(elapsed)
    for (const src of await page
      .locator('.story-friend img')
      .evaluateAll((images) =>
        images.map((image) => image.getAttribute('src')!),
      ))
      sources.add(src)
  }
  expect(sources.size).toBe(31)
  await page.clock.runFor(6000)
  await expect(page.locator('.story-yaga')).toHaveAttribute(
    'src',
    /baba-yaga-kind/,
  )
  await page.screenshot({ path: 'artifacts/story/reconciliation.png' })
  await page.clock.runFor(27000)
  await expect(page.locator('.story-medal')).toBeVisible()
  await page.screenshot({ path: 'artifacts/story/victory.png' })
})
