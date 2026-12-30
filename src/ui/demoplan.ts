import { AROUND, DEMOS, STRAIGHT, type DemoDef, type DemoDie, type DemoTry } from '../content/demos.ts'
import { AMULETS, BUILDINGS, DICE, PIECES, STAR } from '../content/index.ts'
import { workingAt } from '../core/defs.ts'
import { core } from '../core/index.ts'
import { launch, type Launched } from '../core/launch.ts'
import { isStar } from '../core/stars.ts'
import type {
  Action, Building, BuildingDef, Cell, Condition, Die, DieKindDef, Effect, LaunchEvent, Level, NumTable, PieceDef, Pips, PlacedPiece, RunState, Street, TrayDie,
} from '../core/types.ts'

// Из чего складывается сценка: плохая и хорошая попытка. Отличаются они одним условием, его и называют подписи.
// Страницы здесь нет: считает настоящее ядро, а рисует `demo.ts`. Поэтому сценка не врёт, и её проверяет тест.

type Pair = Pick<DemoDef, 'plain' | 'smart'>
const MID = [3, 1] as const
const steps = (e: Effect) => (Array.isArray(e.do) ? e.do : [e.do]) as readonly Action[]
const ops = (def: { effects: readonly Effect[]; num?: NumTable }) => new Set(workingAt(def).flatMap(steps).map((a) => a.op))
/** Кубики, которые нравятся зданию и не нравятся. */
const others = (likes: readonly Pips[]) => ([6, 5, 4, 3, 2, 1] as Pips[]).filter((p) => !likes.includes(p))
const three = (list: readonly Pips[]): Pips[] => (list.length > 2 ? [list[0]!, list[1]!, list[2]!] : list.length === 2 ? [list[0]!, list[1]!, list[0]!] : [list[0]!, list[0]!, list[0]!])

/** Здание само по себе: прямая дорога и дорога вокруг него. */
const bend = (id: string, say: readonly [string, string] = ['Одно касание', 'Три касания'], dice: readonly DemoDie[] = [5, 3, 2]): Pair => ({
  plain: { say: say[0], houses: [[id, ...MID]], dice }, smart: { say: say[1], houses: [[id, ...MID]], street: AROUND, dice },
})
/** То же здание в конце и в начале дороги. Посередине Кузница. */
const gate = (id: string, dice: readonly DemoDie[] = [6, 4, 3], helper = 'forge', level: Level = 2): Pair => ({
  plain: { say: 'В конце дороги', houses: [[id, 5, 1], [helper, ...MID, level]], dice }, smart: { say: 'В начале дороги', houses: [[id, 1, 1], [helper, ...MID, level]], dice },
})
const end = (id: string, dice: readonly DemoDie[] = [6, 5, 4], helper = 'forge', level: Level = 3): Pair => {
  const { plain, smart } = gate(id, dice, helper, level)
  return { plain: smart, smart: plain }
}
const faces = (id: string, plain: readonly Pips[], smart: readonly Pips[], say: readonly [string, string]): Pair => ({
  plain: { say: say[0], houses: [[id, ...MID]], dice: plain }, smart: { say: say[1], houses: [[id, ...MID]], dice: smart },
})
const order = (id: string, plain: readonly DemoDie[], smart: readonly DemoDie[], say: readonly [string, string]): Pair => ({
  plain: { say: say[0], houses: [[id, ...MID]], street: AROUND, dice: plain }, smart: { say: say[1], houses: [[id, ...MID]], street: AROUND, dice: smart },
})
/** Помощник далеко от Кузницы и рядом с ней. */
const near = (id: string): Pair => ({
  plain: { say: 'Далеко от соседа', houses: [['forge', 2, 1], [id, 5, 1]], dice: [5, 3, 2] }, smart: { say: 'Рядом с соседом', houses: [['forge', 2, 1], [id, 3, 1]], dice: [5, 3, 2] },
})

/** Грани, которые здание не замечает, и те, что ему нужны. */
const FACES: Record<string, readonly [string, string]> = { '2,4,6': ['Нечётные грани', 'Чётные грани'], '1,2,3': ['Крупные грани', 'Мелкие грани'], '4,5,6': ['Мелкие грани', 'Крупные грани'], '1': ['Другие грани', 'Единицы'], '6': ['Другие грани', 'Шестёрки'] }

