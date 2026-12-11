import { test, expect, type Page } from '@playwright/test'
import { prepareThemeFamily } from './helpers/theme-fixture'

async function checkLightPage(page: Page) {
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(page.locator('main').first()).toHaveCSS(
    'color',
    'rgb(64, 52, 86)',
  )
  await expect(page.locator('.fairytale-landscape img')).toHaveJSProperty(
    'naturalWidth',
    1448,
  )
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
}

for (const width of [390, 1440]) {
  test(`snowy reference, public forms and dialog at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await checkLightPage(page)
    await expect(page.locator('.hero-heading h1')).toHaveCSS(
      'color',
      'rgb(64, 52, 86)',
    )
    await page.locator('.ornament').first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveCSS('color', 'rgb(64, 52, 86)')
    expect(
      await dialog.evaluate((el) => getComputedStyle(el).backgroundImage),
    ).toContain('255, 255, 255')
    await page.screenshot({
      path: `artifacts/light-theme/public-dialog-${width}.png`,
      animations: 'disabled',
    })
    await page.keyboard.press('Escape')
    await page.goto('/login')
    await checkLightPage(page)
    await expect(page.locator('input').first()).toHaveCSS(
      'background-color',
      'rgb(255, 252, 255)',
    )
    await expect(page.locator('input').first()).toHaveCSS(
      'color',
      'rgb(64, 52, 86)',
    )
    await page.screenshot({
      path: `artifacts/light-theme/login-${width}.png`,
      fullPage: true,
      animations: 'disabled',
    })
  })

  test(`light dashboard, mission, shop, wallet and gift editor at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(60000)
    test.skip(
      process.env.TEST_PRODUCTION === '1',
      'Mock Auth fixture imports development modules',
    )
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height: 900 })
    await prepareThemeFamily(page)
    for (const [path, label] of [
      ['/admin', 'admin'],
      ['/admin/settings', 'settings'],
      ['/adventure/3', 'adventure'],
      ['/shop', 'shop'],
      ['/wallet', 'wallet'],
      ['/admin/gifts', 'parent-gifts'],
      ['/admin/rewards', 'rewards'],
    ]) {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      await checkLightPage(page)
      await page.screenshot({
        path: `artifacts/light-theme/${label}-${width}.png`,
        fullPage: path !== '/admin',
        animations: 'disabled',
      })
      if (path === '/admin') {
        await expect(page.locator('.stat > span').first()).toHaveCSS(
          'color',
          'rgb(101, 93, 128)',
        )
        await expect(
          page.getByRole('button', { name: 'Открыть следующего героя' }),
        ).toBeEnabled()
      }
      if (path === '/shop') {
        await page
          .getByRole('button', { name: 'Посмотреть подарок', exact: true })
          .first()
          .click()
        await expect(page.getByRole('dialog')).toHaveCSS(
          'color',
          'rgb(64, 52, 86)',
        )
        await page.screenshot({
          path: `artifacts/light-theme/gift-detail-${width}.png`,
          animations: 'disabled',
        })
        await page.keyboard.press('Escape')
      }
      if (path === '/admin/gifts') {
        await page
          .getByRole('button', { name: 'Добавить подарок', exact: true })
          .click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await expect(page.getByLabel('Название подарка')).toHaveCSS(
          'color',
          'rgb(64, 52, 86)',
        )
        await expect(page.locator('.calculator-values dt').first()).toHaveCSS(
          'color',
          'rgb(101, 93, 128)',
        )
        await page.screenshot({
          path: `artifacts/light-theme/gift-editor-${width}.png`,
          animations: 'disabled',
        })
        await page.keyboard.press('Escape')
      }
    }
    await page.goto('/admin')
    await page
      .getByRole('button', { name: 'Посмотреть вступление', exact: true })
      .click()
    await expect(page.locator('.story-cinema')).toBeVisible()
    await expect(page.locator('.story-cinema')).toHaveCSS(
      'color-scheme',
      'dark',
    )
    await expect(page.locator('.story-cinema .story-skip')).not.toHaveCSS(
      'color',
      'rgb(88, 72, 114)',
    )
    await page.screenshot({
      path: `artifacts/light-theme/independent-cinema-${width}.png`,
      animations: 'disabled',
    })
    await page.goto('/adventure/1/room/1')
    await expect(page.locator('.panorama-viewer')).toHaveAttribute(
      'data-ready',
      'true',
    )
    await expect(page.locator('.immersive-room')).toHaveCSS(
      'color-scheme',
      'dark',
    )
    await expect(page.locator('.fairytale-landscape')).toHaveCount(0)
    await expect(page.locator('.site-header')).toBeHidden()
    await expect(page.locator('.panorama-shell')).toHaveCSS(
      'background-color',
      'rgb(18, 43, 59)',
    )
    await page.screenshot({
      path: `artifacts/light-theme/independent-room-${width}.png`,
      animations: 'disabled',
    })
  })
}

test('reduced motion stops decorative snow and star pulsing', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.snow')).toBeHidden()
  await expect(page.locator('.sky-stars')).toHaveCSS('animation-name', 'none')
})
