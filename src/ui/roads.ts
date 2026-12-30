import './roads.css'
import type { App } from '../app/contract.ts'
import { ROAD_LEVELS, RUN } from '../content/index.ts'
import { hooksFull, roadPct } from '../core/index.ts'
import type { Reward, RoadDef, RunState } from '../core/types.ts'
import { NTH } from './berths.ts'
import { amuletFace, cardTag, cardTip, dieFace } from './card.ts'
import { amuletList, charmGain, houseList } from './choose.ts'
import { h, num, plural } from './dom.ts'
import { fly, type Spots } from './fly.ts'
import { glyph, roadFormula } from './glyph.ts'
import { GOAL } from './income.ts'
import { planner, usualWith, WITH, type Need } from './ladder.ts'
import { combo, land, pip, road, roadSign, stand, token, trial } from './look.ts'
import { berthOf } from './lying.ts'
import { coinsFor } from './text.ts'
import { tip } from './tip.ts'

/**
 * Сколько ходов уйдёт на цель: места раунда, как на полосе пути, нужные горят. Рядом сказано, с какой комбинацией их хватит.
 * Обычного хода мало: называем самую лёгкую из тех, с которыми раунд собирается. Мало и Покера: город пора усилить.
 */
function needed({ turns, all, combo }: Need, usual: string): HTMLElement {
  const how = combo ? WITH[combo]! : 'усиль город', many = `${turns} ${plural(turns, 'ход', 'хода', 'ходов')}`
  const el = h('span', { class: `sign-need${!combo ? ' hard' : how !== usual ? ' more' : ''}`, role: 'img', 'aria-label': combo ? `Нужно ${many} ${how}` : 'Не хватит и сильной комбинации: усиль город' },
    h('span', { class: 'sign-turns' }, Array.from({ length: all }, (_, i) => token('die', i < turns ? 'on' : 'off'))), h('b', null, how))
  tip(el, () => (combo ? { title: `${many} ${how}`, text: 'Столько нужно на эту цель.' } : { title: 'Усиль город', text: 'Сейчас не хватит и сильной комбинации.' }))
  return el
}

/** Что дадут за цель этому игроку. Мест для амулета нет, и вместо нового он улучшит один из своих, а когда улучшены все, получит монеты. */
function giftOf(def: RoadDef, run: RunState): { text: string; row: HTMLElement } {
  const { reward } = def, coins = reward.coins ?? 0
  if (!reward.amulets || !hooksFull(run)) return { text: def.text, row: roadFormula(def) }
  if (run.amulets.every((a) => a.level)) { const all = coins + RUN.amuletCoins; return { text: `Ты получишь ${coinsFor(all)}.`, row: roadFormula({ ...def, reward: { coins: all } }) } }
  return { text: `Ты улучшишь один амулет. Ещё получишь ${coinsFor(coins)}.`, row: roadFormula(def, true) }
}

/** На сколько цель ниже или выше обычной. Большую прибавку проще понять разами. */
const higher = (pct: number) => (pct === 100 ? 'Цель вдвое выше' : pct > 100 ? `Цель выше в ${String(1 + pct / 100).replace('.', ',')} раза` : `Цель ${pct < 0 ? 'ниже' : 'выше'} на ${Math.abs(pct)}%`)

/** Развилка: три цели висят на балке, лёгкая, средняя и сложная. Под каждой бирка: сама цель, на сколько она выше, сколько ходов уйдёт и награда словами. */
export class Roads {
  readonly el: HTMLElement
  private readonly app: App
  private readonly row = h('div', { class: 'signs' })
  private readonly lead = h('p', { class: 'lead' })

  constructor(app: App) {
    this.app = app
    this.el = h('section', { class: 'roads place-screen', 'aria-label': 'Развилка' }, h('div', { class: 'headline' }, h('h1', null, 'Выбери цель'), this.lead), h('div', { class: 'beam' }), this.row)
  }

  update(run: RunState) {
    const next = Math.min(run.round + 1, land(run.land).tributes.length)
    // Без этого числа цель не с чем сравнить, и смелый путь похож на лотерею.
    const worth = this.app.rules().hideForecast ? 0 : this.app.worth(), usual = usualWith(run), plan = worth ? planner(run, worth) : null
    this.lead.replaceChildren(`Раунд ${next}.`, ...(worth ? [` Ход ${usual} приносит `, h('b', null, num(worth)), glyph('points')] : []))
    this.row.replaceChildren(...(run.roads ?? []).map((id, i) => {
      const def = road(id), { name } = ROAD_LEVELS[def.level], goal = this.app.tribute(next, id), gift = Object.keys(def.reward).length > 0, { text, row } = giftOf(def, run)
      return h('button', { class: `sign ${def.level}`, type: 'button', style: { '--i': i }, onclick: () => this.app.send({ type: 'chooseRoad', index: i }) },
        roadSign(id), h('span', { class: 'sheet sign-tag' }, h('span', { class: 'card-name' }, name),
          // Сама цель крупно: проценты ничего не говорят, пока не знаешь, от чего их считать.
          h('b', { class: 'sign-goal' }, token('flag'), num(goal)), h('span', { class: 'sign-up' }, higher(roadPct(id, next))), plan && needed(plan(goal), usual),
          // Награда названа словом: игрок видел значки и не понимал, что это плата за цель повыше.
          h('span', { class: 'sign-gift' }, gift && h('span', { class: 'card-row' }, h('b', null, 'Награда:'), row), h('span', { class: 'card-text' }, gift ? text[0]!.toLowerCase() + text.slice(1) : text))))
    }))
  }
  pick(i: number) { if (this.app.run?.roads?.[i]) this.app.send({ type: 'chooseRoad', index: i }) }
}

