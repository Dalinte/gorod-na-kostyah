// Город отвечает словами: почему улица не идёт дальше, что останется после Гравёрной, что казна не зачла. Записка испытания и табличка казны стоят порознь.
//   npm run shot -- --query "?fixture=launch-simple" --steps tools/steps/scene-reasons.ts --wait 0   (и ещё раз с --size 1366x768)
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import type { RunState } from '../../src/core/types.ts'

const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8')) as Record<string, RunState>
const { before, after } = read('launch-simple') as { before: RunState; after: RunState }, river = read('states').tray!

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>, pause = (ms: number) => page.waitForTimeout(ms)
  await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
  const put = async (state: RunState) => { await page.evaluate((s) => { const w = window as unknown as { game: { start(scene: unknown, run: unknown): void; hold(h: object): void }; scene: unknown }; w.game.hold({ kind: 'empty' }); w.game.start(w.scene, s) }, state as unknown); await page.waitForFunction('!!scene.place("gate")'); await pause(400) }
  const { width, height } = page.viewportSize()!
  let bad = 0
  const check = (what: string, value: unknown, good: boolean) => { if (!good) bad++; console.log((good ? 'да ' : 'НЕТ') + ' ' + what.padEnd(46), value) }

  // 8. Каждую клетку улицы тянем на каждую клетку города: либо улица идёт, либо листок говорит почему.
  await put({ ...after, picksLeft: 0, offers: null, stones: 1 })
  const said = await run<Record<string, number>>(`(() => {
    const b = scene.parts.build, out = {}, street = game.run.board.streets[0], map = b.ground.land.map
    for (const grab of street.cells) for (let y = 0; y <= map.length; y++) for (let x = 0; x < map[0].length; x++) {
      if (grab[0] === x && grab[1] === y) continue
      b.drag = { street: street.id, grab, moved: true }; b.mouse = { clientX: 700, clientY: 400 }; b.aim = y < map.length ? { cell: [x, y], dx: 0, dy: 0, building: null } : null
      b.last = ''; b.update()
      const text = b.plan.classList.contains('on') && b.plan.dataset.ok === 'false' ? b.plan.innerText.trim() : b.command ? 'улица идёт' : 'МОЛЧИТ'
      out[text] = (out[text] ?? 0) + 1
    }
    b.drag = null; b.aim = null; b.mouse = null; b.refresh()
    return out
  })()`)
  for (const [text, n] of Object.entries(said)) console.log('     ' + String(n).padStart(4), text)
  check('8. улица ни разу не промолчала', Object.keys(said).length + ' разных ответов', !said['МОЛЧИТ'])
  const [x, y] = await run<[number, number]>('(() => { const c = game.run.board.streets[0].cells[4], p = scene.place({ cell: c }); return [p.x + p.w / 2, p.y + p.h + 8] })()')
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(width * 0.526, height * 0.65, { steps: 5 }); await page.mouse.move(width * 0.526, height * 0.773, { steps: 5 }); await pause(250)
  const edge = await run<string>('document.querySelector(".plan.on")?.innerText ?? "молчит"'); await shot('say-8-edge'); await page.mouse.up(); await pause(200)
  check('8. отпустил за краем города', await run('document.querySelector(".oops.on")?.innerText ?? "молчит"'), edge === 'За край города улица не выйдет.' && await run('document.querySelector(".oops.on")?.innerText') === edge)

  // 10. Гравёрная в этом запуске очков не добавит, но грань останется.
  await put({ ...after, picksLeft: 1, offers: [{ kind: 'building', def: 'engraver', level: 1 }] })
  await run('game.hold({ kind: "offer", offer: 0 })')
  const near = await run<[number, number]>('(() => { const p = scene.place({ cell: [4, 0] }); return [p.x + p.w / 2, p.y + p.h] })()')
  await page.mouse.move(near[0], near[1], { steps: 5 }); await pause(400)
  const note = await run<string>('document.querySelector(".plan.on")?.innerText.replace(/\\s+/g, " ") ?? "листка нет"')
  check('10. листок о Гравёрной', note, note.includes('Гравировка +35 останется на грани')); await shot('say-10-engrave')

  // Дом далеко от улицы и дом, который в этом броске ещё не сработает: призрак не молчит.
  const over = async (cell: string, what: string, want: string) => {
    const p = await run<[number, number]>(`(() => { const p = scene.place({ cell: [${cell}] }); return [p.x + p.w / 2, p.y + p.h] })()`)
    await page.mouse.move(p[0], p[1], { steps: 5 }); await pause(350)
    const said = await run<string>('document.querySelector(".plan.on")?.innerText.replace(/\\s+/g, " ") ?? "листка нет"'); check(what, said, said.includes(want))
  }
  await over('1, 4', '4. дом далеко от улицы', 'Улица далеко, здесь дом ничего не добавит')
  await put({ ...after, picksLeft: 1, offers: [{ kind: 'building', def: 'crooked', level: 1 }, { kind: 'building', def: 'coalyard', level: 1 }] })
  await run('game.hold({ kind: "offer", offer: 0 })'); await over('4, 0', '6. прибавка появится позже', 'Сработает на 8-м проезде'); await shot('say-6-later')
  await run('game.hold({ kind: "offer", offer: 1 })'); await over('1, 4', '4. дом, которому улица не нужна', 'Здесь дом ничего не добавит')

  // 9. «Сборщик»: записка раскрыта, шестёрка везёт очки, а казна их не берёт.
  await run('(() => { const s = scene.parts.scales, count = s.count.bind(s); window.sums = []; s.count = (e, skipped) => { if (e.e === "combo") sums.push(s.sum, e.sum); count(e, skipped) } })()')
  /** Зазор между запиской и табличкой: по ширине и по высоте. Довольно одного. */
  const gap = async (what: string) => { const g = await run<[number, number]>('(() => { const a = document.querySelector(".scales-board").getBoundingClientRect(), b = document.querySelector(".trial").getBoundingClientRect(); return [Math.round(b.left - a.right), Math.round(a.top - b.bottom)] })()'); check('9. ' + what, `${g[0]} точек по ширине, ${g[1]} по высоте`, g[0] > 0 || g[1] > 0) }
  for (const [land, state] of [['Предместье', before], ['Речной город', river]] as const) {
    await put({ ...state, round: 3, trials: ['collector'], nextTrials: [] })
    await gap(`${land}: до запуска`)
    await run('(sums.length = 0, game.send({ type: "launch" }))')
    const empty = await page.waitForFunction('scene.parts.labels.live.some((l) => l.text === "без очков")', undefined, { timeout: 12000, polling: 30 }).then(() => true, () => false)
    check(`${land}: шестёрка без очков`, empty, empty); await shot(land === 'Предместье' ? 'say-9-suburb' : 'say-9-river')
    await page.waitForFunction('!game.busy', undefined, { timeout: 15000 }); await gap(`${land}: итог`)
    const [shown, real] = await run<[number, number]>('sums')
    check(`${land}: табло перед комбинацией и ядро`, `${shown} и ${real}`, shown === real)
    if (land === 'Речной город') await shot('say-9-total')
  }
  if (bad) throw new Error(`Не сошлось: ${bad}`)
}
