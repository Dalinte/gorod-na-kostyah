import type { App, AppEvents, Scene } from '../app/contract.ts'
import type { Building, NumTable } from '../core/types.ts'
import { RUN } from '../content/index.ts'
import { h } from './dom.ts'
import { RARITY, building, guild } from './look.ts'
import { closePop, showPop } from './pop.ts'
import { numAt } from './num.ts'
import { coinsFor, describe, fill } from './text.ts'
import { hideTip, onTipsWake, showTip, type Place } from './tip.ts'

/** Счётчики «каждый n-й»: сколько проездов уже было. */
function counters(b: Building): string[] {
  const def = building(b.def), table: NumTable = def.num
  return def.effects.flatMap((effect, i) => {
    const nth = effect.if?.nth
    if (nth === undefined) return []
    const of = typeof nth === 'number' ? nth : numAt(table, nth, b.level)
    return of > 1 ? [`Проездов: ${(b.counters[i] ?? 0) % of} из ${of}`] : []
  })
}

/** Подсказка здания под мышью и карточка с действиями по щелчку. */
export class BuildingCard {
  private readonly app: App
  private readonly scene: Scene

  constructor(app: App, scene: Scene) {
    this.app = app
    this.scene = scene
    let last: AppEvents['hover'] = null
    const show = (what: AppEvents['hover']) => {
      last = what
      // Дом подсветила бирка кубика: о нём рассказывает сама бирка.
      if (document.querySelector('.tag.turned:hover')) return
      const b = what && 'building' in what ? this.find(what.building) : null, place = b && this.scene.place({ building: b.id })
      if (b && place && app.hand.kind === 'empty') this.tip(b, place)
      else hideTip(this)
    }
    app.on('hover', show)
    onTipsWake(() => { if (last) show(last) })
    app.on('pick', ({ building }) => this.open(building))
  }

  private find(id: number) { return this.app.run?.board.buildings.find((b) => b.id === id) ?? null }

  private tip(b: Building, place: Place) {
    const def = building(b.def), closed = this.app.run?.closedBuilding === b.id
    showTip({
      title: def.name,
      body: () => h('div', null,
        h('p', { class: 'kind' }, `${def.guild ? guild(def.guild).name : 'Общее здание'}. ${RARITY[def.rarity]}, ${b.level}-й уровень`),
        h('p', null, describe(def, b.level)), counters(b).map((c) => h('p', { class: 'kind' }, c)), closed && h('p', null, h('b', null, 'Забастовка: в этом запуске здание закрыто.'))),
      about: fill(def, b.level), foot: this.app.busy || this.app.run?.phase !== 'build' ? undefined : 'Щёлкни, чтобы перенести или снести.',
    }, place, this)
  }

  private open(id: number) {
    const b = this.find(id), run = this.app.run, place = this.scene.place({ building: id })
    if (!b || !run || !place || this.app.busy || run.phase !== 'build') return
    const def = building(b.def)
    showPop(place, id, h('h3', null, `${def.name}, ${b.level}-й уровень`), h('p', null, describe(def, b.level)),
      h('div', { class: 'slip-row' },
        h('button', { class: 'patch', type: 'button', disabled: run.coins < RUN.moveBuildingCoins, onclick: () => { closePop(); this.app.hold({ kind: 'building', building: id }) } }, `Перенести за ${coinsFor(RUN.moveBuildingCoins)}`),
        h('button', { class: 'patch', type: 'button', onclick: () => { closePop(); this.app.send({ type: 'razeBuilding', building: id }) } }, `Снести и вернуть ${coinsFor(RUN.razeCoins)}`)))
  }
}