/** Награда: шкатулка с тремя вещами. Берут одну или уходят ни с чем. Амулет, которому нет места, превращается в улучшение своего. */
export class RewardBox {
  readonly el: HTMLElement
  private readonly app: App
  private readonly spots: Spots
  private readonly head = h('div', { class: 'headline' })
  private readonly row = h('div', { class: 'gifts' })
  /** Дома или амулеты, один из которых поднимут: они лежат прямо здесь, без отдельной кнопки. */
  private readonly homes = h('div', { class: 'reward-homes' })
  private shown: Reward | null = null

  constructor(app: App, spots: Spots) {
    this.app = app
    this.spots = spots
    this.el = h('section', { class: 'reward place-screen', 'aria-label': 'Награда' }, this.head, this.row, this.homes,
      h('button', { class: 'patch', type: 'button', onclick: () => this.app.send({ type: 'takeReward' }) }, 'Не брать'))
  }

  /** За что награда: в лавке игрок уже не помнит, какую цель собрал. */
  private why(run: RunState): string {
    const why = run.rewards[0]?.why, trialId = run.trials[0]
    return why === 'road' && run.road ? `Награда за ${GOAL[road(run.road).level]} цель. ` : why === 'trial' && trialId ? `Награда за испытание «${trial(trialId).name}». ` : ''
  }

  update(run: RunState) {
    const reward = run.rewards[0]
    if (!reward) { this.shown = null; return }
    if (reward === this.shown) return
    this.shown = reward
    const charms = this.charms(run), prize = reward.kind === 'amulet' && reward.combo ? combo(reward.combo) : null
    this.el.classList.toggle('upgrade', reward.kind === 'upgrade' || charms)
    // Приз за редкую комбинацию называет её той же золотой надписью, что и праздник.
    this.el.classList.toggle('prized', !!prize)
    const gold = prize ? h('p', { class: 'prize-for' }, h('span', { class: 'combo-dice' }, prize.sample.map((p) => pip(p))), h('b', null, `Приз за ${prize.name}`)) : ''
    if (reward.kind === 'upgrade' || charms) {
      const { lead, list } = charms ? amuletList(this.app, { raise: true, command: (amulet) => ({ type: 'takeReward', amulet }) }, (amulet) => { this.app.send({ type: 'takeReward', amulet }) })
        : houseList(this.app, { command: (building) => ({ type: 'takeReward', building }) }, (building) => { this.app.send({ type: 'takeReward', building }) })
      this.head.replaceChildren(gold, h('h1', null, charms ? 'Улучши один амулет' : 'Улучши одно здание на уровень'), h('p', { class: 'lead' }, ...(charms ? [`${this.why(run)}Места для нового нет.`, h('br'), lead] : [this.why(run) + lead])))
      this.row.replaceChildren()
      this.homes.replaceChildren(list)
      return
    }
    this.homes.replaceChildren()
    const isAmulet = reward.kind === 'amulet', gains = reward.options.map((id, option) => (isAmulet ? charmGain(this.app, id, { type: 'takeReward', option }) : null)), { trayMax } = this.app.rules(), berth = berthOf(run, trayMax, true).kind
    this.head.replaceChildren(gold, h('h1', null, isAmulet ? 'Выбери амулет' : 'Выбери кубик'), h('p', { class: 'lead' }, this.why(run), isAmulet ? 'Он останется до конца игры.' : berth === 'full' ? 'Лоток полон: он ляжет вместо одного из твоих.' : `Он ляжет ${berth === 'instead' ? 'вместо одного костяного' : `в лоток ${NTH[run.dice.length]}`} и останется до конца игры.`,
      // Второй строкой: одна длинная заходила бы под амулеты, что висят справа.
      ...(gains.some(Boolean) ? [h('br'), `Зелёным написано, сколько прибавит ход ${usualWith(run)}.`] : [])))
    this.row.replaceChildren(...reward.options.map((id, i) => {
      const face = isAmulet ? amuletFace(id) : dieFace(id, false, { run, trayMax, reward: true })
      const el = h('button', { class: 'gift', type: 'button', 'aria-label': face.name, style: { '--i': i }, onclick: () => this.pick(i) },
        h('span', { class: 'gift-fig' }, stand(face.rarity), face.figure()), cardTag(face, 'card-tag', gains[i] && h('span', { class: 'gift-foot' }, gains[i])))
      tip(el, () => cardTip(face), 300)
      return el
    }))
  }
  /** Новый амулет вешать некуда: эта награда улучшит один из своих. */
  private charms(run: RunState) { return run.rewards[0]?.kind === 'amulet' && hooksFull(run) }
  pick(i: number) {
    const run = this.app.run, r = run?.rewards[0]
    if (!run || !r) return
    if (r.kind === 'upgrade' || this.charms(run)) { this.homes.querySelectorAll<HTMLElement>('.pick-house:not(:disabled)')[i]?.click(); return }
    if (!r.options[i]) return
    const art = this.row.children[i]?.querySelector('.fig') ?? null, from = art?.getBoundingClientRect()
    if (this.app.send({ type: 'takeReward', option: i }) && r.kind === 'amulet') fly(art, from, this.spots.hooks())
  }
}
