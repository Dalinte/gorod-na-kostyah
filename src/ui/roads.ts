import './roads.css'
import type { App } from '../app/contract.ts'
import type { Reward, RunState } from '../core/types.ts'
import { BASE_RULES } from '../content/index.ts'
import { amuletFace, cardTag, cardTip, dieFace } from './card.ts'
import { chooseBuilding } from './choose.ts'
import { h, num } from './dom.ts'
import { fly, type Spots } from './fly.ts'
import { glyph, roadFormula } from './glyph.ts'
import { land, road, roadSign, stand, token } from './look.ts'
import type { Screens } from './screens.ts'
import { tip } from './tip.ts'

/** Сколько таких ходов уйдёт на эту цель: три места раунда, как на полосе пути, занятые горят. Больше, чем их в раунде: город надо успеть усилить. */
function need(goal: number, worth: number): HTMLElement {
  const n = Math.max(1, Math.ceil(goal / worth)), hard = n > BASE_RULES.launches
  return h('span', { class: `sign-need${hard ? ' hard' : ''}`, role: 'img', 'aria-label': hard ? 'Трёх таких ходов не хватит' : `Ходов нужно: ${n}` },
    Array.from({ length: BASE_RULES.launches }, (_, i) => token('die', i < n ? 'on' : 'off')), hard && h('b', null, 'и ещё'))
}

/** Развилка: вывески висят на балке, под каждой бирка с целью и наградой. */
export class Roads {
  readonly el: HTMLElement
  private readonly app: App
  private readonly row = h('div', { class: 'signs' })
  private readonly lead = h('p', { class: 'lead' })

  constructor(app: App) {
    this.app = app
    this.el = h('section', { class: 'roads place-screen', 'aria-label': 'Развилка' }, h('div', { class: 'headline' }, h('h1', null, 'Выбери путь'), this.lead), h('div', { class: 'beam' }), this.row)
  }

  update(run: RunState) {
    const next = Math.min(run.round + 1, land(run.land).tributes.length)
    // Без этого числа цель не с чем сравнить, и смелый путь похож на лотерею.
    const worth = this.app.rules().hideForecast ? 0 : this.app.worth()
    this.lead.replaceChildren(`Раунд ${next}.`, ...(worth ? [' Прошлый бросок сейчас даст ', h('b', null, num(worth)), glyph('points')] : []))
    this.row.replaceChildren(...(run.roads ?? []).map((id, i) => {
      const def = road(id)
      return h('button', { class: 'sign', type: 'button', style: { '--i': i }, onclick: () => this.app.send({ type: 'chooseRoad', index: i }) },
        roadSign(id), h('span', { class: 'sheet sign-tag' }, h('span', { class: 'card-name' }, def.name), h('span', { class: 'card-row' }, roadFormula(def)),
          // Сама цель крупно: проценты ничего не говорят, пока не знаешь, от чего их считать.
          h('span', { class: 'sign-goal' }, h('b', null, num(this.app.tribute(next, id))), worth > 0 && need(this.app.tribute(next, id), worth)),
          h('span', { class: 'card-text' }, def.text)), h('kbd', null, String(i + 1)))
    }))
  }
  pick(i: number) { if (this.app.run?.roads?.[i]) this.app.send({ type: 'chooseRoad', index: i }) }
}

/** Награда: шкатулка с тремя вещами. Берут одну или уходят ни с чем. */
export class RewardBox {
  readonly el: HTMLElement
  private readonly app: App
  private readonly screens: Screens
  private readonly spots: Spots
  private readonly head = h('div', { class: 'headline' })
  private readonly row = h('div', { class: 'gifts' })
  private shown: Reward | null = null

  constructor(app: App, screens: Screens, spots: Spots) {
    this.app = app
    this.screens = screens
    this.spots = spots
    this.el = h('section', { class: 'reward place-screen', 'aria-label': 'Награда' }, this.head, this.row,
      h('button', { class: 'patch', type: 'button', onclick: () => this.app.send({ type: 'takeReward' }) }, 'Не брать'))
  }

  update(run: RunState) {
    const reward = run.rewards[0]
    if (!reward) { this.shown = null; return }
    if (reward === this.shown) return
    this.shown = reward
    if (reward.kind === 'upgrade') {
      this.head.replaceChildren(h('h1', null, 'Подними один дом на уровень'))
      this.row.replaceChildren(h('button', { class: 'plate', type: 'button', onclick: () => void this.upgrade() }, 'Выбрать дом'))
      return
    }
    const isAmulet = reward.kind === 'amulet'
    this.head.replaceChildren(h('h1', null, isAmulet ? 'Выбери амулет' : 'Выбери кубик'), h('p', { class: 'lead' }, 'Он останется до конца забега.'))
    this.row.replaceChildren(...reward.options.map((id, i) => {
      const face = isAmulet ? amuletFace(id) : dieFace(id, false, run.dice.length >= this.app.rules().trayMax)
      const el = h('button', { class: 'gift', type: 'button', 'aria-label': face.name, style: { '--i': i }, onclick: () => this.pick(i) },
        h('span', { class: 'gift-fig' }, stand(face.rarity), face.figure()), cardTag(face), h('kbd', null, String(i + 1)))
      tip(el, () => cardTip(face), 300)
      return el
    }))
  }
  pick(i: number) {
    const r = this.app.run?.rewards[0]
    if (!r || r.kind === 'upgrade' || !r.options[i]) return
    const art = this.row.children[i]?.querySelector('.fig') ?? null, from = art?.getBoundingClientRect()
    if (this.app.send({ type: 'takeReward', option: i }) && r.kind === 'amulet') fly(art, from, this.spots.hooks())
  }
  private async upgrade() {
    const building = await chooseBuilding(this.app, this.screens, { title: 'Какой дом поднять?', command: (building) => ({ type: 'takeReward', building }) })
    if (building !== null) this.app.send({ type: 'takeReward', building })
  }
}