/** Какая сценка объясняет здание: решают его эффекты. */
function houseDemo(def: BuildingDef): Pair {
  const { id, effects } = def, c: Condition = Object.assign({}, ...effects.map((e) => e.if ?? {})), all = effects.flatMap(steps)
  const per = all.map((a) => ('add' in a && typeof a.add === 'object' ? a.add : null)).find(Boolean)
  if (c.prev === 'same') return order(id, [6, 2, 6], [6, 6, 2], ['Вразброс', 'Одинаковые рядом'])
  if (c.prev === 'lower') return order(id, [1, 3, 5], [5, 3, 1], ['По возрастанию', 'По убыванию'])
  if (c.prev === 'next') return order(id, [5, 4, 3], [3, 4, 5], ['По убыванию', 'По возрастанию'])
  if (c.prev === 'seven') return order(id, [6, 5, 1], [5, 6, 1], ['6 и 1 порознь', '6 и 1 рядом'])
  if (c.newFace) return faces(id, [5, 5, 5], [6, 5, 4], ['Одинаковые грани', 'Разные грани'])
  if (effects.some((e) => e.on === 'act' || (e.on === 'always' && e.to === 'neighbours'))) return near(id)
  if (c.pips && c.pips.length < 4) return faces(id, three(others(c.pips)), three([...c.pips].reverse()), FACES[c.pips.join()] ?? ['Другие грани', 'Нужные грани'])
  if (c.alone || per?.per === 'emptySides') return { plain: { say: 'Рядом с соседями', houses: [['forge', 2, 1], [id, 3, 1], ['bakery', 4, 1]], dice: [5, 3, 1] }, smart: { say: 'Вдали от соседей', houses: [['forge', 1, 1], [id, 3, 1], ['bakery', 5, 1]], dice: [5, 3, 1] } }
  if (c.terrain === 'water') return { plain: { say: 'Вдали от воды', houses: [[id, 3, 1]], dice: [5, 3, 2] }, smart: { say: 'У воды', houses: [[id, 4, 3]], dice: [5, 3, 2] } }
  if (c.maxPoints !== undefined || c.maxActs !== undefined || (per?.per === 'range' && per.times !== -1)) return gate(id, [6, 4, 3], 'forge', 3)
  if (c.minPoints !== undefined || c.minActs !== undefined || per?.per === 'steps' || per?.per === 'range' || per?.per === 'points' || all.some((a) => a.op === 'points' && a.mul !== undefined && a.mul !== 0.5 && !c.visit)) return end(id)
  if (effects.some((e) => e.once || e.perLaunch) && all.some((a) => ['twin', 'face', 'kind'].includes(a.op))) return gate(id)
  if (c.turning) return bend(id, ['На прямой дороге', 'На повороте'])
  return per?.per === 'streetCells' ? bend(id, ['Короткая дорога', 'Длинная дорога']) : bend(id)
}

/** «Нефритовый кубик» → «Нефритовые». */
const many = (name: string) => name.replace(/ кубик$/, '').replace(/(ый|ой)$/, 'ые').replace(/ий$/, 'ие').replace(/ийся$/, 'иеся')
/** Сценка особого кубика: три костяных и три таких. */
function dieDemo(def: DieKindDef): Pair {
  const all = ops(def), own = (pips: readonly Pips[]): DemoDie[] => pips.map((p) => ({ pips: p, kind: def.id }))
  const turns = def.effects.some((e) => e.on === 'turn' || e.on === 'step'), pips: Pips[] = def.faces ? [6, 1, 6] : [5, 3, 2]
  const town: Pick<DemoTry, 'houses' | 'street'> = { houses: [['forge', ...MID]], ...(turns ? { street: AROUND } : {}) }
  const plain: DemoTry = { say: 'Костяные', ...town, dice: pips }, smart: DemoTry = { say: many(def.name), ...town, dice: own(pips) }
  return all.size ? { plain, smart } : bend('forge', undefined, pips)
}
const pieceDemo = (def: PieceDef): Pair => ({
  plain: { say: 'Без детали', houses: [['forge', ...MID]], dice: [5, 3, 2] }, smart: { say: 'С деталью', houses: [['forge', ...MID]], pieces: [[def.id, 3, 2]], dice: [5, 3, 2] },
})
const amuletDemo = (id: string): Pair => ({
  plain: { say: 'Без амулета', houses: [['forge', ...MID, 2]], dice: [5, 3, 2] }, smart: { say: 'С амулетом', houses: [['forge', ...MID, 2]], dice: [5, 3, 2], amulets: [id] },
})

