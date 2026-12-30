// Самый застроенный город для замера цены кадра: node tools/fps.ts --start 'Играть' --steps tools/steps/fps-rich.ts
//   CITY=land-fair     другой город из tests/fixtures      RIDE=1     мерить не покой, а ход: три секунды из его середины
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'

export default async (page: Page) => {
  const run = JSON.parse(readFileSync(new URL(`../../tests/fixtures/${process.env.CITY ?? 'launch-rich'}.json`, import.meta.url), 'utf8')).before
  await page.evaluate(`(() => { const run = ${JSON.stringify(run)}; game.run = run; game.emit('state', { run, events: [] }); scene.show(run) })()`)
  await page.waitForTimeout(3500)
  await page.mouse.move(900, 400); await page.mouse.move(910, 410)
  if (process.env.RIDE) { await page.evaluate('game.send({ type: "launch" })'); await page.waitForTimeout(3000) }
}
