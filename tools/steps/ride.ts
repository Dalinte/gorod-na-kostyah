// Запуск по кадрам: npm run shot -- --query "?fixture=launch-rich" --steps tools/steps/ride.ts
import type { Page } from 'playwright-core'
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  await page.evaluate('window.beats = []; game.on("beat", b => beats.push([performance.now(), b.event.e])); window.t0 = performance.now(); game.send({ type: "launch" })')
  for (const ms of [900, 1700, 2600]) { await page.waitForTimeout(ms === 900 ? 900 : 800); await shot('ride-' + ms) }
  await page.waitForFunction('!game.busy', undefined, { timeout: 20000 })
  console.log('Длина запуска, с:', await page.evaluate('((beats.at(-1)[0] - t0) / 1000).toFixed(2)'), 'событий', await page.evaluate('beats.length'))
  await shot('ride-end')
}
