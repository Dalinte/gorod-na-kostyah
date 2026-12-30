// Уроки настоящей мышью. В показе сценарий делает то, что просит рука, в задаче играет по своему плану.
//   LESSON=copy npm run quick -- npm run shot -- --steps tools/steps/lessons.ts --wait 0       один урок, без LESSON все по очереди
//   PLAY=right (само по себе): задачи решены верно, урок пройден с первого раза
//   PLAY=wrong: сначала соблазн. Урок обязан остановить на «Не хватило», повтор даёт те же кубики. Вторая ошибка приносит кнопку «Подсказка», и рука доводит до победы
//   HANDS=off: в показе подсказок не слушает, и показ обязан не пропустить
//   CHAIN=2: после урока жмёт «Дальше», и следующий открывается сам: столько уроков подряд, начиная с LESSON
//   TITLE=1 вместе с CHAIN начинает с заставки кнопкой «Играть». После последнего урока обязан начаться свой город
import type { Page } from 'playwright-core'
import { LESSONS } from '../../src/content/lessons.ts'
import type { Cell, HandMove, RunState, TutorialSpot, TutorialStep } from '../../src/core/types.ts'

interface Spot { x: number; y: number; w?: number; h?: number }
type W = { game: { run: RunState | null; busy: boolean; hand: { kind: string }; startLesson(id: string): void; preview(c: object): { ok: boolean; after: number; before: number } }; ui: { place(a: TutorialSpot): Spot | null }; scene: { place(w: object): Spot | null } }
/** Что игрок решил в задаче: какой амулет купить, куда поставить карты, что сделать с дорогой, какие грани беречь, собрать ли одинаковые рядом. */
interface Plan { buy?: string; put?: readonly (readonly [def: string, x: number, y: number])[]; pull?: readonly (readonly [Cell, Cell])[]; keep?: readonly number[]; group?: true }

/** Верное решение каждой задачи и соблазн, на который она рассчитана. */
const PLANS: Record<string, { right: Plan; wrong: Plan }> = {
  'throw 2': { right: { keep: [2] }, wrong: { keep: [6, 5] } },
  'house 2': { right: { put: [['forge', 3, 2]] }, wrong: { put: [['forge', 3, 0]] } },
  'house 3': { right: { put: [['bakery', 3, 2]], keep: [2, 4, 6] }, wrong: { put: [['bakery', 3, 2]], keep: [5] } },
  'bend 2': { right: { pull: [[[1, 4], [1, 2]]] }, wrong: { pull: [[[4, 0], [4, 2]]] } },
  'order 2': { right: { group: true }, wrong: {} },
  'copy 2': { right: { put: [['mirrorshop', 1, 2], ['twinhouse', 3, 1]] }, wrong: { put: [['twinhouse', 1, 2], ['mirrorshop', 3, 1]] } },
  'cards 2': { right: { put: [['forge', 3, 2]] }, wrong: { put: [['twinhouse', 1, 1]] } },
  'shop 2': { right: { buy: 'cherries', keep: [4], group: true }, wrong: { buy: 'horseshoe', keep: [4], group: true } },
}

