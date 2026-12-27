// Сценки считает настоящее ядро: предмет обязан сработать, а умелая попытка принести больше обычной.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { DEMOS } from '../src/content/demos.ts'
import { AMULETS, BUILDINGS, DICE, NEWS, PIECES } from '../src/content/index.ts'
import type { Cell } from '../src/core/types.ts'
import { filmOf, slabsOf } from '../src/ui/demofilm.ts'
import { demoOf, play } from '../src/ui/demoplan.ts'
import { DICE_ROWS, ROADS } from '../src/ui/demoview.ts'

const all = [...new Set([...DEMOS.map((d) => d.id), ...[...BUILDINGS, ...DICE, ...PIECES, ...AMULETS].map((x) => x.id)])]
const shots = all.flatMap((id) => { const def = demoOf(id); return def ? [{ id, def, plain: play(def.plain, def.shows), smart: play(def.smart, def.shows) }] : [] })

test('у каждого дома есть сценка, где он срабатывает', () => {
  for (const b of BUILDINGS) {
    const shot = shots.find((s) => s.id === b.id)
    assert.ok(shot, `${b.name}: сценки нет`)
    // Постоянная помощь сама не срабатывает: её видно по чужим числам, их сравнивает следующий тест.
    if (b.effects.every((e) => e.on === 'always')) continue
    assert.ok((shot.smart.acts.get(b.id) ?? 0) > 0, `${b.name}: в умелой попытке ни разу не сработал`)
  }
  for (const d of DICE) assert.ok(shots.some((s) => s.id === d.id), `${d.name}: сценки нет`)
  for (const p of PIECES) assert.ok(shots.some((s) => s.id === p.id), `${p.name}: сценки нет`)
})

test('умелая попытка приносит больше обычной, и предмет в ней участвует', () => {
  for (const { id, def, plain, smart } of shots) {
    assert.ok(smart.worth > plain.worth, `${id}: «${def.plain.say}» ${plain.worth}, «${def.smart.say}» ${smart.worth}`)
    const { board, amulets, dice } = smart.run
    if (BUILDINGS.some((b) => b.id === id)) assert.ok(board.buildings.some((b) => b.def === id), id)
    if (PIECES.some((p) => p.id === id)) assert.ok(board.pieces.some((p) => p.def === id), id)
    if (AMULETS.some((a) => a.id === id)) assert.ok(amulets.some((a) => a.id === id), id)
    if (DICE.some((d) => d.id === id)) assert.ok(dice.some((d) => d.kind === id), id)
  }
})

test('сценка дома показывает числа его уровня, и умелая попытка остаётся лучше', () => {
  let own = 0
  for (const b of BUILDINGS) for (const level of [2, 3] as const) {
    const def = demoOf(b.id, level)!, plain = play(def.plain, def.shows), smart = play(def.smart, def.shows)
    assert.ok(smart.worth > plain.worth, `${b.name}, уровень ${level}: ${plain.worth} и ${smart.worth}`)
    if (smart.run.board.buildings.some((x) => x.def === b.id && x.level === level)) own++
  }
  assert.ok(own > BUILDINGS.length * 2 * 0.9, `своих сценок высокого уровня ${own}`)
})

test('города сценок возможны: дома стоят на свободной траве, дорога цела, подпись коротка', () => {
  for (const { id, def, plain, smart } of shots) for (const [t, { run }] of [[def.plain, plain], [def.smart, smart]] as const) {
    const cells = run.board.streets.flatMap((s) => s.cells), busy = new Set(cells.map(String)), pond = new Set(['5,3', '5,4', '6,4']), bridges = new Set(run.board.pieces.filter((p) => p.def === 'bridge').map((p) => String(p.cell)))
    for (const b of run.board.buildings) { assert.ok(!busy.has(String(b.cell)) && !pond.has(String(b.cell)), `${id}, «${t.say}»: ${b.def} стоит на ${b.cell}`); busy.add(String(b.cell)); assert.ok(b.cell[1] >= 1 && b.cell[1] <= 3, `${id}: ${b.def} не видно`) }
    for (const s of run.board.streets) s.cells.forEach((c, i) => {
      assert.ok(!pond.has(String(c)) || bridges.has(String(c)), `${id}, «${t.say}»: дорога в воде`)
      const p = s.cells[i - 1] as Cell | undefined
      if (p) assert.equal(Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]), 1, `${id}, «${t.say}»: разрыв дороги у ${c}`)
    })
    for (const s of slabsOf(run.board)) assert.ok((ROADS as readonly string[]).includes(s.name), `${id}: нет куска дороги «${s.name}»`)
    assert.ok(t.say.length <= 18, `${id}: подпись «${t.say}» длинна`)
    assert.ok(t.dice.length >= 1 && t.dice.length <= 4, `${id}: кубиков ${t.dice.length}`)
  }
})

test('в кадре видно всё, что посчитало ядро: каждый кубик чем-то кончил, сумма сошлась', () => {
  for (const { id, def, plain, smart } of shots) for (const shot of [plain, smart]) shot.rounds.forEach((round) => {
    const film = filmOf(shot, round, def.shows), end = film.tally.at(-1)!
    assert.ok(film.length > 5 && film.length < 45, `${id}: тактов ${film.length}`)
    for (const r of film.riders) { assert.ok(r.end, `${id}: кубик ${r.id} никуда не доехал`); assert.ok(r.track.every((p, i) => !i || p.t > r.track[i - 1]!.t), `${id}: кубик едет назад во времени`) }
    for (const p of film.pops) assert.ok(p.t <= film.length && Number.isFinite(p.x + p.y), `${id}: прибавка мимо кадра`)
    assert.equal(end.sum, round.result.sum, id)
    if (def.shows === 'total') assert.equal(end.total, round.result.total, id)
  })
})

test('для каждой сценки есть картинки', () => {
  for (const name of ['field', 'gates', 'road', ...Object.keys(DICE_ROWS), ...BUILDINGS.map((b) => b.id), ...PIECES.filter((p) => !p.bridge).map((p) => p.id)]) assert.ok(existsSync(`public/ui/demo/${name}.webp`), `нет public/ui/demo/${name}.webp: запусти node tools/demoart.ts ${name}`)
  for (const d of DICE) assert.ok(d.id === 'bone' || (DICE_ROWS.kinds as readonly string[]).includes(d.id), `${d.name}: нет на листе кубиков`)
})

test('карточки «Новое» просят только те сценки, которые есть', () => {
  for (const n of NEWS) if (n.demo) assert.ok(demoOf(n.demo), `${n.title}: нет сценки «${n.demo}»`)
})
