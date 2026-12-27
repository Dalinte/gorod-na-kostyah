// Уроки: правила короткого забега, где всё известно заранее, и проверка, что урок нельзя пройти мимо его новой вещи.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core, newProfile } from '../src/core/index.ts'
import { LESSONS } from '../src/content/index.ts'
import { graphOf } from '../src/core/board.ts'
import type { Cell, Command, LessonId, RunState } from '../src/core/types.ts'
import { tryLesson, type How } from '../tools/bots/lesson.ts'

const begin = (lesson: LessonId) => core.newRun({ land: 'river', step: 4, guilds: ['road', 'cheat'], seed: 'любое', unlocked: [], lesson }).state
const go = (s: RunState, c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); return r.state }
const refuse = (s: RunState, c: Command, why: string) => { const r = core.apply(s, c); assert.equal(r.ok ? 'ok' : r.refusal, why, c.type) }
const pipsOf = (s: RunState) => s.tray.map((q) => s.dice.find((d) => d.id === q.die)!.faces[q.face]!.pips)
/** Взять первую карту, если она лежит, на первую клетку, которую примет ядро. */
const settle = (s: RunState): RunState => {
  if (!s.offers) return s
  for (let x = 0; x < 7; x++) for (let y = 0; y < 5; y++) { const r = core.apply(s, { type: 'take', offer: 0, at: [x, y] }); if (r.ok) return r.state }
  throw new Error('карту некуда поставить')
}

test('урок берёт всё из своей записи: землю, числа, дома, дорогу, карты и первые броски', () => {
  for (const l of LESSONS) {
    let s = begin(l.id)
    const rules = core.rulesOf(s)
    assert.deepEqual([s.land, s.step, s.guilds, s.coins, s.trials, s.nextTrials, s.pieceBox], ['suburb', 0, ['smith', 'mirror'], 0, [], [], []], l.id)
    assert.equal(l.range, 13, 'во всех уроках и в первом своём городе кубик проедет одинаково')
    assert.deepEqual([rules.range, rules.rerolls, rules.launches, s.tribute], [l.range, l.rerolls, l.turns, l.goals[0]])
    assert.ok(s.dice.length === 5 && s.dice.every((d) => d.kind === 'bone' && d.faces.every((f) => !f.engraved)))
    assert.deepEqual(s.board.buildings.map((b) => [b.def, b.cell, b.level]), (l.houses ?? []).map((h) => [h.def, h.cell, h.level ?? 1]))
    if (l.street) assert.deepEqual(s.board.streets[0]!.cells, l.street)
    for (let turn = 0; turn < l.turns && s.phase === 'build'; turn++) {
      assert.deepEqual(s.offers?.map((o) => o.def) ?? [], l.cards?.[turn] ?? [], `${l.id}, ход ${turn + 1}`)
      s = go(settle(s), { type: 'roll' })
      if (l.rolls?.[turn]?.length) assert.deepEqual(pipsOf(s), l.rolls[turn])
      s = go({ ...s, tribute: 1e9 }, { type: 'launch' })
    }
    assert.equal(s.phase, 'lost')
  }
})

test('раунд урока кончается сразу: дальше следующий раунд, лавка с названными амулетами или победа', () => {
  const win = (s: RunState) => go({ ...go(settle(s), { type: 'roll' }), tribute: 1 }, { type: 'launch' })
  for (const l of LESSONS) {
    let s = begin(l.id)
    for (let round = 1; round < l.goals.length; round++) {
      s = win(s)
      assert.deepEqual([s.phase, s.offers], ['build', null], 'лишних карт нет')
      s = go(s, { type: 'openShop' })
      const shelf = l.shops?.[round - 1]
      if (shelf) {
        assert.deepEqual([s.phase, s.shop!.items.map((x) => (x.kind === 'amulet' ? x.def : x.kind)), s.rewards], ['shop', shelf, []])
        assert.ok(s.coins >= s.shop!.items[0]!.price, 'на амулет хватает')
        refuse(s, { type: 'refreshShop' }, 'wrongPhase')
        refuse(s, { type: 'service', service: 'mason' }, 'wrongPhase')
        s = go(go(s, { type: 'buy', item: 0 }), { type: 'leaveShop' })
      } else assert.equal(s.coins, 0, 'монет до лавки нет')
      assert.deepEqual([s.phase, s.round, s.gathered, s.tribute, core.rulesOf(s).range], ['build', round + 1, 0, l.goals[round], l.range])
      assert.deepEqual(s.offers?.map((o) => o.def) ?? [], l.cards?.[round * l.turns] ?? [])
    }
    assert.equal(win(s).phase, 'won')
  }
})

