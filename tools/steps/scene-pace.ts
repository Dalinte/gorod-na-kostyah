// Запуски в настоящем времени: длина, кадры в секунду, вызовы отрисовки, пропуск и покой. Записи идут по очереди, чтобы не мешать друг другу.
//   npm run shot -- --steps tools/steps/scene-pace.ts --wait 0
import type { Page } from 'playwright-core'
export default async (page: Page) => {
  const base = new URL(page.url()).origin
  for (const name of (process.env.RIDES ?? 'simple rich crowd').split(' ')) {
    await page.goto(`${base}/?fixture=launch-${name}`)
    await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
    await page.waitForTimeout(700)
    const out = await page.evaluate(`new Promise((done) => {
      const frames = [], stage = scene.stage; let calls = 0, total = 0, last = 0
      const hook = () => { frames.push(performance.now()); calls = Math.max(calls, stage.renderer.info.render.calls) }
      stage.afterRender.add(hook)
      const t0 = performance.now()
      game.on('beat', (b) => { last = performance.now() - t0; if (b.event.e === 'total') total = last })
      const off = game.on('busy', (on) => { if (on) return; off(); const end = performance.now() - t0; stage.afterRender.delete(hook)
        const gaps = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b)
        done({ end: end / 1000, total: total / 1000, fps: frames.length / (end / 1000), slow: gaps[Math.floor(gaps.length * .95)], worst: gaps.at(-1), calls }) })
      game.send({ type: 'launch' })
    })`) as Record<string, number>
    console.log(name.padEnd(7), 'длина', out.end!.toFixed(2), 'с, итог на', out.total!.toFixed(2), 'с, кадров в секунду', out.fps!.toFixed(0) + ', 95% кадров быстрее', out.slow!.toFixed(1), 'мс, худший', out.worst!.toFixed(0), 'мс, вызовов', out.calls)
  }
  // Пропуск: всё событиями сразу, без ошибок и зависания.
  await page.goto(`${base}/?fixture=launch-rich`)
  await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  await page.waitForTimeout(400)
  console.log('пропуск на середине:', await page.evaluate(`new Promise((done) => { let n = 0; game.on('beat', () => n++); game.send({ type: 'launch' }); setTimeout(() => { const t = performance.now(); scene.skip(); const off = game.on('busy', (on) => { if (!on) { off(); done(n + ' событий, ' + (performance.now() - t).toFixed(0) + ' мс, собрано ' + game.run.gathered) } }) }, 900) })`))
  // Утечки: много запусков подряд не должны копить геометрию, картинки и программы.
  console.log('память за 12 запусков:', await page.evaluate(`(async () => {
    const start = game.run, info = scene.stage.renderer.info, out = [], wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
    const before = await (await fetch('data:application/json,' + encodeURIComponent(JSON.stringify(start)))).json()
    for (let i = 0; i < 12; i++) {
      game.run = { ...before, phase: 'tray', offers: null }; scene.show(game.run); await wait(40)
      const idle = new Promise((ok) => { const off = game.on('busy', (on) => { if (!on) { off(); ok() } }) })
      if (!game.send({ type: 'launch' })) return 'запуск не принят'
      await wait(160); scene.skip(); await idle; await wait(40)
      if (i === 1 || i === 11) out.push([info.memory.geometries, info.memory.textures, info.programs.length].join('/'))
    }
    return out.join(' → ') + ' (геометрии/картинки/программы)'
  })()`))
  // Покой: сколько кадров рисуется за две секунды без дела.
  await page.waitForTimeout(4500)
  console.log('кадров в секунду в покое:', await page.evaluate(`new Promise((done) => { let n = 0; const hook = () => n++; scene.stage.afterRender.add(hook); setTimeout(() => { scene.stage.afterRender.delete(hook); done(n / 2) }, 2000) })`), 'живой фон', await page.evaluate('scene.stage.lively'))
}
