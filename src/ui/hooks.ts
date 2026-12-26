import type { App } from '../app/contract.ts'
import type { LaunchEvent, RunState } from '../core/types.ts'
import { PRICES } from '../content/index.ts'
import { h, num } from './dom.ts'
import { dragRow, moved } from './drag.ts'
import { RARITY_HE, amulet, amuletArt, prop } from './look.ts'
import { closePop, popOwner, showPop } from './pop.ts'
import { coinsFor, fill } from './text.ts'
import { hideTip, tip } from './tip.ts'

/** Рейка с крючками: казна читает амулеты слева направо, поэтому их порядок меняют мышью. */
export class Hooks {
  readonly el: HTMLElement
  private readonly app: App
  private readonly row = h('div', { class: 'hooks-row' })
  private key = ''
  private charms: HTMLElement[] = []
  private dragging = false

  constructor(app: App) {
    this.app = app
    this.el = h('section', { class: 'hooks', 'aria-label': 'Амулеты' }, h('div', { class: 'rail' }), this.row)
  }

  /** Куда прилетит новый амулет: последний занятый крючок. */
  get newest(): Element { return this.charms.at(-1) ?? this.el }

  update(run: RunState) {
    const places = Math.max(this.app.rules().hooks, run.amulets.length), key = JSON.stringify([places, run.amulets])
    if (key === this.key) return
    const before = this.key ? new Set(this.charms.map((c) => c.dataset.id)) : null
    this.key = key
    this.el.style.setProperty('--n', String(places))
    this.charms = []
    this.row.replaceChildren(...Array.from({ length: places }, (_, i) => {
      const own = run.amulets[i]
      if (!own) {
        const empty = h('div', { class: 'hook' }, prop('hook'))
        tip(empty, () => ({ title: 'Свободный крючок', text: 'Амулеты продаёт лавка, их же дают за испытания. Казна читает их слева направо.' }))
        return empty
      }
      const def = amulet(own.id), badge = own.charge || own.counters?.find((n) => n > 0)
      const charm = h('button', { class: `charm${before && !before.has(own.id) ? ' fresh' : ''}`, type: 'button', 'data-id': own.id, 'aria-label': `${def.name}. ${i + 1}-й слева` }, amuletArt(own.id), badge ? h('b', { class: 'badge' }, num(badge)) : null)
      this.charms.push(charm)
      tip(charm, () => (this.dragging || popOwner() === charm ? null : { title: def.name, text: fill(def), foot: `${RARITY_HE[def.rarity]} амулет. Перетащи, чтобы поменять порядок. Щёлкни, чтобы продать.` }))
      dragRow(charm, () => i, {
        count: () => run.amulets.length,
        center: (k) => { const r = this.row.children[k]!.getBoundingClientRect(); return r.left + r.width / 2 },
        ready: () => !this.app.busy,
        click: () => this.offerSale(charm, i),
        start: () => { hideTip(); closePop(); this.dragging = true; charm.classList.add('held') },
        move: (from, dx, dy, to) => {
          charm.style.transform = `translate(${dx}px, ${Math.max(-20, Math.min(60, dy))}px) rotate(${Math.max(-14, Math.min(14, dx * 0.05))}deg)`
          const step = this.row.children[1] ? (this.row.children[1] as HTMLElement).offsetLeft - (this.row.children[0] as HTMLElement).offsetLeft : 0
          this.charms.forEach((c, k) => { if (k !== from) c.style.transform = k > from && k <= to ? `translateX(${-step}px)` : k < from && k >= to ? `translateX(${step}px)` : '' })
        },
        end: (from, to) => {
          this.dragging = false
          charm.classList.remove('held')
          for (const c of this.charms) c.style.transform = ''
          if (from !== to) this.app.send({ type: 'orderAmulets', order: moved(run.amulets.map((_, k) => k), from, to) })
        },
      })
      return h('div', { class: 'hook full' }, prop('hook'), charm)
    }))
  }

  /** Амулет вздрагивает в тот миг, когда подействовал. */
  beat(event: LaunchEvent, skipped: boolean) {
    if (skipped || !('source' in event) || event.source.by !== 'amulet') return
    const charm = this.charms[event.source.index]
    if (!charm) return
    const big = event.e === 'scoreStep'
    charm.classList.remove('jolt', 'swing'); void charm.offsetWidth; charm.classList.add(big ? 'jolt' : 'swing')
  }

  private offerSale(charm: HTMLElement, index: number) {
    if (popOwner() === charm) { closePop(); return }
    if (this.app.busy) return
    const own = this.app.run!.amulets[index]!, def = amulet(own.id), gain = Math.floor(PRICES.amulet[def.rarity] * PRICES.sellShare)
    showPop(charm.getBoundingClientRect(), charm, h('h3', null, def.name), h('p', null, 'Крючок освободится, амулет не вернуть.'),
      h('button', { class: 'patch', type: 'button', onclick: () => { closePop(); this.app.send({ type: 'sellAmulet', index }) } }, `Продать за ${coinsFor(gain)}`))
  }
}
