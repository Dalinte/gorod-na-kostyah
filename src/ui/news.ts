import './news.css'
import type { App } from '../app/contract.ts'
import { BASE_RULES, LANDS } from '../content/index.ts'
import type { DieKindId, GlyphId, NewsDef } from '../core/types.ts'
import { banners, crew, giftBanners, giftOf } from './banner.ts'
import { demo, hasDemo } from './demo.ts'
import { dieFigure } from './dieart.ts'
import { h, num } from './dom.ts'
import { glyph } from './glyph.ts'
import { building, combo, crest, figure, guild, house, icon, pip, seal, stand, token } from './look.ts'
import type { Screens } from './screens.ts'
import { starFigure } from './starart.ts'

/** Урок «Бросок» идёт без домов, и сценки у него нет: три одинаковых кубика и во сколько раз они поднимут сумму. */
const triple = () => h('div', { class: 'news-stage plain spared triple' }, combo('three').sample.map(() => pip(6)), h('b', null, `×${combo('three').mult}`))

/** Три карты веером, рука поднимает одну. Это те самые карты, которые игрок сейчас увидит в коробке. */
const fan = () => h('div', { class: 'news-stage plain fan' }, ['forge', 'bakery', 'mill'].map((id, i) => h('div', { class: `sheet fan-card${i === 1 ? ' up' : ''}`, style: { '--i': i - 1 } }, figure(id), h('b', null, building(id).name))), token('hand', 'fan-hand'))

/** Мастерская в три шага: первый кубик, само здание, тот же кубик и его голубая копия. */
const copying = () => h('div', { class: 'news-stage plain spared copying' },
  h('span', { class: 'copying-die' }, dieFigure('bone'), h('i', { class: 'copying-flag' }, '1'), h('small', null, 'первый')), h('i', { class: 'g-then' }),
  h('span', { class: 'copying-shop' }, stand('common'), figure('mirrorshop')), h('i', { class: 'g-then' }),
  h('span', { class: 'copying-pair' }, h('span', { class: 'copying-die twin-die' }, dieFigure('bone'), h('small', null, 'копия')), h('span', { class: 'copying-die' }, dieFigure('bone'))))

/** Что показать вместо слов: живую сценку, а если показывать нечего, крупный значок на сукне. У уроков «Бросок», «Карты» и «Копия» картинка своя. */
export function showpiece(id: string | undefined, sign: GlyphId): HTMLElement {
  if (id === 'throw') return triple()
  if (id === 'cards') return fan()
  if (id === 'copy') return copying()
  const live = !!id && hasDemo(id)
  return h('div', { class: `news-stage ${live ? 'live' : 'plain'}` }, live ? demo(id) : glyph(sign))
}

/** Цель собрана одним ходом, а два лишних под ним принесли монеты: те же места, что на полосе пути. */
const spared = () => h('div', { class: 'news-stage plain spared' },
  h('span', { class: 'spared-row' }, h('span', { class: 'spared-turn done' }, token('die')), h('i', { class: 'g-then' }), token('flagWon')),
  h('span', { class: 'spared-row' }, [0, 1].map((i) => h('span', { class: 'spared-turn', style: { '--i': i } }, h('b', null, `+${BASE_RULES.spareCoins}`), glyph('coin')))))

/** Первый город целиком: цель каждого раунда, у последнего корона. */
const journey = (goals: readonly number[]) => h('div', { class: 'news-stage plain spared journey' }, goals.flatMap((goal, i) => [
  ...(i ? [h('i', { class: 'g-then' })] : []), h('span', { class: 'journey-goal', style: { '--i': i } }, token(i < goals.length - 1 ? 'flag' : 'crown'), h('b', null, num(goal)))]))

/** Свеча зажигает дом, и он что-то открывает. */
const lights = () => h('div', { class: 'news-stage plain spared lights' }, icon('candle'), h('i', { class: 'g-then' }), house(1), h('i', { class: 'g-then' }), glyph('fresh'))