/** Что покажет табличка казны. */
function showsOf(def: { effects: readonly Effect[]; num?: NumTable }): DemoDef['shows'] {
  const all = ops(def), rules = def.effects.flatMap(steps).flatMap((a) => (a.op === 'rule' ? [a.rule] : []))
  if (all.has('mult') || all.has('wild') || all.has('paint') || rules.some((r) => ['comboWeight', 'oneIsSix', 'twinsInCombo', 'rowGap', 'paintGain'].includes(r))) return 'total'
  return all.has('coins') && !all.has('points') ? 'coins' : 'points'
}

const ready = new Map<string, DemoDef | null>()
/**
 * Сценка по коду предмета или по своему имени. null: показывать нечего. У дома и амулета она показывает числа их уровня.
 * Иногда на высоком уровне умелая попытка уже не лучше обычной: тогда остаётся сценка первого уровня.
 */
export function demoOf(id: string, level: Level = 1): DemoDef | null {
  const key = `${id}:${level}`
  if (!ready.has(key)) {
    const def = make(id), house = def && level > 1 && BUILDINGS.some((b) => b.id === id), amulet = def && level > 1 && AMULETS.some((a) => a.id === id)
    ready.set(key, house ? raised(def, level) ?? def : amulet ? { ...def, plain: { ...def.plain, raised: id }, smart: { ...def.smart, raised: id } } : def)
  }
  return ready.get(key)!
}
function raised(def: DemoDef, level: Level): DemoDef | null {
  const lift = (t: DemoTry): DemoTry => ({ ...t, houses: t.houses?.map((h) => (h[0] === def.id ? [h[0], h[1], h[2], level] : h)) }), out = { ...def, plain: lift(def.plain), smart: lift(def.smart) }
  const smart = play(out.smart, def.shows), always = BUILDINGS.find((b) => b.id === def.id)!.effects.every((e) => e.on === 'always')
  return smart.worth > play(out.plain, def.shows).worth && (always || (smart.acts.get(def.id) ?? 0) > 0) ? out : null
}
function make(id: string): DemoDef | null {
  const own = DEMOS.find((d) => d.id === id)
  if (own) return own
  const house = BUILDINGS.find((b) => b.id === id)
  if (house) return { id, shows: showsOf(house), ...houseDemo(house) }
  const die = DICE.find((d) => d.id === id)
  if (die) return { id, shows: showsOf(die), ...dieDemo(die) }
  const piece = PIECES.find((p) => p.id === id)
  if (piece) return { id, shows: showsOf(piece), ...pieceDemo(piece) }
  // То, что приносят между ходами, на дороге не увидишь.
  const amulet = AMULETS.find((a) => a.id === id && !a.effects.every((e) => e.on === 'roundEnd' || JSON.stringify(e.do).includes('launches')))
  return amulet ? { id, shows: showsOf(amulet), ...amuletDemo(id) } : null
}

// ───────── Попытка в ядре ─────────

/** Один ход попытки: что выпало, журнал ядра и что показала казна. */
export interface Round { tray: readonly { kind: string; pips: Pips; engraved: number }[]; events: readonly LaunchEvent[]; result: Launched }
export interface Played { def: DemoTry; run: RunState; rounds: readonly Round[]; worth: number; acts: ReadonlyMap<string, number> }

/** Грань с такими точками. Из одинаковых берём ту, на которой уже есть прибавка: ради неё сценка и повторяет бросок. */
const lying = (die: Die, pips: Pips) => die.faces.reduce((best, f, i) => (f.pips === pips && (best < 0 || f.engraved > die.faces[best]!.engraved) ? i : best), -1)
const pipsOf = (d: DemoDie) => (typeof d === 'number' ? d : d.pips)
const CELLS = 30

