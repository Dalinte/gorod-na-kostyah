import type { DieKindId, Pips, RunState } from '../core/types.ts'
import { toneOf } from '../scene/die.ts'
import { h } from './dom.ts'
import { pip } from './look.ts'
import { berthOf, lying, placesIn } from './lying.ts'

/** Каким по счёту ляжет новый кубик, если в лотке уже столько: новичок думал, что он заменит один из пяти. */
export const NTH = ['первым', 'вторым', 'третьим', 'четвёртым', 'пятым', 'шестым', 'седьмым', 'восьмым']

/** Кубик на миниатюре: цвет и точки его вида. */
const small = (kind: DieKindId, pips: Pips) => { const { base, dot } = toneOf(kind), el = pip(pips); el.style.setProperty('--tone', base); el.style.setProperty('--dot', dot); return el }
/** Один идёт в лоток, другой из него: верхняя стрелка зелёная, нижняя красная. */
const swap = () => {
  const el = h('i', { class: 'berth-swap' }), arrow = (d: string, color: string) => `<path d="${d}" stroke="#1a0a06" stroke-width="7"/><path d="${d}" stroke="${color}" stroke-width="3.6"/>`
  el.innerHTML = `<svg viewBox="0 0 30 28" fill="none" stroke-linecap="round" stroke-linejoin="round">${arrow('M4 8.500h20M18.500 3.500l6 5-6 5', '#7fe3d4')}${arrow('M26 20H6M11.500 15l-6 5 6 5', '#ff8a70')}</svg>`
  return el
}

/** Что скажет подсказка, когда новый кубик займёт чужое место. Есть свободное: слова не нужны. */
export function berthNote(run: RunState, trayMax: number, reward = false): string | undefined {
  const { kind } = berthOf(run, trayMax, reward)
  return kind === 'full' ? 'Лоток полон: он ляжет вместо одного из твоих.' : kind === 'instead' ? 'Он ляжет вместо одного костяного.' : undefined
}

/**
 * Лоток в миниатюре: те же кубики, что лежат у игрока, пустые места и новый кубик над тем, в которое он ляжет.
 * Рядом «+1»: новичок пять игр не брал кубик, думал, что тот заменит один из своих. Лоток полон: новый стоит снаружи, а между ним и лотком стрелки обмена. `kind` не назван: к лотку прибавляют место.
 */
export function berths(run: RunState, trayMax: number, kind?: DieKindId, reward = false): HTMLElement {
  const go = berthOf(run, trayMax, reward), row = lying(run), free = placesIn(run, trayMax) - row.length
  const own: HTMLElement[] = row.map((t) => { const d = run.dice.find((x) => x.id === t.die)!; return h('i', { class: 'berth' }, small(d.kind, d.faces[t.face]!.pips)) })
  const empty = Array.from({ length: free }, () => h('i', { class: 'berth' })), guest = () => small(kind!, 5), tray = h('span', { class: 'berth-tray' }, own, empty)
  if (!kind) tray.append(h('i', { class: 'berth more' }))
  else if (go.kind !== 'full') { const seat = [...own, ...empty][go.at]!; seat.classList.add('here'); seat.append(guest()) }
  const says = !kind ? 'В лотке станет на одно место больше.' : berthNote(run, trayMax, reward) ?? `Он ляжет в лоток ${NTH[row.length]}.`
  return h('span', { class: 'berths', role: 'img', 'aria-label': says }, kind && go.kind === 'full' && [h('i', { class: 'berth-guest' }, guest()), swap()], tray, kind && go.kind === 'room' && h('b', { class: 'berth-plus' }, '+1'))
}
