// Амулет действует со своего места: искра летит к кубику и прилетает, когда он меняется. Ладанка делает первый кубик деревянным, Зеркальный ключ даёт копии на повороте, Игла ждёт последнего у ворот.
//   npm run shot -- --query "?fixture=launch-rich" --steps tools/steps/scene-hooks.ts --wait 0
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import type { RunState } from '../../src/core/types.ts'

const { before } = JSON.parse(readFileSync('tests/fixtures/launch-rich.json', 'utf8')) as { before: RunState }
const state: RunState = { ...before, amulets: [{ id: 'ashes', charge: 0 }, { id: 'mirrorKey', charge: 0 }, { id: 'needle', charge: 0 }, before.amulets[0]!, before.amulets[3]!] }
interface Spark { e: string; id?: number; index: number; at: number; off: number; to: [number, number] }

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>
  await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
  await page.evaluate((s) => { const w = window as unknown as { game: { start(scene: unknown, run: unknown): void }; scene: unknown }; w.game.start(w.scene, s) }, state as unknown)
  await page.waitForTimeout(900)
  // Записываем каждую искру: какой амулет, когда вылетела, насколько мимо амулета и куда летит. Рядом миг самого действия.
  await run(`(() => {
    const { ride, fx } = scene.parts, spark = ride.spark.bind(ride), show = ride.show.bind(ride), fly = fx.fly.bind(fx)
    window.sparks = []; window.deeds = []
    ride.spark = (e, index) => {
      let first = true
      fx.fly = (p, from, to, ...rest) => {
        if (first) { first = false; const a = scene.stage.project(from), b = scene.stage.project(to), c = document.querySelectorAll('.charm')[index].getBoundingClientRect(); sparks.push({ e: e.e, id: e.of ?? e.runner, index, at: ride.now, off: Math.hypot(a.x - c.x - c.width / 2, a.y - c.y - c.height * 0.6), to: [b.x, b.y] }) }
        fly(p, from, to, ...rest)
      }
      spark(e, index); fx.fly = fly
    }
    ride.show = (e, skipped) => { if (e.source?.by === 'amulet' && 'runner' in e) { const r = ride.riders.get(e.of ?? e.runner), p = scene.stage.project(r.centre); deeds.push({ e: e.e, id: e.of ?? e.runner, index: e.source.index, at: ride.now, off: 0, to: [p.x, p.y] }) } show(e, skipped) }
  })()`)
  // Кадры идут вручную: снимок не растягивает время, и промежутки точные.
  await run(`(() => { scene.stage.manual = true; window.go = (done, more = 0) => { for (let i = 0; i < 900 && !done(); i++) scene.stage.step(1 / 60, false); for (let i = 0; i < more; i++) scene.stage.step(1 / 60, false); scene.stage.renderNow() }; void game.send({ type: 'launch' }) })()`)
  await page.waitForTimeout(60)
  const seen = async (done: string, more: number, name: string) => { await run(`go(() => ${done}, ${more})`); await page.waitForTimeout(30); await shot(name) }
  await seen('sparks.some((s) => s.e === "kind")', 10, 'hook-1-spark')
  await seen('deeds.some((s) => s.e === "kind")', 12, 'hook-2-wood')
  await seen('sparks.some((s) => s.e === "twin")', 10, 'hook-3-spark')
  await seen('deeds.some((s) => s.e === "twin")', 8, 'hook-4-twin')
  await seen('sparks.some((s) => s.e === "scoreStep")', 10, 'hook-5-score')
  await run('go(() => false)')
  const sparks = await run<Spark[]>('sparks'), deeds = await run<Spark[]>('deeds')
  let bad = 0
  // Каждая искра к кубику обязана вылететь от амулета и попасть в кубик в миг действия.
  for (const s of sparks) {
    if (s.id === undefined) continue
    const d = deeds.find((x) => x.e === s.e && x.index === s.index && x.id === s.id && x.at > s.at + 0.2), wait = d ? d.at - s.at : -1, miss = d ? Math.hypot(s.to[0] - d.to[0], s.to[1] - d.to[1]) : -1
    const good = !!d && s.off < 3 && wait > 0.27 && wait < 0.33 && miss < 80
    if (!good) bad++
    console.log(good ? 'да ' : 'НЕТ', `${s.e} от амулета ${s.index + 1} к кубику ${s.id}:`, d ? `летела ${wait.toFixed(2)} с, мимо амулета на ${s.off.toFixed(1)}, мимо кубика на ${miss.toFixed(0)} точек` : 'действия не было')
  }
  // Прибавки очков в толпе делят искру, а редкие дела показаны все.
  for (const d of deeds) if ((d.e === 'kind' || d.e === 'twin') && !sparks.some((s) => s.e === d.e && s.id === d.id && s.index === d.index)) { bad++; console.log('НЕТ', d.e, 'без искры, кубик', d.id) }
  const count: Record<string, number> = {}
  for (const s of sparks) count[`${s.e} от амулета ${s.index + 1}`] = (count[`${s.e} от амулета ${s.index + 1}`] ?? 0) + 1
  console.log('искр за ход:', sparks.length, JSON.stringify(count))
  if (bad || deeds.length < 3) throw new Error(`Не сошлось: ${bad}, действий ${deeds.length}`)
}
