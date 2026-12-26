// Кадры для docs/shots: четыре записи, стройка и изгиб мышью, покой, один кадр на 1366×768.
//   npm run shot -- --steps tools/steps/scene-final.ts --wait 0
//   for f in .shots/scene-*.png; do ffmpeg -y -loglevel error -i $f -c:v libwebp -quality 86 docs/shots/$(basename ${f%.png}).webp; done
import type { Page } from 'playwright-core'
export default async (first: Page) => {
  const base = new URL(first.url()).origin, out = process.env.OUT ?? '.shots'
  const open = async (query: string, w = 1920, h = 1080) => {
    const page = await first.context().browser()!.newPage({ viewport: { width: w, height: h } })
    page.on('pageerror', (e) => console.log('ошибка:', e.message))
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()) })
    await page.goto(`${base}/${query}`)
    await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
    await page.waitForTimeout(500)
    return page
  }
  const ride = async (name: string, at: number, file: string, w?: number, h?: number) => {
    const page = await open('?fixture=launch-' + name, w, h)
    await page.evaluate(`scene.stage.manual = true; let clock = 0; window.go = (to) => { while (clock < to - 1e-6) { const d = Math.min(1 / 60, to - clock); clock += d; scene.stage.step(d, false) } scene.stage.renderNow() }; game.send({ type: 'launch' })`)
    await page.waitForTimeout(60)
    await page.evaluate(`go(${at})`)
    // Лоток и счёты живут по своим часам: даём им догнать.
    await page.waitForTimeout(900)
    await page.evaluate('document.getAnimations().forEach((a) => { try { a.finish() } catch {} })')
    await page.screenshot({ path: `${out}/${file}.png` })
    await page.close()
  }
  const build = async () => {
    const page = await open(''), run = (code: string) => page.evaluate(code) as Promise<unknown>
    await run('game.sendProfile({ type: "tutorial", state: "skipped" }); game.startRun({ land: "river", step: 0, guilds: ["smith", "road"], tutorial: false, seed: "proba" }); document.querySelectorAll(".hint, .spot").forEach((e) => e.style.setProperty("display", "none"))')
    await page.waitForFunction('!!scene.place("gate")', undefined, { timeout: 20000 })
    await page.waitForTimeout(700)
    const spot = async (x: number, y: number, dx = 0, dy = 0) => {
      const p = (await run(`(() => { const p = scene.place({ cell: [${x}, ${y}] }); return [p.x + p.w / 2, p.y + p.h] })()`)) as [number, number]
      await page.mouse.move(p[0] + dx, p[1] + dy, { steps: 6 })
      await page.waitForTimeout(300)
    }
    // Первый дом уже стоит, второй примеряем прямо на улицу.
    await run('game.hold({ kind: "offer", offer: 0 })')
    await spot(2, 1, 0, 14)
    await page.mouse.down(); await page.mouse.up()
    await page.waitForTimeout(800)
    await run('game.hold({ kind: "offer", offer: 0 })')
    await spot(6, 2, -14, 0)
    console.log('стройка: зданий', await run('game.run.board.buildings.length'), 'булыжников', await run('game.run.stones'), 'в руке', await run('game.hand.kind'))
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${out}/scene-build.png` })
    // Изгиб: здание ставим, лишние карты отпускаем, улицу тянем к новому дому.
    await page.mouse.down(); await page.mouse.up()
    await page.waitForTimeout(800)
    await run('for (let i = 0; i < 9 && game.run.offers; i++) game.send({ type: "skipOffer" })')
    await spot(5, 1)
    await page.mouse.down()
    await spot(5, 0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${out}/scene-bend.png` })
    await page.mouse.up()
    await page.close()
  }
  const rest = async () => {
    const page = await open('?state=build')
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${out}/scene-rest.png` })
    await page.close()
  }
  await Promise.all([ride('simple', 2.05, 'scene-simple'), ride('rich', 3.3, 'scene-rich'), ride('crowd', 2.7, 'scene-crowd')])
  await Promise.all([ride('wave2', 3.2, 'scene-wave2'), ride('crowd', 6.75, 'scene-1366', 1366, 768), build(), rest()])
}
