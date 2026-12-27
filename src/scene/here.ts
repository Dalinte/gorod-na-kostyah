import { graphOf, landOf } from '../core/board.ts'
import { core } from '../core/index.ts'
import { propsOf } from '../core/props.ts'
import { AMULETS, BUILDINGS } from '../content/index.ts'
import type { Action, Amount, Board, Building, BuildingDef, Cell, Counter, Effect, Level, Num, RunState, Terrain } from '../core/types.ts'
import { numAt } from '../ui/num.ts'
import { touchesOf } from './path.ts'

/** Где дом стоит: что у него вокруг и сколько всего в городе. */
interface Here {
  terrain: ReadonlySet<Terrain>
  /** Рядом нет других домов. */
  alone: boolean
  /** Сколько соседи и амулеты добавляют к каждой прибавке дома. */
  boost: number
  /** Что известно без кубика: наименьшее и наибольшее. От касания к касанию счёт бывает разный. */
  counts: Partial<Record<Counter, readonly [number, number]>>
}

const houseDef = (id: string) => BUILDINGS.find((b) => b.id === id)!
const actions = (e: Effect) => (Array.isArray(e.do) ? e.do : [e.do]) as readonly Action[]

/** Дому нужна дорога: без неё он молчит. Остальные помогают соседям или слушают весь город. */
export const needsRoad = (def: string) => houseDef(def).effects.some((e) => e.on === 'pass' || e.on === 'stall')

/**
 * Сколько касаний идёт дому впрок. Кузница отвечает на каждом, а Зеркальная мастерская берёт каждый кубик по разу: второе касание ей ничего не даёт.
 * Отвечают эффекты самого дома. `once` это правило забега: сколько раз за ход срабатывает «раз за ход», амулет поднимает его до двух.
 */
export function enough(def: string, level: Level, once = 1): number {
  const b = houseDef(def), passes = b.effects.filter((e) => e.on === 'pass'), dyes = passes.flatMap((e) => actions(e).flatMap((a) => (a.op === 'paint' ? [a.color] : [])))
  return Math.max(0, ...passes.map((e) => {
    // Триумфальная арка ждёт третьего проезда: до него нужны все касания.
    if (e.if?.visit !== undefined) return typeof e.if.visit === 'number' ? e.if.visit : numAt(b.num, e.if.visit, level)
    // Первые кубики по разу: их число задано, и лишний проезд никого к ним не прибавит.
    if (e.once) return e.perLaunch !== undefined && !e.if ? 1 : once
    // Красильня красит кубик один раз, Театр один раз замечает грань, а с Погоста кубик уже не уедет.
    return (e.if?.lacks && dyes.includes(e.if.lacks)) || e.if?.newFace || actions(e).some((a) => a.op === 'leave') ? 1 : Infinity
  }))
}
/** Касания, от которых дому есть толк, по ходу движения. Лишних не рисуем, не хвалим и об их потере не говорим. */
export const touching = (run: RunState, board: Board, b: Pick<Building, 'def' | 'level' | 'cell'>): Cell[] => touchesOf(board, b.cell).slice(0, enough(b.def, b.level, core.rulesOf(run).onceLimit))

/**
 * Дома этого города на своих местах: Мельница у воды даёт 9, а не 4, Сад с тремя пустыми клетками 12, а не «за каждую 4».
 * Отвечает тем же описанием дома, только всё, что зависит от места, в нём уже посчитано. Табличка рисует его как любое другое.
 * Считает так же, как ядро: это сверяет `tests/signs.test.ts`.
 */
