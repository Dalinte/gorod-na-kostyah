import './news.css'
import type { App } from '../app/contract.ts'
import { BASE_RULES, LANDS } from '../content/index.ts'
import type { GlyphId, NewsDef } from '../core/types.ts'
import { banners, giftBanners } from './banner.ts'
import { demo, hasDemo } from './demo.ts'
import { h, num } from './dom.ts'
import { glyph } from './glyph.ts'
import { combo, house, icon, pip, seal, token } from './look.ts'
import type { Screens } from './screens.ts'

/** Урок «Бросок» идёт без домов, и сценки у него нет: три одинаковых кубика и во сколько раз они поднимут сумму. */
const triple = () => h('div', { class: 'news-stage plain spared triple' }, combo('three').sample.map(() => pip(6)), h('b', null, `×${combo('three').mult}`))

/** Что показать вместо слов: живую сценку, а если показывать нечего, крупный значок на сукне. */
export function showpiece(id: string | undefined, sign: GlyphId): HTMLElement {
  if (id === 'throw') return triple()
  const live = !!id && hasDemo(id)
  return h('div', { class: live ? 'news-stage' : 'news-stage plain' }, live ? demo(id) : glyph(sign))
}

/** Цель собрана одним ходом, а два лишних принесли монеты: те же места, что на полосе пути. */
const spared = () => h('div', { class: 'news-stage plain spared' },
  h('span', { class: 'spared-turn done' }, token('die')), h('i', { class: 'g-then' }), token('flagWon'),
  [0, 1].map((i) => h('span', { class: 'spared-turn', style: { '--i': i } }, h('b', null, `+${BASE_RULES.spareCoins}`), glyph('coin'))))

/** Первый город целиком: цель каждого раунда, у последнего корона. */
const journey = (goals: readonly number[]) => h('div', { class: 'news-stage plain spared journey' }, goals.flatMap((goal, i) => [
  ...(i ? [h('i', { class: 'g-then' })] : []), h('span', { class: 'journey-goal', style: { '--i': i } }, token(i < goals.length - 1 ? 'flag' : 'crown'), h('b', null, num(goal)))]))

/** Свеча зажигает дом, и он что-то открывает. */
const lights = () => h('div', { class: 'news-stage plain spared lights' }, icon('candle'), h('i', { class: 'g-then' }), house(1), h('i', { class: 'g-then' }), glyph('fresh'))

/** Картинка карточки: у своего города его раунды, у гильдий их знамёна, у монет лишние ходы, у старого города свеча и дом, у испытания его печать, у остального сценка или значок. */
export function stageOf(app: App, news: NewsDef): HTMLElement {
  if (news.id === 'town') return journey(LANDS[0]!.tributes)
  if (news.id === 'guilds') return h('div', { class: 'news-stage guilds' }, banners(app.run?.guilds ?? ['smith', 'mirror']))
  if (news.id === 'gifts') return h('div', { class: 'news-stage guilds' }, giftBanners(news.guilds ?? []))
  if (news.id === 'coins') return spared()
  if (news.id === 'oldCity') return lights()
  const trial = news.glyph === 'trial' ? app.run?.trials[0] ?? app.run?.nextTrials[0] : undefined
  return trial ? h('div', { class: 'news-stage plain' }, seal(trial)) : showpiece(news.demo, news.glyph)
}

export interface CardFace {
  ribbon?: string
  title: string
  sign: GlyphId
  /** Картинка в середине. */
  show: HTMLElement
  text: string
  button: string
}
/** Карточка на бумаге: лента, значок с именем, сценка, одна фраза и большая кнопка. */
export function paperCard(o: CardFace, act: () => void): HTMLElement {
  return h('div', { class: 'news-card framed' }, o.ribbon && h('span', { class: 'news-ribbon' }, h('b', null, o.ribbon)),
    h('h2', null, glyph(o.sign), h('span', null, o.title)), o.show, h('p', null, o.text),
    h('button', { class: 'plate', type: 'button', autofocus: true, onclick: act }, o.button, h('kbd', null, 'Пробел')))
}

/** Сколько миллисекунд новая карточка не слушает щелчки: игрок мог ещё щёлкать по столу. */
export const DEAF = 650

/** Пробел и Enter нажимают кнопку верхней карточки, где бы ни стоял фокус. */
export function pressBySpace(act: () => void): () => void {
  const since = performance.now()
  const key = (e: KeyboardEvent) => {
    if ((e.code !== 'Space' && e.code !== 'Enter') || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault(); e.stopImmediatePropagation()
    if (!e.repeat && performance.now() - since > DEAF) act()
  }
  // Отпущенный пробел сам нажал бы кнопку под фокусом второй раз.
  const up = (e: KeyboardEvent) => { if (e.code === 'Space') e.preventDefault() }
  addEventListener('keydown', key, true); addEventListener('keyup', up, true)
  return () => { removeEventListener('keydown', key, true); window.setTimeout(() => removeEventListener('keyup', up, true), 300) }
}

/** Карточка «Новое» поверх стола. Обещание исполняется, когда карточка ушла. */
export function announce(app: App, screens: Screens, news: NewsDef): Promise<void> {
  return new Promise((done) => {
    const since = performance.now()
    const close = () => { if (performance.now() - since > DEAF) screens.close(el) }
    const el = h('div', { class: 'veil news', 'aria-label': `Новое: ${news.title}` }, paperCard({ ribbon: news.ribbon ?? 'Новое', title: news.title, sign: news.glyph, show: stageOf(app, news), text: news.text, button: 'Понятно' }, close))
    el.addEventListener('pointerdown', (e) => { if (e.target === el) close() })
    screens.show(el, { onClose: () => { off(); window.setTimeout(done, 240) } })
    const off = pressBySpace(close)
    app.cue('scroll')
  })
}
