// Уроки: случая в них нет, за ход приходит одно новое, а задачу берёт только тот, кто понял, чему она учит.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core, newProfile } from '../src/core/index.ts'
import { BASE_RULES, LANDS, LESSONS, NEWS } from '../src/content/index.ts'
import { lessonRound } from '../src/core/lesson.ts'
import { bestMove, spareDice } from '../src/ui/order.ts'
import { moved } from '../src/ui/drag.ts'
import type { App } from '../src/app/contract.ts'
import type { Cell, Command, LessonId, RunState, TutorialSpot } from '../src/core/types.ts'
import { begin, everyPlay, openRound, orders, pipsOf, places, PUZZLES, touches, type Play } from '../tools/bots/lesson.ts'

const go = (s: RunState, c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); return r.state }
const refuse = (s: RunState, c: Command, why: string) => { const r = core.apply(s, c); assert.equal(r.ok ? 'ok' : r.refusal, why, c.type) }
/** Разобрать карты как попало и бросить. */
const rolled = (s: RunState): RunState => { while (s.offers) s = go(s, places(s, 0)[0]!); return go(s, { type: 'roll' }) }
const lose = (s: RunState) => { while (s.phase === 'build') s = go({ ...rolled(s), tribute: 1e9 }, { type: 'launch' }); return s }

// ───────── Устройство ─────────

test('урок берёт всё из своей записи: землю, числа, город, карты и каждый бросок', () => {
  for (const l of LESSONS) {
    let s = begin(l.id)
    assert.deepEqual([s.land, s.guilds, s.coins, s.trials, s.nextTrials, s.pieceBox], ['suburb', ['smith', 'mirror'], 0, [], [], []], l.id)
    assert.ok(s.dice.length === 5 && s.dice.every((d) => d.kind === 'bone' && d.faces.every((f) => !f.engraved)))
    l.rounds.forEach((r, i) => {
      const board = s.board
      if (s.phase === 'shop') s = go(go(s, { type: 'buy', item: 0 }), { type: 'leaveShop' })
      assert.deepEqual([s.phase, s.round, s.gathered, s.tribute, core.rulesOf(s).launches, core.rulesOf(s).range], ['build', i + 1, 0, r.goal, r.turns.length, BASE_RULES.range + LANDS[0]!.range], 'клеток столько же, сколько в первом своём городе')
      if (r.town) {
        assert.deepEqual(s.board.buildings.map((b) => [b.def, b.cell, b.level]), (r.town.houses ?? []).map((x) => [x.def, x.cell, x.level ?? 1]))
        assert.deepEqual(s.board.streets.map((x) => x.cells), [r.town.street ?? LANDS[0]!.street])
      } else assert.deepEqual(s.board, board, 'город остался прежним')
      r.turns.forEach((t, k) => {
        assert.deepEqual([s.offers?.map((o) => o.def) ?? [], s.offers ? s.picksLeft + 1 : 0], [t.cards ?? [], t.cards ? t.picks ?? 1 : 0], `${l.id}, раунд ${i + 1}, ход ${k + 1}`)
        assert.ok(t.rolls.every((row) => row.length === 5))
        s = rolled(s)
        assert.deepEqual([pipsOf(s), s.rerollsLeft], [t.rolls[0], t.rolls.length - 1])
        s = go({ ...s, tribute: k < r.turns.length - 1 ? 1e9 : 0 }, { type: 'launch' })
      })
      if (i < l.rounds.length - 1) s = go(s, { type: 'openShop' })
    })
    assert.equal(s.phase, 'won')
  }
})

