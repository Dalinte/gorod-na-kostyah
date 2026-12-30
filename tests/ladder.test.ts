// Развилка обещает, с какой комбинацией трёх ходов хватит на цель. Обещание сверяем с настоящими бросками.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { COMBOS } from '../src/content/index.ts'
import { core } from '../src/core/index.ts'
import { usualRuns } from '../src/core/usual.ts'
import type { ComboId, Die, Pips, RunState } from '../src/core/types.ts'
import { planner, usualWith, WITH } from '../src/ui/ladder.ts'

const states = JSON.parse(readFileSync('tests/fixtures/states.json', 'utf8')) as Record<string, RunState>
const bone = (id: number): Die => ({ id, kind: 'bone', faces: ([1, 2, 3, 4, 5, 6] as Pips[]).map((pips) => ({ pips, engraved: 0 })), kept: 0 })
/** Город с одной Кузницей, в котором грани никто не поворачивает. */
const plain = (dice: number, unlocked: readonly string[] = ['lampSquare']): RunState => {
  const { state } = core.newRun({ land: 'river', guilds: ['smith', 'road'], seed: 'развилка', unlocked })
  return { ...state, phase: 'roads', offers: null, picksLeft: 0, gathered: 1, tribute: 1, dice: Array.from({ length: dice }, (_, i) => bone(500 + i)), sample: [{ die: 500, face: 0, freeRerollsLeft: 0 }], board: { ...state.board, buildings: [{ id: 99, def: 'forge', cell: [2, 1], level: 1, counters: [] }] } }
}
const planOf = (run: RunState) => { const worth = core.totalOf({ ...run, phase: 'build' }); return { worth, need: planner(run, worth) } }

test('у каждой комбинации есть творительный падеж', () => {
  for (const c of COMBOS) assert.match(WITH[c.id] ?? '', c.id === 'scatter' ? /^без комбинации$/ : /^(с|со) [А-ЯЁ]/, c.name)
  // Ещё пять строк про Столицу: там обычный ход собирает две комбинации сразу.
  assert.equal(new Set(Object.values(WITH)).size, COMBOS.length + 5)
})

test('мало обычного хода: называем самую лёгкую комбинацию, с которой трёх ходов хватит', () => {
  const { worth, need } = planOf(plain(5)), at = (k: number) => need(Math.floor(worth * 3 * k))
  assert.deepEqual(need(worth), { turns: 1, all: 3, combo: 'three' })
  assert.deepEqual(need(worth * 2), { turns: 2, all: 3, combo: 'three' })
  assert.deepEqual(at(1), { turns: 3, all: 3, combo: 'three' })
  // Множители 2, 3, 4, 6, 8 и 12: во столько раз ход дороже хода с Сетом.
  const seen = [1.4, 1.9, 2.9, 3.9, 5.9].map((k) => at(k).combo)
  assert.deepEqual(seen, ['shortRun', 'house', 'four', 'longRun', 'five'])
  assert.deepEqual(at(7), { turns: 3, all: 3, combo: null }, 'не хватит и Покера: город пора усилить')
})

test('обещанного хватает: три настоящих хода с такой комбинацией собирают цель', () => {
  // На каждую грань свой бросок, остальные кубики разные: так же меряют и обычный ход.
  const rolls: Partial<Record<ComboId, readonly (readonly Pips[])[]>> = {
    house: ([1, 2, 3, 4, 5, 6] as Pips[]).map((p) => [p, p, p, (p % 6) + 1, (p % 6) + 1] as Pips[]),
    four: ([1, 2, 3, 4, 5, 6] as Pips[]).map((p) => [p, p, p, p, (p % 6) + 1] as Pips[]),
    five: ([1, 2, 3, 4, 5, 6] as Pips[]).map((p) => [p, p, p, p, p]),
  }
  const run = plain(5), { worth, need } = planOf(run)
  for (const [k, combo] of [[1.9, 'house'], [2.9, 'four'], [5.9, 'five']] as const) {
    const goal = Math.floor(worth * 3 * k)
    assert.equal(need(goal).combo, combo)
    const totals = rolls[combo]!.map((faces) => core.forecast({ ...run, phase: 'tray', tribute: 1e9, tray: faces.map((p, i) => ({ die: 500 + i, face: p - 1, freeRerollsLeft: 0 })) })), mean = totals.reduce((n, f) => n + f.total, 0) / 6
    assert.ok(totals.every((f) => f.combo === combo), `${combo}: ${totals.map((f) => f.combo)}`)
    assert.ok(mean * 3 >= goal * 0.9, `${combo}: три хода по ${Math.round(mean)}, цель ${goal}`)
  }
})

