import {test,expect,type Page} from '@playwright/test'
test.skip(process.env.TEST_PRODUCTION==='1','Art-review harness is development-only; production rooms are covered by authenticated live tests.')
async function open(page:Page,room=1){await page.goto(`/scripts/panorama-preview.html?room=${room}`);await expect(page.locator('.panorama-viewer')).toHaveAttribute('data-ready','true',{timeout:30000})}
async function direction(page:Page,label:string){await page.locator('.panorama-directions summary').click();await page.getByRole('button',{name:label,exact:true}).click();await expect.poll(()=>page.locator('.panorama-viewer').getAttribute('data-yaw')).not.toBeNull();await page.waitForTimeout(850)}
for(const room of [1,2,3]) test(`panorama ${room}: six directions and spatial character`,async({page})=>{
 await page.setViewportSize({width:1280,height:900});await open(page,room)
 await expect(page.getByRole('button',{name:'Поговорить с героем Тилли'})).toBeVisible()
 for(const [label,file] of [['Спереди','front'],['Сзади','rear'],['Слева','left'],['Справа','right'],['Потолок','ceiling'],['Пол','floor']]){
  await direction(page,label);await page.screenshot({path:`artifacts/v3/room-${room}-${file}.png`})
  if(file==='rear')await expect(page.getByRole('button',{name:'Поговорить с героем Тилли'})).toBeHidden()
 }
 await page.getByRole('button',{name:'Вернуть направление',exact:true}).click();await expect(page.getByRole('button',{name:'Поговорить с героем Тилли'})).toBeVisible()
})
test('mouse, keyboard, zoom, hotspot, fullscreen and original controls',async({page})=>{
 await open(page);const canvas=page.locator('.panorama-viewer');await page.waitForTimeout(1100)
 const before=Number(await canvas.getAttribute('data-yaw'));await page.mouse.move(600,400);await page.mouse.down();await page.mouse.move(150,410,{steps:15});await page.mouse.up()
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-yaw'))-before)).toBeGreaterThan(.2)
 await canvas.focus();await page.keyboard.press('ArrowUp');await expect.poll(async()=>Number(await canvas.getAttribute('data-pitch'))).toBeGreaterThan(0)
 const zoom=Number(await canvas.getAttribute('data-zoom')||18);await page.getByRole('button',{name:'Приблизить',exact:true}).click();await expect.poll(async()=>Number(await canvas.getAttribute('data-zoom'))).toBeGreaterThan(zoom)
 await direction(page,'Спереди');await page.getByRole('button',{name:'Зажечь звёздочку',exact:true}).click();await expect(page.getByRole('status')).toContainText('волшебнее')
 await page.getByRole('button',{name:'Полный экран',exact:true}).click();await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(true)
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'Оригинальная иллюстрация',exact:true}).click();await expect(page.locator('.preview-fallback')).toBeVisible()
})
test('WebGL unavailable has an honest fallback',async({page})=>{
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...args:Parameters<typeof original>){if(String(args[0]).includes('webgl'))return null;return original.apply(this,args)} as typeof original})
 await page.goto('/scripts/panorama-preview.html');await expect(page.locator('.preview-fallback')).toContainText('оригинальную')
})
