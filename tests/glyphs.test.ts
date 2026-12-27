// Значки говорят то же, что делает ядро: строка собирается из эффектов и есть у каждого предмета.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AMULETS, BUILDINGS, DICE, GUILDS, PIECES, ROADS, STEPS, TRIALS } from '../src/content/index.ts'
import type { Level } from '../src/core/types.ts'
import { GLYPH_NAMES, glyphSvg, rowHtml, rowWords } from '../src/ui/glyphart.ts'
import { GUILD_ROWS, MOST, badgeOf, roadRow, rowOf, type Rowed, type Token } from '../src/ui/glyphrow.ts'

const drawn = (row: readonly Token[]) => row.filter((t) => t.is === 'mark' || t.is === 'face' || t.is === 'pair').length
const all: { name: string; def: Rowed; levels: readonly Level[] }[] = [
  ...BUILDINGS.map((def) => ({ name: def.name, def, levels: [1, 2, 3] as const })),
  ...[...DICE, ...PIECES, ...AMULETS, ...TRIALS, ...STEPS].map((def) => ({ name: def.name, def, levels: [1] as const })),
]

test('у каждого предмета есть строка значков, и в ней не больше пяти рисунков', () => {
  for (const { name, def, levels } of all) for (const level of levels) {
    const row = rowOf(def, level), marks = drawn(row)
    assert.ok(marks >= 1 && marks <= MOST, `${name}, уровень ${level}: значков ${marks}. ${rowWords(row)}`)
    assert.ok(!/undefined|NaN/.test(rowHtml(row) + rowWords(row)), name)
    assert.ok(row[0]!.is !== 'then' && row.at(-1)!.is !== 'then' && row.at(-1)!.is !== 'gap', `${name}: строка обрывается`)
  }
  for (const r of ROADS) assert.ok(drawn(roadRow(r)) <= MOST, r.name)
  for (const g of GUILDS) assert.ok(GUILD_ROWS[g.id].length > 2, g.name)
})

test('надстройку видно в строке: сменилось число или появился значок', () => {
  for (const def of BUILDINGS) for (const [was, level] of [[1, 2], [2, 3], [1, 3]] as const) {
    const row = rowOf(def, level, was)
    assert.ok(row.some((t) => (t.is === 'n' && t.was) || ('fresh' in t && t.fresh)), `${def.name}, ${was} → ${level}: ${rowWords(row)}`)
    assert.ok(drawn(row) <= MOST, def.name)
  }
})

test('числа строки берутся из данных', () => {
  const say = (id: string, level: Level = 1, was?: Level) => rowWords(rowOf(BUILDINGS.find((b) => b.id === id)!, level, was))
  const num = (id: string, key: 'a' | 'b', level: Level) => { const v = BUILDINGS.find((b) => b.id === id)!.num[key]!; return typeof v === 'number' ? v : v[level - 1] }
  assert.equal(say('forge'), `кубик: +${num('forge', 'a', 1)} очки`)
  assert.equal(say('forge', 2, 1), `кубик: +${num('forge', 'a', 1)} станет +${num('forge', 'a', 2)} очки`)
  assert.equal(say('bakery'), `грань 2 грань 4 грань 6: +${num('bakery', 'a', 1)} очки`)
  assert.equal(say('mill'), `кубик: +${num('mill', 'a', 1)} очки; вода +${num('mill', 'b', 1)} очки`)
  assert.equal(say('mirrorshop'), 'первый кубик: копия')
  assert.equal(say('mirrorshop', 2, 1), '1 станет 2 кубик: копия')
  assert.equal(say('coalyard'), `соседние здания: +${num('coalyard', 'a', 1)} очки`)
  assert.equal(say('barn'), `кубик: +${num('barn', 'a', 1)} очки: последний кубик`)
  assert.equal(say('twinhouse'), `как у прошлого: +${num('twinhouse', 'a', 1)} очки`)
})

test('табличка над домом короче строки и не пишет «каждый кубик»', () => {
  for (const def of BUILDINGS) for (const level of [1, 2, 3] as const) {
    const row = badgeOf(def, level)
    assert.ok(drawn(row) >= 1 && drawn(row) <= 5, `${def.name}: ${rowWords(row)}`)
    assert.ok(row.at(-1)!.is !== 'then', def.name)
  }
  assert.equal(rowWords(badgeOf(BUILDINGS.find((b) => b.id === 'forge')!)), `+${(BUILDINGS.find((b) => b.id === 'forge')!.num.a as readonly number[])[0]} очки`)
})

test('у каждого понятия свой рисунок', () => {
  const ids = Object.keys(GLYPH_NAMES) as (keyof typeof GLYPH_NAMES)[]
  assert.equal(new Set(ids.map((id) => glyphSvg(id))).size, ids.length)
  assert.equal(new Set(Object.values(GLYPH_NAMES)).size, ids.length)
  for (const id of ids) assert.ok(!/undefined|NaN/.test(glyphSvg(id)), id)
})