test('случая в уроке нет: одни и те же решения дают одно и то же, и новая попытка тоже', () => {
  for (const l of LESSONS) for (let round = 1; round <= l.rounds.length; round++) {
    let s = openRound(l.id, round)
    if (s.phase === 'shop') s = go(go(s, { type: 'buy', item: 0 }), { type: 'leaveShop' })
    const { rolls } = lessonRound(s)!.turns[0], first = rolled(s)
    // Что покажет кубик, не зависит ни от порядка очереди, ни от того, кого бросали вместе с ним.
    for (const together of [[0], [1, 3], [0, 1, 2, 3, 4]]) if (rolls[1]) {
      const back = go(first, { type: 'order', dice: first.tray.map((q) => q.die).reverse() }), ids = together.map((i) => first.tray[i]!.die), once = go(back, { type: 'reroll', dice: ids })
      const face = (q: RunState, i: number) => pipsOf(q)[q.tray.findIndex((t) => t.die === first.tray[i]!.die)]
      first.tray.forEach((_, i) => assert.equal(face(once, i), together.includes(i) ? rolls[1]![i] : rolls[0][i]))
      if (rolls[2]) { const twice = go(once, { type: 'reroll', dice: ids }); for (const i of together) assert.equal(face(twice, i), rolls[2][i]) }
    }
    // Проиграл: та же задача с тех же кубиков, сколько ни пробуй. В «Лавке» и покупка снова впереди.
    const again = (from: RunState) => go(lose(from), { type: 'replayRound' })
    let back = s
    for (let i = 0; i < 3; i++) {
      back = again(back)
      if (openRound(l.id, round).phase === 'shop') { assert.deepEqual([back.phase, back.amulets, back.coins], ['shop', [], openRound(l.id, round).coins]); back = go(go(back, { type: 'buy', item: 0 }), { type: 'leaveShop' }) }
      assert.deepEqual([back.round, back.gathered, back.coins, back.offers, back.board.streets, back.board.buildings.map((b) => [b.def, b.cell, b.level])], [s.round, 0, s.coins, s.offers, s.board.streets, s.board.buildings.map((b) => [b.def, b.cell, b.level])])
      assert.deepEqual(pipsOf(rolled(back)), rolls[0])
      // Понял посреди хода, что не выйдет: «Начать с первого хода» возвращает к той же задаче, купленный амулет остаётся.
      const anew = go(rolled(back), { type: 'replayRound', from: 'first' })
      assert.deepEqual([anew.phase, anew.offers, anew.amulets, anew.board.buildings.length], ['build', back.offers, back.amulets, back.board.buildings.length])
    }
  }
})

test('броски не подыгрывают и не дразнят: готовый Сет только там, где он нужен уроку, а переброшенный кубик не показывает ту же грань', () => {
  /** Грани, которые в этой задаче берегут: выпасть второй раз им можно. */
  const kept: Record<string, (x: number) => boolean> = { 'throw 2': (x) => x === 2, 'house 3': (x) => x % 2 === 0, 'shop 2': (x) => x === 4 }
  const ready: string[] = []
  for (const l of LESSONS) l.rounds.forEach((r, i) => r.turns.forEach((t, k) => {
    const where = `${l.id} ${i + 1}.${k + 1}`
    if (most(t.rolls[0]) > 2) ready.push(where)
    t.rolls.slice(1).forEach((row, n) => row.forEach((x, d) => assert.ok(x !== t.rolls[n]![d] || kept[`${l.id} ${i + 1}`]?.(x), `${where}: кубик ${d + 1} после переброса снова ${x}`)))
  }))
  assert.deepEqual(ready, ['throw 1.2', 'house 3.1', 'order 1.2', 'order 2.1', 'cards 2.1'])
})

