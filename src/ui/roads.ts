import type { App } from '../app/contract.ts'
import type { Reward, RunState } from '../core/types.ts'
import { BASE_RULES } from '../content/index.ts'
import { chooseBuilding } from './choose.ts'
import { dieFigure } from './dieart.ts'
import { h, num, plural } from './dom.ts'
import { fly, type Spots } from './fly.ts'
import { RARITY_HE, amulet, amuletArt, dieKind, land, road, roadSign, stand } from './look.ts'
import { placeOf } from './offers.ts'
import type { Screens } from './screens.ts'
import { describe } from './text.ts'
import { tip } from './tip.ts'

const COUNT = ['', 'одного такого запуска', 'двух таких запусков', 'трёх таких запусков'] as const
/** Сколько таких запусков уйдёт на эту дань. Больше трёх: город надо успеть усилить. */
function need(tribute: number, worth: number): HTMLElement {
  const n = Math.max(1, Math.ceil(tribute / worth)), hard = n > BASE_RULES.launches
  return h('span', { class: `sign-need${hard ? ' hard' : ''}` }, hard ? `Нужно ${n} ${plural(n, 'такой запуск', 'таких запуска', 'таких запусков')}, а будет три` : `Хватит ${COUNT[n]}`)
}

/** Развилка: вывески висят на балке, под каждой бирка с данью и наградой. */
export class Roads {
  readonly el: HTMLElement
  private readonly app: App
  private readonly row = h('div', { class: 'signs' })
  private readonly lead = h('p', { class: 'lead' })

  constructor(app: App) {
    this.app = app
    this.el = h('section', { class: 'roads place-screen', 'aria-label': 'Развилка' }, h('div', { class: 'headline' }, h('h1', null, 'Какой дорогой пойдёшь?'), this.lead), h('div', { class: 'beam' }), this.row)
  }

  update(run: RunState) {
    const next = Math.min(run.round + 1, land(run.land).tributes.length)
    // Без этого числа дань не с чем сравнить, и смелая дорога похожа на лотерею.
    const worth = this.app.rules().hideForecast ? 0 : this.app.worth()
    this.lead.replaceChildren(`Впереди раунд ${next}.`, ...(worth ? [' Прошлый бросок сейчас принёс бы ', h('b', null, num(worth)), '.'] : []))
    this.row.replaceChildren(...(run.roads ?? []).map((id, i) => {
      const def = road(id)
      return h('button', { class: 'sign', type: 'button', style: { '--i': i }, onclick: () => this.app.send({ type: 'chooseRoad', index: i }) },
        roadSign(id), h('span', { class: 'sheet sign-tag' }, h('span', { class: 'card-name' }, def.name),
          // Сама дань крупно: проценты ничего не говорят, пока не знаешь, от чего их считать.
          h('span', { class: 'sign-tribute' }, 'Дань ', h('b', null, num(this.app.tribute(next, id)))), worth > 0 && need(this.app.tribute(next, id), worth), h('span', { class: 'sign-was' }, `В этом раунде была ${num(run.tribute)}`),
          h('span', { class: 'card-text' }, def.text.match(/В награду.*/)?.[0] ?? 'Награды не будет.')), h('kbd', null, String(i + 1)))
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
      h('button', { class: 'patch', type: 'button', onclick: () => this.app.send({ type: 'takeReward' }) }, 'Отказаться от награды'))
  }

  update(run: RunState) {
    const reward = run.rewards[0]
    if (!reward) { this.shown = null; return }
    if (reward === this.shown) return
    this.shown = reward
    if (reward.kind === 'upgrade') {
      this.head.replaceChildren(h('h1', null, 'Зодчие поднимут одно здание'), h('p', { class: 'lead' }, 'Это награда за твою дорогу. Уровень останется до конца забега.'))
      this.row.replaceChildren(h('button', { class: 'plate', type: 'button', onclick: () => void this.upgrade() }, 'Выбрать здание'))
      return
    }
    const isAmulet = reward.kind === 'amulet'
    this.head.replaceChildren(h('h1', null, isAmulet ? 'Выбери амулет' : 'Выбери кубик'), h('p', { class: 'lead' }, isAmulet ? 'Он будет помогать до конца забега.' : `${placeOf(run, this.app.rules().trayMax)} и останется до конца забега.`))
    this.row.replaceChildren(...reward.options.map((id, i) => {
      const def = isAmulet ? amulet(id) : dieKind(id)
      const el = h('button', { class: 'gift', type: 'button', style: { '--i': i }, onclick: () => this.pick(i) },
        h('span', { class: 'gift-fig' }, stand(def.rarity), isAmulet ? amuletArt(id, 'fig') : dieFigure(id), h('span', { class: 'rank' }, RARITY_HE[def.rarity])),
        h('span', { class: 'sheet card-tag' }, h('span', { class: 'card-name' }, def.name), h('span', { class: 'card-text' }, describe(def))), h('kbd', null, String(i + 1)))
      tip(el, () => ({ about: def.text, text: isAmulet ? undefined : dieKind(id).tip, foot: 'Щёлкни, чтобы забрать.' }), 450)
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
    const building = await chooseBuilding(this.app, this.screens, { title: 'Какое здание поднять на уровень?', command: (building) => ({ type: 'takeReward', building }) })
    if (building !== null) this.app.send({ type: 'takeReward', building })
  }
}