test('в уроке нельзя переносить, сносить и отказываться от карт, а дорога бывает закреплена', () => {
  for (const l of LESSONS) {
    const s = begin(l.id), house = s.board.buildings[0]
    if (s.offers) refuse(s, { type: 'skipOffer' }, 'wrongPhase')
    if (house) {
      refuse({ ...s, coins: 9 }, { type: 'moveBuilding', building: house.id, to: [1, 4] }, 'wrongPhase')
      refuse(s, { type: 'razeBuilding', building: house.id }, 'wrongPhase')
    }
    if (l.bend) continue
    const cells = s.board.streets[0]!.cells
    refuse(s, { type: 'pave', street: 'main', cells }, 'roadFixed')
    if (s.offers) refuse(s, { type: 'take', offer: 0, at: cells[2] }, 'roadFixed')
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

// ───────── Урок нельзя пройти мимо его новой вещи ─────────

/** Доля побед: один игрок принимает сорок разных решений. */
function share(id: LessonId, how: How) {
  const all = Array.from({ length: 40 }, (_, i) => tryLesson(id, how, i))
  return { won: all.filter((x) => x.won).length / all.length, third: all.filter((x) => x.turns.at(-1) === 3).length / all.length }
}
/** Сколько побед прощаем тому, кто новую вещь обошёл. В «Картах» новое это сам выбор, и мимо него ходит «Наугад». */
const PASS: Record<LessonId, number | null> = { throw: 0.1, house: 0.1, bend: 0.1, cards: null, order: 0.1, copy: 0.25, shop: 0.1 }

for (const l of LESSONS) test(`урок «${l.name}»: с новой вещью проходят, без неё и наугад нет`, () => {
  const now = share(l.id, 'with'), limit = PASS[l.id]
  assert.ok(now.won >= 0.85, `с новой вещью ${now.won}`)
  if (limit !== null) { const { won } = share(l.id, 'without'); assert.ok(won <= limit, `без неё ${won}`) }
  if (LESSONS.indexOf(l) >= 3) { const { won } = share(l.id, 'random'); assert.ok(won <= 0.15, `наугад ${won}`) }
})

/** Клетки, где карта прибавляет больше всего. */
function brightest(s: RunState): Cell[] {
  const cells = graphOf(s.land, s.board).land.cells.flatMap((at) => (['left', 'right'] as const).map((side) => ({ at, p: core.previewBuild(s, { type: 'take', offer: 0, at, side }) }))).filter((x) => x.p.ok)
  const top = Math.max(...cells.map((x) => x.p.after))
  return cells.filter((x) => x.p.after === top).map((x) => x.at)
}

test('«Бросок»: послушал подсказку, и выпала третья шестёрка, с любой попытки', () => {
  for (const attempt of [0, 1, 2]) {
    let s = go(core.newRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: '', unlocked: [], lesson: 'throw', attempt }).state, { type: 'roll' })
    const spare = s.tray.filter((_, i) => pipsOf(s)[i] !== 6).map((q) => q.die), was = core.forecast(s).total
    s = go(s, { type: 'reroll', dice: spare })
    assert.ok(pipsOf(s).filter((p) => p === 6).length >= 3, pipsOf(s).join(' '))
    assert.ok(core.forecast(s).total >= was * 1.6)
  }
})

test('«Дорога»: изгиб окупается сразу, а второй дом лучше всего встаёт на саму дорогу', () => {
  let s = begin('bend')
  const cells = core.bendStreet(s, 'main', [3, 2], [2, 1]) ?? core.bendStreet(s, 'main', [2, 2], [2, 1])
  assert.ok(cells)
  const p = core.previewBuild(s, { type: 'pave', street: 'main', cells })
  assert.ok(p.ok && p.after > p.before && p.stalled === 0)
  s = go({ ...go(go(s, { type: 'pave', street: 'main', cells }), { type: 'roll' }), tribute: 1e9 }, { type: 'launch' })
  const road = new Set(s.board.streets[0]!.cells.map(String))
  assert.ok(brightest(s).every((c) => road.has(String(c))), brightest(s).join(' '))
})

test('«Карты»: улучшить Кузницу выгоднее, чем поставить вторую или взять другую карту: подсказка не спорит с числами', () => {
  const s = begin('cards'), forge = s.board.buildings[0]!, i = s.offers!.findIndex((o) => o.def === 'forge')
  const gain = (offer: number, at: Cell, side?: 'left' | 'right') => { const p = core.previewBuild(s, { type: 'take', offer, at, ...(side && { side }) }); return p.ok && !p.stalled ? p.after - p.before : 0 }
  const best = (offer: number) => Math.max(...graphOf(s.land, s.board).land.cells.filter((c) => String(c) !== String(forge.cell)).flatMap((c) => (['left', 'right'] as const).map((side) => gain(offer, c, side))))
  assert.ok(i >= 0, 'такая же карта лежит уже на первом ходу')
  for (const offer of s.offers!.keys()) assert.ok(gain(i, forge.cell) > best(offer) * 1.2, `${s.offers![offer]!.def}: ${best(offer)} против ${gain(i, forge.cell)}`)
})

test('«Порядок»: одинаковые грани рядом поднимают прогноз хотя бы вдвое', () => {
  const s = go(begin('order'), { type: 'roll' }), pips = pipsOf(s)
  const sorted = [...s.tray.keys()].sort((a, b) => pips[b]! - pips[a]!).map((i) => s.tray[i]!.die)
  assert.ok(core.totalOf(go(s, { type: 'order', dice: sorted })) >= core.totalOf(s) * 2)
})

test('«Копия»: лучшая клетка для Зеркальной мастерской ближе к воротам, чем к казне', () => {
  const s = begin('copy'), gate = [0, 2], bank = [6, 2], far = (c: Cell, to: number[]) => Math.abs(c[0] - to[0]!) + Math.abs(c[1] - to[1]!)
  for (const c of brightest(s)) assert.ok(far(c, gate) < far(c, bank), String(c))
})

test('игра не подыгрывает: готовая комбинация с первого броска выпадает не чаще раза за раунд', () => {
  for (const l of LESSONS) for (let round = 1; round <= l.goals.length; round++) {
    let ready = 0
    for (let launch = 1; launch <= l.turns; launch++) {
      const s = go({ ...begin(l.id), round, launch, offers: null }, { type: 'roll' }), pips = pipsOf(s)
      const same = [1, 2, 3, 4, 5, 6].some((p) => pips.filter((x) => x === p).length > 2), run = [1, 2, 3].some((a) => [0, 1, 2, 3].every((k) => pips.some((p) => p === a + k)))
      if (same || run) ready++
    }
    assert.ok(ready <= 1, `${l.name}, раунд ${round}: ${ready}`)
  }
})

test('после уроков кубик проедет столько же и в первом своём городе', () => {
  const s = core.newRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'home', unlocked: [] }).state
  assert.equal(core.rulesOf(s).range, LESSONS[0]!.range)
})
