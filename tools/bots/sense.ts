// Чутьё: чего хочет предмет. Всё выводится из его эффектов, поэтому новый предмет бот поймёт сам.
import { amuletDef, buildingDef, compiled, landDef, type Compiled } from '../../src/core/defs.ts'
import type { RunState } from '../../src/core/types.ts'
import { GOALS, maskOf, type Goal } from './dice.ts'
import type { Need } from './street.ts'

/** `old`: бот играет на новой земле по старой привычке и о её правиле не знает. Один на весь поток, его ставит `play`. */
export const Rule = { old: false }

const needs = new Map<string, Need>()
/** Что нужно зданию на поле. */
export function needOf(id: string): Need {
  let n = needs.get(id)
  if (!n) {
    const def = buildingDef(id), c = compiled(def, 1), road = !!c.on.pass || !!c.on.stall
    const pass = c.on.pass ?? []
    n = {
      road,
      neighbours: !!c.on.act || (c.on.always ?? []).some((e) => e.to === 'neighbours'),
      water: pass.some((e) => e.cond?.terrain === 'water'),
      alone: pass.some((e) => e.cond?.alone),
      empty: pass.some((e) => e.actions.some((a) => typeof a.amount === 'object' && a.amount.per === 'emptySides')),
      anywhere: !road,
      // «Однажды» хватает одного касания, остальным чем больше, тем лучше.
      weight: pass.length && pass.every((e) => e.once || e.perLaunch < 4) ? 0.5 : 4,
    }
    needs.set(id, n)
  }
  return n
}

/** К каким граням тянет предмет. */
function goalsIn(c: Compiled, out: Set<Goal>) {
  for (const e of c.all) {
    for (const a of e.actions) {
      if (a.op === 'engrave') out.add(GOALS.rich)
      if (a.rule === 'oneIsSix') out.add(GOALS.ends)
      if (a.rule === 'rowGap') out.add(GOALS.run)
      if (typeof a.amount === 'object' && a.amount.per === 'rerollsLeft') out.add(GOALS.none)
    }
    // Здание двигает грани вверх или вниз: годятся все, которые доедут до края.
    for (const a of e.actions) if (a.op === 'face' && !a.flip && !a.set && typeof a.amount === 'number') {
      for (const g of a.amount > 0 ? [GOALS.from2, GOALS.from3, GOALS.big, GOALS.from5] : [GOALS.to2, GOALS.small, GOALS.to4, GOALS.to5]) out.add(g)
    }
    const k = e.cond
    if (!k) continue
    if (k.pips) {
      const m = maskOf(k.pips)
      if (m === GOALS.ones.mask) out.add(GOALS.ones)
      else if (m === GOALS.sixes.mask) out.add(GOALS.sixes)
      else if (m === GOALS.big.mask) { out.add(GOALS.big); out.add(GOALS.sameBig) }
      else if (m === GOALS.small.mask) { out.add(GOALS.small); out.add(GOALS.sameSmall) }
      else if (m === GOALS.even.mask) { out.add(GOALS.even); out.add(GOALS.sameEven) }
    }
    if (k.noReroll) out.add(GOALS.none)
    if (k.newFace || k.prev === 'next' || k.prev === 'lower' || k.combo?.includes('shortRun')) out.add(GOALS.run)
  }
}

const byItem = new Map<string, Goal[]>()
/** Замыслы, ради которых берут здание или амулет: с ними его и надо примерять. */
export function goalsOf(id: string, amulet = false): Goal[] {
  const key = amulet ? `a:${id}` : id
  let list = byItem.get(key)
  if (!list) {
    const out = new Set<Goal>()
    goalsIn(amulet ? compiled(amuletDef(id)) : compiled(buildingDef(id), 1), out)
    byItem.set(key, (list = [...out]))
  }
  return list
}

/** Все замыслы, которые стоит примерить в этом городе. */
export function goalsFor(s: RunState): Goal[] {
  const out = new Set<Goal>([GOALS.same, GOALS.none, GOALS.run])
  for (const b of s.board.buildings) for (const g of goalsOf(b.def)) out.add(g)
  for (const a of s.amulets) goalsIn(compiled(amuletDef(a.id)), out)
  if (s.dice.some((d) => d.kind === 'loaded')) { out.add(GOALS.ones); out.add(GOALS.sixes) }
  if (s.dice.some((d) => d.faces.some((f) => f.engraved >= 5))) out.add(GOALS.rich)
  if (s.trials.includes('collector')) out.add(GOALS.low)
  if (landDef(s.land).small && !Rule.old) out.add(GOALS.mix)
  return [...out]
}