export default async (p: Page, shot: (name: string) => Promise<void>) => {
  const t0 = Date.now(), say = (...x: unknown[]) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} с`, ...x), pause = (ms: number) => p.waitForTimeout(ms)
  const inPage = <T, A = undefined>(f: (w: W, a: A) => T, a?: A) => p.evaluate(`(${f.toString()})(window, ${JSON.stringify(a ?? null)})`) as Promise<T>
  const spotOf = (at: TutorialSpot) => inPage<Spot | null, TutorialSpot>((w, a) => w.ui.place(a), at), cellOf = (cell: Cell) => inPage<Spot | null, Cell>((w, c) => w.scene.place({ cell: c }), cell)
  const middle = (s: Spot) => [s.x + (s.w ?? 0) / 2, s.y + (s.h ?? 0) / 2] as const, ground = (s: Spot) => [s.x + (s.w ?? 0) / 2, s.y + (s.h ?? 0) - 6] as const
  /** Клетки поля лежат на земле, а их прямоугольник включает высоту здания. */
  const onField = (at: TutorialSpot) => (typeof at === 'string' ? ['warm', 'sameHouse'].includes(at) : 'cell' in at), point = (at: TutorialSpot, s: Spot) => (onField(at) ? ground(s) : middle(s))
  const click = async (x: number, y: number) => { await p.mouse.move(x, y, { steps: 4 }); await pause(60); await p.mouse.down(); await p.mouse.up() }
  const drag = async (from: readonly [number, number], to: readonly [number, number]) => { await p.mouse.move(...from, { steps: 3 }); await pause(90); await p.mouse.down(); await p.mouse.move(...to, { steps: 12 }); await pause(220); await p.mouse.up() }
  const gesture = async (hand: HandMove): Promise<boolean> => {
    if ('click' in hand) { const s = await spotOf(hand.click); if (!s) return false; await click(...middle(s)); return true }
    const from = await spotOf(hand.drag); if (!from) return false
    // Карту берут щелчком, и только потом известно место: оно светится под рукой.
    if (hand.drag === 'card' || hand.drag === 'sameCard' || (typeof hand.drag === 'object' && 'card' in hand.drag)) { await click(...middle(from)); await pause(350); const to = await spotOf(hand.to); if (!to) return false; await click(...point(hand.to, to)); return true }
    const to = await spotOf(hand.to); if (!to) return false
    await drag(point(hand.drag, from), point(hand.to, to)); return true
  }
  const pips = () => inPage((w) => { const r = w.game.run!; return r.tray.map((t) => r.dice.find((d) => d.id === t.die)!.faces[t.face]!.pips) })
  const seat = (i: number) => p.evaluate((i) => { const all = [...document.querySelectorAll('.tray .seat')].map((e) => e.getBoundingClientRect()).filter((r) => r.width).sort((a, b) => a.x - b.x)[i]!; return [all.x + all.width / 2, all.y + all.height / 2] as [number, number] }, i)

  const listens = process.env.HANDS !== 'off', wrong = process.env.PLAY === 'wrong', only = process.env.LESSON, chain = Number(process.env.CHAIN ?? 0), start = Math.max(0, LESSONS.findIndex((l) => l.id === only))
  await p.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 })
  await p.evaluate("localStorage.setItem('kosti.settings', JSON.stringify({ speed: 2, music: 0, sfx: 0, calm: false, hints: true }))"); await p.reload(); await p.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 })
  const title = !!chain && !!process.env.TITLE
  if (title) {
    // Прошлые уроки в профиле уже пройдены, карточка нынешнего ещё не показана: так возвращается игрок.
    await p.evaluate((lessons) => { const g = (window as unknown as { game: { profile: object } }).game; localStorage.setItem('kosti.profile', JSON.stringify({ v: 2, data: { ...g.profile, lessons } })) }, LESSONS.slice(0, start).map((l) => l.id))
    await p.reload(); await p.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 }); await shot('уроки-заставка'); await p.getByRole('button', { name: 'Играть' }).click()
  }
  let bad = 0
  const check = (good: boolean, what: string) => { if (!good) bad++; say(good ? 'да ' : 'НЕТ', what) }
  for (const lesson of chain ? LESSONS.slice(start, start + chain) : LESSONS.filter((l) => !only || l.id === only)) {
    say(`── ${lesson.name}: цели ${lesson.rounds.map((r) => r.goal).join(', ')}`)
    if (!title && (!chain || lesson === LESSONS[start])) await inPage((w, id: string) => w.game.startLesson(id), lesson.id)
    await pause(700)
    const open = await inPage((w) => w.game.run?.lesson ?? 'нет урока'); if (open !== lesson.id) throw new Error(`Открыт не тот урок: ${open} вместо ${lesson.id}`)
    const told = new Set<string>(), misses: Record<number, number> = {}, first: Record<number, string> = {}; let last = '', stuck = 0, was = '', done = '', at = 1, stopped = false
    for (let step = 0; step < 200; step++) {
      await p.waitForFunction('!window.game.busy', undefined, { timeout: 20000 }); await pause(140)
      const news = p.locator('.news.on .plate'); if (await news.count()) { say('   карточка:', (await p.locator('.news.on').innerText()).replace(/\s+/g, ' ')); await pause(700); await shot(`урок-${lesson.id}-новое-${told.size}`); await news.last().click(); await pause(400); continue }
      const s = await inPage((w) => { const r = w.game.run!; return { phase: r.phase, round: r.round, launch: r.launch, turn: r.stats.launches, got: r.gathered, goal: r.tribute, offers: r.offers?.map((o) => ('def' in o ? o.def : '')) ?? null, rerolls: r.rerollsLeft, left: r.launchesLeft, items: r.shop?.items.map((i) => ({ def: 'def' in i ? i.def : '', sold: i.sold })) ?? null, key: JSON.stringify([r.phase, r.round, r.launch, r.offers?.length, r.rerollsLeft, r.tray, r.board, r.amulets.length, r.shop?.items]) } })
      if (s.phase === 'won') break
      // Карточка лавки приходит через секунду после неё самой.
      if (s.phase === 'shop' && at) { at = 0; await pause(1600); continue }
      if (s.phase === 'build' && s.round !== at) { at = s.round; done = ''; if (lesson.rounds[at - 1]!.news) { await pause(1500); continue } }
      const round = s.round + Number(s.phase === 'shop'), def = lesson.rounds[round - 1]!, plan = PLANS[`${lesson.id} ${round}`]
      const now = `${s.round}.${s.launch} ${s.phase} ${s.got}`; if (now !== was) { was = now; say(`   ${now} из ${s.goal}`) }
      if (s.phase === 'lost') {
        await p.locator('.lesson-end.on:not(.won)').waitFor({ timeout: 6000 }); await pause(900)
        const n = (misses[s.round] = (misses[s.round] ?? 0) + 1), board = (await p.locator('.lesson-end.on').innerText()).replace(/\s+/g, ' '), offered = board.includes('Подсказка')
        await shot(`урок-${lesson.id}-${s.round}-мимо-${n}`); say('   мимо:', board)
        if (!listens) { stopped = true; break }
        check(!!def.puzzle && wrong, `раунд ${s.round} проигран там, где и должен`); check(offered === n > 1, `подсказка ${n > 1 ? 'предложена' : 'не навязана'}`)
        await p.getByRole('button', { name: n > 1 ? 'Подсказка' : 'Ещё раз' }).click(); done = ''; await pause(700); continue
      }
      const hint = (await p.evaluate("document.querySelector('.hint.on p')?.innerText ?? ''") as string).replace(/\s+/g, ' '), all: readonly TutorialStep[] = [...(def.steps ?? []), ...(def.help ?? [])], says = all.find((x) => x.text === hint)
      if (hint && !told.has(hint)) { told.add(hint); say('   подсказка:', hint); await pause(250); await shot(`урок-${lesson.id}-${told.size}`) }
      stuck = s.key === last ? stuck + 1 : 0; last = s.key
      if (stuck > 16) { say('   ЗАСТРЯЛ', s.phase, hint); await shot(`урок-${lesson.id}-застрял`); bad++; break }
      // Те же кубики в каждой попытке: случая в уроке нет.
      if (s.phase === 'tray' && def.puzzle && s.rerolls === def.turns[0].rolls.length - 1) { if (!done.includes('бросок')) { done += ' бросок'; const roll = (await pips()).join(' '); if (!first[s.round]) { first[s.round] = roll; await shot(`урок-${lesson.id}-${s.round}-бросок`) } else check(first[s.round] === roll, `в новой попытке те же кубики: ${roll}`) } }
      if (listens && says?.hand && await gesture(says.hand)) { await pause(260); continue }
      if (listens && says?.until === 'closed') { await p.locator('.hint.on .hint-ok').click({ timeout: 800 }).catch(() => {}); await pause(450); continue }
      const helped = (misses[round] ?? 0) > 1, mine: Plan = !def.puzzle ? {} : helped ? {} : wrong ? plan!.wrong : plan!.right
      // Карты ещё выезжают, и подсказка о них придёт вместе с ними: человек раньше и не выбрал бы. В подсказанной попытке ждём руку.
      if ((s.offers || s.phase === 'shop' || helped) && !hint && stuck < (helped ? 8 : 1)) { await pause(500); continue }
      if (s.phase === 'shop') { const i = s.items!.findIndex((x) => x.def === (mine.buy ?? 'cherries')); if (s.items!.some((x) => x.sold)) { await p.keyboard.press('Space'); await pause(400) } else { await shot(`урок-${lesson.id}-полка`); await p.locator('.shelf .ware').nth(i).click({ timeout: 3000 }); await pause(500) } continue }
      if (s.phase === 'build' && s.offers) {
        const [name, x, y] = mine.put?.find(([def]) => s.offers!.includes(def)) ?? (await inPage((w) => { const r = w.game.run!; let out: { def: string; at: [number, number]; gain: number } | null = null; r.offers!.forEach((o, i) => { for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) { const v = w.game.preview({ type: 'take', offer: i, at: [x, y] }); if (v.ok && (!out || v.after - v.before > out.gain)) out = { def: 'def' in o ? o.def : '', at: [x, y], gain: v.after - v.before } } }); return [out!.def, ...out!.at] as [string, number, number] }))
        const i = s.offers.indexOf(name)
        await p.locator('.card').nth(i).click({ timeout: 3000 }); await pause(260); const to = (await cellOf([x, y]))!; await p.mouse.move(...ground(to), { steps: 6 }); await pause(420)
        if (def.puzzle) await shot(`урок-${lesson.id}-${s.round}-${name}${wrong ? '-мимо' : ''}`)
        await click(...ground(to)); await pause(320); continue
      }
      if (s.phase === 'build' && mine.pull && !done.includes('дорога')) { await shot(`урок-${lesson.id}-${s.round}-дорога`); done += ' дорога'; for (const [a, b] of mine.pull) { const from = (await cellOf(a))!, to = (await cellOf(b))!; await drag(ground(from), ground(to)); await pause(500) } continue }
      if (s.phase === 'tray') {
        const lying = await pips()
        if (mine.keep && s.rerolls > 0) {
          const spare = lying.flatMap((x, i) => (mine.keep!.includes(x) ? [] : [i]))
          if (spare.length) { for (const i of spare) { await click(...await seat(i)); await pause(70) } await p.keyboard.press('KeyR'); await pause(300); last = ''; continue }
        }
        // Одинаковые рядом: по одному переносу за раз, самая частая грань вперёд.
        if (mine.group) { const goal = [...lying].sort((a, b) => lying.filter((x) => x === b).length - lying.filter((x) => x === a).length || b - a), i = goal.findIndex((x, k) => x !== lying[k]); if (i >= 0) { const j = lying.findIndex((x, k) => k > i && x === goal[i]); const from = await seat(j), to = await seat(i); await drag(from, [to[0] - 30, to[1]]); await pause(420); last = ''; continue } }
      }
      await p.keyboard.press('Space'); await pause(200)
    }
    const end = await inPage((w) => ({ phase: w.game.run!.phase, got: w.game.run!.gathered, goal: w.game.run!.tribute, turns: w.game.run!.stats.launches }))
    if (!listens) { check(stopped, `${lesson.name}: без руки показ не пускает дальше`); continue }
    await pause(900); await shot(`урок-${lesson.id}-конец`)
    check(end.phase === 'won', `${lesson.name}: ${end.phase === 'won' ? 'пройден' : 'не пройден'}, ${end.got} из ${end.goal}, ходов ${end.turns}, неудач ${Object.values(misses).reduce((a, b) => a + b, 0)}, слов в подсказках ${[...told].join(' ').split(/\s+/).filter(Boolean).length}`)
    if (wrong) check(lesson.rounds.every((r, i) => !r.puzzle || misses[i + 1] === 2), 'каждая задача остановила дважды')
    const missed = lesson.rounds.flatMap((r) => [...(r.steps ?? []), ...(wrong ? r.help ?? [] : [])]).filter((x) => !told.has(x.text)).map((x) => x.id); if (missed.length) say('   не появились:', missed.join(', '))
    if (chain) { const next = p.locator('.lesson-end.on .plate'); say('   экран:', (await p.locator('.lesson-end.on').innerText()).replace(/\s+/g, ' ')); await shot(`урок-${lesson.id}-готово`); await next.click(); await pause(300) }
  }
  if (chain && start + chain >= LESSONS.length) {
    await pause(1200); await shot('уроки-свой-город'); const run = await inPage((w) => { const r = w.game.run as unknown as { land: string; lesson?: string } | null; return `${r?.land ?? 'пустой стол'} ${r?.lesson ?? ''}`.trim() })
    check(run === 'suburb', `после уроков начался свой город: ${run}`)
  }
  if (bad) throw new Error(`Не сошлось: ${bad}`)
}
