import './jackpot.css'
import { slot } from '../app/save.ts'
import { paceOf, settings } from '../app/settings.ts'
import { hooksFull } from '../core/index.ts'
import type { ComboId, GameEvent, RunState } from '../core/types.ts'
import { toneOf } from '../scene/die.ts'
import { Feast } from '../scene/feast.ts'
import { feastPlan, pompOf, tellFeast, type Pomp } from '../scene/feastplan.ts'
import { countTo } from './count.ts'
import { h, plural } from './dom.ts'
import { glyph } from './glyph.ts'
import { amuletArt, pip } from './look.ts'

/** Столько держится праздник без движения: первый раз и потом. */
const STILL = [1900, 1100] as const
/** За сколько миллисекунд он тает. Следующий экран в это время уже выходит под ним. */
const FADE = 190

// ───────── Кубики праздника ─────────

/** Холст заводят один раз. null: видеокарта его не дала, и праздник обойдётся плоскими гранями. */
let troupe: Feast | null | undefined
const home = h('div', { class: 'jackpot-home', 'aria-hidden': 'true' })
function stage(): Feast | null {
  if (troupe !== undefined) return troupe
  if (!home.isConnected) document.body.append(home)
  try { troupe = new Feast(home) } catch { troupe = null }
  return troupe
}
/** Кубиков в лотке столько, что редкая комбинация уже возможна: готовим холст, пока игрок думает. С прогнозом рисуем и сами грани. */
export function warmFeast(guess: readonly GameEvent[] | null) {
  if (settings.calm) return
  const pomp = guess && pompOf(guess)
  if (pomp) stage()?.ready(pomp)
  else stage()
}

// ───────── Что уже праздновали ─────────

/** Второй такой же праздник в той же игре короткий. Запись переживает перезагрузку. */
const past = slot<{ seed: string; seen: ComboId[] }>('kosti.jackpot', 1)
function again(seed: string, combo: ComboId): boolean {
  const old = past.load(), seen = old?.seed === seed ? old.seen : []
  if (!seen.includes(combo)) past.save({ seed, seen: [...seen, combo] })
  return seen.includes(combo)
}

// ───────── Сам праздник ─────────

const coinsOf = (n: number) => `${n} ${plural(n, 'монета', 'монеты', 'монет')}`
const flat = ({ dice, pips }: Pomp) => h('div', { class: 'jackpot-flat' }, dice.map(({ kind }) => { const { base, dot } = toneOf(kind), el = pip(pips); el.style.setProperty('--tone', base); el.style.setProperty('--dot', dot); return el }))
/** Приз виден целиком: стопка монет, которая сейчас улетит в запас, и амулеты, из которых выбирают. `raise`: новому места нет, и выбирают из своих. */
const prizeOf = ({ coins, amulets }: Pomp, raise: boolean) => h('div', { class: 'jackpot-prize' }, h('b', { class: 'jackpot-title' }, 'Твой приз'),
  h('span', { class: 'jackpot-part' }, h('span', { class: 'jackpot-pile' }, Array.from({ length: coins }, () => glyph('coin'))), h('span', null, coinsOf(coins))),
  amulets.length > 0 && [h('i', { class: 'jackpot-and' }, '+'), h('span', { class: 'jackpot-part' }, h('span', { class: 'jackpot-charms' }, raise ? glyph('level') : null, amulets.map((id) => amuletArt(id))), h('span', null, raise ? 'Улучшишь один амулет' : 'Амулет на выбор'))])

/**
 * Казна посчитала редкую комбинацию: слово, кубики, монеты и приз на весь экран. `place`: запас монет, туда они и улетают, и число в нём растёт с каждой.
 * Пока праздник идёт, на запасе стоит метка `held`: число ведёт он. null: праздновать нечего.
 */
