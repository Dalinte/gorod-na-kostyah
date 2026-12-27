// Проигранный раунд: «Переиграть раунд» возвращает первый раунд к его началу, а любой другой в лавку перед ним. «Закончить» отдаёт свечи.
//   npm run quick -- npm run shot -- --size 1366x768 --steps tools/steps/again.ts --wait 0
import type { Page } from 'playwright-core'
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T = unknown>(code: string) => page.evaluate(code) as Promise<T>, pause = (ms: number) => page.waitForTimeout(ms)
  const ready = () => page.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 }), yes = (ok: boolean, what: string) => console.log(ok ? 'да ' : 'НЕТ', what)
  /** Всё, что обязано вернуться. Бросок и карты нарочно другие. */
  const town = () => run<string>('JSON.stringify([game.run.phase, game.run.round, game.run.launchesLeft, game.run.gathered, game.run.coins, game.run.board, game.run.dice, game.run.amulets, game.run.stats])')
  const idle = async () => { await page.waitForFunction('!game.busy', undefined, { timeout: 25000 }); await pause(120) }
  /** Три хода без единого дома: столько не соберёт никто. */
  const lose = async () => {
    const faces: string[] = []
    while (await run("game.run.phase !== 'lost'")) {
      while (await run("!!game.run.offers || game.run.rewards.length > 0")) await run("game.send({ type: 'skipOffer' })")
      await run("game.send({ type: 'roll' })"); await pause(500); faces.push(await run('game.run.tray.map((t) => game.run.dice.find((d) => d.id === t.die).faces[t.face].pips).join("")'))
      await run("game.send({ type: 'launch' })"); await pause(120); await page.keyboard.press('Space'); await idle()
    }
    return faces.join(' ')
  }
  // Пробел, которым торопили кубики, экран итогов не открывает: первые полсекунды игра его не слышит.
  const toEnd = async () => { for (let i = 0; i < 6 && !(await page.locator('.end .plate').isVisible()); i++) { await pause(900); await page.keyboard.press('Space'); await pause(300) } await page.locator('.end .plate').waitFor({ timeout: 4000 }); await pause(900) }

  await ready()
  await run("localStorage.clear(); localStorage.setItem('kosti.settings', JSON.stringify({ speed: 2, music: 0, sfx: 0, hints: false, calm: false })); localStorage.setItem('kosti.profile', JSON.stringify({ v: 2, data: { ...game.profile, runs: 0, lessons: ['throw','house','bend','cards','order','copy','shop'], hints: ['news:town','news:guilds','news:oldCity'] } }))")
  await page.reload(); await ready()
  await run("game.startRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'повтор' })"); await pause(900)
  const start = await town(), first = await lose()
  await toEnd(); await shot('повтор-итоги')
  console.log('итоги:', (await page.locator('.end').innerText()).replace(/\s+/g, ' '))
  await page.keyboard.press('Space'); await pause(1200)
  yes((await town()) === start, 'город вернулся к началу раунда'); yes(!(await page.locator('.end').isVisible()), 'итоги закрылись'); await shot('повтор-город')
  await page.reload(); await ready(); await page.getByRole('button', { name: /Продолжить/ }).click(); await pause(900)
  yes((await town()) === start, 'перезагрузка этого не портит')
  const second = await lose(); yes(first !== second, `кубики другие: ${first} и ${second}`)
  // Второй раунд начинается в лавке перед ним: покупка отменена, монеты вернулись.
  await run("game.startRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'повтор-лавка' })"); await pause(900)
  await run('game.run = { ...game.run, tribute: 1 }')
  while (await run('!!game.run.offers')) await run("game.send({ type: 'skipOffer' })")
  await run("game.send({ type: 'roll' })"); await pause(500); await run("game.send({ type: 'launch' })"); await pause(120); await page.keyboard.press('Space'); await idle()
  while (await run('!!game.run.offers')) await run("game.send({ type: 'skipOffer' })")
  await run("game.send({ type: 'openShop' })"); await pause(1500)
  const shelf = () => run<string>('JSON.stringify([game.run.phase, game.run.coins, game.run.shop, game.run.amulets, game.run.board, game.run.dice])'), open = await shelf()
  yes(await run<boolean>("(() => { const i = game.run.shop.items.findIndex((x) => x.kind === 'amulet' && x.price <= game.run.coins); return i >= 0 && game.send({ type: 'buy', item: i }) })()"), 'амулет куплен'); await pause(500)
  await run("game.send({ type: 'leaveShop' })"); await pause(900)
  yes((await run<string>('game.run.phase + game.run.round')) === 'build2', 'идёт второй раунд')
  await lose(); await toEnd(); await shot('повтор-итоги-2'); console.log('итоги второго раунда:', (await page.locator('.end').innerText()).replace(/\s+/g, ' '))
  await page.getByRole('button', { name: /Переиграть раунд/ }).click(); await pause(1500); await shot('повтор-лавка')
  yes((await shelf()) === open, 'вернулись в лавку: покупка отменена, монеты на месте'); yes(!(await page.locator('.end').isVisible()), 'итоги закрылись')
  await page.reload(); await ready(); await page.getByRole('button', { name: /Продолжить/ }).click(); await pause(900); yes((await shelf()) === open, 'перезагрузка этого не портит')
  await run("game.send({ type: 'leaveShop' })"); await pause(700); await lose()

  await toEnd(); const candles = await run<number>('game.candles()')
  await page.getByRole('button', { name: /Закончить/ }).click(); await pause(1500); await shot('повтор-закончил')
  yes(await run<boolean>('game.run === null'), 'партия закончена'); yes((await run<number>('game.profile.candles')) === candles && candles > 0, `свечи получены: ${candles}`)
}
