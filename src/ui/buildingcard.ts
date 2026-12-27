import type { App, AppEvents, Scene } from '../app/contract.ts'
import type { Building } from '../core/types.ts'
import { RUN } from '../content/index.ts'
import { faceTip, houseFace } from './card.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import { building } from './look.ts'
import { closePop, showPop } from './pop.ts'
import { numAt } from './num.ts'
import { hideTip, onTipsWake, showTip, type Place } from './tip.ts'

/** Счётчики «каждый n-й»: сколько проездов уже было. Видно, скоро ли сработает. */
function counters(b: Building): HTMLElement[] {
  const def = building(b.def)
  return def.effects.flatMap((effect, i) => {
    const nth = effect.if?.nth, of = nth === undefined ? 0 : typeof nth === 'number' ? nth : numAt(def.num, nth, b.level), now = of ? (b.counters[i] ?? 0) % of : 0
    return of > 1 ? [h('p', { class: 'tip-count', role: 'img', 'aria-label': `Проездов ${now} из ${of}` }, Array.from({ length: of }, (_, k) => h('i', { class: k < now ? 'on' : '' })))] : []
  })
}

/** Столько мышь стоит на доме, прежде чем откроется подсказка. Кто целится в клетку дороги рядом, тому она не нужна. */
const REST = 400

/** Подсказка дома под мышью и карточка с действиями по щелчку. */
export class BuildingCard {
  private readonly app: App
  private readonly scene: Scene

  constructor(app: App, scene: Scene) {
    this.app = app
    this.scene = scene
    let last: AppEvents['hover'] = null, timer = 0
    const show = (what: AppEvents['hover']) => {
      last = what
      clearTimeout(timer)
      // Дом подсветила бирка кубика: о нём рассказывает сама бирка.
      if (document.querySelector('.tag.turned:hover')) return
      hideTip(this)
      if (what && 'building' in what) timer = window.setTimeout(() => {
        const b = this.find(what.building), place = b && this.scene.place({ building: b.id })
        if (b && place && app.hand.kind === 'empty') this.tip(b, place)
      }, REST)
    }
    app.on('hover', show)
    onTipsWake(() => { if (last) show(last) })
    app.on('pick', ({ building }) => this.open(building))
  }

  private find(id: number) { return this.app.run?.board.buildings.find((b) => b.id === id) ?? null }

  private tip(b: Building, place: Place) {
    const closed = this.app.run?.closedBuilding === b.id
    showTip(faceTip(houseFace(b.def, b.level, undefined, false, this.app.run), { body: () => h('div', null, counters(b), closed && h('p', null, h('b', null, 'В этом ходу здание закрыто.'))) }), place, this)
  }

  private open(id: number) {
    const b = this.find(id), run = this.app.run, place = this.scene.place({ building: id })
    // В уроке дома стоят там, где поставлены.
    if (!b || !run || !place || this.app.busy || run.phase !== 'build' || run.lesson) return
    showPop(place, id, h('h3', null, building(b.def).name),
      h('div', { class: 'slip-row' },
        h('button', { class: 'patch', type: 'button', disabled: run.coins < RUN.moveBuildingCoins, onclick: () => { closePop(); this.app.hold({ kind: 'building', building: id }) } }, 'Перенести', h('span', { class: 'pays' }, `−${RUN.moveBuildingCoins}`, glyph('coin'))),
        h('button', { class: 'patch', type: 'button', onclick: () => { closePop(); this.app.send({ type: 'razeBuilding', building: id }) } }, 'Снести', h('span', { class: 'pays' }, `+${RUN.razeCoins}`, glyph('coin')))))
  }
}
