// Открывает чужие сохранения этой сборкой: забег продолжается или честно начинается заново, свечи и старый город остаются.
//   SAVES=/tmp/saves npm run quick -- --size 1366x768 --skip-build --steps tools/steps/save-open.ts --wait 0
import { readdirSync, readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { PROFILE } from './save-make.ts'

const NEXT: Record<string, string> = {
  build: 'game.send({ type: "skipOffer" })', tray: 'game.send({ type: "launch" })', shop: 'game.send({ type: "leaveShop" })', roads: 'game.send({ type: "chooseRoad", index: 0 })',
}
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const dir = process.env.SAVES ?? '/tmp/saves', run = <T>(code: string) => page.evaluate(code) as Promise<T>
  const ready = () => page.waitForFunction('window.ready === true', undefined, { timeout: 30000 }), idle = () => page.waitForFunction('!game.busy', undefined, { timeout: 20000 })
  let bad = 0
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const name = file.slice(0, -5), save = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')) as Record<string, string>, was = JSON.parse(save['kosti.run']!).data
    await ready()
    await run(`(() => { localStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(save)})) localStorage.setItem(k, v) })()`)
    await page.reload(); await ready()
    const go = page.getByRole('button', { name: 'Продолжить забег' }), alive = await go.count() > 0
    const profile = await run<{ candles: number; lit: string[]; runs: number }>('({ candles: game.profile.candles, lit: game.profile.lit, runs: game.profile.runs })')
    const kept = name === 'lesson' || (profile.candles === PROFILE.candles && profile.runs === PROFILE.runs && profile.lit.length === JSON.parse(save['kosti.profile']!).data.lit.length)
    if (!alive) { console.log(`${name}: забег забыт, профиль ${kept ? 'цел' : 'ПОТЕРЯН'}`); if (!kept) bad++; continue }
    await go.first().click(); await page.waitForTimeout(700)
    const mark = '[game.run.phase, game.run.round, game.run.launch, game.run.gathered, game.run.tribute, game.run.coins, game.run.board.buildings.length, game.run.dice.length, game.run.amulets.length].join(" ")'
    const now = await run<string>(mark), then = [was.phase, was.round, was.launch, was.gathered, was.tribute, was.coins, was.board.buildings.length, was.dice.length, was.amulets.length].join(' ')
    await shot(`save-${name}`)
    // Следующий ход обязан пройти: забег не только виден, в него можно играть.
    const moved = await run<boolean>(name === 'reward' ? 'game.send({ type: "takeReward", option: 0 }) || game.send({ type: "takeReward" })' : NEXT[was.phase]!)
    await page.waitForTimeout(150); await run('scene.skip()'); await idle()
    const good = now === then && moved && kept
    if (!good) bad++
    console.log(`${name}: ${now === then ? 'тот же забег' : `ДРУГОЙ: ${now} вместо ${then}`}, ход ${moved ? 'принят' : 'НЕ ПРИНЯТ'}, стало ${await run(mark)}, профиль ${kept ? 'цел' : 'ПОТЕРЯН'}`)
  }
  console.log(bad ? `НЕ СОШЛОСЬ: ${bad}` : 'все сохранения открылись')
}
