// Тепло мест: карта в руке, клетки светятся по силе места, на лучших стоит прибавка. Предместье, богатый город, деталь, указатель, туман, начало забега.
//   npm run shot -- --steps tools/steps/scene-heat.ts --wait 0
import type { Page } from 'playwright-core'
export default async (first: Page) => {
  const base = new URL(first.url()).origin, size = (process.env.SIZE ?? '1920x1080').split('x').map(Number) as [number, number]
  const open = async (query: string) => {
    const page = await first.context().browser()!.newPage({ viewport: { width: size[0], height: size[1] } }), run = (code: string) => page.evaluate(code) as Promise<unknown>
    page.on('pageerror', (e) => console.log('ошибка:', e.message))
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()) })
    await page.goto(`${base}/${query}`)
    await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
    await run('document.head.append(Object.assign(document.createElement("style"), { textContent: ".hint, .spot { display: none !important }" }))')
    return { page, run, shot: (name: string) => page.screenshot({ path: `.shots/heat-${name}.png` }) }
  }
  /** Проиграть ход мгновенно: дальше стройка с картами и настоящим прошлым броском. */
  const launch = async (run: (code: string) => Promise<unknown>) => {
    await run(`new Promise((done) => { const off = game.on('busy', (on) => { if (!on) { off(); done() } }); game.send({ type: 'launch' }); setTimeout(() => scene.skip(), 60) })`)
    await new Promise((ok) => setTimeout(ok, 3600))
  }
  /** Взять в руку и замерить: сколько кадров считали, самый долгий кадр, сколько мест горит. */
  const take = async (run: (code: string) => Promise<unknown>, hand: string, name: string) => {
    const out = await run(`new Promise((done) => {
      const build = scene.parts.build, heat = build.heat, stage = scene.stage, frames = [], t0 = performance.now(); let from = 0, ready = 0
      const own = Object.getPrototypeOf(stage).run
      stage.run = function (...a) { from = performance.now(); own.apply(stage, a); frames.push(performance.now() - from); if (!ready && heat.now && heat.now.gains.length === heat.now.spots.length) ready = performance.now() - t0 }
      game.hold(${hand})
      setTimeout(() => { delete stage.run; const n = heat.now; if (!n) { done('пусто: рука ' + game.hand.kind + ', земля ' + !!build.ground + ', занято ' + game.busy + ', фаза ' + game.run.phase); return } const lit = n.spots.map((s, i) => [heat.data[i * 8 + 4], n.gains[i]?.stars ?? 0, s.cell.join()]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0])
        done('мест ' + n.gains.filter((g) => g !== null).length + ', считали ' + ready.toFixed(0) + ' мс, самый долгий кадр ' + Math.max(...frames).toFixed(1) + ' мс, тёплых ' + lit.length + ': ' + lit.slice(0, 9).map((x) => x[2] + ' +' + Math.round(x[1]) + ' ' + x[0].toFixed(2)).join('  ')) }, 1400) })`)
    console.log(name.padEnd(22), out)
  }
  const hover = async ({ page, run }: Awaited<ReturnType<typeof open>>, x: number, y: number) => {
    const p = (await run(`(() => { const p = scene.place({ cell: [${x}, ${y}] }); return [p.x + p.w / 2, p.y + p.h] })()`)) as [number, number]
    await page.mouse.move(p[0], p[1] + 8, { steps: 5 })
    await page.waitForTimeout(450)
  }

  const suburb = async () => {
    const p = await open('?fixture=launch-simple')
    await launch(p.run)
    console.log('карты:', await p.run('game.run.offers.map((o) => o.def).join()'))
    await p.page.mouse.move(330, 775)
    // Как свет расходится: сразу после того, как карту взяли, и дальше по кадру.
    const t = Date.now()
    await p.run('game.hold({ kind: "offer", offer: 1 })')
    for (const at of [40, 260, 480, 700, 950, 1300]) { await p.page.waitForTimeout(Math.max(0, at - (Date.now() - t))); await p.page.screenshot({ path: `.shots/heat-grow-${at}.png`, clip: { x: 480, y: 180, width: 1060, height: 600 } }) }
    await p.run('game.hold({ kind: "empty" }); game.run = { ...game.run }')
    await take(p.run, '{ kind: "offer", offer: 1 }', 'Предместье, карта 2')
    await p.shot('suburb')
    await hover(p, 2, 1)
    await p.shot('suburb-hover')
    await p.run('game.hold({ kind: "empty" })')
    await take(p.run, '{ kind: "offer", offer: 0 }', 'Предместье, карта 1')
    await p.shot('suburb-echo')
    await take(p.run, '{ kind: "building", building: game.run.board.buildings[0].id }', 'перенос дома')
    await p.shot('move')
    // Такой же дом, как уже стоит: его клетка тоже доступна, там он вырастет.
    await p.run('game.hold({ kind: "empty" }); game.run = { ...game.run, offers: [{ kind: "building", def: "forge", level: 1 }] }')
    await take(p.run, '{ kind: "offer", offer: 0 }', 'вторая Кузница')
    await p.shot('upgrade')
    await p.page.close()
  }
  const lesson = async () => {
    const p = await open('')
    await p.run('game.startRun({ land: "suburb", step: 0, guilds: ["smith", "mirror"], seed: "a" })')
    await p.page.waitForFunction('!!scene.place("gate")', undefined, { timeout: 20000 })
    await p.run('document.querySelectorAll(".place-screen").forEach((e) => e.remove()); for (let i = 0; i < 9 && game.run.offers; i++) game.send({ type: "skipOffer" }); game.send({ type: "roll" })')
    // Бросок занимает лоток на секунду с лишним: ход раньше не примут.
    await p.page.waitForTimeout(400)
    await p.page.waitForFunction('!game.busy', undefined, { timeout: 8000 })
    await launch(p.run)
    console.log('первый забег: фаза', await p.run('game.run.phase'), 'карты', await p.run('JSON.stringify(game.run.offers)'), 'занято', await p.run('game.busy'), 'ходов', await p.run('game.run.stats.launches'))
    await p.page.mouse.move(330, 775)
    await take(p.run, '{ kind: "offer", offer: 0 }', 'первый забег, карта после хода')
    await p.shot('lesson')
    // Город меряют обычным броском, поэтому места известны и до первого хода.
    await p.run('game.startRun({ land: "river", step: 0, guilds: ["smith", "road"], seed: "proba" })')
    await p.page.waitForFunction('game.run.land === "river" && !!scene.place("gate")', undefined, { timeout: 20000 })
    await p.page.waitForTimeout(900)
    await take(p.run, '{ kind: "offer", offer: 0 }', 'броска ещё не было')
    await p.shot('before')
    await p.page.close()
  }
  const rich = async () => {
    const p = await open('?fixture=launch-rich')
    await launch(p.run)
    const card = await p.run('game.run.offers.findIndex((o) => o.kind === "building")')
    console.log('карты:', await p.run('game.run.offers.map((o) => o.def).join()'))
    await p.page.mouse.move(330, 775)
    await take(p.run, `{ kind: "offer", offer: ${card} }`, 'богатый, здание')
    await p.shot('rich')
    await p.run('game.hold({ kind: "empty" }); game.run = { ...game.run, pieceBox: ["bump", "signLoop"] }')
    await take(p.run, '{ kind: "piece", piece: "bump" }', 'богатый, Ухаб')
    await p.shot('bump')
    await p.run('game.hold({ kind: "empty" })')
    await take(p.run, '{ kind: "piece", piece: "signLoop" }', 'богатый, «По кругу»')
    await p.shot('sign')
    await p.run('game.hold({ kind: "empty" }); game.run = { ...game.run, trials: ["fog"] }')
    await take(p.run, `{ kind: "offer", offer: ${card} }`, 'туман')
    await hover(p, 7, 2)
    await p.shot('fog')
    console.log('листок в тумане:', await p.run('document.querySelector(".plan.on")?.innerText.replace(/\\n+/g, " | ") ?? "молчит"'))
    await p.page.close()
  }
  await Promise.all([suburb(), lesson(), rich()])
}