function cityOf(t: DemoTry): RunState {
  const { state } = core.newRun({ land: t.land ?? 'suburb', guilds: ['smith', 'mirror'], seed: 'demo', unlocked: [] })
  const dice: Die[] = t.dice.map((d, i) => {
    const o = typeof d === 'number' ? { pips: d } : d, kind = ('kind' in o && o.kind) || 'bone', list = DICE.find((x) => x.id === kind)!.faces ?? ([1, 2, 3, 4, 5, 6] as const)
    const at = list.indexOf(o.pips)
    return { id: i + 1, kind, kept: 0, faces: list.map((pips, k) => ({ pips, engraved: k === at && 'engraved' in o ? o.engraved ?? 0 : 0 })), ...('buried' in o && o.buried ? { buried: true as const } : {}) }
  })
  const buildings: Building[] = (t.houses ?? []).map(([def, x, y, level = 1], i) => ({ id: i + 1, def, cell: [x, y] as Cell, level, counters: [] }))
  const streets: Street[] = [...(t.land ? state.board.streets : [{ id: 'main', cells: t.street ?? STRAIGHT }]), ...(t.side ? [{ id: 's1', cells: t.side.cells, from: t.side.from, into: t.side.into }] : [])]
  // Со своей земли берём только поворот кольца: её звёзды к делу не относятся.
  const pieces: PlacedPiece[] = [...state.board.pieces.filter((p) => !isStar(p)), ...(t.pieces ?? []).map(([def, x, y]) => ({ def, cell: [x, y] as Cell })), ...(t.stars ?? []).map(([x, y, worth]): PlacedPiece => ({ def: STAR.id, cell: [x, y], fixed: true, worth })), ...(t.side ? [{ def: t.side.sign, cell: t.side.from, street: 's1' }] : [])]
  const run: RunState = {
    ...state, dice, extraRules: {}, coins: t.coins ?? 0, graves: t.graves ?? 0, board: { streets, buildings, pieces }, trials: [],
    amulets: (t.amulets ?? []).map((id) => ({ id, charge: 0, ...(id === t.raised ? { level: 2 as const } : null) })), phase: 'tray', launchesLeft: t.last ? 1 : 3, tribute: 1e9, gathered: 0, offers: null, rewards: [], pieceBox: [],
  }
  const want = t.range ?? CELLS, base = core.rulesOf({ ...run, amulets: [], board: { ...run.board, buildings: [], pieces: [] } }).range
  return { ...run, extraRules: { range: want - base }, rerollsLeft: t.rerollsLeft ?? 2, rerollsUsed: t.rerolled ? 1 : 0 }
}

/** Сыграть попытку: каждый ход считает ядро, грани и заряды переходят в следующий. */
export function play(t: DemoTry, shows: DemoDef['shows']): Played {
  const first = cityOf(t), rounds: Round[] = [], acts = new Map<string, number>()
  let run = first, worth = 0
  for (const pips of [t.dice.map(pipsOf), ...(t.then ?? [])]) {
    const tray: TrayDie[] = pips.map((p, i) => ({ die: i + 1, face: lying(run.dice.find((d) => d.id === i + 1)!, p), freeRerollsLeft: 0 }))
    run = { ...run, tray }
    const result = launch(run, tray), coins = result.coins - run.coins
    rounds.push({ tray: tray.map((q) => { const d = run.dice.find((x) => x.id === q.die)!, f = d.faces[q.face]!; return { kind: d.kind, pips: f.pips, engraved: f.engraved } }), events: result.events, result })
    result.acts.forEach((n, i) => { const id = run.board.buildings[i]!.def; acts.set(id, (acts.get(id) ?? 0) + n) })
    worth += shows === 'coins' ? coins : shows === 'total' ? result.total : result.sum
    run = {
      ...run, dice: result.dice, amulets: result.amulets, graves: result.graves, coins: result.coins, launchesLeft: run.launchesLeft - 1,
      board: { ...run.board, buildings: run.board.buildings.map((b, i) => ({ ...b, counters: result.counters[i]! })) },
    }
  }
  return { def: t, run: first, rounds, worth, acts }
}
