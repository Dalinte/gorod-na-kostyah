// Табличка над домом говорит, сколько дом даёт на своём месте. Судит ядро: кубики проезжают, и прибавки сходятся с табличкой.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import { makeRng, rand } from '../src/core/rng.ts'
import { AMULETS, BUILDINGS } from '../src/content/index.ts'
import type { Building, Cell, Level, Pips, RunState } from '../src/core/types.ts'
import { enough, needsRoad, placesOf } from '../src/scene/here.ts'
import { rowWords } from '../src/ui/glyphart.ts'
import { badgeOf, type Token } from '../src/ui/glyphrow.ts'
import { anyTown, num, town, type Town } from './play.ts'

const def = (id: string) => BUILDINGS.find((b) => b.id === id)!
const plate = (s: RunState, b: Building) => badgeOf(placesOf(s)(b), b.level)
const says = (id: string, cell: Cell, t: Town = {}, level: Level = 1) => { const s = town({ ...t, buildings: [[id, cell, level], ...(t.buildings ?? [])] }); return rowWords(plate(s, s.board.buildings[0]!)) }

test('Мельница у воды, Сад с пустыми клетками, Ратуша и Мостовая артель пишут своё число', () => {
  assert.equal(says('mill', [3, 1]), `+${num('mill')} очки`)
  assert.equal(says('mill', [4, 3]), `+${num('mill') + num('mill', 'b')} очки`)
  // Над дорогой: с боков и сверху трава, снизу дорога.
  assert.equal(says('garden', [3, 1]), `+${num('garden') * 3} очки`)
  assert.equal(says('garden', [3, 1], { buildings: [['forge', [2, 1]]] }), `+${num('garden') * 2} очки`)
  assert.equal(says('townhall', [3, 1], { buildings: [['forge', [1, 1]], ['mill', [5, 1]], ['bakery', [1, 3]]] }), '+2 очки')
  assert.equal(says('pavers', [3, 1]), `+${Math.floor(7 / num('pavers')) * num('pavers', 'b')} очки`)
  assert.equal(says('cloister', [3, 1]), `+${num('cloister')} очки`)
  assert.equal(says('gravedigger', [3, 1], { more: { graves: 5 } }), `+${num('gravedigger', 'b') + 5 * num('gravedigger')} очки`)
})

test('место ничего не даёт: остаётся правило, по нему видно, чего дому не хватает', () => {
  const rule = (id: string) => rowWords(badgeOf(def(id)))
  assert.equal(says('townhall', [3, 1]), rule('townhall'))
  assert.equal(says('cloister', [3, 1], { buildings: [['forge', [2, 1]]] }), rule('cloister'))
  assert.equal(says('garden', [3, 1], { buildings: [['forge', [2, 1]], ['mill', [4, 1]], ['bakery', [3, 0]]] }), rule('garden'))
  assert.equal(says('mausoleum', [3, 1]), rule('mausoleum'))
})

test('помощь соседа входит в число дома, а о грани табличка говорит по-прежнему', () => {
  const help = num('coalyard')
  assert.equal(says('forge', [3, 1], { buildings: [['coalyard', [2, 1]]] }), `+${num('forge') + help} очки`)
  assert.equal(says('bakery', [3, 1], { buildings: [['coalyard', [2, 1]]] }), `грань 2 грань 4 грань 6 +${num('bakery') + help} очки`)
  // Мельница у воды срабатывает дважды, и добавка приходит дважды.
  assert.equal(says('mill', [4, 3], { buildings: [['coalyard', [3, 3]]] }), `+${num('mill') + num('mill', 'b') + 2 * help} очки`)
  assert.equal(says('forge', [3, 1], { amulets: ['ember'] }), `+${num('forge') + num('ember')} очки`)
})

/** Счёт, а не условие: «за каждые 3 клетки +1». Сколько выйдет, знает только сам кубик. */
const counted = (t: Token) => t.is === 'mark' && ['road', 'cells', 'reroll', 'copy', 'empty', 'house', 'grave', 'paint'].includes(t.id)
/** Прибавка очков на табличке: «+9» или «+3…6». null: табличка обещает что-то другое. */
function promise(row: readonly Token[]): [number, number] | null {
  if (row.some(counted)) return null
  const at = row.findIndex((t) => t.is === 'n' && t.text.startsWith('+')), n = row[at], next = row[at + 1]
  if (!n || n.is !== 'n' || next?.is !== 'mark' || next.id !== 'points' || row.length > at + 2) return null
  const [lo, hi] = n.text.slice(1).split('…').map((x) => Number(x.replace(/\s/g, '')))
  return Number.isFinite(lo) ? [lo!, hi ?? lo!] : null
}

