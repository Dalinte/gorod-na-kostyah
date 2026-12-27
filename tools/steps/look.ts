// Одинаковые кадры для сверки вида до и после правки: время остановлено, мышь на месте. Папку задаёт OUT.
//   OUT=/tmp/look/a npm run quick -- --steps tools/steps/look.ts --wait 0        потом на новой версии OUT=/tmp/look/b и tools/look.sh /tmp/look/a /tmp/look/b
import { mkdirSync } from 'node:fs'
import type { Page } from 'playwright-core'

const VIEWS: Record<string, string> = { start: '?state=start', tray: '?state=tray', rich: '?fixture=launch-rich', wave2: '?fixture=launch-wave2', shop: '?state=shop', crowd: '?fixture=launch-crowd' }
export default async (page: Page) => {
  const out = process.env.OUT ?? '/tmp/look/a', base = page.url().split('?')[0]!, only = (process.env.ONLY ?? '').split(',').filter(Boolean)
  mkdirSync(out, { recursive: true })
  for (const [name, query] of Object.entries(VIEWS)) {
    if (only.length && !only.includes(name)) continue
    await page.goto(base + query, { waitUntil: 'load' })
    await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
    await page.mouse.move(960, 330)
    await page.waitForTimeout(1500)
    // Вода, огни и пылинки идут по часам фона: ставим им одно и то же время.
    await page.evaluate('(() => { const s = scene.stage; s.manual = true; s.breath.value = 12; s.clock.value = 12; s.renderNow() })()')
    await page.addStyleTag({ content: '*{animation:none!important;transition:none!important;caret-color:transparent!important}' })
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${out}/${name}.png` })
    console.log(`${out}/${name}.png`)
  }
}
