// Переделанная грань: прежние точки знает вид кубика, а показ резца укладывается в секунду.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BUILDINGS } from '../src/content/index.ts'
import { core } from '../src/core/index.ts'
import type { Action, Die, Pips, RunState } from '../src/core/types.ts'
import { CUT, cutStep, wasPips } from '../src/scene/remade.ts'

const die = (kind: string, ...pips: Pips[]) => ({ kind, faces: pips.map((p) => ({ pips: p, engraved: 0 })) })

test('прежнюю грань знает вид кубика', () => {
  const bone = die('bone', 6, 2, 3, 4, 5, 6)
  assert.deepEqual(bone.faces.map((_, i) => wasPips(bone, i)), [1, null, null, null, null, null])
  // У подпиленного три единицы и три шестёрки: они родные, а тройка на месте шестёрки уже нет.
  const loaded = die('loaded', 1, 1, 1, 6, 3, 6)
  assert.deepEqual(loaded.faces.map((_, i) => wasPips(loaded, i)), [null, null, null, null, 6, null])
  // По дороге подпиленный стал стеклянным: грани у него прежние, и ни одна не переделана.
  assert.equal(wasPips({ ...die('glass', 1, 1, 1, 6, 6, 6), born: 'loaded' }, 1), null)
  // Грань вернули какой была: пластины больше нет.
  assert.equal(wasPips(die('bone', 1, 2, 3, 4, 5, 6), 0), null)
})

test('у нового кубика переделанных граней нет, а здания и Гравёр оставляют ровно одну', () => {
  const makers = BUILDINGS.filter((b) => b.effects.some((e) => ([e.do].flat() as Action[]).some((a) => a.op === 'engrave' && a.pips !== undefined))).map((b) => b.id)
  assert.deepEqual(makers.sort(), ['bonecarver', 'filer'])
  const read = (file: string) => JSON.parse(readFileSync(`tests/fixtures/${file}.json`, 'utf8')), cuts = (dice: readonly Die[]) => dice.flatMap((d) => d.faces.flatMap((f, i) => { const was = wasPips(d, i); return was === null ? [] : [`${was}>${f.pips}`] }))
  const city: RunState = read('launch-simple').before
  assert.deepEqual(cuts(city.dice), [])
  // Первый кубик лежит шестёркой, последний единицей, а перед ним тройка.
  for (const [def, cell, cut] of [['filer', [1, 3], '6>1'], ['bonecarver', [5, 3], '1>3']] as const) {
    const done = core.apply({ ...city, board: { ...city.board, buildings: [{ id: 71, def, cell, level: 1, counters: [] }] } }, { type: 'launch' })
    assert.ok(done.ok)
    assert.deepEqual(cuts(done.state.dice), [cut], def)
  }
  const shop: RunState = { ...read('states').shop, coins: 30 }, bone = shop.dice.find((d) => d.kind === 'bone')!, done = core.apply({ ...shop, shop: { ...shop.shop!, services: ['engraver'] } }, { type: 'service', service: 'engraver', die: bone.id, face: 0, engrave: { pips: 6 } })
  assert.ok(done.ok)
  assert.deepEqual(cuts(done.state.dice), ['1>6'])
})

test('резец меняет любые восемь кубиков быстрее секунды', () => {
  for (let n = 1; n <= 8; n++) assert.ok(CUT.hold + CUT.cut + cutStep(n) * (n - 1) < 0.8, `кубиков ${n}`)
})
