// Уроки настоящей мышью: сценарий делает то, что показывает рука, а без неё играет просто: копит одинаковые, ставит карту на лучшую клетку.
//   LESSON=bend npm run quick -- npm run shot -- --steps tools/steps/lessons.ts --wait 0       один урок, без LESSON все по очереди
//   HANDS=off не слушает подсказок: урок должен остаться непройденным
//   CHAIN=2 после урока жмёт «Дальше», и следующий открывается сам: столько уроков подряд, начиная с LESSON.
//   TITLE=1 вместе с CHAIN начинает с заставки кнопкой «Играть». После последнего урока обязан начаться свой город
import type { Page } from 'playwright-core'
import { LESSONS } from '../../src/content/lessons.ts'
import type { HandMove, RunState, TutorialAnchor } from '../../src/core/types.ts'

interface Spot { x: number; y: number; w?: number; h?: number }
type W = { game: { run: RunState | null; busy: boolean; hand: { kind: string }; startLesson(id: string): void; leaveRun(): void; preview(c: object): { ok: boolean; after: number; before: number } }; ui: { place(a: string): Spot | null }; scene: { place(w: object): Spot | null } }

export default async (p: Page, shot: (name: string) => Promise<void>) => {
  const t0 = Date.now(), say = (...x: unknown[]) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} с`, ...x), pause = (ms: number) => p.waitForTimeout(ms)
  const inPage = <T, A = undefined>(f: (w: W, a: A) => T, a?: A) => p.evaluate(`(${f.toString()})(window, ${JSON.stringify(a ?? null)})`) as Promise<T>
  const spotOf = (at: TutorialAnchor) => inPage<Spot | null, string>((w, a) => w.ui.place(a), at)
  const middle = (s: Spot) => [s.x + (s.w ?? 0) / 2, s.y + (s.h ?? 0) / 2] as const
  const ground = (s: Spot) => [s.x + (s.w ?? 0) / 2, s.y + (s.h ?? 0) - 6] as const
  /** Клетки поля лежат на земле, а их прямоугольник включает высоту дома. */
  const point = (at: TutorialAnchor, s: Spot) => (at === 'warm' || at === 'sameHouse' ? ground(s) : middle(s))
  const click = async (x: number, y: number) => { await p.mouse.move(x, y, { steps: 4 }); await pause(60); await p.mouse.down(); await p.mouse.up() }
  const gesture = async (hand: HandMove): Promise<boolean> => {
    if ('click' in hand) { const s = await spotOf(hand.click); if (!s) return false; await click(...middle(s)); return true }
    const from = await spotOf(hand.drag); if (!from) return false
    // Карту берут щелчком, и только потом известно место: оно светится под рукой.
    if (hand.drag === 'card' || hand.drag === 'sameCard') { await click(...middle(from)); await pause(350); const to = await spotOf(hand.to); if (!to) return false; await click(...point(hand.to, to)); return true }
    const to = await spotOf(hand.to); if (!to) return false
    await p.mouse.move(...middle(from), { steps: 3 }); await pause(80); await p.mouse.down(); await p.mouse.move(...middle(to), { steps: 12 }); await pause(200); await p.mouse.up()
    return true
  }
  const listens = process.env.HANDS !== 'off', only = process.env.LESSON, chain = Number(process.env.CHAIN ?? 0), start = Math.max(0, LESSONS.findIndex((l) => l.id === only))
  await p.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 })
  await p.evaluate("localStorage.setItem('kosti.settings', JSON.stringify({ speed: 2, music: 0, sfx: 0, calm: false, hints: true }))"); await p.reload(); await p.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 })
  const title = !!chain && !!process.env.TITLE
  if (title) {
    // Прошлые уроки в профиле уже пройдены, карточка нынешнего ещё не показана: так возвращается игрок.
    await p.evaluate((lessons) => { const g = (window as unknown as { game: { profile: object } }).game; localStorage.setItem('kosti.profile', JSON.stringify({ v: 2, data: { ...g.profile, lessons } })) }, LESSONS.slice(0, start).map((l) => l.id))
    await p.reload(); await p.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 }); await shot('уроки-заставка'); await p.getByRole('button', { name: 'Играть' }).click()
  }
  let bad = 0
  for (const lesson of chain ? LESSONS.slice(start, start + chain) : LESSONS.filter((l) => !only || l.id === only)) {
    say(`── ${lesson.name}: цель ${lesson.goals.join(', ')}`)
    if (!title && (!chain || lesson === LESSONS[start])) await inPage((w, id: string) => w.game.startLesson(id), lesson.id)
    await pause(700)
    const open = await inPage((w) => w.game.run?.lesson ?? 'нет урока'); if (open !== lesson.id) throw new Error(`Открыт не тот урок: ${open} вместо ${lesson.id}`)
    const told = new Set<string>(), at = LESSONS.indexOf(lesson); let last = '', stuck = 0, step = 0, was = '', bent = ''
    for (; step < 120; step++) {
      await p.waitForFunction('!window.game.busy', undefined, { timeout: 20000 }); await pause(140)
      const news = p.locator('.news.on .plate'); if (await news.count()) { say('   карточка:', (await p.locator('.news.on').innerText()).replace(/\s+/g, ' ')); await shot(`урок-${lesson.id}-новое`); await news.last().click(); await pause(400); continue }
      const s = await inPage((w) => { const r = w.game.run!; return { phase: r.phase, round: r.round, launch: r.launch, got: r.gathered, goal: r.tribute, offers: !!r.offers, rerolls: r.rerollsLeft, items: r.shop?.items.length ?? 0, sold: r.shop?.items.filter((i) => i.sold).length ?? 0, key: JSON.stringify([r.phase, r.round, r.launch, r.offers?.length, r.rerollsLeft, r.tray, r.board, r.amulets.length, r.shop?.items]) } })
      if (s.phase === 'won' || s.phase === 'lost') break
      const now = `${s.round}.${s.launch} ${s.phase} ${s.got}`; if (now !== was) { was = now; say(`   ${now} из ${s.goal}`) }
      const hint = (await p.evaluate("document.querySelector('.hint.on p')?.innerText ?? ''") as string).replace(/\s+/g, ' '), plan = lesson.steps.find((x) => x.text === hint)
      if (hint && !told.has(hint)) { told.add(hint); say('   подсказка:', hint); await shot(`урок-${lesson.id}-${told.size}`) }
      stuck = s.key === last ? stuck + 1 : 0; last = s.key
      // Карты ещё выезжают, и подсказка о них придёт вместе с ними: человек раньше и не выбрал бы.
      if (s.offers && !hint && !stuck) { await pause(500); continue }
      if (stuck > 14) { say('   ЗАСТРЯЛ', s.phase, hint); await shot(`урок-${lesson.id}-застрял`); break }
      if (listens && plan?.hand && await gesture(plan.hand)) { await pause(260); continue }
      if (listens && plan?.until === 'closed') { await p.locator('.hint.on .hint-ok').click({ timeout: 800 }).catch(() => {}); await pause(450); continue }
      if (s.phase === 'build' && s.offers) {
        const best = await inPage((w) => { const r = w.game.run!; let out: { i: number; at: [number, number]; gain: number } | null = null; r.offers!.forEach((_, i) => { for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) { const v = w.game.preview({ type: 'take', offer: i, at: [x, y] }); if (v.ok && (!out || v.after - v.before > out.gain)) out = { i, at: [x, y], gain: v.after - v.before } } }); return out as { i: number; at: [number, number]; gain: number } | null })
        if (!best) { say('   КАРТУ НЕКУДА ПОСТАВИТЬ'); break }
        await p.locator('.card').nth(best.i).click({ timeout: 3000 }); await pause(200)
        const to = await inPage<Spot | null, [number, number]>((w, cell) => w.scene.place({ cell }), best.at); if (to) await click(...ground(to)); await pause(300)
        continue
      }
      if (s.phase === 'tray' && s.rerolls > 0 && process.env.REROLL !== 'off') {
        const spare = await spotOf('spare')
        if (spare) { await click(...middle(spare)); await pause(70); last = ''; continue }
        if (await p.locator('.seat.chosen').count()) { await p.keyboard.press('KeyR'); continue }
      }
      // Прошлые уроки усвоены: перед броском обводит дом дорогой, перед запуском сводит одинаковые грани. По одному движению за раз.
      const skill: HandMove | null = s.phase === 'tray' && at > LESSONS.findIndex((l) => l.id === 'order') ? { drag: 'queue', to: 'queueTo' } : s.phase === 'build' && !s.offers && at > LESSONS.findIndex((l) => l.id === 'bend') && s.key !== bent ? { drag: 'bend', to: 'bendTo' } : null
      if (listens && skill && await gesture(skill)) { if (s.phase === 'build') bent = s.key; await pause(260); continue }
      await p.keyboard.press('Space'); await pause(200)
    }
    const end = await inPage((w) => ({ phase: w.game.run!.phase, got: w.game.run!.gathered, goal: w.game.run!.tribute, turns: w.game.run!.stats.launches })), good = (end.phase === 'won') === listens
    if (!good) bad++
    await pause(900); await shot(`урок-${lesson.id}-конец`)
    say(`${good ? 'да ' : 'НЕТ'} ${lesson.name}: ${end.phase === 'won' ? 'пройден' : 'не пройден'}, ${end.got} из ${end.goal}, ходов ${end.turns}, слов в подсказках ${[...told].join(' ').split(/\s+/).filter(Boolean).length}`)
    const missed = lesson.steps.filter((x) => !told.has(x.text)).map((x) => x.id); if (missed.length) say('   не появились:', missed.join(', '))
    if (chain) { const next = p.locator('.lesson-end.on .plate'); say('   экран:', (await p.locator('.lesson-end.on').innerText()).replace(/\s+/g, ' ')); await shot(`урок-${lesson.id}-готово`); await next.click(); await pause(300) }
  }
  if (chain && start + chain >= LESSONS.length) {
    await pause(1200); await shot('уроки-свой-город'); const run = await inPage((w) => { const r = w.game.run as unknown as { land: string; lesson?: string } | null; return `${r?.land ?? 'пустой стол'} ${r?.lesson ?? ''}`.trim() })
    say(`${run === 'suburb' ? 'да ' : 'НЕТ'} после уроков начался свой город: ${run}`); if (run !== 'suburb') bad++
  }
  if (bad) throw new Error(`Уроков с неверным концом: ${bad}`)
}