export function jackpot(run: RunState, events: readonly GameEvent[], place: HTMLElement): { done: Promise<void>; skip: () => void } | null {
  const found = run.lesson ? null : pompOf(events), raise = hooksFull(run)
  if (!found) return null
  const pomp = found.amulets.length && raise ? { ...found, amulets: run.amulets.filter((a) => !a.level).map((a) => a.id) } : found
  const more = again(run.seed, pomp.combo), plan = feastPlan(pomp, more, paceOf() > 1 ? 1.25 : 1), { calm } = settings
  const dice = calm ? null : stage(), word = h('b', { class: 'jackpot-word', 'aria-hidden': 'true' }, [...`${pomp.name}!`].map((x, i) => h('i', { style: { '--i': i } }, x === ' ' ? '\u00a0' : x)))
  const says = `${pomp.name}! ${pomp.coins ? `Приз: ${coinsOf(pomp.coins)}${!pomp.amulets.length ? '' : raise ? ' и улучшение амулета' : ' и амулет на выбор'}.` : ''}`, prize = pomp.coins ? prizeOf(pomp, raise) : null
  const el = h('div', { class: `jackpot${pomp.big ? ' is-big' : ''}${more ? ' is-again' : ''}${calm ? ' is-still' : ''}`, role: 'status', 'aria-label': says }, h('div', { class: 'jackpot-dim' }), h('div', { class: 'jackpot-rays' }), dice ? dice.canvas : flat(pomp), h('div', { class: 'jackpot-flash' }), word, prize)
  const purse = place.getBoundingClientRect(), count = place.querySelector<HTMLElement>('b'), had = Number(count?.dataset.n ?? run.coins - pomp.coins), timers: number[] = [], flying = new Set<HTMLElement>()
  let landed = 0, stop = () => {}, finish = () => {}
  const after = (seconds: number, act: () => void) => { timers.push(window.setTimeout(act, seconds * 1000)) }
  const take = (n: number) => { if (count && n > landed) { landed = n; countTo(count, had + n, 120); place.classList.remove('up'); void place.offsetWidth; place.classList.add('up') } }
  el.style.setProperty('--px', `${purse.left + purse.width / 2}px`); el.style.setProperty('--py', `${purse.top + purse.height / 2}px`); el.style.setProperty('--long', `${plan.end}s`)
  place.classList.add('held')
  ;(document.querySelector('#ui') ?? document.body).append(el)

  const done = new Promise<void>((ok) => {
    finish = () => {
      finish = () => {}
      for (const t of timers) clearTimeout(t)
      for (const coin of flying) coin.remove()
      take(pomp.coins)
      place.classList.remove('held')
      tellFeast(null)
      el.classList.add('is-off')
      window.setTimeout(() => { stop(); if (dice) home.append(dice.canvas); el.remove(); dice?.fit() }, FADE)
      ok()
    }
  })
  if (calm) { el.classList.add('is-slam', 'is-prize'); take(pomp.coins); after(STILL[more ? 1 : 0] / 1000, () => finish()); return { done, skip: () => finish() } }

  tellFeast({ pomp, plan, again: more })
  if (dice) stop = dice.play(pomp, plan, more)
  after(plan.slam, () => el.classList.add('is-slam'))
  after(plan.prize, () => el.classList.add('is-prize'))
  plan.coins.forEach((t, i) => after(t, () => { const from = prize?.querySelectorAll('.jackpot-pile .glyph')[pomp.coins - 1 - i]; if (from) toss(from, purse, plan.fly * 1000, flying, () => take(i + 1)) }))
  after(plan.end, () => finish())
  return { done, skip: () => finish() }
}

/** Монета снимается со стопки и по дуге летит в запас. */
function toss(from: Element, to: DOMRect, ms: number, flying: Set<HTMLElement>, land: () => void) {
  const a = from.getBoundingClientRect(), coin = glyph('coin', 'jackpot-coin'), x = a.left + a.width / 2, y = a.top + a.height / 2, dx = to.left + to.width * 0.2 - x, dy = to.top + to.height / 2 - y
  from.classList.add('is-gone')
  Object.assign(coin.style, { left: `${x}px`, top: `${y}px`, width: `${a.width}px`, height: `${a.height}px` })
  document.body.append(coin)
  flying.add(coin)
  const move = coin.animate([{ transform: 'translate(-50%,-50%)' }, { transform: `translate(calc(-50% + ${dx * 0.34}px), calc(-50% + ${dy * 0.62}px)) scale(1.35) rotate(200deg)`, offset: 0.45 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.8) rotate(540deg)` }], { duration: ms, easing: 'cubic-bezier(.35,.1,.6,1)' })
  void move.finished.then(() => { coin.remove(); if (flying.delete(coin)) land() }, () => {})
}