/** Картинка карточки: у своего города его раунды, у гильдий их знамёна, у новой гильдии её здания, у монет лишние ходы, у старого города свеча и дом, у испытания его печать, у остального сценка или значок. */
export function stageOf(app: App, news: NewsDef): HTMLElement {
  if (news.id === 'town') return journey(LANDS[0]!.tributes)
  if (news.id === 'guilds') return h('div', { class: 'news-stage guilds' }, banners(app.run?.guilds ?? ['smith', 'mirror']))
  if (news.id === 'guild') return h('div', { class: 'news-stage crew' }, crew(news.guilds![0]!))
  if (news.id === 'gifts') return h('div', { class: 'news-stage guilds' }, giftBanners(news.guilds ?? []))
  if (news.id === 'coins') return spared()
  if (news.id === 'oldCity') return lights()
  const trial = news.glyph === 'trial' ? app.run?.trials[0] ?? app.run?.nextTrials[0] : undefined
  return trial ? h('div', { class: 'news-stage plain' }, seal(trial)) : showpiece(news.demo ?? news.id, news.glyph)
}

export interface CardFace {
  ribbon?: string
  title: string
  sign: GlyphId
  /** Рисунок самой вещи рядом с именем: он говорит больше значка. */
  figure?: HTMLElement
  /** Картинка в середине. */
  show: HTMLElement
  text: string
  /** Что стоит под фразой: подарок новой гильдии. */
  more?: HTMLElement
  /** Сценка на всю ширину карточки, имя и фраза под ней: поле новой земли крупнее Предместья. */
  wide?: boolean
  button: string
}
/** Лицо карточки «Новое»: одно и то же поверх стола и в конце урока. */
export const faceOf = (app: App, news: NewsDef): Omit<CardFace, 'button'> => ({
  ribbon: news.ribbon ?? 'Новое', title: news.title, sign: news.glyph, show: stageOf(app, news), text: news.text, wide: news.id === 'land',
  ...(news.id === 'guild' ? { figure: crest(news.guilds![0]!), more: giftOf(guild(news.guilds![0]!)) } : news.building ? { figure: figure(news.building) } : news.id === 'star' ? { figure: starFigure() } : news.id === 'die' && news.demo ? { figure: dieFigure(news.demo as DieKindId) } : news.id === 'piece' && news.demo ? { figure: figure(news.demo) } : {}),
})
/** Карточка лежит на боку: слева картинка или сценка, справа лента, рисунок или значок с именем, одна фраза и большая кнопка. У новой земли сценка сверху во всю ширину. Она не выше половины экрана. */
export function paperCard(o: CardFace, act: () => void): HTMLElement {
  // Тот же знак уже крупно стоит на картинке: рядом с именем он был бы вторым.
  const drawn = !o.figure && (!!o.wide || !!o.show.querySelector(`:scope>.g-${o.sign}`))
  return h('div', { class: `news-card framed${o.ribbon ? ' ribboned' : ''}${o.wide ? ' wide' : ''}` }, o.show, h('div', { class: 'news-side' }, o.ribbon && h('span', { class: 'news-ribbon' }, h('b', null, o.ribbon)),
    h('h2', { class: o.figure ? 'pictured' : '' }, o.figure ?? (!drawn && glyph(o.sign)), h('span', null, o.title)), h('p', null, o.text), o.more,
    h('button', { class: 'plate', type: 'button', autofocus: true, onclick: act }, o.button)))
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
    const el = h('div', { class: 'veil news', 'aria-label': `Новое: ${news.title}` }, paperCard({ ...faceOf(app, news), button: 'Понятно' }, close))
    el.addEventListener('pointerdown', (e) => { if (e.target === el) close() })
    screens.show(el, { onClose: () => { off(); window.setTimeout(done, 240) } })
    const off = pressBySpace(close)
    app.cue('scroll')
  })
}
