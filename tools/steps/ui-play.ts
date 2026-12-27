// Забег от заставки до итога настоящими щелчками: карты, город, переброс, лавка, награда, развилка. Снимает каждый новый экран.
//   npm run shot -- --steps tools/steps/ui-play.ts --wait 0        RUN=river GUILDS=painter,grave начинает сразу с Речного города и этими гильдиями
import type { Page } from 'playwright-core'
import { NEWS } from '../../src/content/index.ts'

type G = { run: import('../../src/core/types.ts').RunState | null; busy: boolean; preview(c: object): { ok: boolean; after: number }; hand: { kind: string }; rules(): Record<string, number>; price(w: object): number; startRun(s: object): void; setProfile(p: object): void; profile: object }
const game = <T,>(p: Page, f: (g: G) => T) => p.evaluate(`(${f.toString()})(window.game)`) as Promise<T>

export default async (p: Page) => {
  const seen = new Set<string>(), t0 = Date.now(), log = (...x: unknown[]) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)} с`, ...x)
  const once = async (name: string) => { if (seen.has(name)) return; seen.add(name); await p.waitForTimeout(350); await p.screenshot({ path: `.shots/play-${name}.png` }) }
  p.setDefaultTimeout(4000)
  await p.goto(new URL(p.url()).origin + '/'); await p.waitForFunction('window.ready === true'); await p.waitForTimeout(500)
  if (process.env.RUN) { await p.evaluate(([land, pair, cards]) => { const g = (window as unknown as { game: G }).game; g.setProfile({ ...g.profile, runs: 3, hints: cards }); g.startRun({ land, step: 0, guilds: pair!.split(','), seed: 'ui-play' }) }, [process.env.RUN, process.env.GUILDS ?? 'smith,mirror', NEWS.map((n) => `news:${n.id}`)] as const); await p.waitForTimeout(400) }
  else await p.getByRole('button', { name: 'Играть' }).click()
  await p.waitForTimeout(500)
  let stuck = 0, last = '', fast = false
  for (let step = 0; step < 260 && Date.now() - t0 < 100_000; step++) {
    await p.waitForFunction(() => !(window as unknown as { game: G }).game.busy, undefined, { timeout: 20000 })
    const news = p.locator('.news.on .plate'); if (await news.count()) { await p.waitForTimeout(450); await once('news'); await news.click(); await p.waitForTimeout(450); last = ''; continue }
    for (const ok of await p.locator('.hint.on .hint-ok').all()) await ok.click({ timeout: 800 }).catch(() => {})
    const now = await game(p, (g) => { const r = g.run!; return { key: [r.phase, r.round, r.launch, r.picksLeft, r.offers?.length, r.rewards.length, r.coins, r.board.buildings.length, r.rerollsLeft, r.tray.length, r.dice.length].join(), phase: r.phase, offers: r.offers, rewards: r.rewards.length, coins: r.coins, won: r.gathered >= r.tribute, round: r.round, gathered: r.gathered, tribute: r.tribute, amulets: r.amulets.length, trial: r.trials.length } })
    stuck = now.key === last ? stuck + 1 : 0; last = now.key
    // В первых уроках ручки скорости ещё нет.
    if (!fast && await p.locator('.knob[aria-label=Скорость]').isVisible()) { fast = true; await p.keyboard.press('KeyF'); await p.keyboard.press('KeyF') }
    if (stuck > 5) { log('ЗАСТРЯЛ', now); await p.screenshot({ path: '.shots/play-stuck.png' }); break }
    // Один раз посреди забега перезагружаем страницу: заставка предлагает продолжить, и всё стоит на своих местах.
    if (seen.has('placed') && !seen.has('resume')) {
      await p.reload(); await p.waitForFunction('window.ready === true'); await p.waitForTimeout(700); await once('resume')
      await p.getByRole('button', { name: 'Продолжить' }).click(); await p.waitForTimeout(500)
      const back = await game(p, (g) => { const r = g.run!; return [r.phase, r.round, r.launch, r.picksLeft, r.offers?.length, r.rewards.length, r.coins, r.board.buildings.length, r.rerollsLeft, r.tray.length, r.dice.length].join() })
      log(back === now.key ? 'перезагрузка: забег вернулся в тот же миг' : `ПЕРЕЗАГРУЗКА ИЗМЕНИЛА ЗАБЕГ ${now.key} → ${back}`)
      continue
    }
    if (now.trial) await once('trial')
    if (now.phase === 'won' || now.phase === 'lost') { log('КОНЕЦ', now.phase, `раунд ${now.round}`, `${now.gathered} из ${now.tribute}`); await p.waitForTimeout(1300); await once('last'); if (!(await p.locator('.end.on').count())) await p.keyboard.press('Space'); await p.waitForTimeout(2600); await once('end'); log((await p.locator('.end.on').count()) ? 'итоги открылись по кнопке' : 'ИТОГИ НЕ ОТКРЫЛИСЬ'); break }
    // Награды раунда сначала летят в запас, экран открывается следом.
    if (now.rewards || now.phase === 'shop') await p.locator('.reward.on, .shop.on').first().waitFor({ timeout: 3000 })
    if (now.rewards) { await once('reward'); const gift = p.locator('.gift'); if (await gift.count()) await gift.first().click(); else { await once('upgrade'); await p.locator('.reward .pick-house:not(:disabled)').first().click() } await p.waitForTimeout(350); if (await p.locator('.pick-die').count()) await p.locator('.pick-die').first().click(); await p.waitForTimeout(200); continue }
    if (now.phase === 'shop') { await once('shop'); const ware = p.locator('.ware:not(.dear):not(:disabled)'); if (now.amulets < 5 && (await ware.count())) { await ware.first().click(); await p.waitForTimeout(300); if (await p.locator('.pick-die').count()) { await once('swap'); await p.locator('.pick-die').first().click() } await p.waitForTimeout(200); await once('bought') } else { await p.keyboard.press('Space'); await p.waitForTimeout(450) } continue }
    if (now.phase === 'roads') { await once('roads'); await p.locator('.sign').last().click(); await p.waitForTimeout(400); continue }
    // В обучении коробка с картами приезжает, когда игрок дочитал прошлые подсказки: большая кнопка листает их.
    if (now.phase === 'build' && now.offers && !(await p.locator('.box.in').count())) { await p.keyboard.press('Space'); await p.waitForTimeout(450); continue }
    if (now.phase === 'build' && now.offers) {
      await once(`offers-${now.round > 1 ? 'later' : 'first'}`)
      const best = await game(p, (g) => { const r = g.run!; let out: { i: number; at: number[] | null; after: number } | null = null; r.offers!.forEach((o, i) => { if (o.kind !== 'building') { if (!out) out = { i, at: null, after: 0 }; return } for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) { const v = g.preview({ type: 'take', offer: i, at: [x, y] }); if (v.ok && (!out || v.after > out.after)) out = { i, at: [x, y], after: v.after } } }); return out as { i: number; at: number[] | null; after: number } | null })
      if (!best) { await p.locator('.box-tools .patch').last().click(); await p.waitForTimeout(200); continue }
      await p.locator('.card').nth(best.i).click()
      if (best.at) {
        const spot = await p.evaluate((cell) => (window as unknown as { scene: { place(w: object): { x: number; y: number; w?: number; h?: number } | null } }).scene.place({ cell }), best.at)
        if (!spot) { log('НЕТ МЕСТА НА ЭКРАНЕ', best); break }
        // Прямоугольник клетки включает высоту дома, земля лежит у его нижнего края.
        const x = spot.x + (spot.w ?? 0) / 2, y = spot.y + (spot.h ?? 0) - 3
        await p.mouse.move(x - 30, y - 20); await p.mouse.move(x, y, { steps: 3 }); await p.waitForTimeout(250); await once('placing'); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(350)
        // Сторону обхода улицы выбирает мышь: с занятой стороны не вышло, пробуем остальные края клетки.
        for (const [dx, dy] of [[0, 24], [0, -24], [30, 8], [-30, 8]]) { if ((await game(p, (g) => g.hand.kind)) === 'empty') break; await p.mouse.move(x + dx!, y + dy!, { steps: 2 }); await p.waitForTimeout(120); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(250) }
        await once('placed')
        if ((await game(p, (g) => g.hand.kind)) !== 'empty') { log('ЗДАНИЕ ОСТАЛОСЬ В РУКЕ', best); await p.keyboard.press('Escape') }
      } else { await p.waitForTimeout(250); if (await p.locator('.tray.asking').count()) { await once('asking'); await p.locator('.seat').first().click() } }
      continue
    }
    if (now.phase === 'tray') {
      await once('tray')
      if (await p.locator('.tag-foot').count()) await once('paints')
      const odd = await p.evaluate(() => [...document.querySelectorAll('.seat:not(.combo)')].slice(0, 3).map((s) => [...document.querySelectorAll('.seat')].indexOf(s)))
      if (odd.length && (await game(p, (g) => g.run!.rerollsLeft)) > 0) { for (const i of odd) await p.locator('.seat').nth(i).click(); await once('chosen'); await p.keyboard.press('KeyR'); await p.waitForTimeout(250); continue }
      await p.keyboard.press('Space'); await p.waitForTimeout(500); if (seen.has('launch')) await p.keyboard.press('Space'); else await once('launch')
      continue
    }
    if (now.won) await once('to-shop')
    await p.keyboard.press('Space'); await p.waitForTimeout(250)
  }
  log('экраны:', [...seen].join(' '))
}