test('в уроке нельзя переносить, сносить и отказываться от карт, а дорога бывает закреплена', () => {
  for (const l of LESSONS) for (let round = 1; round <= l.rounds.length; round++) {
    const s = openRound(l.id, round), house = s.board.buildings[0]
    if (s.phase === 'shop') { refuse(s, { type: 'refreshShop' }, 'wrongPhase'); refuse(s, { type: 'service', service: 'mason' }, 'wrongPhase'); continue }
    if (s.offers) refuse(s, { type: 'skipOffer' }, 'wrongPhase')
    if (house) {
      refuse({ ...s, coins: 9 }, { type: 'moveBuilding', building: house.id, to: [1, 4] }, 'wrongPhase')
      refuse(s, { type: 'razeBuilding', building: house.id }, 'wrongPhase')
    }
    if (lessonRound(s)!.bend) continue
    const { cells } = s.board.streets[0]!
    refuse(s, { type: 'pave', street: 'main', cells }, 'roadFixed')
    if (s.offers) refuse(s, { type: 'take', offer: 0, at: cells[1] }, 'roadFixed')
  }
})

test('профиль: победа в уроке записана один раз, свечей и забегов урок не даёт', () => {
  const done = (phase: 'won' | 'lost'): RunState => ({ ...begin('house'), phase, stats: { ...begin('house').stats, roundsWon: 1, bestLaunch: 500 } })
  const p = newProfile(), lost = core.applyProfile(p, { type: 'finishRun', run: done('lost') }), won = core.applyProfile(p, { type: 'finishRun', run: done('won') })
  assert.deepEqual([lost.profile.lessons, won.profile.lessons, won.candles, won.profile.runs, won.profile.wins, won.profile.best], [[], ['house'], 0, 0, {}, p.best])
  assert.ok(won.profile.seen.includes('forge'))
  assert.deepEqual(core.applyProfile(won.profile, { type: 'finishRun', run: done('won') }).profile.lessons, ['house'])
  const skipped = core.applyProfile(p, { type: 'lessons', set: 'skip' }).profile
  assert.deepEqual(skipped.lessons, LESSONS.map((l) => l.id))
  assert.deepEqual(core.applyProfile(skipped, { type: 'lessons', set: 'reset' }).profile.lessons, [])
})

test('за ход приходит не больше одного нового: здание, предмет стола или переброс', () => {
  const met = new Set<string>()
  for (const l of LESSONS) {
    l.rounds.forEach((r, i) => r.turns.forEach((t, k) => {
      const houses = [...new Set([...(k ? [] : (r.town?.houses ?? []).map((x) => x.def)), ...(t.cards ?? [])])].filter((id) => !met.has(id)), throws = t.rolls.length > 1 && !met.has('переброс'), things = (t.desk?.length ?? 0) + Number(throws), where = `${l.name}, раунд ${i + 1}, ход ${k + 1}`
      assert.ok(houses.length + things <= 1, `${where}: ${[...houses, ...(t.desk ?? []), throws && 'переброс'].filter(Boolean).join(', ')}`)
      if (throws) met.add('переброс')
      // Новое здание представляет карточка. Среди трёх карт хватает ленты «Новое»: взять его никто не просит.
      for (const id of houses) { met.add(id); assert.ok((k === 0 && NEWS.some((n) => n.id === r.news && n.building === id)) || t.cards?.length === 3, `${where}: ${id} без карточки`) }
    }))
    // Задача проверяет то, что игрок уже видел: показ всегда раньше неё.
    assert.ok(!l.rounds[0].puzzle && l.rounds.some((r) => r.puzzle), l.name)
    assert.ok(l.rounds.every((r) => !r.puzzle || (r.help?.length && r.turns.length === 1)), 'у задачи один ход и есть подсказка')
  }
})

// ───────── Задачи ─────────

const house = (p: Play, def: string) => p.s.board.buildings.find((b) => b.def === def)!
/** Сколько раз подряд лежат одинаковые. */
const pairs = (list: readonly number[]) => list.filter((x, i) => i > 0 && x === list[i - 1]).length
const most = (list: readonly number[]) => Math.max(...list.map((x) => list.filter((y) => y === x).length))
/** Каким по счёту камнем дороги здание встречает кубик и каким провожает. */
const span = (p: Play, def: string) => { const near = p.s.board.streets[0]!.cells.flatMap((q, i) => (Math.abs(q[0] - house(p, def).cell[0]) + Math.abs(q[1] - house(p, def).cell[1]) === 1 ? [i] : [])); return { first: near[0] ?? 99, last: near.at(-1) ?? -1 } }
/** Кубики, которые игрок так и не бросил заново, и что на них. */
const kept = (p: Play) => p.s.tray.flatMap((q, i) => (p.tossed.some((t) => t.includes(q.die)) ? [] : [p.pips[i]!]))

