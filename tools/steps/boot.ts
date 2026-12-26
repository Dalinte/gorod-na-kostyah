// Экран загрузки: npm run shot -- --steps tools/steps/boot.ts --wait 0
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  // Медленная сеть: модели едут три секунды, игрок в это время видит кубик.
  await page.route('**/*.glb', async (route) => { await new Promise((ok) => setTimeout(ok, 3000)); await route.continue() })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(350); await shot('boot-rest')
  await page.waitForTimeout(260); await shot('boot-turn')
  await page.waitForFunction('window.ready === true', undefined, { timeout: 20000 })
  await page.waitForTimeout(900); await shot('boot-title')
  console.log('экран загрузки убран:', await page.evaluate('!document.querySelector("#boot")'))
  // Код игры не приехал: на экране причина и кнопка.
  await page.route('**/assets/core-*.js', (route) => route.abort())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1200); await shot('boot-failed')
  console.log('сбой:', await page.locator('#boot p').textContent())
}
