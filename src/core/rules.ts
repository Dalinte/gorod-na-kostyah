// Правила забега: основа из содержимого плюс все прибавки.
import { BASE_RULES, RUN } from '../content/index.ts'
import { amuletEffects, buildingDef, compiled, landDef, nodeDef, pieceDef, trialDef, type Compiled } from './defs.ts'
import { lessonRound, lessonTurn } from './lesson.ts'
import { behind } from './state.ts'
import type { RuleId, Rules, RunState } from './types.ts'

export function addRules(rules: Rules, c: Compiled) {
  for (const e of c.on.always ?? []) for (const a of e.actions) if (a.op === 'rule') rules[a.rule!] += a.amount as number
}

/** Правила состояния, которое ещё меняется. Готовому состоянию нужен `rulesOf`: он помнит ответ. */
export function rulesNow(state: RunState): Rules {
  const rules = { ...BASE_RULES }
  const land = landDef(state.land), lesson = lessonRound(state)
  rules.range += land.range
  rules.trayMax += land.tray ?? 0
  if (lesson) Object.assign(rules, { rerolls: lessonTurn(state)!.rolls.length - 1, launches: lesson.turns.length, roundRange: 0 })
  const more = (list: Partial<Rules> | undefined) => {
    if (list) for (const k of Object.keys(list) as RuleId[]) rules[k] += list[k] ?? 0
  }
  more(state.extraRules)
  for (const id of state.unlocked) more(nodeDef(id).opens.rules)
  // Испытание кончается вместе с раундом: собрал цель, и кубики снова едут как обычно, а туман рассеялся.
  if (!behind(state)) for (const id of state.trials) addRules(rules, compiled(trialDef(id)))
  for (const a of state.amulets) addRules(rules, amuletEffects(a))
  for (const b of state.board.buildings) if (b.id !== state.closedBuilding) addRules(rules, compiled(buildingDef(b.def), b.level))
  for (const p of state.board.pieces) addRules(rules, compiled(pieceDef(p.def)))
  rules.launches = Math.max(1, rules.launches)
  rules.rerolls = Math.max(0, rules.rerolls)
  rules.trayMax = Math.min(RUN.trayLimit, rules.trayMax)
  return rules
}

const cache = new WeakMap<RunState, Rules>()
export function rulesOf(state: RunState): Rules {
  let rules = cache.get(state)
  if (!rules) cache.set(state, (rules = rulesNow(state)))
  return rules
}

/** Все места для амулетов заняты: новый повиснет только вместо своего, а награда улучшает один из своих. */
export const hooksFull = (s: RunState): boolean => s.amulets.length >= rulesNow(s).hooks