test('в случайном городе каждая прибавка дома такая, как на табличке', () => {
  const r = makeRng('signs'), defs = { buildings: BUILDINGS.map((b) => b.id), dice: ['bone'], amulets: AMULETS.map((a) => a.id), pieces: ['bridge'] }
  // Закалочная прибавляет за очки самого кубика, у Печи отжига стеклянным положено ещё: этого место не меняет.
  const other = new Set(['quench', 'annealer'])
  const seen = new Map<string, number>()
  for (let i = 0; i < 500; i++) {
    const s = anyTown(r, defs), here = placesOf(s), { events } = core.forecast(s)
    const houses = new Map(s.board.buildings.map((b) => [b.id, { b, says: promise(badgeOf(here(b), b.level)) }]))
    let act: { building: number; runner: number; add: number } | null = null
    const close = () => {
      const x = act && houses.get(act.building)
      if (act && x?.says && !other.has(x.b.def) && act.add) {
        seen.set(x.b.def, (seen.get(x.b.def) ?? 0) + 1)
        // Могилы, которые появились уже в пути, Дом могильщика считает сразу.
        assert.ok(act.add >= x.says[0] && (act.add <= x.says[1] || x.b.def === 'gravedigger'), `город ${i}, ${def(x.b.def).name} на ${x.b.cell}, уровень ${x.b.level}: дал ${act.add}, на табличке ${x.says.join('…')}`)
      }
      act = null
    }
    for (const e of events) {
      // Дом эха повторяет чужую работу уже на другой клетке, у ответа соседу своя табличка.
      if (e.e === 'act') { close(); act = e.again === 'answer' || e.again === 'repeat' ? null : { building: e.building, runner: e.runner, add: 0 } }
      else if (e.e === 'points' && act && e.runner === act.runner && e.source.by === 'building' && e.source.id === act.building) act.add += e.to - e.from
      else if (e.e === 'move' || e.e === 'arrive' || e.e === 'depart') close()
    }
    close()
  }
  for (const id of ['mill', 'garden', 'townhall', 'pavers', 'cloister', 'gravedigger', 'forge', 'fountain', 'bakery']) assert.ok((seen.get(id) ?? 0) > 10, `${id}: проверено ${seen.get(id) ?? 0}`)
})

test('лишние касания и правда лишние: без них ход принёс бы столько же', () => {
  // Дорога касается здания трижды, у помощников касание одно. `visitLimit` закрывает глаза на каждый проезд после n-го.
  const street: Cell[] = [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2]], r = makeRng('касания'), short: string[] = []
  for (const b of BUILDINGS) if (needsRoad(b.id)) for (const level of [1, 2, 3] as const) {
    const n = enough(b.id, level)
    if (n === Infinity) continue
    short.push(b.id)
    for (let i = 0; i < 12; i++) {
      const dice = Array.from({ length: 6 }, (_, k) => [i % 3 ? 'bone' : k % 2 ? 'glass' : 'wood', (1 + Math.floor(rand(r) * 6)) as Pips] as const)
      const s = town({ street, dice, buildings: [[b.id, [2, 2], level], ['forge', [5, 1]], ['mirrorshop', [0, 3]], ...(i % 2 ? [['redDye', [6, 1]] as const] : [])] })
      const all = core.forecast(s), some = core.forecast({ ...s, extraRules: { ...s.extraRules, visitLimit: n - 99 } })
      assert.deepEqual([some.total, some.coins, some.runners], [all.total, all.coins, all.runners], `${b.name}, уровень ${level}: касаний нужно больше, чем ${n}`)
    }
  }
  assert.ok(['mirrorshop', 'engraver', 'stable', 'chapel', 'redDye'].every((id) => short.includes(id)), 'хватает одного касания')
  assert.ok(['forge', 'mill', 'weighhouse', 'barn', 'fountain', 'crooked'].every((id) => !short.includes(id)), 'каждое касание на счету')
  assert.equal(enough('arch', 1), 3, 'Триумфальная арка ждёт третьего проезда')
  assert.equal(enough('chapel', 1, 2), 2, 'с амулетом «раз за ход» срабатывает дважды')
})
