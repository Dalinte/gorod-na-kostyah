import * as THREE from 'three'
import { COMBOS } from '../content/index.ts'
import type { LaunchEvent, LaunchForecast, RunState } from '../core/types.ts'
import { h, num } from '../ui/dom.ts'
import type { Labels } from './labels.ts'
import type { Tally } from './ride.ts'

/** Табличка весов у казны: сумма, множитель, итог. До запуска показывает прогноз бледным. */
export class Scales implements Tally {
  /** Точка сцены, над которой висит табличка. */
  at: THREE.Vector3 | null = null
  private sum = 0
  private mult = 0
  private readonly combo = h('div', { class: 'scales-combo' })
  private readonly left = h('b', { class: 'scales-sum' })
  private readonly right = h('b', { class: 'scales-mult' })
  private readonly total = h('div', { class: 'scales-total' })
  private readonly el = h('div', { class: 'scales' }, this.combo, h('div', { class: 'scales-row' }, this.left, h('i', null, '×'), this.right), this.total)

  constructor(labels: Labels) { labels.pin(this.el, () => this.at) }

  hide() { this.el.dataset.mode = 'off' }

  forecast(f: LaunchForecast) {
    this.el.dataset.mode = 'guess'
    this.write(f.sum, f.mult, COMBOS.find((c) => c.id === f.combo)?.name ?? '', f.total)
  }

  start(_run: RunState) {
    this.sum = 0; this.mult = 0
    this.el.dataset.mode = 'live'
    this.write(0, null, '', null)
  }
  arrive(e: Extract<LaunchEvent, { e: 'arrive' }>, skipped: boolean) {
    this.sum += e.points
    this.left.textContent = num(this.sum)
    if (!skipped) this.beat(this.left)
  }
  gather(e: Extract<LaunchEvent, { e: 'treasury' }>, skipped: boolean) {
    this.mult = e.mult
    this.right.textContent = this.mult ? '+' + num(this.mult) : ''
    if (!skipped) this.beat(this.right)
  }
  count(e: LaunchEvent, skipped: boolean) {
    if (e.e === 'combo') { this.write(e.sum, e.mult, COMBOS.find((c) => c.id === e.combo)?.name ?? '', null); if (!skipped) { this.beat(this.combo); this.beat(this.right) } }
    if (e.e === 'scoreStep') { this.left.textContent = num(e.sum); this.right.textContent = short(e.mult); if (!skipped) this.beat(this.right) }
    if (e.e === 'total') { this.write(e.sum, e.mult, this.combo.textContent!, e.total); if (!skipped) this.beat(this.total) }
  }

  private write(sum: number, mult: number | null, combo: string, total: number | null) {
    this.left.textContent = num(sum)
    this.right.textContent = mult === null ? '' : short(mult)
    this.combo.textContent = combo
    this.total.textContent = total === null ? '' : num(total)
  }
  private beat(el: HTMLElement) { el.getAnimations().forEach((a) => a.cancel()); el.animate([{ scale: 1.35 }, { scale: 1 }], { duration: 260, easing: 'cubic-bezier(.2,1.4,.4,1)' }) }
}
const short = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
