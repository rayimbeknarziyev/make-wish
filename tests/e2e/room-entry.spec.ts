import { test, expect } from '@playwright/test'
import manifest from '../../src/data/panorama-manifest.json' with { type: 'json' }

test.skip(process.env.TEST_PRODUCTION === '1', 'Development art-review harness')

for (const width of [390, 1280]) {
  for (const hero of [1, 2, 4, 11, 31]) {
    test(`hero ${hero} at ${width}: themed entry reveals ready room`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(`/scripts/panorama-preview.html?hero=${hero}&room=2`)
      await expect(page.locator('.panorama-viewer')).toHaveAttribute(
        'data-ready',
        'true',
      )
      await expect(page.locator('.enchanted-portal')).toHaveCount(0)
      await expect(page.locator('.psv-loader-container')).toBeHidden()
      await expect(page.locator('.preview-fallback')).toHaveCount(0)
      await expect(
        page.getByRole('button', { name: 'Приблизить', exact: true }),
      ).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
      await page.screenshot({
        path: `artifacts/room-entry/hero-${hero}-${width}.png`,
      })
    })
  }
}

test('mobile skip waits for the texture; one loading status; then releases controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/assets/panoramas/02/*', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/scripts/panorama-preview.html?hero=2&room=2')
  const portal = page.locator('.enchanted-portal')
  await expect(portal).toHaveClass(/atmosphere-clouds/)
  await expect(page.getByRole('status')).toHaveCount(1)
  await expect(page.locator('.enchanted-particles i')).toHaveCount(10)
  await expect(page.locator('.enchanted-caption')).toBeInViewport()
  await expect(
    page.getByRole('button', { name: 'Пропустить вступление' }),
  ).toBeInViewport()
  await page.screenshot({
    path: 'artifacts/room-entry/cloud-portal-mobile.png',
    animations: 'disabled',
  })
  await page.getByRole('button', { name: 'Пропустить вступление' }).click()
  await expect(portal).toBeVisible()
  await expect(page.locator('.panorama-viewer')).toHaveAttribute(
    'data-ready',
    'false',
  )
  release()
  await expect(page.locator('.panorama-viewer')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await expect(portal).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveCount(0)
})

test('reduced motion reveals the room without particles or a stuck intro', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/scripts/panorama-preview.html?hero=11&room=1')
  await expect(page.locator('.panorama-viewer')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await expect(page.locator('.enchanted-portal')).toHaveCount(0)
})

test('switching texture quality preserves the camera and waits for the replacement texture', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/scripts/panorama-preview.html?hero=2&room=2')
  const sphere = page.locator('.panorama-viewer')
  await expect(sphere).toHaveAttribute('data-ready', 'true')
  await expect(page.locator('.enchanted-portal')).toHaveCount(0)
  await sphere.focus()
  await page.keyboard.press('ArrowRight')
  const yaw = Number(await sphere.getAttribute('data-yaw'))
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/assets/panoramas/02/*4096.webp', async (route) => {
    await held
    await route.continue()
  })
  await page.locator('.panorama-toolbar select').selectOption('high')
  await expect(sphere).toHaveAttribute('data-ready', 'false')
  await expect(page.getByRole('status')).toHaveCount(1)
  release()
  await expect(sphere).toHaveAttribute('data-ready', 'true')
  await expect(page.locator('.enchanted-portal')).toHaveCount(0)
  expect(Number(await sphere.getAttribute('data-yaw'))).toBeCloseTo(yaw, 4)
})

test('all 93 associations open in the 360 viewer on first layout', async ({
  page,
}) => {
  test.setTimeout(240000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const room of manifest) {
    await page.goto(
      `/scripts/panorama-preview.html?hero=${room.characterId}&room=${room.roomNumber}`,
    )
    await expect(page.locator('.panorama-viewer'), room.id).toHaveAttribute(
      'data-ready',
      'true',
    )
    await expect(page.locator('.preview-fallback'), room.id).toHaveCount(0)
  }
})

test('phone touch drag and pinch zoom control the sphere', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  await page.goto('/scripts/panorama-preview.html?hero=2&room=3')
  const sphere = page.locator('.panorama-viewer')
  await expect(sphere).toHaveAttribute('data-ready', 'true')
  await expect(page.locator('.enchanted-portal')).toHaveCount(0)
  const client = await context.newCDPSession(page)
  const before = Number(await sphere.getAttribute('data-yaw'))
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 300, y: 420, id: 0 }],
  })
  for (let x = 280; x >= 100; x -= 20)
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: 420, id: 0 }],
    })
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await expect
    .poll(async () =>
      Math.abs(Number(await sphere.getAttribute('data-yaw')) - before),
    )
    .toBeGreaterThan(0.2)
  const zoom = Number(await sphere.getAttribute('data-zoom'))
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 140, y: 420, id: 0 },
      { x: 240, y: 420, id: 1 },
    ],
  })
  for (let step = 1; step <= 5; step++)
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: 140 - step * 15, y: 420, id: 0 },
        { x: 240 + step * 15, y: 420, id: 1 },
      ],
    })
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await expect
    .poll(async () => Number(await sphere.getAttribute('data-zoom')))
    .toBeGreaterThan(zoom)
  await context.close()
})
