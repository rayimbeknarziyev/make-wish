import { expect, type Page } from '@playwright/test'
export async function verifyRoomScenes(page: Page, restored: boolean) {
  await expect(page.locator('.living-character')).toHaveCSS('opacity', '1')
  await page.screenshot({
    path: `artifacts/v2-tilli-${restored ? 'restored' : 'before'}.png`,
    fullPage: true,
  })
  for (const number of [1, 2, 3]) {
    await page
      .locator('.room-portal-art')
      .nth(number - 1)
      .click()
    await expect(page).toHaveURL(new RegExp(`/adventure/1/room/${number}`))
    await expect(
      page.locator(
        `.immersive-room.${restored ? 'scene-restored' : 'scene-unrestored'}`,
      ),
    ).toBeVisible()
    await expect(page.locator('.room-resident img')).toBeVisible()
    await expect(page.locator('.room-resident .living-character')).toHaveCSS(
      'opacity',
      '1',
    )
    await expect
      .poll(() =>
        page
          .locator('.room-resident img')
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0)
    await expect(page.locator('.site-header')).toBeHidden()
    await expect(page.locator('.room-world-original')).toBeVisible()
    await expect
      .poll(() =>
        page
          .locator('.room-world-original')
          .evaluate((img: HTMLImageElement) => img.currentSrc),
      )
      .toContain('/assets/enhanced/rooms/')
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: `artifacts/v2-tilli-room-${number}-${restored ? 'restored' : 'before'}.png`,
      fullPage: true,
    })
    if (number === 1 && restored) {
      for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true)
        await page.screenshot({
          path: `artifacts/v2-room-${width}.png`,
          fullPage: true,
        })
      }
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(page.locator('.immersive-room')).toHaveClass(/scene-still/)
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.setViewportSize({ width: 1280, height: 900 })
    }
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/adventure\/1$/)
  }
  if (restored) {
    await page.route('**/assets/**/room-1*.webp', (route) => route.abort())
    await page.goto('/adventure/1/room/1')
    await expect(page.locator('.scene-image-error')).toBeVisible()
    await page.unroute('**/assets/**/room-1*.webp')
    await page.goto('/adventure/1')
  }
}
