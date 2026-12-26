// Рука игрока на настоящем ядре: здание на улицу, потом потянуть улицу. npm run shot -- --steps tools/steps/hand.ts
import type { Page } from 'playwright-core'
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = (code: string) => page.evaluate(code)
  await run('localStorage.clear(); game.startRun({ land: "river", step: 0, guilds: ["smith", "mirror"], tutorial: false, seed: "proba" })')
  await page.waitForTimeout(700)
  console.log('фаза', await run('game.run.phase'), 'карты', await run('JSON.stringify(game.run.offers)'))
  const spot = async (x: number, y: number, dx = 0, dy = 0) => {
    const p = (await run(`(() => { const p = scene.place({ cell: [${x}, ${y}] }); return [p.x + p.w / 2, p.y + p.h] })()`)) as [number, number]
    await page.mouse.move(p[0] + dx, p[1] + dy, { steps: 4 })
    await page.waitForTimeout(220)
  }
  await run('game.hold({ kind: "offer", offer: 0 })')
  await spot(2, 1, 0, 12)
  await shot('hand-street')
  await page.mouse.down(); await page.mouse.up()
  await page.waitForTimeout(900)
  console.log('зданий', await run('game.run.board.buildings.length'), 'клеток', await run('game.run.board.streets[0].cells.length'), 'булыжников', await run('game.run.stones'))
  await shot('hand-built')
  await run('game.run.offers && game.send({ type: "skipOffer" })')
  await spot(6, 2)
  await page.mouse.down()
  await spot(5, 3)
  await shot('hand-bend')
  await page.mouse.up()
  await page.waitForTimeout(600)
  await spot(2, 1)
  await shot('hand-hover')
  console.log('клеток', await run('game.run.board.streets[0].cells.length'), 'булыжников', await run('game.run.stones'))
}
