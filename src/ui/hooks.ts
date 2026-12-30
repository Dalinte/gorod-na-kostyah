import type { App } from '../app/contract.ts'
import type { LaunchEvent, RunState } from '../core/types.ts'
import { amuletFace, faceTip } from './card.ts'
import { h, num } from './dom.ts'
import { glyph } from './glyph.ts'
import { dragRow, moved } from './drag.ts'
import { amulet, amuletArt, prop } from './look.ts'
import { closePop } from './pop.ts'
import { hideTip, tip } from './tip.ts'

/** Рейка с амулетами: казна читает амулеты слева направо, поэтому их порядок меняют мышью. На улучшенном золотые уголки, как у зданий. */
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

  /** Куда прилетит новый амулет: место, которое он только что занял. */
  get newest(): Element { return this.charms.find((c) => c.classList.contains('fresh')) ?? this.charms.at(-1) ?? this.el }

  /** `slept`: амулеты, которые в проигранном ходу урока ничего не дали. На них, как и под зданиями, стоит красный ноль. */
  update(run: RunState, slept: ReadonlySet<string>) {
    const places = Math.max(this.app.rules().hooks, run.amulets.length), key = JSON.stringify([places, run.amulets, [...slept]])
    if (key === this.key) return
    const before = this.key ? new Set(this.charms.map((c) => c.dataset.key)) : null
    this.key = key
    this.el.style.setProperty('--n', String(places))
    this.charms = []
    this.row.replaceChildren(...Array.from({ length: places }, (_, i) => {
      const own = run.amulets[i]
      if (!own) {
        const empty = h('div', { class: 'hook' }, prop('hook'))
        tip(empty, () => ({ title: 'Место для амулета', text: 'Амулеты продаёт лавка.' }))
        return empty
      }
      const def = amulet(own.id), badge = own.charge || own.counters?.find((n) => n > 0), id = `${own.id}${own.level ?? ''}`
      const charm = h('button', { class: `charm${before && !before.has(id) ? ' fresh' : ''}`, type: 'button', 'data-id': own.id, 'data-key': id, 'aria-label': `${def.name}${own.level ? ', улучшен' : ''}. ${i + 1}-й слева` },
        amuletArt(own.id), own.level && h('i', { class: 'charm-up' }, glyph('level')), slept.has(own.id) ? h('b', { class: 'badge none' }, '0') : badge ? h('b', { class: 'badge' }, num(badge)) : null)
      this.charms.push(charm)
      tip(charm, () => (this.dragging ? null : faceTip(amuletFace(own.id, false, own.level), run.amulets.length > 1 ? { foot: 'Перетащи, чтобы поменять порядок.' } : undefined)))
      dragRow(charm, () => i, {
        count: () => run.amulets.length,
        center: (k) => { const r = this.row.children[k]!.getBoundingClientRect(); return r.left + r.width / 2 },
        ready: () => !this.app.busy,
        click: () => {},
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
}
