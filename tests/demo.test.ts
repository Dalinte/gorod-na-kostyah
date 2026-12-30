// Сценки считает настоящее ядро: предмет обязан сработать, а умелая попытка принести больше обычной.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { DEMOS } from '../src/content/demos.ts'
import { AMULETS, BUILDINGS, DICE, LANDS, NEWS, PIECES } from '../src/content/index.ts'
import type { Cell } from '../src/core/types.ts'
import { filmOf, slabsOf } from '../src/ui/demofilm.ts'
import { demoOf, play } from '../src/ui/demoplan.ts'
import { DICE_ROWS, PLACES, placeOf, ROADS } from '../src/ui/demoview.ts'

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
    const cells = run.board.streets.flatMap((s) => s.cells), busy = new Set(cells.map(String)), land = LANDS.find((l) => l.id === run.land)!, rows = run.land === 'suburb' ? [1, 3] : [2, 5], bridges = new Set(run.board.pieces.filter((p) => p.def === 'bridge').map((p) => String(p.cell)))
    const taken = (c: Cell) => land.map[c[1]]![c[0]] !== '.'
    for (const b of run.board.buildings) { assert.ok(!busy.has(String(b.cell)) && !taken(b.cell), `${id}, «${t.say}»: ${b.def} стоит на ${b.cell}`); busy.add(String(b.cell)); assert.ok(b.cell[1] >= rows[0]! && b.cell[1] <= rows[1]!, `${id}: ${b.def} не видно`) }
    for (const s of run.board.streets) s.cells.forEach((c, i) => {
      assert.ok(!taken(c) || bridges.has(String(c)), `${id}, «${t.say}»: дорога в воде`)
      const p = s.cells[i - 1] as Cell | undefined
      if (p) assert.equal(Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]), 1, `${id}, «${t.say}»: разрыв дороги у ${c}`)
    })
    for (const s of slabsOf(run.board)) assert.ok((ROADS as readonly string[]).includes(s.name), `${id}: нет куска дороги «${s.name}»`)
    assert.ok(t.say.length <= 18, `${id}: подпись «${t.say}» длинна`)
    // В Столице кубиков восемь: меньшим числом обе комбинации не собрать.
    assert.ok(t.dice.length >= 1 && t.dice.length <= (land.dice ?? 4), `${id}: кубиков ${t.dice.length}`)
  }
})

test('подписи это два разных условия, понятных без правил', () => {
  /** Так подписывали раньше: игрок не понимал, что хорошо, а что плохо. */
  const VAGUE = /^(Мимо|Вокруг|Что выпало|Поодаль|Вплотную|Одинаковые|Разные|В тесноте|На просторе|Один|Не доехали)$|^(Только|Одни|И) /
  for (const { id, def } of shots) {
    const [bad, good] = [def.plain.say, def.smart.say]
    assert.notEqual(bad, good, id)
    for (const say of [bad, good]) assert.ok(!VAGUE.test(say), `${id}: «${say}»`)
  }
})

test('плохая попытка здания, которому нужны свои грани, состоит из одних неподходящих', () => {
  let count = 0
  for (const b of BUILDINGS) {
    const likes = b.effects.find((e) => e.on === 'pass' && e.if?.pips)?.if?.pips
    if (!likes || likes.length > 3) continue
    const shot = shots.find((s) => s.id === b.id)!, pips = (t: typeof shot.def.plain) => t.dice.map((d) => (typeof d === 'number' ? d : d.pips))
    count++
    // Шутовской двор ждёт одну единицу среди других граней: ему важно, есть ли она.
    assert.ok(pips(shot.def.plain).every((p) => !likes.includes(p)), `${b.name}: в плохой попытке есть нужная грань`)
    assert.ok(b.id === 'jester' ? pips(shot.def.smart).some((p) => likes.includes(p)) : pips(shot.def.smart).every((p) => likes.includes(p)), `${b.name}: в хорошей попытке есть чужая грань`)
  }
  assert.ok(count >= 7, `зданий со своими гранями ${count}`)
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

test('сценка земли показывает её правило: три круга на Ярмарке, две казны в Столице', () => {
  const film = (id: string, which: 'plain' | 'smart') => { const s = shots.find((x) => x.id === id)!; return { film: filmOf(s[which], s[which].rounds[0]!, s.def.shows), played: s[which] } }
  // Кузница касается дороги один раз в обеих попытках: у кольца кубик проедет мимо неё трижды.
  assert.deepEqual([film('fair', 'plain').played.acts.get('forge'), film('fair', 'smart').played.acts.get('forge')], [3, 9])
  const [less, more] = [film('capital', 'plain').film.two!, film('capital', 'smart').film.two!]
  assert.deepEqual([less.mults, more.mults], [[6, 0], [6, 8]])
  for (const two of [less, more]) assert.deepEqual([two.small.length, two.big.length, two.small.filter((f) => f.won).length], [8, 8, 4])
  assert.deepEqual(more.big.filter((f) => f.won).map((f) => f.pips).sort(), [2, 3, 4, 5, 6])
  for (const l of LANDS) if (l.ring || l.small) assert.ok(demoOf(l.id) && placeOf(l.id), `${l.name}: нет сценки`)
})

test('для каждой сценки есть картинки', () => {
  for (const name of [...Object.values(PLACES).flatMap((p) => [p.field, p.gates]), 'ride', 'road', ...Object.keys(DICE_ROWS), ...BUILDINGS.map((b) => b.id), ...PIECES.filter((p) => !p.bridge).map((p) => p.id)]) assert.ok(existsSync(`public/ui/demo/${name}.webp`), `нет public/ui/demo/${name}.webp: запусти node tools/demoart.ts ${name}`)
  for (const d of DICE) assert.ok(d.id === 'bone' || (DICE_ROWS.kinds as readonly string[]).includes(d.id), `${d.name}: нет на листе кубиков`)
})

test('карточки «Новое» просят только те сценки, которые есть', () => {
  for (const n of NEWS) if (n.demo) assert.ok(demoOf(n.demo), `${n.title}: нет сценки «${n.demo}»`)
})
