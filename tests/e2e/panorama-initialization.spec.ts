import {test,expect} from '@playwright/test'
test.skip(process.env.TEST_PRODUCTION==='1','Development lifecycle harness; authenticated production route is covered by live-family.')
test('does not construct a renderer in a zero-size container; starts on real layout without window resize',async({page})=>{
 await page.goto('/scripts/panorama-preview.html?deferred=1')
 await expect(page.locator('.panorama-viewer')).toBeAttached()
 await expect.poll(()=>page.locator('.panorama-viewer').evaluate(el=>[el.clientWidth,el.clientHeight])).toEqual([0,0])
 await expect(page.locator('.psv-canvas')).toHaveCount(0,{timeout:1500})
 await page.getByRole('button',{name:'Показать комнату',exact:true}).click()
 await expect(page.locator('.panorama-viewer')).toHaveAttribute('data-ready','true',{timeout:30000})
 await expect(page.locator('.panorama-loading')).toHaveCount(0)
})

for (const width of [440, 1280]) test(`first entry without resize at ${width}px`, async ({page}) => {
 await page.setViewportSize({width,height:900})
 await page.goto('/scripts/panorama-preview.html?room=2')
 await expect(page.locator('.panorama-viewer')).toHaveAttribute('data-ready','true',{timeout:30000})
 await expect(page.locator('.panorama-loading')).toHaveCount(0)
})
