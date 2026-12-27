// Ходы в настоящем времени: длина, кадры в секунду, вызовы отрисовки, пропуск и покой. Записи идут по очереди, чтобы не мешать друг другу.
//   npm run shot -- --steps tools/steps/scene-pace.ts --wait 0
import type { Page } from 'playwright-core'
export default async (page: Page) => {
  const base = new URL(page.url()).origin
  for (const name of (process.env.RIDES ?? 'simple rich crowd wave2').split(' ')) {
    await page.goto(`${base}/?fixture=launch-${name}`)
    await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
    await page.waitForTimeout(700)
    const out = await page.evaluate(`new Promise((done) => {
      const frames = [], work = [], stage = scene.stage; let calls = 0, total = 0, last = 0, from = 0
      const run = Object.getPrototypeOf(stage).run
      stage.run = function (...a) { from = performance.now(); run.apply(stage, a) }
      const hook = () => { const t = performance.now(); frames.push(t); work.push(t - from); calls = Math.max(calls, stage.renderer.info.render.calls) }
      stage.afterRender.add(hook)
      const t0 = performance.now()
      game.on('beat', (b) => { last = performance.now() - t0; if (b.event.e === 'total') total = last })
      const off = game.on('busy', (on) => { if (on) return; off(); const end = performance.now() - t0; stage.afterRender.delete(hook)
        const gaps = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b)
        work.sort((a, b) => a - b); delete stage.run
        done({ work: work[Math.floor(work.length / 2)], end: end / 1000, total: total / 1000, fps: frames.length / (end / 1000), slow: gaps[Math.floor(gaps.length * .95)], worst: gaps.at(-1), calls }) })
      game.send({ type: 'launch' })
    })`) as Record<string, number>
    console.log(name.padEnd(7), 'длина', out.end!.toFixed(2), 'с, итог на', out.total!.toFixed(2), 'с, кадров в секунду', out.fps!.toFixed(0) + ', 95% кадров быстрее', out.slow!.toFixed(1), 'мс, худший', out.worst!.toFixed(0), 'мс, вызовов', out.calls, ', процессор на кадр', out.work!.toFixed(1), 'мс')
  }
  // Пропуск: всё событиями сразу, без ошибок и зависания.
  await page.goto(`${base}/?fixture=launch-rich`)
  await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  await page.waitForTimeout(400)
  console.log('пропуск на середине:', await page.evaluate(`new Promise((done) => { let n = 0; game.on('beat', () => n++); game.send({ type: 'launch' }); setTimeout(() => { const t = performance.now(); scene.skip(); const off = game.on('busy', (on) => { if (!on) { off(); done(n + ' событий, ' + (performance.now() - t).toFixed(0) + ' мс, собрано ' + game.run.gathered) } }) }, 900) })`))
  // Утечки: много ходов подряд не должны копить геометрию, картинки и программы.
  console.log('память за 12 ходов:', await page.evaluate(`(async () => {
    const start = game.run, info = scene.stage.renderer.info, out = [], wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
    const before = await (await fetch('data:application/json,' + encodeURIComponent(JSON.stringify(start)))).json()
    for (let i = 0; i < 12; i++) {
      game.run = { ...before, phase: 'tray', offers: null }; scene.show(game.run); await wait(40)
      const idle = new Promise((ok) => { const off = game.on('busy', (on) => { if (!on) { off(); ok() } }) })
      if (!game.send({ type: 'launch' })) return 'ход не принят'
      await wait(160); scene.skip(); await idle; await wait(40)
      if (i === 1 || i === 11) out.push([info.memory.geometries, info.memory.textures, info.programs.length].join('/'))
    }
    return out.join(' → ') + ' (геометрии/картинки/программы)'
  })()`))
  // Сколько на самом деле стоит кадр толпы: рисуем шестьдесят подряд и ждём видеокарту после каждого.
  await page.goto(`${base}/?fixture=launch-crowd`)
  await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  await page.waitForTimeout(500)
  console.log('полная цена кадра толпы, мс:', await page.evaluate(`(async () => {
    const stage = scene.stage, gl = stage.renderer.getContext(), px = new Uint8Array(4)
    stage.manual = true; game.send({ type: 'launch' }); await new Promise((ok) => setTimeout(ok, 60))
    // К этой секунде кубиков на дороге больше всего.
    for (let t = 0; t < 5.8; t += 1 / 60) stage.step(1 / 60, false)
    const cost = []
    for (let i = 0; i < 60; i++) { const t = performance.now(); stage.step(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); cost.push(performance.now() - t) }
    cost.sort((a, b) => a - b)
    return cost[30].toFixed(1) + ' обычный, ' + cost[56].toFixed(1) + ' тяжёлый'
  })()`))
  // Покой: сколько кадров рисуется за десять секунд. Сначала игрок только что двигал мышью, потом давно ничего не делал.
  await page.goto(`${base}/?state=build`)
  await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  await page.waitForTimeout(1500)
  const idle = () => page.evaluate(`new Promise((done) => { let n = 0; const hook = () => n++; scene.stage.afterRender.add(hook); setTimeout(() => { scene.stage.afterRender.delete(hook); done(n) }, 10000) })`)
  await page.mouse.move(960, 40)
  console.log('кадров в покое за 10 с, мышь только что двигалась:', await idle())
  await page.waitForTimeout(6000)
  console.log('кадров в покое за 10 с, игрок задумался:', await idle())
}
