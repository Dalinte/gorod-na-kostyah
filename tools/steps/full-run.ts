// Полный забег настоящими нажатиями: клики по картам, клеткам, кубикам и кнопкам, клавиши. Правил не знает, клетку выбирает по прогнозу игры.
// RUN="river smith road" npm run shot -- --steps tools/steps/full-run.ts --wait 1500       без RUN Предместье; уроки проходит lessons.ts
// AGAIN=2 проигранный раунд переигрывает, но не больше двух раз за игру
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T = unknown>(code: string) => page.evaluate(code) as Promise<T>
  const idle = async () => { await page.waitForFunction('!game.busy', undefined, { timeout: 25000 }); await page.waitForTimeout(140) }
  const [land = 'suburb', a = 'smith', b = 'mirror'] = (process.env.RUN ?? 'suburb').split(' '), seen = new Set<string>(), t0 = Date.now()
  const first = async (name: string) => { if (!seen.has(name)) { seen.add(name); await page.waitForTimeout(450); await shot(`run-${land}-${name}`) } }
  const say = async (what: string) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}с ${what} | ${await run('game.run ? `${game.run.phase} р${game.run.round} з${game.run.launch} ${game.run.gathered}/${game.run.tribute} мон${game.run.coins} кл${game.rules().range} зд${game.run.board.buildings.length} куб${game.run.dice.length} ам${game.run.amulets.length}` : "вне забега"')}`)

  // В первом раунде первого города кнопки скорости ещё нет: быструю включаем заранее.
  await run("localStorage.setItem('kosti.settings', JSON.stringify({ speed: 2, music: 0, sfx: 0, calm: false, hints: true }))"); await page.reload(); await page.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 })
  await run(`game.startRun({ land: '${land}', step: 0, guilds: ['${a}', '${b}'], seed: 'полный-${land}' })`)
  await page.getByRole('button', { name: /Продолжить/ }).click({ timeout: 1500 }).catch(() => {})
  await page.waitForTimeout(900)
  // Карточка «Новое» приходит через секунду после экрана и может опередить щелчок: сначала закрываем её.
  await page.addLocatorHandler(page.locator('.news.on .plate'), async (ok) => { await say('карточка: ' + (await page.locator('.news.on h2').innerText())); await page.waitForTimeout(700); await ok.click() })
  let stuck = 0, last = '', again = Number(process.env.AGAIN ?? 0)
  for (let i = 0; i < 260; i++) {
    await idle()
    // Карточка «Новое» закрывает стол, пока её не прочтут.
    const news = page.locator('.news.on .plate'); if (await news.count()) { await say('карточка: ' + (await page.locator('.news.on h2').innerText())); await first('новое'); await page.waitForTimeout(700); await page.keyboard.press('Space'); await page.waitForTimeout(400) }
    const hint = page.locator('.hint.on .hint-ok'); if (await hint.count()) { await first('подсказка'); await hint.click().catch(() => {}); await page.waitForTimeout(330) }
    const now = await run<string>('JSON.stringify([game.run?.phase, game.run?.round, game.run?.launch, game.run?.coins, game.run?.picksLeft, game.run?.offers?.length, game.run?.rewards.length, game.run?.board.buildings.length, game.run?.dice.length])')
    stuck = now === last ? stuck + 1 : 0; last = now
    if (stuck > 5) { await say('ЗАСТРЯЛ'); await shot(`run-${land}-stuck`); return }
    const phase = await run<string>('!game.run ? "none" : game.run.rewards.length ? "reward" : game.run.phase === "build" && game.run.offers ? "offers" : game.run.phase')
    if (phase === 'none') return
    if (phase === 'won' || phase === 'lost') {
      // Последний запуск можно рассмотреть: итоги открывает большая кнопка.
      await page.waitForTimeout(900); await shot(`run-${land}-last`)
      if (!(await page.locator('.end').isVisible())) await page.keyboard.press('Space')
      await page.locator('.end button').first().waitFor({ timeout: 8000 })
      await page.waitForTimeout(900); await say(phase === 'won' ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'); await shot(`run-${land}-${phase}`)
      if (phase === 'lost') console.log('   ', (await page.locator('.end-advice').innerText()).replace(/\s+/g, ' '))
      if (phase === 'lost' && again-- > 0) { await page.getByRole('button', { name: /Переиграть раунд/ }).click(); await page.waitForTimeout(900); await say('переиграл'); continue }
      await page.getByRole('button', { name: /Дальше|Закончить/ }).last().click(); await page.waitForTimeout(1200); await shot(`run-${land}-city`); await say('старый город: свечей ' + await run('game.profile.candles'))
      return
    }
    await first(phase)
    if (phase === 'reward') { await page.locator('.gift, .reward .pick-house:not(:disabled)').first().click(); await say('награда'); continue }
    if (phase === 'offers') {
      // Лучшая карта и клетка по прогнозу самой игры.
      const best = await run<{ offer: number; kind: string; at?: [number, number]; after: number } | null>(`(() => {
        const r = game.run; let best = null
        r.offers.forEach((o, offer) => {
          if (o.kind !== 'building') { const after = o.kind === 'die' && r.dice.length < game.rules().trayMax ? 1e9 / (r.round + 6) : 1; if (!best || after > best.after) best = { offer, kind: o.kind, after }; return }
          const land = [9, 6]
          for (let y = 0; y < land[1]; y++) for (let x = 0; x < land[0]; x++) { const p = game.preview({ type: 'take', offer, at: [x, y], side: 'left' }); if (p.ok && !p.stalled && (!best || p.after > best.after)) best = { offer, kind: 'building', at: [x, y], after: p.after } }
        })
        return best
      })()`)
      if (!best) { await page.getByRole('button', { name: /^Пропустить [+]/ }).click(); continue }
      await page.keyboard.press(String(best.offer + 1)); await page.waitForTimeout(160)
      if (best.at) {
        const p = await run<[number, number]>(`(() => { const p = scene.place({ cell: [${best.at}] }); return [p.x + p.w / 2, p.y + p.h] })()`)
        await page.mouse.move(p[0] - 2, p[1] - 14, { steps: 3 }); await page.waitForTimeout(170); await first('place')
        await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500)
        if (await news.count()) continue
        if (await run('game.hand.kind !== "empty"')) { await say('клетка не принята ' + best.at); await page.keyboard.press('Escape'); await page.getByRole('button', { name: /^Пропустить [+]/ }).click() }
      } else await page.waitForTimeout(350)
      continue
    }
    if (phase === 'tray') {
      const pips = await run<number[]>('game.run.tray.map(t => game.run.dice.find(d => d.id === t.die).faces[t.face].pips)'), left = await run<number>('game.run.rerollsLeft')
      const count = (p: number) => pips.filter((x) => x === p).length, keep = [6, 5, 4, 3, 2, 1].reduce((m, p) => (count(p) > count(m) ? p : m), 6), toss = pips.flatMap((p, k) => (p === keep ? [] : [k]))
      if (left && toss.length && stuck < 3) { for (const k of toss) await page.locator('.seat').nth(k).click(); await page.keyboard.press('r'); await page.waitForTimeout(700); continue }
      await page.keyboard.press('Space'); await page.waitForTimeout(700); if (await run('game.busy')) await first('launch')
      await idle(); await say('запуск'); continue
    }
    if (phase === 'shop') { const w = page.locator('.ware:not(.sold):not([disabled])').first(); if (stuck < 1 && await w.count()) { await w.click(); await page.waitForTimeout(500); await page.keyboard.press('Escape').catch(() => {}); if (await run('game.run.phase === "shop"')) await say('лавка') } await page.waitForTimeout(150); if (await run('game.run.phase === "shop"')) await page.keyboard.press('Space'); await page.waitForTimeout(500); continue }
    if (phase === 'roads') { await page.keyboard.press('1'); await page.waitForTimeout(600); continue }
    await page.keyboard.press('Space'); await page.waitForTimeout(900)
  }
  await say('слишком долго')
}
