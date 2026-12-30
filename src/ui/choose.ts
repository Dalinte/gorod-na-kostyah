import './choose.css'
import type { App } from '../app/contract.ts'
import type { AmuletId, Building, BuildPreview, Command, Die, EngraveChoice, GlyphId, Level, Pips, RunState } from '../core/types.ts'
import { SERVICES } from '../content/index.ts'
import { wasPips } from '../scene/remade.ts'
import { amuletFace, cardTag, cardTip, houseFace, lift } from './card.ts'
import { dieFigure, faceOf } from './dieart.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import { usualWith } from './ladder.ts'
import { amulet, amuletArt, building, dieKind, hasFeature, pip, stand } from './look.ts'
import { lying } from './lying.ts'
import type { Screens } from './screens.ts'
import { amount, points } from './text.ts'
import { hushTips, tip } from './tip.ts'
import { dieTip } from './tray.ts'

// Выбор предмета поверх экрана: дом для Зодчего, кубик и амулет для замены, грань для Гравёра.

interface Ask<T> { title: string; text?: string; build: (done: (value: T) => void) => Node; wide?: boolean }

function ask<T>(screens: Screens, o: Ask<T>): Promise<T | null> {
  return new Promise((resolve) => {
    let value: T | null = null
    const done = (v: T) => { value = v; screens.close(el) }
    const el = h('div', { class: 'veil' }, h('div', { class: `board chooser${o.wide ? ' wide' : ''}` },
      h('h2', null, o.title), o.text && h('p', { class: 'lead' }, o.text), o.build(done),
      h('button', { class: 'patch', type: 'button', onclick: () => screens.close(el) }, 'Передумать')))
    el.addEventListener('pointerdown', (e) => { if (e.target === el) screens.close(el) })
    // Окно открылось под неподвижной мышью: карточка под ней заговорит, только когда мышь тронется, иначе её подсказка закроет заголовок.
    hushTips()
    screens.show(el, { onClose: () => resolve(value) })
  })
}

/** Сколько клеток дороги касается дома: столько раз мимо него проедет каждый кубик. */
export const passesOf = (run: RunState, b: Building) => new Set(run.board.streets.flatMap((s) => s.cells).filter((c) => Math.abs(c[0] - b.cell[0]) + Math.abs(c[1] - b.cell[1]) === 1).map(String)).size

