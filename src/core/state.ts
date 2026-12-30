// Черновик состояния и мелочи, которые нужны всем командам.
import { RUN } from '../content/index.ts'
import { dieDef } from './defs.ts'
import type { Command, Die, DieKindId, GameEvent, Pips, Refusal, RunState, TrayDie } from './types.ts'

/** Поверхностная копия состояния. Вложенное не меняем, а заменяем новым. */
export type Draft = { -readonly [K in keyof RunState]: RunState[K] }
export type Events = GameEvent[]
export type Handler<T extends Command['type']> = (s: Draft, c: Extract<Command, { type: T }>, ev: Events) => Refusal | void

export const draftOf = (s: RunState): Draft => ({
  ...s,
  rng: { roll: [...s.rng.roll], offers: [...s.rng.offers], shop: [...s.rng.shop], roads: [...s.rng.roads] },
})

export function makeDie(s: Draft, kind: DieKindId): Die {
  const faces = dieDef(kind).faces ?? ([1, 2, 3, 4, 5, 6] as const)
  return { id: s.nextId++, kind, faces: faces.map((pips) => ({ pips, engraved: 0 })), kept: 0 }
}

/** Новый кубик ложится в лоток, а если места нет, вместо другого. */
export function addDie(s: Draft, ev: Events, kind: DieKindId, trayMax: number, swap?: number): Refusal | void {
  if (swap !== undefined && !s.dice.some((d) => d.id === swap)) return 'noSuchThing'
  if (dieDef(kind).unique && s.dice.some((d) => d.kind === kind && d.id !== swap)) return 'onlyOne'
  if (swap === undefined && s.dice.length >= trayMax) return 'needsSwap'
  putDie(s, ev, kind, swap)
}
export function putDie(s: Draft, ev: Events, kind: DieKindId, swap?: number) {
  const die = makeDie(s, kind)
  if (swap === undefined) s.dice = [...s.dice, die]
  else {
    s.dice = s.dice.map((d) => (d.id === swap ? die : d))
    s.sample = s.sample.map((q) => (q.die === swap ? { ...q, die: die.id } : q))
  }
  ev.push({ e: 'dieGained', die, instead: swap ?? null })
}

/** Если кубиков почти не осталось, лоток пополняется костяными. */
export function refillDice(s: Draft, ev: Events) {
  while (s.dice.length < RUN.minDice) putDie(s, ev, 'bone')
}

/** Кубик, лежащий нужной гранью, а если такой нет, ближайшей по точкам. */
export function lying(die: Die, pips: Pips): TrayDie {
  let face = 0
  die.faces.forEach((f, i) => { if (Math.abs(f.pips - pips) < Math.abs(die.faces[face]!.pips - pips)) face = i })
  return { die: die.id, face, freeRerollsLeft: 0 }
}

export const roundIsWon = (s: RunState) => s.gathered >= s.tribute
/** Раунд позади, и правила испытания больше не действуют: лавка, развилка и город, где цель собрана, а карты за лишние ходы ещё разбирают. */
export const behind = (s: RunState) => s.phase === 'shop' || s.phase === 'roads' || (s.phase === 'build' && roundIsWon(s))
export const actOf = (round: number) => Math.min(3, Math.ceil(round / 3)) as 1 | 2 | 3
export const isTrialRound = (round: number) => round % 3 === 0
