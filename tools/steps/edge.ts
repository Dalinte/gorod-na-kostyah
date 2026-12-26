// Края: перезагрузка на стройке, в лотке и посреди запуска, сдача и поражение. npm run shot -- --size 1366x768 --steps tools/steps/edge.ts --wait 1200
import type { Page } from 'playwright-core'
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T = unknown>(code: string) => page.evaluate(code) as Promise<T>
  const key = () => run<string>('JSON.stringify([game.run.phase, game.run.round, game.run.launch, game.run.gathered, game.run.coins, game.run.stones, game.run.tray, game.run.board, game.run.offers, game.run.rng])')
  const back = async (where: string) => {
    const before = await key()
    await page.reload({ waitUntil: 'load' }); await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 }); await page.waitForTimeout(700)
    console.log(`${where}: после перезагрузки забег ${await run('!!game.run') ? (await key() === before ? 'тот же' : 'ДРУГОЙ') : 'ПРОПАЛ'}`)
    await shot('edge-title')
    await page.getByRole('button', { name: /Продолжить/ }).click(); await page.waitForTimeout(700)
  }
  await run('localStorage.clear(); game.profile = { ...game.profile, tutorial: "done", runs: 3 }; game.setProfile(game.profile); game.startRun({ land: "river", step: 0, guilds: ["smith", "monk"], tutorial: false, seed: "края" })')
  await back('стройка'); await shot('edge-build')
  for (let i = 0; i < 2; i++) await run('game.send({ type: "skipOffer" })')
  await page.waitForTimeout(300); await run('game.send({ type: "roll" })'); await page.waitForTimeout(1300)
  await back('лоток'); await page.waitForTimeout(600); await shot('edge-tray')
  // Посреди анимации сохранено уже то, чем запуск кончится: переиграть его перезагрузкой нельзя.
  await run('game.send({ type: "launch" })'); await page.waitForTimeout(900)
  await page.reload({ waitUntil: 'load' }); await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 }); await page.waitForTimeout(600)
  console.log('посреди запуска:', await run('JSON.stringify([game.run.phase, "запуск " + game.run.launch, "собрано " + game.run.gathered])'))
  await page.getByRole('button', { name: /Продолжить/ }).click(); await page.waitForTimeout(600)
  await page.keyboard.press('Escape'); await page.waitForTimeout(500); await shot('edge-pause')
  await run('game.send({ type: "giveUp" })'); await page.keyboard.press('Escape'); await page.waitForTimeout(1500); await shot('edge-lost')
  console.log('после сдачи:', await run('game.run.phase'), 'свечей будет', await run('game.candles()'))
  await page.getByRole('button', { name: /Новый забег/ }).click(); await page.waitForTimeout(1200); await shot('edge-setup')
  console.log('забег закрыт:', await run('game.run === null'), 'свечей', await run('game.profile.candles'))
}