export function placesOf(run: RunState, board: Board = run.board): (b: Pick<Building, 'id' | 'def' | 'cell' | 'level'>) => BuildingDef {
  const land = landOf(run.land), graph = graphOf(run.land, board), rules = core.rulesOf({ ...run, board })
  const helpers = board.buildings.filter((b) => b.id !== run.closedBuilding && rules.noHelp <= 0), city = helpers.flatMap((b) => boostsOf(houseDef(b.def), b.level, 'city'))
  for (const a of run.amulets) city.push(...boostsOf(AMULETS.find((x) => x.id === a.id)!, 1, 'city'))
  // Указатель и Поворотный круг возят кубик мимо дома лишний раз: ни номера клетки, ни числа проездов заранее не сказать.
  const plain = !board.pieces.some((p) => p.street) && !board.buildings.some((b) => houseDef(b.def).effects.some((e) => actions(e).some((a) => a.op === 'back')))
  /** Какой по счёту клеткой пути бывает клетка дороги. */
  const steps = new Map<number, number[]>()
  if (plain) for (const gate of graph.gates) for (let node = gate, n = 1; node >= 0; node = graph.next[node]!, n++) steps.set(graph.cell[node]!, [...(steps.get(graph.cell[node]!) ?? []), n])
  return (b) => {
    const def = houseDef(b.def), near = land.near[b.cell[0] + b.cell[1] * land.w]!.filter((c) => c >= 0)
    const mates = near.map((c) => graph.buildingAt[c]!).filter((i) => i >= 0).map((i) => board.buildings[i]!), ridden = near.flatMap((c) => steps.get(c) ?? [])
    const boosts = [...city, ...mates.filter((m) => helpers.includes(m)).flatMap((m) => boostsOf(houseDef(m.def), m.level, 'neighbours'))]
    const touches = near.reduce((n, c) => n + graph.cell.filter((x) => x === c).length, 0), one = (n: number) => [n, n] as const
    return settle(def, b.level, {
      terrain: new Set(near.map((c) => land.ground[c]!)), alone: !mates.length,
      boost: boosts.reduce((n, x) => n + (!x.tag || (def.tags ?? []).includes(x.tag) ? x.add : 0), 0),
      counts: {
        emptySides: one(near.filter((c) => graph.buildingAt[c]! < 0 && land.ground[c] === 'grass' && !graph.paved[c]).length),
        buildings: one(board.buildings.length), streetCells: one(graph.size), graves: one(run.graves ?? 0),
        // Сколько копий приедет, до броска не знает никто: от нуля до предела. Копировать некому, тогда ровно ноль.
        twins: propsOf({ ...run, board }).has('twin') ? [0, Infinity] : one(0),
        ...(ridden.length && { steps: [Math.min(...ridden), Math.max(...ridden)] as const }),
        ...(plain && touches && { visits: [1, Math.min(touches, rules.visitLimit)] as const }),
      },
    })
  }
}

/** Постоянные добавки, которые дом или амулет раздаёт другим домам. */
const boostsOf = (def: Pick<BuildingDef, 'effects' | 'num'>, level: Level, to: 'neighbours' | 'city') =>
  def.effects.filter((e) => e.on === 'always' && e.to === to).flatMap((e) => actions(e).flatMap((a) => (a.op === 'boost' ? [{ add: typeof a.add === 'number' ? a.add : numAt(def.num, a.add, level), tag: a.tag }] : [])))

/**
 * Условия о месте решены, счётчики города подставлены, помощь соседей внутри числа. Чего без кубика не узнать, остаётся правилом.
 * Место не даёт ничего: правило тоже остаётся, по нему видно, чего дому не хватает.
 */
function settle(def: BuildingDef, level: Level, here: Here): BuildingDef {
  const at = (v: Num | undefined, or: number) => (v === undefined ? or : typeof v === 'number' ? v : numAt(def.num, v, level))
  /** null: здесь это ничего не даёт. */
  const solve = (a: Action): Action | null => {
    if ((a.op !== 'points' && a.op !== 'mult') || a.add === undefined) return a
    const { add } = a, boost = a.op === 'points' ? here.boost : 0, put = (x: Amount): Action => ({ ...a, add: x })
    if (typeof add !== 'object') return boost && at(add, 0) > 0 ? put(at(add, 0) + boost) : a
    const seen = here.counts[add.per], base = at(add.base, 0), max = at(add.max, Infinity)
    if (!seen) return (add.per === 'pips' || add.per === 'charge') && boost ? put({ ...add, base: base + boost, ...(max < Infinity && { max: max + boost }) }) : a
    const [from, to] = seen.map((n) => Math.min(max, base + Math.floor(n / at(add.each, 1)) * at(add.times, 1))) as [number, number]
    // От касания к касанию прибавка растёт: табличка пишет «+3…6», как у счёта проездов.
    return to <= 0 ? null : from === to ? put(to + boost) : put({ per: 'visits', base: Math.max(0, from) + boost, each: 2, max: to + boost })
  }
  /** Сколько очков даёт эффект, если больше он ничего не делает. */
  const plus = (e: Effect): number | null => { const [a, more] = actions(e); return !more && a!.op === 'points' && a!.add !== undefined && typeof a!.add !== 'object' ? at(a!.add, 0) : null }
  const like = (e: Effect) => JSON.stringify({ ...e, do: 0 }), effects: Effect[] = []
  for (const e of def.effects) {
    const { terrain, alone, ...rest } = e.if ?? {}
    if ((terrain && !here.terrain.has(terrain)) || (alone && !here.alone)) continue
    const done = actions(e).map(solve)
    if (done.includes(null)) continue
    const now = { ...e, if: Object.keys(rest).length ? rest : undefined, do: done.length > 1 ? done : done[0]! } as Effect
    // Две прибавки одному кубику на одном условии это одно число: Мельница у воды даёт 4 и ещё 5.
    const twin = effects.findIndex((x) => plus(x) !== null && plus(now) !== null && like(x) === like(now))
    if (twin < 0) effects.push(now)
    else effects[twin] = { ...now, do: { op: 'points', add: plus(effects[twin]!)! + plus(now)! } }
  }
  return effects.some((e) => e.on !== 'always') || !def.effects.some((e) => e.on !== 'always') ? { ...def, effects } : def
}
