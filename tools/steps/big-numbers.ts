// Большие суммы позднего Холма: помещаются ли дань, прогноз, очки кубиков и итог. npm run shot -- --query "?state=tray" --steps tools/steps/big-numbers.ts
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  await page.waitForFunction('window.ready === true', undefined, { timeout: 20000 })
  // Гравировка по 4 000 очков на грани поднимает настоящий город до сумм девятого раунда.
  await page.evaluate(`(() => {
    const run = { ...game.run, tribute: 600000, gathered: 543210, dice: game.run.dice.map((d) => ({ ...d, faces: d.faces.map((f) => ({ ...f, engraved: 4000 })) })) }
    game.run = run
    game.emit('state', { run, events: [] })
    scene.show(run)
  })()`)
  for (const [w, h] of [[1920, 1080], [1366, 768]] as const) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(700)
    await shot(`big-tray-${w}`)
  }
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.keyboard.press('Space')
  await page.waitForTimeout(4200)
  await shot('big-launch')
  await page.waitForFunction('!game.busy', undefined, { timeout: 20000 })
  await page.waitForTimeout(500)
  await shot('big-total')
}
