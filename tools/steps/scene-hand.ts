// Стройка настоящей мышью на настоящем ядре: здание на улицу, изгиб, отказ, наведение, боковая улица, деталь в руку.
//   npm run shot -- --steps tools/steps/scene-hand.ts --wait 0        SIZE=1366x768 меняет окно
import type { Page } from 'playwright-core'
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const size = (process.env.SIZE ?? '1920x1080').split('x').map(Number) as [number, number]
  const run = (code: string) => page.evaluate(code) as Promise<unknown>
  await page.setViewportSize({ width: size[0], height: size[1] })
  await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
  const state = async (what: string) => console.log(what.padEnd(26), 'зданий', await run('game.run.board.buildings.length'), 'клеток', await run('game.run.board.streets.map(s => s.cells.length).join("+")'), 'булыжников', await run('game.run.stones'), 'деталей', await run('game.run.board.pieces.length'))
  const spot = async (x: number, y: number, dx = 0, dy = 0, steps = 6) => {
    const p = (await run(`(() => { const p = scene.place({ cell: [${x}, ${y}] }); return [p.x + p.w / 2, p.y + p.h] })()`)) as [number, number]
    await page.mouse.move(p[0] + dx, p[1] + dy, { steps })
    await page.waitForTimeout(260)
  }
  const click = async () => { await page.mouse.down(); await page.mouse.up() }
  await run('game.startRun({ land: "river", step: 0, guilds: ["smith", "road"], tutorial: false, seed: "proba" }); document.querySelectorAll(".hint, .screen").forEach(e => e.remove())')
  await page.waitForFunction('!!scene.place("gate")', undefined, { timeout: 20000 })
  await page.waitForTimeout(700)
  await run('document.querySelectorAll(".screen").forEach(e => e.remove())')
  await state('начало')
  await run('game.hold({ kind: "offer", offer: 0 })')
  await spot(2, 1, 0, 14)
  await shot('build-1-street')
  await click()
  for (const [i, ms] of [150, 150, 180, 200].entries()) { await page.waitForTimeout(ms); await shot('build-2-land-' + i) }
  await page.waitForTimeout(500)
  await state('здание на улице')
  await run('game.run.offers && game.hold({ kind: "offer", offer: 1 })')
  // Мышь у верхнего края клетки, а сверху уже стоит дом: улица сама обходит снизу.
  await spot(2, 2, 0, -14)
  console.log('сторона под мышью занята, курсор:', await run('document.querySelector("#scene").style.cursor'))
  await shot('build-3-side')
  await spot(0, 0)
  await shot('build-3-refused')
  await spot(6, 1, 0, 14)
  await click()
  await page.waitForTimeout(700)
  await run('for (let i = 0; i < 9 && game.run.offers; i++) game.send({ type: "skipOffer" })')
  await state('второе здание')
  await spot(6, 3)
  await page.mouse.down()
  await spot(5, 3)
  await shot('build-4-bend')
  await spot(5, 4)
  await shot('build-5-bend')
  await spot(3, 3)
  await shot('build-6-bend-no')
  await spot(5, 3)
  await page.mouse.up()
  await page.waitForTimeout(260)
  await shot('build-7-paved')
  await page.waitForTimeout(500)
  await state('улица согнута')
  await spot(2, 1, 0, -20)
  await shot('build-8-hover')
  if (await run('game.run.pieceBox.length')) {
    await run('game.hold({ kind: "piece", piece: game.run.pieceBox[0] })')
    await spot(5, 3)
    await shot('build-9-sign')
    await click()
    await page.waitForTimeout(200)
    await spot(5, 2)
    await shot('build-10-branch')
    await click()
    await page.waitForTimeout(700)
    await state('боковая улица')
    await shot('build-11-loop')
    // Щелчок по лежащей детали берёт её в руку, правая кнопка кладёт в ящик.
    await spot(5, 3)
    await shot('build-12-piece')
    await click()
    console.log('в руке', await run('game.hand.kind + " " + (game.hand.piece ?? "")'))
    await page.mouse.click(700, 500, { button: 'right' })
    await state('деталь снята')
  }
}
