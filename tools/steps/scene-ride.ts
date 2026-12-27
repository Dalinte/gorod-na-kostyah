// Ход по кадрам ручным ходом: каждый кадр ровно в свой миг, поэтому снимки повторяются. Записи идут рядом, каждая в своей вкладке.
//   RIDES="simple rich crowd" MOMENTS="0.8 1.6 3" npm run shot -- --steps tools/steps/scene-ride.ts --wait 0
//   STRIP="2.0 2.6 12" снимает полосу из 12 кадров между секундами 2.0 и 2.6, CLIP="600,200,500,400" вырезает кусок, SIZE=1366x768.
import type { Page } from 'playwright-core'
export default async (first: Page) => {
  const base = new URL(first.url()).origin, clip = process.env.CLIP?.split(',').map(Number), size = (process.env.SIZE ?? '1920x1080').split('x').map(Number) as [number, number]
  const moments = (process.env.MOMENTS ?? '1 2.4 4 5.6 7.2 8.8 10.6 11.8 12.6').split(' ').filter(Boolean).map(Number), strip = process.env.STRIP?.split(' ').map(Number)
  const play = async (page: Page, name: string) => {
    const run = (code: string) => page.evaluate(code) as Promise<unknown>
    page.on('pageerror', (e) => console.log(name, 'ошибка:', e.message))
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(name, m.type(), m.text()) })
    await page.setViewportSize({ width: size[0], height: size[1] })
    await page.goto(`${base}/?${name.includes('=') ? name : 'fixture=launch-' + name}`)
    await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
    await page.waitForTimeout(300)
    await run(`scene.stage.manual = true; window.calls = []; let clock = 0; window.go = (to) => { while (clock < to - 1e-6) { const d = Math.min(1 / 60, to - clock); clock += d; scene.stage.step(d, false); if (!window.ended) window.length = clock } scene.stage.renderNow(); calls.push(scene.stage.renderer.info.render.calls) }; game.on('busy', (on) => { if (!on) window.ended = true }); game.on('beat', (b) => { if (b.event.e === 'total') window.totalAt = clock }); game.send({ type: 'launch' })`)
    await page.waitForTimeout(60)
    const shoot = async (t: number, tag: string) => {
      await run(`go(${t})`)
      await page.waitForTimeout(30)
      // Движения страницы идут по настоящим часам: к снимку они уже закончились.
      await run('document.getAnimations().forEach((a) => { try { a.finish() } catch {} })')
      const path = `.shots/${name.replace(/\W+/g, '-')}-${tag}.png`
      await page.screenshot({ path, ...(clip ? { clip: { x: clip[0]!, y: clip[1]!, width: clip[2]!, height: clip[3]! } } : {}) })
    }
    if (strip) { for (let i = 0; i < strip[2]!; i++) await shoot(strip[0]! + ((strip[1]! - strip[0]!) * i) / (strip[2]! - 1), 's' + String(i).padStart(2, '0')); return }
    for (const t of moments) await shoot(t, t.toFixed(1))
    for (let t = moments.at(-1)! + 0.25; !(await run('!!window.ended')) && t < 14; t += 0.25) { await run(`go(${t})`); await page.waitForTimeout(20) }
    console.log(name, 'длина, с:', Number(await run('window.length')).toFixed(2), 'итог на', Number(await run('window.totalAt')).toFixed(2), 'вызовов отрисовки, наибольшее:', await run('Math.max(...calls)'), 'треугольников', await run('scene.stage.renderer.info.render.triangles'))
  }
  const rides = (process.env.RIDES ?? 'rich').split(' ').filter(Boolean), pages = [first, ...(await Promise.all(rides.slice(1).map(() => first.context().browser()!.newPage())))]
  await Promise.all(rides.map((r, i) => play(pages[i]!, r)))
}