/** Главное, что изменит надстройка или обмен: очки обычного хода, а если их нет, монеты или очки навсегда. Нуля не пишем. */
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
  // Не хватает монет: примеряем так, будто их хватило. Сколько даст улучшение, видно всегда, а копить ли на него, решает игрок.
  const rich = new Map<number, RunState>(), purse = (price: number) => { if (price <= run.coins) return run; if (!rich.has(price)) rich.set(price, { ...run, coins: run.coins + price }); return rich.get(price)! }
  const costs = (b: Building) => o.price?.(b) ?? 0, tried = new Map(run.board.buildings.filter((b) => b.level < 3).map((b) => [b.id, app.preview(o.command(b.id), purse(costs(b)))]))
  const worth = (b: Building) => { const p = tried.get(b.id); return p?.ok && costs(b) <= run.coins ? [p.after - p.before, p.forever ?? 0, p.coins ?? 0] : [b.level < 3 ? -1e9 : -2e9, 0, 0] }
  const list = [...run.board.buildings].sort((a, b) => { const x = worth(a), y = worth(b); return y[0]! - x[0]! || y[1]! - x[1]! || y[2]! - x[2]! || a.level - b.level })
  if (!list.length) return { lead: 'В городе пока нет зданий.', list: h('div', { class: 'pick-grid' }) }
  const gains = blind ? 0 : [...tried.values()].filter((p) => gainOf(p)).length
  return {
    lead: gains ? `Зелёным написано, сколько прибавит ход ${usualWith(run)}.` : '',
    list: h('div', { class: 'pick-grid' }, list.map((b) => {
      const def = building(b.def), top = b.level >= 3, next = Math.min(3, b.level + 1) as Level, price = top ? 0 : costs(b), poor = price > run.coins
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

/**
 * Свои амулеты в том же порядке, что на рейке. `raise`: какой из них улучшить, и тогда видно, как вырастет его число. Иначе это обмен: какой снять.
 * Под каждым стоит, сколько прибавит или отнимет обычный ход. `command` это само дело: по нему ядро и считает.
 * Лишний переброс и последний ход раунда в обычный ход не входят: снять Лапку на таком счету выходило бы даром, поэтому вместо числа там честное слово.
 */
export function amuletList(app: App, o: { raise?: boolean; command: (amulet: number) => Command }, pick: (amulet: number) => void): { lead: string; list: HTMLElement } {
  const run = app.run!, blind = app.rules().hideForecast > 0, tried = run.amulets.map((a, i) => (o.raise && a.level ? undefined : app.preview(o.command(i)))), hidden = (i: number) => !o.raise && app.loss(run, { amulet: run.amulets[i]!.id }) === 0
  return {
    lead: !blind && tried.some((p) => gainOf(p)) ? `${o.raise ? 'Зелёным написано' : 'Под каждым написано'}, сколько ${o.raise ? 'прибавит' : 'прибавит или потеряет'} ход ${usualWith(run)}.` : '',
    list: h('div', { class: 'pick-grid' }, run.amulets.map((a, i) => {
      const top = !!o.raise && !!a.level, face = o.raise && !top ? amuletFace(a.id, false, 2, 1) : amuletFace(a.id, false, a.level)
      const el = h('button', { class: 'pick-house pick-charm', type: 'button', disabled: top, onclick: () => pick(i) },
        h('span', { class: 'pick-fig' }, o.raise && !top ? lift() : stand(face.rarity), face.figure()),
        cardTag({ ...face, ribbons: [] }, 'pick-tag', h('span', { class: 'pick-foot' }, top ? h('b', { class: 'over' }, 'Уже улучшен') : !blind && (hidden(i) ? h('b', { class: 'over' }, 'Не измерить') : gainOf(tried[i])))))
      tip(el, () => cardTip(face), 500)
      return el
    })),
  }
}
/** Все места заняты: какой амулет уступит место новому. null: передумал. */
export const chooseAmulet = (app: App, screens: Screens, next: AmuletId, command: (amulet: number) => Command): Promise<number | null> =>
  ask<number>(screens, {
    title: 'Какой амулет снять?', wide: true,
    build: (done) => { const { lead, list } = amuletList(app, { command }, done); return h('div', { class: 'pick-all' }, h('p', { class: 'lead' }, 'На его место повесишь ', amuletArt(next, 'pick-next'), h('b', null, amulet(next).name), `. ${lead}`), list) },
  })

const dieButton = (die: Die, click: () => void, face?: number) => {
  const el = h('button', { class: 'pick-die', type: 'button', onclick: click }, dieFigure(die.kind), h('span', null, dieKind(die.kind).name.replace(' кубик', '')), h('span', { class: 'mini' }, die.faces.map((_, i) => faceOf(die, i, true))))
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
    title: 'Изменить грань кубика', wide: true,
    build: (done) => {
      let die = run.dice.find((d) => d.id === lying(run)[0]?.die) ?? run.dice[0]!, face = 5, work: EngraveChoice = { points: true }
      const dice = h('div', { class: 'pick-dice' }), faces = h('div', { class: 'pick-faces' }), works = h('div', { class: 'pick-works' }), sum = h('p', { class: 'pick-sum', role: 'status' })
      const same = (a: EngraveChoice, b: EngraveChoice) => JSON.stringify(a) === JSON.stringify(b)
      const go = h('button', { class: 'plate', type: 'button', onclick: () => done({ die: die.id, face, engrave: work }) }, 'Изменить', h('span', { class: 'pays' }, `−${price}`, glyph('coin')))
      const paint = () => {
        dice.replaceChildren(...lying(run).map((t) => { const d = run.dice.find((x) => x.id === t.die)!, el = dieButton(d, () => { die = d; paint() }, t.face); el.classList.toggle('on', d === die); return el }))
        faces.replaceChildren(...die.faces.map((f, i) => h('button', { class: `pick-face${i === face ? ' on' : ''}`, type: 'button', 'aria-pressed': i === face, onclick: () => { face = i; paint() } }, faceOf(die, i), h('span', null, f.engraved ? `+${f.engraved}` : '\u00a0'))))
        // Выпадает всегда прежняя грань: та, с которой кубик родился.
        const now = die.faces[face]!, was = wasPips(die, face) ?? now.pips, own = () => faceOf(die, face)
        const option = (value: EngraveChoice, kid: Node | string, label: string, off = false) => h('button', { class: `pick-work${same(value, work) ? ' on' : ''}`, type: 'button', disabled: off, 'aria-pressed': same(value, work), 'aria-label': label, onclick: () => { work = value; paint() } }, kid)
        if ('pips' in work && work.pips === now.pips) work = { points: true }
        if ('gold' in work && now.gold) work = { points: true }
        // Вместо грани встаёт другая или она же с прибавкой: поэтому прибавка нарисована рядом с самой гранью.
        const kept = (more: string, sign: GlyphId) => h('span', { class: 'pays' }, own(), more, glyph(sign))
        works.replaceChildren(...([1, 2, 3, 4, 5, 6] as Pips[]).filter((p) => p !== now.pips).map((p) => option({ pips: p }, pip(p, p === was ? '' : 'cut'), `Грань ${p}`)),
          option({ points: true }, kept(`+${amount}`, 'points'), `Та же грань и ${amount} очков`),
          ...(hasFeature(run, 'engraveGold') ? [option({ gold: true }, kept('+1', 'coin'), 'Та же грань и монета', !!now.gold)] : []))
        const gain = now.engraved + amount, gold = now.gold ? 'gold' : ''
        sum.replaceChildren(...('points' in work ? ['Выпадет ', own(), `: +${points(gain)}.`] : 'gold' in work ? ['Выпадет ', own(), ': +1 монета.']
          : work.pips === was ? ['Грань снова станет ', pip(was, gold), '.'] : ['Выпадет ', pip(was, gold), ', а кубик покажет ', pip(work.pips, `cut ${gold}`), '.']), ' ', glyph('forever'), 'Навсегда.')
      }
      paint()
      const step = (n: number, question: string, kid: Node) => [h('h3', null, h('i', null, String(n)), question), kid]
      return h('div', { class: 'engraver' }, h('div', { class: 'cut-steps' }, step(1, 'Какой кубик?', dice), step(2, 'Какую грань изменить?', faces), step(3, 'Что будет вместо неё?', works)), sum, go)
    },
  })
}
