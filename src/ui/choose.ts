import type { App } from '../app/contract.ts'
import type { Building, Die, EngraveChoice, Level, Pips, RunState } from '../core/types.ts'
import { SERVICES } from '../content/index.ts'
import { dieFigure } from './dieart.ts'
import { h } from './dom.ts'
import { building, dieKind, figure, hasFeature, pip, stand } from './look.ts'
import type { Screens } from './screens.ts'
import { coinsFor, describe, points } from './text.ts'
import { tip } from './tip.ts'
import { dieTip, lying } from './tray.ts'

// Выбор предмета поверх экрана: здание для Зодчего, кубик для Скупщика и для замены, грань для Гравёра.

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

/** Здание, которое поднимется на уровень. `price` пишет цену под фигуркой, `free` означает награду. */
export function chooseBuilding(app: App, screens: Screens, o: { title: string; price?: (b: Building) => number }): Promise<number | null> {
  const run = app.run!
  return ask<number>(screens, {
    title: o.title, wide: true, build: (done) => {
      const list = [...run.board.buildings].sort((a, b) => a.level - b.level)
      if (!list.length) return h('p', { class: 'lead' }, 'В городе пока нет ни одного здания.')
      return h('div', { class: 'pick-grid' }, list.map((b) => {
        const def = building(b.def), top = b.level >= 3, next = Math.min(3, b.level + 1) as Level, price = o.price && !top ? o.price(b) : 0, poor = price > run.coins
        return h('button', { class: 'pick-house', type: 'button', disabled: top || poor, onclick: () => done(b.id) },
          h('span', { class: 'pick-fig' }, stand(def.rarity), figure(def.id)),
          h('span', { class: 'sheet pick-tag' }, h('b', { class: 'card-name' }, def.name),
            h('span', { class: 'pick-level' }, top ? 'Третий уровень, выше некуда' : `${b.level}-й уровень → ${next}-й`), h('span', { class: 'card-text' }, describe(def, next, top ? undefined : b.level)),
            price > 0 && h('b', { class: poor ? 'poor' : '' }, coinsFor(price))))
      }))
    },
  })
}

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
    title: 'Гравёр ждёт кубик', text: 'Выбери кубик, потом грань, потом работу. Она останется до конца забега.', wide: true,
    build: (done) => {
      let die = run.dice.find((d) => d.id === lying(run)[0]?.die) ?? run.dice[0]!, face = 5, work: EngraveChoice = { points: true }
      const dice = h('div', { class: 'pick-dice' }), faces = h('div', { class: 'pick-faces' }), works = h('div', { class: 'pick-works' }), sum = h('p', { class: 'lead' })
      const same = (a: EngraveChoice, b: EngraveChoice) => JSON.stringify(a) === JSON.stringify(b)
      const go = h('button', { class: 'plate', type: 'button', onclick: () => done({ die: die.id, face, engrave: work }) }, `Вырезать за ${coinsFor(price)}`)
      const paint = () => {
        dice.replaceChildren(...lying(run).map((t) => { const d = run.dice.find((x) => x.id === t.die)!, el = dieButton(d, () => { die = d; paint() }, t.face); el.classList.toggle('on', d === die); return el }))
        faces.replaceChildren(...die.faces.map((f, i) => h('button', { class: `pick-face${i === face ? ' on' : ''}`, type: 'button', 'aria-pressed': i === face, onclick: () => { face = i; paint() } }, pip(f.pips, f.gold ? 'gold' : ''), h('span', null, f.engraved ? `+${f.engraved}` : '\u00a0'))))
        const now = die.faces[face]!
        const option = (value: EngraveChoice, kid: Node | string, label: string, off = false) => h('button', { class: `pick-work${same(value, work) ? ' on' : ''}`, type: 'button', disabled: off, 'aria-pressed': same(value, work), 'aria-label': label, onclick: () => { work = value; paint() } }, kid)
        if ('pips' in work && work.pips === now.pips) work = { points: true }
        if ('gold' in work && now.gold) work = { points: true }
        works.replaceChildren(option({ points: true }, `+ ${points(amount)}`, `Добавить ${points(amount)}`),
          ...([1, 2, 3, 4, 5, 6] as Pips[]).map((p) => option({ pips: p }, pip(p), `Вырезать ${p}`, p === now.pips)),
          ...(hasFeature(run, 'engraveGold') ? [option({ gold: true }, 'Позолотить', 'Позолотить грань', !!now.gold)] : []))
        sum.replaceChildren('points' in work ? `Грань будет приносить ${points(now.pips + now.engraved + amount)} вместо ${now.pips + now.engraved}.` : 'gold' in work ? 'Грань принесёт монету, когда кубик доедет до казны.' : h('span', null, 'Вместо ', pip(now.pips), ' на грани будет ', pip(work.pips), now.engraved ? `. Гравировка +${now.engraved} останется.` : '.'))
      }
      paint()
      return h('div', { class: 'engraver' }, dice, faces, works, sum, go)
    },
  })
}
