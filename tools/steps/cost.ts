// Лаборатория кадра: сколько миллисекунд видеокарты стоит каждая часть сцены. Меняет по одной вещи и меряет разницу.
//   ONLY=стол,огней npm run quick -- --skip-build --steps tools/steps/cost.ts --wait 0        CITY=rich меряет самый застроенный город (рабочая сборка, ?fixture=launch-rich)
import type { Page } from 'playwright-core'

export default async (page: Page) => {
  await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  if (process.env.CITY !== 'rich') {
    await page.evaluate('game.startRun({ land: "suburb", step: 0, guilds: ["smith", "mirror"], seed: "first-dice" })')
    await page.getByRole('button', { name: 'Продолжить' }).click().catch(() => {})
  }
  // STARS=1 кладёт две звезды: одну в траву, другую в дорогу. Рядом со строкой «без звёзд» видно, чего они стоят.
  if (process.env.STARS) await page.evaluate('(() => { const run = game.run, street = run.board.streets[0].cells, taken = new Set([...street, ...run.board.buildings.map((b) => b.cell)].map(String)), star = (cell) => ({ def: "star", cell, fixed: true, worth: 8 }), size = scene.parts.world.ground.land.size, map = scene.parts.world.ground.land.map; let grass = null; for (let y = 0; y < size[1]; y++) for (let x = 0; x < size[0]; x++) if (map[y][x] === "." && !taken.has([x, y].join())) grass = [x, y]; const free = street.find((c) => !run.board.pieces.some((p) => String(p.cell) === String(c))); game.start(scene, { ...run, board: { ...run.board, pieces: [...run.board.pieces, star(free), star(grass)] } }) })()')
  await page.waitForTimeout(2500)
  const rows = await page.evaluate(async (only: string[]) => {
    const w = window as any, stage = w.scene.stage, parts = w.scene.parts, r = stage.renderer, world = parts.world, out: [string, number, number][] = [], px = new Uint8Array(4)
    stage.manual = true
    /** Шесть кадров подряд, видеокарту ждём один раз: так в счёт не попадает простой между кадрами. */
    const block = (render = r, n = 6) => {
      const g = render.getContext(), wait = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px)
      const draw = () => { render.shadowMap.needsUpdate = true; render.render(stage.scene, stage.camera) }
      draw(); wait()
      const t = performance.now()
      for (let i = 0; i < n; i++) draw()
      wait()
      return (performance.now() - t) / n
    }
    const mid = (l: number[]) => l.sort((a, b) => a - b)[l.length >> 1]!
    // Частота видеокарты гуляет, поэтому правку меряем вперемешку с обычным кадром и берём отношение.
    const test = (name: string, on: () => () => void, render = r) => {
      if (only.length && !only.some((x) => name.includes(x))) return
      const plain: number[] = [], odd: number[] = []
      for (let k = 0; k < 3; k++) { plain.push(block()); const off = on(); odd.push(block(render)); off() }
      out.push([name, mid(plain), mid(odd)])
    }
    block(); block()
    const hide = (o: any) => () => { const was = o.visible; o.visible = false; return () => { o.visible = was } }
    const find = (test: (o: any) => boolean) => { const l: any[] = []; stage.scene.traverse((o: any) => { if (test(o)) l.push(o) }); return l }
    const hideAll = (l: any[]) => () => { const was = l.map((o) => o.visible); l.forEach((o) => { o.visible = false }); return () => l.forEach((o, i) => { o.visible = was[i] }) }
    // Погода испытаний: включаем каждую на полную силу поверх обычного города.
    const { weather } = parts
    for (const [name, sky] of [['с туманом', 'fog'], ['с дождём', 'rain'], ['со снегом', 'snow']]) { const o = weather.make(sky); o.visible = false; test(name!, () => { o.visible = true; weather.shared.uPower.value = 1; return () => { o.visible = false; weather.shared.uPower.value = 0 } }) }
    test('без стола', hide(world.table))
    test('стол рисуется последним', () => { world.table.renderOrder = 6; return () => { world.table.renderOrder = 0 } })
    const soil = find((o) => o.material === world.soil)
    test('стол и земля последними', () => { world.table.renderOrder = 6; soil.forEach((o) => { o.renderOrder = 5 }); return () => { world.table.renderOrder = 0; soil.forEach((o) => { o.renderOrder = 0 }) } })
    test('без земли', hideAll(soil))
    test('без точечных огней', hideAll(find((o) => o.isPointLight)))
    test('без холодного отсвета', hideAll(find((o) => o.isDirectionalLight && o !== stage.sun)))
    test('без теней', () => { stage.sun.castShadow = false; return () => { stage.sun.castShadow = true } })
    test('тени не пересчитываются', () => { const old = r.shadowMap; let v = false; Object.defineProperty(old, 'needsUpdate', { configurable: true, get: () => v, set: () => {} }); return () => { delete old.needsUpdate; old.needsUpdate = true } })
    test('без окружения', () => { const e = stage.scene.environment; stage.scene.environment = null; return () => { stage.scene.environment = e } })
    test('без затемнения и ореолов', hideAll(find((o) => o.renderOrder >= 8)))
    test('без города', hide(parts.city.group))
    test('без звёзд', hide(parts.city.stars.mesh))
    for (const ratio of [0.85, 0.7]) test('чёткость ' + ratio, () => { r.setPixelRatio(ratio); return () => r.setPixelRatio(1) })
    test('пустой кадр', () => { const was = stage.scene.children.map((o: any) => o.visible); stage.scene.children.forEach((o: any) => { o.visible = false }); return () => stage.scene.children.forEach((o: any, i: number) => { o.visible = was[i] }) })
    // Второй холст без сглаживания краёв: его на ходу не выключить.
    const c = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }), plain = new r.constructor({ canvas: c, antialias: false, powerPreference: 'high-performance' })
    plain.setPixelRatio(1); plain.setSize(innerWidth, innerHeight, false)
    plain.toneMapping = r.toneMapping; plain.toneMappingExposure = r.toneMappingExposure; plain.shadowMap.enabled = true; plain.shadowMap.type = r.shadowMap.type; plain.shadowMap.autoUpdate = false
    test('без сглаживания краёв', () => () => {}, plain)
    plain.dispose()
    return out
  }, (process.env.ONLY ?? '').split(',').filter(Boolean))
  const all = rows.map((x) => x[1]).sort((a, b) => a - b)
  console.log(`кадр как есть: ${all[all.length >> 1]!.toFixed(1)} мс (от ${all[0]!.toFixed(1)} до ${all.at(-1)!.toFixed(1)})`)
  for (const [name, was, now] of rows) console.log(`${(100 * (now / was - 1)).toFixed(0).padStart(5)}%  ${name}: ${was.toFixed(1)} → ${now.toFixed(1)}`)
}
