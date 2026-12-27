// Повторяет победный забег бота в настоящей игре и сверяет каждый ход. Файл пишет tools/replay.ts.
//   REPLAY=.shots/replay-hill.json npm run shot -- --steps tools/steps/replay.ts --wait 500
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { AMULETS, BUILDINGS, DICE, PIECES } from '../../src/content/index.ts'
import type { Replay } from '../replay.ts'

/** Бот знает все вещи, поэтому и игроку показываем всё знакомым: иначе карты пойдут по правилу «не больше одной незнакомой за раунд». */
const ALL = [...BUILDINGS, ...DICE, ...PIECES, ...AMULETS].map((x) => x.id)

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const tape = JSON.parse(readFileSync(process.env.REPLAY ?? '.shots/replay-hill.json', 'utf8')) as Replay, t0 = Date.now()
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>
  await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  await run("localStorage.setItem('kosti.settings', JSON.stringify({ speed: 2, hints: false, music: 0, sfx: 0 }))"); await page.reload(); await page.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 })
  await run(`(() => {
    window.frames = []; window.mark = (s) => [s.phase, s.round, s.launch, s.gathered, s.coins, s.board.buildings.length, s.dice.length, s.amulets.length].join(' ')
    let last = 0; const tick = (t) => { if (game.busy && last) frames.push(t - last); last = game.busy ? t : 0; requestAnimationFrame(tick) }; requestAnimationFrame(tick)
  })()`)
  await run(`(() => { game.profile = { ...game.profile, lit: ${JSON.stringify(tape.lit)}, seen: ${JSON.stringify(ALL)} }; game.startRun(${JSON.stringify({ land: tape.land, step: tape.step, guilds: tape.guilds, seed: tape.seed })}) })()`)
  await page.waitForTimeout(700)
  if (await page.getByRole('button', { name: 'Продолжить' }).count()) await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.waitForTimeout(500)
  let bad = 0, launches = 0, round = 0
  const idle = () => page.waitForFunction('!game.busy', undefined, { timeout: 25000 })
  for (const [i, move] of tape.moves.entries()) {
    // Бросок кубиков держит стол занятым: ход подаём, когда игрок и сам смог бы его сделать.
    await idle()
    const now = await run<{ ok: boolean; is: string }>(`(() => { const ok = game.send(${JSON.stringify(move.command)}); return { ok, is: ok && !game.busy ? mark(game.run) : '' } })()`)
    if (!now.ok) { console.log(`ход ${i} не принят:`, JSON.stringify(move.command)); bad++; break }
    if (move.command.type === 'launch') {
      launches++
      const next = await run<number>('game.run.round')
      // Первый запуск раунда смотрим целиком, остальные пропускаем пробелом, как нетерпеливый игрок.
      if (next !== round) { round = next; await page.waitForTimeout(900); await shot(`replay-${tape.land}-${round}`) } else { await page.waitForTimeout(250); await run('scene.skip()') }
    }
    await idle()
    const is = await run<string>('mark(game.run)')
    if (is !== move.after) { console.log(`ход ${i} разошёлся: ${is} вместо ${move.after}`); if (++bad > 3) break }
  }
  await page.waitForTimeout(1500)
  await shot(`replay-${tape.land}-end`)
  const f = (await run<number[]>('frames')).sort((a, b) => a - b), part = (p: number) => (f[Math.floor(f.length * p)] ?? 0).toFixed(1)
  console.log(`${tape.land} ${tape.guilds.join('+')}: ходов ${tape.moves.length}, запусков ${launches}, расхождений ${bad}, фаза ${await run('game.run?.phase')}, свечей ${await run('game.candles()')}, за ${((Date.now() - t0) / 1000).toFixed(0)} с`)
  console.log(`кадры в запуске: половина до ${part(0.5)} мс, 95% до ${part(0.95)} мс, 99% до ${part(0.99)} мс, самый долгий ${part(0.9999)} мс`)
}
