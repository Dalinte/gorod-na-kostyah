// Снимает сохранения с одной сборки, чтобы открыть их другой: tools/steps/save-open.ts. Ходы берёт из записи бота (tools/replay.ts).
//   REPLAY=.shots/replay-river.json SAVES=/tmp/saves npm run quick -- --skip-build --steps tools/steps/save-make.ts --wait 0
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { AMULETS, BUILDINGS, DICE, PIECES } from '../../src/content/index.ts'

/** Бот знает все вещи, поэтому и профиль знает: иначе карты пойдут по правилу «не больше одной незнакомой за раунд». */
const ALL = [...BUILDINGS, ...DICE, ...PIECES, ...AMULETS].map((x) => x.id)
/** Свечи и дома, которые обязаны пережить обновление игры. */
export const PROFILE = { candles: 9, wins: { suburb: 0 }, runs: 3 }

export default async (page: Page) => {
  const dir = process.env.SAVES ?? '/tmp/saves', tape = JSON.parse(readFileSync(process.env.REPLAY ?? '.shots/replay-river.json', 'utf8'))
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>, idle = () => page.waitForFunction('!game.busy', undefined, { timeout: 20000 })
  const ready = () => page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  mkdirSync(dir, { recursive: true })
  const keep = async (name: string) => { writeFileSync(`${dir}/${name}.json`, JSON.stringify(await run('({ ...localStorage })'))); console.log('снято', name, await run('[game.run.phase, game.run.round, game.run.launch, game.run.coins].join(" ")')) }
  await ready()
  // Обучение: посреди первой стройки.
  await run('localStorage.setItem("kosti.settings", JSON.stringify({ speed: 2, hints: true, music: 0, sfx: 0 }))'); await page.reload(); await ready()
  await run('game.startRun({ land: "suburb", step: 0, guilds: ["smith", "mirror"], seed: "first-dice" })'); await idle()
  for (const type of ['roll', 'launch']) { await idle(); await run(`game.send({ type: "${type}" })`); await page.waitForTimeout(120); await run('scene.skip()'); await idle() }
  await keep('lesson')
  // Обычный забег с профилем, в котором есть что терять.
  await run(`localStorage.removeItem('kosti.run'); localStorage.setItem('kosti.profile', JSON.stringify({ v: 1, data: { version: 1, candles: ${PROFILE.candles}, lit: ${JSON.stringify(tape.lit)}, wins: ${JSON.stringify(PROFILE.wins)}, runs: ${PROFILE.runs}, seen: ${JSON.stringify(ALL)}, hints: [], best: { launch: 0, die: 0, arrived: 0 } } }))`)
  await page.reload(); await ready()
  await run(`game.startRun(${JSON.stringify({ land: tape.land, step: tape.step, guilds: tape.guilds, seed: tape.seed })})`)
  const want: Record<string, string> = {
    build: 'game.run.phase === "build" && game.run.round === 2 && !!game.run.offers && game.run.launch > 1 || game.run.phase === "build" && game.run.round === 3 && !!game.run.offers',
    tray: 'game.run.phase === "tray" && game.run.round >= 2', shop: 'game.run.phase === "shop" && !game.run.rewards.length', reward: 'game.run.rewards.length > 0 && game.run.round >= 3', roads: 'game.run.phase === "roads"',
  }
  for (const move of tape.moves) {
    await idle()
    for (const [name, test] of Object.entries(want)) if (await run(test)) { await keep(name); delete want[name] }
    if (!Object.keys(want).length) return
    if (!(await run(`game.send(${JSON.stringify(move.command)})`))) { console.log('ход не принят', JSON.stringify(move.command)); return }
    if (move.command.type === 'launch') { await page.waitForTimeout(60); await run('scene.skip()') }
  }
  console.log('не встретилось:', Object.keys(want).join(', '))
}