/** Игрок бережёт эти грани и ни разу их не бросил, а последним разом бросил всё остальное. Сколько кубиков он брал сначала, неважно: верная мысль обязана выигрывать любым путём. */
const saves = (p: Play, id: LessonId, round: number, good: (x: number) => boolean) => {
  const { rolls } = LESSONS.find((l) => l.id === id)!.rounds[round - 1]!.turns[0], dice = p.s.dice.map((d) => d.id), pips = [...rolls[0]]
  return p.tossed.length === 2 && p.tossed.every((toss, k) => {
    const spare = dice.filter((_, i) => !good(pips[i]!)), clean = toss.every((d) => spare.includes(d)) && (k === 0 || toss.length === spare.length)
    for (const d of toss) pips[dice.indexOf(d)] = rolls[k + 1]![dice.indexOf(d)]!
    return clean
  })
}

/** `idea`: что обязан понять победитель. `right`: верное решение целиком. `trap`: соблазн, на который рассчитана задача. */
const IDEAS: Record<string, { idea: string; holds: (p: Play) => boolean; right: (p: Play) => boolean; trap: (p: Play) => boolean }> = {
  'throw 2': { idea: 'одинаковые важнее крупных', holds: (p) => kept(p).filter((x) => x === 2).length === 2, right: (p) => saves(p, 'throw', 2, (x) => x === 2), trap: (p) => kept(p).includes(6) && kept(p).includes(5) },
  'house 2': { idea: 'место с тремя касаниями', holds: (p) => touches(p.s, house(p, 'forge').cell) === 3, right: (p) => touches(p.s, house(p, 'forge').cell) === 3, trap: (p) => touches(p.s, house(p, 'forge').cell) < 3 },
  'house 3': { idea: 'грани под здание, а не готовая комбинация', holds: (p) => p.pips.filter((x) => x % 2 === 0).length > 3, right: (p) => touches(p.s, house(p, 'bakery').cell) === 3 && saves(p, 'house', 3, (x) => x % 2 === 0), trap: (p) => kept(p).filter((x) => x === 5).length > 1 },
  'bend 2': { idea: 'короче тринадцати клеток, и три касания целы', holds: (p) => p.s.board.streets[0]!.cells.length <= 13 && touches(p.s, house(p, 'forge').cell) === 3, right: (p) => p.s.board.streets[0]!.cells.length <= 13 && touches(p.s, house(p, 'forge').cell) === 3, trap: (p) => p.s.board.streets[0]!.cells.length > 13 || touches(p.s, house(p, 'forge').cell) < 3 },
  'order 2': { idea: 'одинаковые рядом', holds: (p) => pairs(p.pips) === 3, right: (p) => pairs(p.pips) === 3, trap: (p) => p.pips.join() === '6,2,6,2,6' },
  'copy 2': { idea: 'сначала копия, потом здание, которое её ждёт', holds: (p) => span(p, 'mirrorshop').first <= span(p, 'twinhouse').first, right: (p) => span(p, 'mirrorshop').first < span(p, 'twinhouse').first && touches(p.s, house(p, 'twinhouse').cell) === 3, trap: (p) => span(p, 'mirrorshop').first > span(p, 'twinhouse').first },
  'cards 2': { idea: 'улучшить здание, у которого больше касаний', holds: (p) => house(p, 'forge').level === 2, right: (p) => house(p, 'forge').level === 2, trap: (p) => house(p, 'forge').level === 1 },
  'shop 2': { idea: 'амулет под свои кубики', holds: (p) => p.bought === 'cherries' && most(p.pips) > 2, right: (p) => p.bought === 'cherries' && saves(p, 'shop', 2, (x) => x === 4) && pairs(p.pips) === 2, trap: (p) => p.bought === 'horseshoe' },
}

