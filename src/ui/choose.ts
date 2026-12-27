import './choose.css'
import type { App } from '../app/contract.ts'
import type { Building, BuildPreview, Command, Die, EngraveChoice, Level, Pips, RunState } from '../core/types.ts'
import { SERVICES } from '../content/index.ts'
import { cardTag, cardTip, houseFace, lift } from './card.ts'
import { dieFigure } from './dieart.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import { usualWith } from './ladder.ts'
import { building, dieKind, hasFeature, pip, stand } from './look.ts'
import type { Screens } from './screens.ts'
import { amount } from './text.ts'
import { tip } from './tip.ts'
import { dieTip, lying } from './tray.ts'

// Выбор предмета поверх экрана: дом для Зодчего, кубик для Скупщика и для замены, грань для Гравёра.

interface Ask<T> { title: string; text?: string; build: (done: (value: T) => void) => Node; wide?: boolean }

function ask<T>(screens: Screens, o: Ask<T>): Promise<T | null> {
  return new Promise((resolve) => {
    let value: T | null = null
    const done = (v: T) => { value = v; screens.close(el) }
    const el = h('div', { class: 'veil' }, h('div', { class: `board chooser${o.wide ? ' wide' : ''}` },
      h('h2', null, o.title), o.text && h('p', { class: 'lead' }, o.text), o.build(done),
      h('button', { class: 'patch', type: 'button', onclick: () => screens.close(el) }, 'Передумать')))
    el.addEventListener('pointerdown', (e) => { if (e.target === el) screens.close(el) })
    screens.show(el, { onClose: () => resolve(value) })
  })
}

/** Сколько клеток дороги касается дома: столько раз мимо него проедет каждый кубик. */
export const passesOf = (run: RunState, b: Building) => new Set(run.board.streets.flatMap((s) => s.cells).filter((c) => Math.abs(c[0] - b.cell[0]) + Math.abs(c[1] - b.cell[1]) === 1).map(String)).size

/** Главное, что изменит надстройка: очки обычного хода, а если их нет, монеты или очки навсегда. Нуля не пишем. */
function gainOf(p: BuildPreview | undefined): HTMLElement | null {
  if (!p?.ok) return null
  const stars = p.after - p.before, [n, sign] = stars ? [stars, 'points' as const] : p.coins ? [p.coins, 'coin' as const] : [p.forever ?? 0, 'forever' as const]
  return n ? h('b', { class: `pick-gain${n < 0 ? ' bad' : ''}` }, `${n < 0 ? '−' : '+'}${amount(Math.abs(n))}`, glyph(sign)) : null
}

interface Raise { price?: (b: Building) => number; command: (building: number) => Command }
/**
 * Дома, которые можно поднять на уровень. `price` пишет цену под фигуркой. `command` это сама надстройка: по ней ядро
 * примеряет обычный ход, поэтому дома можно сравнить числом, и лучшие стоят первыми.
 */
export function houseList(app: App, o: Raise, pick: (building: number) => void): { lead: string; list: HTMLElement } {
  const run = app.run!, blind = app.rules().hideForecast > 0
  const tried = new Map(run.board.buildings.filter((b) => b.level < 3).map((b) => [b.id, app.preview(o.command(b.id))]))
  const worth = (b: Building) => { const p = tried.get(b.id); return p?.ok ? [p.after - p.before, p.forever ?? 0, p.coins ?? 0] : [b.level < 3 ? -1e9 : -2e9, 0, 0] }
  const list = [...run.board.buildings].sort((a, b) => { const x = worth(a), y = worth(b); return y[0]! - x[0]! || y[1]! - x[1]! || y[2]! - x[2]! || a.level - b.level })
  if (!list.length) return { lead: 'В городе пока нет зданий.', list: h('div', { class: 'pick-grid' }) }
  const gains = blind ? 0 : [...tried.values()].filter((p) => gainOf(p)).length
  return {
    lead: gains ? `Зелёным написано, сколько прибавит ход ${usualWith(run)}.` : '',
    list: h('div', { class: 'pick-grid' }, list.map((b) => {
      const def = building(b.def), top = b.level >= 3, next = Math.min(3, b.level + 1) as Level, price = o.price && !top ? o.price(b) : 0, poor = price > run.coins
      const twin = run.board.buildings.filter((x) => x.def === b.def).length > 1, passes = passesOf(run, b), face = houseFace(b.def, next, top ? undefined : b.level, false, run)
      const el = h('button', { class: 'pick-house', type: 'button', disabled: top || poor, onclick: () => pick(b.id) },
        h('span', { class: 'pick-fig' }, top ? stand(def.rarity) : lift(), face.figure()),
        // Здесь улучшение каждое, поэтому лента говорит, каким дом станет.
        cardTag({ ...face, ribbons: [[`Уровень ${next}`, 'level']] }, 'pick-tag',
          // Одинаковые дома различает дорога: сколько раз она касается каждого.
          twin && h('span', { class: 'pick-touch', role: 'img', 'aria-label': `Касаний дороги: ${passes}` }, Array.from({ length: Math.min(6, passes) }, () => h('i'))),
          h('span', { class: 'pick-foot' }, top ? h('b', { class: 'over' }, 'Выше некуда') : !blind && gainOf(tried.get(b.id)), price > 0 && h('b', { class: `price${poor ? ' poor' : ''}` }, glyph('coin'), String(price)))))
      // На табличке улучшения описания дома нет: кто забыл, что он делает, задержит мышь.
      if (!top) tip(el, () => cardTip(face), 500)
      return el
    })),
  }
}
/** Тот же выбор поверх лавки. */
export const chooseBuilding = (app: App, screens: Screens, o: Raise & { title: string }): Promise<number | null> =>
  ask<number>(screens, { title: o.title, wide: true, build: (done) => { const { lead, list } = houseList(app, o, done); return h('div', { class: 'pick-all' }, lead && h('p', { class: 'lead' }, lead), list) } })