test('грани и так одинаковые: лишнего не обещаем', () => {
  // Гравёр вырезал на всех кубиках шестёрки, и Сет приезжает Большим покером: ни Каре, ни Покер ничего не добавят.
  const six = (id: number): Die => ({ ...bone(id), faces: bone(id).faces.map(() => ({ pips: 6, engraved: 0 })) })
  const run = { ...states.roads!, dice: Array.from({ length: 6 }, (_, i) => six(700 + i)), sample: [] }, { worth, need } = planOf(run)
  assert.ok(usualRuns(run).every((l) => l.combo === 'six'))
  assert.equal(need(worth * 3).combo, 'three')
  assert.equal(need(worth * 3 + 3).combo, null)
})

test('тайных комбинаций развилка не советует, а семь кубиков меряет Каре', () => {
  const all = ['lampSquare', 'treasurer', 'snakePit']
  for (const dice of [5, 6, 7, 8]) {
    const run = plain(dice, all), { worth, need } = planOf(run), offered = new Set(Array.from({ length: 60 }, (_, i) => need(worth * (1 + i / 2)).combo))
    for (const id of offered) assert.ok(id === null || !COMBOS.find((c) => c.id === id)!.hidden, `${dice}: ${id}`)
    assert.equal(usualWith(run), dice > 6 ? 'с Каре' : 'с Сетом')
    assert.ok(usualRuns(run).every((l) => l.combo === (dice > 6 ? 'four' : 'three')), `${dice}: ${usualRuns(run).map((l) => l.combo)}`)
  }
})

test('в Столице обычный ход собирает обе казны, и развилка говорит о них обеих', () => {
  const town = (dice: number): RunState => ({ ...plain(dice), land: 'capital', board: { ...core.newRun({ land: 'capital', guilds: ['smith', 'road'], seed: 'столица', unlocked: ['lampSquare'] }).state.board, buildings: [] } })
  // Столько или больше выпадает в четырёх ходах из пяти. Дальше развилка зовёт к тому, что ещё помещается в эти кубики.
  for (const [dice, small, mult, text, steps] of [[8, 'four', 18, 'с Каре и Малым стритом', [[1.7, 'house+longRun'], [2.6, 'four+longRun']]], [7, 'three', 6, 'с Сетом и Малым стритом', [[1.9, 'house+shortRun'], [2.9, 'four+shortRun']]]] as const) {
    const run = town(dice), { worth, need } = planOf(run)
    assert.ok(usualRuns(run).every((l) => l.small === small && l.combo === 'shortRun' && l.mult === mult), usualRuns(run).map((l) => `${l.small}+${l.combo} ×${l.mult}`).join(', '))
    assert.equal(usualWith(run), text)
    assert.equal(WITH[need(worth * 2).combo!], text)
    for (const [k, id] of steps) assert.equal(need(Math.floor(worth * 3 * k)).combo, id, `${dice} кубиков, цель в ${k} раза больше`)
    assert.equal(need(worth * 3 * 4.2).combo, null, 'из этих кубиков дороже ничего не собрать')
  }
  assert.equal(usualWith(town(6)), 'с Сетом')
})