for (const { id, name, round, def } of PUZZLES) test(`задача «${name}», раунд ${round}: выигрывает только тот, кто понял: ${IDEAS[`${id} ${round}`]?.idea}`, () => {
  const { holds, right, trap } = IDEAS[`${id} ${round}`]!
  let all = 0, won = 0, rights = 0, traps = 0, near = 0
  everyPlay(openRound(id, round), (p) => {
    all++
    const told = () => `${p.s.board.buildings.map((b) => `${b.def}${b.level} ${b.cell}`).join('; ')} | ${p.pips.join(' ')} | ${p.bought ?? ''} ${p.total} из ${def.goal}`
    if (p.won) { won++; assert.ok(holds(p), `прошёл мимо: ${told()}`) }
    if (right(p)) { rights++; assert.ok(p.won, `понял и проиграл: ${told()}`) }
    if (trap(p)) { traps++; near = Math.max(near, p.total); assert.ok(!p.won, `соблазн прошёл: ${told()}`) }
  })
  assert.ok(rights && traps, `верных ${rights}, соблазнов ${traps}`)
  assert.ok(near <= def.goal * 0.92, `соблазн не дотянул чуть-чуть, и это обидно: ${near} из ${def.goal}`)
  assert.ok(won / all <= 0.2, `наугад проходят ${((won / all) * 100).toFixed(1)}%`)
})

// ───────── Показы и подсказка ─────────

/** Игрок делает ровно то, что показывает рука: сам он ничего не решает. */
function follow(s: RunState, asked: boolean): RunState {
  const app = (run: RunState) => ({ run, busy: false, rules: () => core.rulesOf(run), forecast: () => core.forecast(run), tryOrder: (dice: readonly number[]) => core.totalOf(go(run, { type: 'order', dice })) }) as unknown as App
  const deal = (run: RunState) => (run.phase === 'shop' ? { ...run, round: run.round + 1 } : run), steps = lessonRound(deal(s))![asked ? 'help' : 'steps'] ?? [], hand = (when: string, turn = s.launch) => steps.filter((x) => x.when === when && (!x.turn || x.turn === turn))
  const cell = (at: TutorialSpot): Cell => (typeof at === 'object' && 'cell' in at ? at.cell : assert.fail(`рука ведёт не к клетке: ${JSON.stringify(at)}`))
  if (s.phase === 'shop') { const x = hand('shopOpened')[0]!.hand!, ware = 'click' in x && typeof x.click === 'object' && 'ware' in x.click ? x.click.ware : ''; s = go(go(s, { type: 'buy', item: s.shop!.items.findIndex((i) => 'def' in i && i.def === ware) }), { type: 'leaveShop' }) }
  for (; s.phase === 'build' && s.gathered < s.tribute;) {
    while (s.offers) {
      const own = s.board.buildings.find((b) => s.offers!.some((o) => o.def === b.def)), step = hand('offered').find((x) => !x.card || s.offers!.some((o) => o.def === x.card))
      if (step) { const h = step.hand!; assert.ok('drag' in h); s = go(s, { type: 'take', offer: step.card ? s.offers.findIndex((o) => o.def === step.card) : 0, at: cell(h.to) }) }
      else if (own && hand('sameCard').length) s = go(s, { type: 'take', offer: s.offers.findIndex((o) => o.def === own.def), at: own.cell })
      // Совета нет: первая карта на первое место у дороги.
      else s = go(s, places(s, 0).find((c) => c.type === 'take' && touches(s, c.at!) > 0)!)
    }
    const cut = hand('tooLong')[0]?.hand, pull = hand('bendPays').length > 0
    if (cut && 'drag' in cut) s = go(s, { type: 'pave', street: 'main', cells: core.bendStreet(s, 'main', cell(cut.drag), cell(cut.to))! })
    if (pull) { const at = s.board.buildings[0]!.cell; s = go(s, { type: 'pave', street: 'main', cells: core.bendStreet(s, 'main', [at[0], at[1] + 1], [at[0], at[1] - 1])! }) }
    s = go(s, { type: 'roll' })
    while (hand('spare').length && s.rerollsLeft && spareDice(s).length) { s = go(s, { type: 'reroll', dice: spareDice(s) }); if (!asked) break }
    while (hand('orderPays').length) { const move = bestMove(app(s)); if (!move) break; s = go(s, { type: 'order', dice: moved(s.tray.map((q) => q.die), move.from, move.to) }) }
    s = go(s, { type: 'launch' })
  }
  return s
}