const dieButton = (die: Die, click: () => void, face?: number) => {
  const el = h('button', { class: 'pick-die', type: 'button', onclick: click }, dieFigure(die.kind), h('span', null, dieKind(die.kind).name.replace(' кубик', '')), h('span', { class: 'mini' }, die.faces.map((f) => pip(f.pips, f.gold ? 'gold' : ''))))
  tip(el, () => dieTip(die, face))
  return el
}

/** Кубик из лотка: его продают или кладут на его место новый. */
export function chooseDie(run: RunState, screens: Screens, title: string, text?: string): Promise<number | null> {
  return ask<number>(screens, { title, text, build: (done) => h('div', { class: 'pick-dice' }, lying(run).map((t) => dieButton(run.dice.find((d) => d.id === t.die)!, () => done(t.die), t.face))) })
}

/** Работа Гравёра: кубик, грань и что на ней вырезать. */
export function chooseEngraving(app: App, screens: Screens, price: number): Promise<{ die: number; face: number; engrave: EngraveChoice } | null> {
  const run = app.run!, amount = SERVICES.engraver.amount ?? 0
  return ask(screens, {
    title: 'Какую грань изменить?', text: 'Выбери кубик, грань и работу.', wide: true,
    build: (done) => {
      let die = run.dice.find((d) => d.id === lying(run)[0]?.die) ?? run.dice[0]!, face = 5, work: EngraveChoice = { points: true }
      const dice = h('div', { class: 'pick-dice' }), faces = h('div', { class: 'pick-faces' }), works = h('div', { class: 'pick-works' }), sum = h('p', { class: 'lead' })
      const same = (a: EngraveChoice, b: EngraveChoice) => JSON.stringify(a) === JSON.stringify(b)
      const go = h('button', { class: 'plate', type: 'button', onclick: () => done({ die: die.id, face, engrave: work }) }, 'Вырезать', h('span', { class: 'pays' }, `−${price}`, glyph('coin')))
      const paint = () => {
        dice.replaceChildren(...lying(run).map((t) => { const d = run.dice.find((x) => x.id === t.die)!, el = dieButton(d, () => { die = d; paint() }, t.face); el.classList.toggle('on', d === die); return el }))
        faces.replaceChildren(...die.faces.map((f, i) => h('button', { class: `pick-face${i === face ? ' on' : ''}`, type: 'button', 'aria-pressed': i === face, onclick: () => { face = i; paint() } }, pip(f.pips, f.gold ? 'gold' : ''), h('span', null, f.engraved ? `+${f.engraved}` : '\u00a0'))))
        const now = die.faces[face]!
        const option = (value: EngraveChoice, kid: Node | string, label: string, off = false) => h('button', { class: `pick-work${same(value, work) ? ' on' : ''}`, type: 'button', disabled: off, 'aria-pressed': same(value, work), 'aria-label': label, onclick: () => { work = value; paint() } }, kid)
        if ('pips' in work && work.pips === now.pips) work = { points: true }
        if ('gold' in work && now.gold) work = { points: true }
        works.replaceChildren(option({ points: true }, h('span', { class: 'pays' }, `+${amount}`, glyph('points')), `Добавить ${amount} очков`),
          ...([1, 2, 3, 4, 5, 6] as Pips[]).map((p) => option({ pips: p }, pip(p), `Вырезать ${p}`, p === now.pips)),
          ...(hasFeature(run, 'engraveGold') ? [option({ gold: true }, h('span', { class: 'pays' }, '+1', glyph('coin')), 'Позолотить грань: она принесёт монету', !!now.gold)] : []))
        const sees = (kids: (Node | string)[]) => h('span', { class: 'pick-sum' }, pip(now.pips, now.gold ? 'gold' : ''), ...kids, glyph('forever'))
        sum.replaceChildren('points' in work ? sees([`${now.pips + now.engraved} → ${now.pips + now.engraved + amount}`, glyph('points')]) : 'gold' in work ? sees(['→ +1', glyph('coin')]) : sees(['→', pip(work.pips), ...(now.engraved ? [`+${now.engraved}`] : [])]))
      }
      paint()
      return h('div', { class: 'engraver' }, dice, faces, works, sum, go)
    },
  })
}
