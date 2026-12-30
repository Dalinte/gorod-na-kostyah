import type { App } from '../app/contract.ts'
import { graphOf } from '../core/board.ts'
import { behind } from '../core/state.ts'
import type { Action, Effect, RunState } from '../core/types.ts'
import { BASE_RULES, LESSONS, SERVICES, STEPS } from '../content/index.ts'
import { amulet, amuletArt, building, crest, figure, guild, icon, land, master, seal, trial } from './look.ts'
import { numAt } from './num.ts'

/** Откуда взялись клетки: одна прибавка с картинкой. */
export interface CellsFrom { name: string; add: number; art: () => HTMLElement }

/** Постоянная прибавка предмета к клеткам каждого кубика. */
const adds = (def: { effects: readonly Effect[]; num?: Parameters<typeof numAt>[0] }, level: 1 | 2 | 3 = 1) => def.effects.filter((e) => e.on === 'always').flatMap((e) => (Array.isArray(e.do) ? e.do : [e.do]) as readonly Action[])
  .reduce((n, a) => n + (a.op === 'rule' && a.rule === 'range' ? (typeof a.add === 'number' ? a.add : numAt(def.num, a.add, level)) : 0), 0)

/** Из чего сложилось число клеток, которое проедет кубик. Сумма строк равна правилу забега. */
export function cellsOf(app: App): CellsFrom[] {
  const run = app.run!, rules = app.rules(), lesson = LESSONS.find((l) => l.id === run.lesson)
  const boot = () => icon('boot')
  const list: CellsFrom[] = [{ name: 'Начало', add: lesson ? lesson.range : BASE_RULES.range + land(run.land).range, art: boot }]
  const put = (name: string, add: number, art: () => HTMLElement) => { if (add) list.push({ name, add, art }) }
  // Купленное и подаренное лежит в забеге одним числом: раскладываем его обратно.
  const mason = (run.servicesDone?.mason ?? 0) * (SERVICES.mason.amount ?? 0), start = STEPS.slice(0, run.step).reduce((n, s) => n + (s.start?.range ?? 0), 0)
  const extra = run.extraRules.range ?? 0, gifts = run.guilds.map((id) => ({ id, add: guild(id).gift.range ?? 0 })), gifted = extra - mason - start >= gifts.reduce((n, g) => n + g.add, 0)
  const left = extra - mason - start - (gifted ? gifts.reduce((n, g) => n + g.add, 0) : 0), passed = run.round - 1 + Number(run.phase === 'shop' || run.phase === 'roads'), rounds = Math.min(left, passed * rules.roundRange)
  put('Раунды', rounds, () => icon('gate'))
  if (gifted) for (const g of gifts) put(guild(g.id).name, g.add, () => crest(g.id))
  put('Награды пути', left - rounds, () => icon('gate'))
  put(SERVICES.mason.name, mason, () => master('mason'))
  for (const a of run.amulets) put(amulet(a.id).name, adds(amulet(a.id), a.level), () => amuletArt(a.id))
  for (const b of run.board.buildings) put(building(b.def).name, adds(building(b.def), b.level), () => figure(b.def))
  if (!behind(run)) for (const id of run.trials) put(trial(id).name, adds(trial(id)), () => seal(id))
  put('Сложность', start + STEPS.slice(0, run.step).reduce((n, s) => n + adds(s), 0), () => icon('lock'))
  const lost = rules.range - list.reduce((n, x) => n + x.add, 0)
  put('Остальное', lost, boot)
  return list
}

/** Сколько клеток съест дорога от ворот до казны: горка стоит два, спуск ничего, ухаб дороже. Из двух ворот берём дальние. */
export function roadCells(run: RunState): number {
  const graph = graphOf(run.land, run.board)
  return 1 + Math.max(0, ...graph.gates.map((g) => graph.dist[g]!))
}