test('показ проходит каждый, кто делает то, что показывает рука', () => {
  for (const l of LESSONS) { const s = follow(begin(l.id), false); assert.ok(s.gathered >= s.tribute, `${l.name}: ${s.gathered} из ${s.tribute}`) }
})

test('подсказка доводит до победы в каждой задаче', () => {
  for (const { id, name, round } of PUZZLES) { const s = follow(openRound(id, round), true); assert.ok(s.gathered >= s.tribute, `${name}, раунд ${round}: ${s.gathered} из ${s.tribute}`) }
})

test('показ не пройти мимо его новой вещи', () => {
  /** Лучшее, что можно собрать за раунд, пропуская то, чему он учит. */
  const best = (id: LessonId, skip: (p: Play, turn: number) => boolean) => {
    let s = begin(id), sum = 0
    for (let turn = 1; s.phase === 'build'; turn++) {
      let top: Play | null = null
      everyPlay(s, (p) => { if (!skip(p, turn) && p.total > (top?.total ?? -1)) top = p })
      sum += top!.total
      s = go({ ...top!.s, tribute: 1e9 }, { type: 'launch' })
    }
    return sum
  }
  const goal = (id: LessonId) => LESSONS.find((l) => l.id === id)!.rounds[0].goal
  assert.ok(best('throw', (p) => p.tossed.length > 0) < goal('throw'), 'без переброса')
  assert.ok(best('house', (p) => touches(p.s, house(p, 'forge').cell) > 0) < goal('house'), 'Кузница в стороне от дороги')
  assert.ok(best('bend', (p) => p.s.board.streets[0]!.cells.length > 7) < goal('bend'), 'дорога осталась прямой')
  assert.ok(best('order', (p, turn) => turn === 2 && p.pips.join() !== '5,5,3,5,1') < goal('order'), 'кубики остались как легли')
  assert.ok(best('copy', (p) => touches(p.s, house(p, 'mirrorshop').cell) > 0) < goal('copy'), 'мастерская в стороне от дороги')
})

test('первый ход «Лавки» собирает цель, и два лишних приносят монеты на амулет', () => {
  const s = go(rolled(begin('shop')), { type: 'launch' })
  assert.ok(s.gathered >= s.tribute && s.launchesLeft === 2 && s.coins === BASE_RULES.spareCoins * 2)
  const shop = go(s, { type: 'openShop' })
  assert.ok(shop.shop!.items.every((x) => x.price <= shop.coins), 'хватает на любой')
})

test('в «Картах» показ всегда длится два хода: улучшить можно только то, что уже стоит', () => {
  let top = 0; everyPlay(begin('cards'), (p) => { top = Math.max(top, p.total) })
  assert.ok(top < LESSONS.find((l) => l.id === 'cards')!.rounds[0].goal, String(top))
})

test('порядки одних и тех же кубиков не повторяются', () => assert.equal(orders([6, 2, 6, 2, 6], (x) => x).length, 10))
