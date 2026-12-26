// Ровность кадров интерфейса: сколько кадров дольше 25 мс при открытии экранов и броске, без соседних вкладок.
import type { Page } from 'playwright-core'

export default async (p: Page) => {
  const base = new URL(p.url()).origin
  const watch = () => p.evaluate(() => { const w = window as unknown as { gaps: number[]; stop: boolean }; w.gaps = []; w.stop = false; let last = performance.now(); const step = () => { const now = performance.now(); w.gaps.push(now - last); last = now; if (!w.stop) requestAnimationFrame(step) }; requestAnimationFrame(step) })
  const tell = async (what: string) => { const gaps = (await p.evaluate(() => { const w = window as unknown as { gaps: number[]; stop: boolean }; w.stop = true; return w.gaps })).slice(1); const slow = gaps.filter((g) => g > 25); console.log(`${what}: кадров ${gaps.length}, дольше 25 мс ${slow.length}, самый долгий ${Math.round(Math.max(...gaps))} мс`) }
  const measure = async (what: string, act: () => Promise<unknown>, ms = 1300) => { await watch(); await act(); await p.waitForTimeout(ms); await tell(what) }
  await p.goto(`${base}/?state=tray`); await p.waitForFunction('window.ready === true'); await p.waitForTimeout(1200)
  // Сколько ждать портреты кубиков, если экран с ними открыт сразу после загрузки.
  const since = Date.now(); await p.goto(`${base}/?state=build`); await p.waitForFunction('window.ready === true'); const ready = Date.now()
  await p.evaluate(() => document.querySelector<HTMLElement>('.knob[aria-label=Меню]')!.click()); await p.getByRole('button', { name: 'Справочник' }).click(); await p.getByRole('tab', { name: 'Кубики' }).click()
  await p.waitForFunction(() => document.querySelector('.fig-die') && !document.querySelector('.fig-die.wait'), undefined, { timeout: 15000 }); console.log(`портреты кубиков: ${Date.now() - ready} мс после готовности страницы (страница ${ready - since} мс)`)
  await p.goto(`${base}/?state=tray`); await p.waitForFunction('window.ready === true'); await p.waitForTimeout(1200)
  await measure('покой за столом', async () => {})
  await measure('бросок', async () => { await p.locator('.seat').nth(0).click(); await p.locator('.seat').nth(1).click(); await p.keyboard.press('KeyR') })
  await measure('доска комбинаций', () => p.keyboard.press('Tab')); await p.keyboard.press('Tab')
  await p.goto(`${base}/?state=shop`); await p.waitForFunction('window.ready === true'); await p.waitForTimeout(1200)
  await measure('Гравёр', () => p.locator('.smith').nth(1).click()); await p.keyboard.press('Escape')
  await p.goto(`${base}/?state=lost`); await p.waitForFunction('window.ready === true'); await p.waitForTimeout(1500)
  await measure('старый город открывается', () => p.getByRole('button', { name: 'В старый город' }).click())
  await measure('старый город в покое', async () => {})
  await measure('дом зажигается', async () => { await p.locator('.home.open:not(.poor)').first().click(); await p.locator('.slip .plate').click() }, 1700)
}
