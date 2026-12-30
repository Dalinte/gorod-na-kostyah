import './tip.css'
import type { GlyphId, Level } from '../core/types.ts'
import { demo, hasDemo } from './demo.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import { boxAt, boxesOf, findSpot, type Box } from './room.ts'

// Подсказка по наведению. Термины в тексте пишутся как [[звон]] и сразу раскрываются строками под ним:
// игроку не надо ловить мышью вложенные подсказки.
export interface Tip {
  title?: string
  /** Значок после заголовка: «Кубик привезёт 329 ★». */
  sign?: GlyphId
  text?: string
  /** Готовая разметка между заголовком и текстом: числа, теги, картинка. */
  body?: () => Node
  /** Мелкая строка внизу: клавиша или цена. */
  foot?: string
  /** Текст, который игрок уже видит на самом предмете: из него берутся только термины. */
  about?: string
  /** Слова с лент карты: они поясняются первыми. */
  words?: readonly string[]
  /** Описание над сценкой, когда на самом предмете его нет. */
  lead?: () => Node[]
  /** Живая сценка: код предмета и уровень, если это дом. */
  demo?: string
  level?: Level
  /** Совет под сценкой: одна фраза. */
  best?: string
  /** Сценка ждёт, пока мышь задержится: сначала видна только карта. */
  late?: boolean
  /** Селектор соседних вещей, которые большая подсказка по возможности не закрывает. */
  avoid?: string
  /** Мышь может перейти на саму подсказку: та ждёт, а вещи на ней рассказывают о себе вторым листком. */
  stay?: boolean
  /** Селектор листка, на котором лежит вещь: подсказка встаёт сбоку от него, а не поверх соседних вещей. */
  beside?: string
}
/**
 * `side`: с какой стороны подсказке обучения стоять лучше всего. `on`: она может лечь и на сам предмет, в этот прямоугольник.
 * `grip`: рука берёт вещь сбоку, потому что под ней слова.
 */
export type Place = { x: number; y: number; w?: number; h?: number; side?: 'right' | 'left' | 'bottom'; on?: Box; grip?: true }

/** `live`: пояснение посреди игры: сами здания вместо примеров или другое правило на этой земле. */
interface Term { title: string; text: string; glyph?: GlyphId; live?: () => { text: string; body?: HTMLElement } | null }
const terms = new Map<string, Term>()
/** Словарь терминов: ключ это слово в скобках [[...]]. Форма слова задаётся так: [[звон|звона]]. */
export function defineTerms(list: Record<string, Term>) { for (const [k, v] of Object.entries(list)) terms.set(k, v) }

/** Предлог и союз не висят в конце строки: они едут со следующим словом. */
const glue = (text: string) => text.replace(/(?<=^|[\s(])([а-яё]{1,2}) /gi, '$1\u00a0')

/** Текст с терминами в узлы: перед термином стоит его значок. found собирает встреченные термины. */
export function rich(text: string, found?: Set<string>): Node[] {
  return text.split(/(\[\[[^\]]+\]\])/).filter(Boolean).map((part) => {
    if (!part.startsWith('[[')) return document.createTextNode(glue(part))
    const [key, shown] = part.slice(2, -2).split('|') as [string, string?]
    if (terms.has(key)) found?.add(key)
    else console.warn(`Нет термина «${key}» в словаре`)
    const sign = terms.get(key)?.glyph
    return h('b', { class: 'term' }, sign && glyph(sign), shown ?? key)
  })
}

/** `inner`: второй листок, о вещи, на которую игрок навёл уже на самой подсказке. */
const layer = h('div', { class: 'tips', 'aria-hidden': 'true' }), inner = h('div', { class: 'tips', 'aria-hidden': 'true' })
let timer = 0, owner: unknown = null
/** Чьё пояснение вот-вот откроется. */
let waiting: HTMLElement | null = null
const isOn = (sheet: HTMLElement) => sheet.classList.contains('on')

// Мышь ушла с вещи, но может идти к её подсказке: та ждёт столько миллисекунд, а пока мышь приближается, ещё столько же.
const GRACE = 280
let leaving = 0
/** Насколько мышь далека от открытой подсказки сейчас и была чуть раньше. */
let far = { now: 0, was: 0, at: 0 }
const nearing = () => !!leaving && far.now < far.was - 1
function linger() { clearTimeout(leaving); leaving = window.setTimeout(() => hideTip(), GRACE) }
function settle() { clearTimeout(leaving); leaving = 0 }
function measure() {
  const r = layer.getBoundingClientRect(), now = performance.now()
  if (now - far.at < 40) return
  far = { was: far.now, now: Math.hypot(Math.max(r.left - mouse.x, 0, mouse.x - r.right), Math.max(r.top - mouse.y, 0, mouse.y - r.bottom)), at: now }
  if (nearing()) linger()
}
layer.addEventListener('pointerenter', settle)
layer.addEventListener('pointerleave', () => { if (owner !== null) linger() })
// Подсказка легла на то, что игрок хотел нажать: щелчок по ней её убирает.
layer.addEventListener('pointerdown', () => hushTips())

// Стол сменился под неподвижной мышью: пояснение прячется и молчит, пока игрок не тронет мышь.
const mouse = { x: -1, y: -1 }
let hushed: { x: number; y: number } | null = null, wary = false
addEventListener('pointermove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY
  if (leaving) measure()
  if (hushed && Math.hypot(mouse.x - hushed.x, mouse.y - hushed.y) > 6) { hushed = null; for (const wake of wakers) wake() }
}, { passive: true, capture: true })
/** Кого позвать, когда мышь тронулась после тишины: пояснения вещей сцены открывает не браузер, а сама сцена. */
const wakers = new Set<() => void>()
export const onTipsWake = (wake: () => void) => wakers.add(wake)
/** Игрок что-то сделал: прежнее пояснение больше не о том, на что он смотрит. */
export function hushTips() { hideTip(); hushed = { ...mouse }; wary = true }

/** Пояснение не ложится на подсказку урока. `aside`: встать сбоку от этого листка, вровень с вещью. */
function put(sheet: HTMLElement, place: Place, avoid?: string, aside?: Element | null) {
  const w = sheet.offsetWidth, hgt = sheet.offsetHeight, side = aside?.getBoundingClientRect()
  const at = { x: side?.x ?? place.x, y: place.y, w: side?.width ?? place.w ?? 0, h: place.h ?? 0 }
  const inside = (b: Box) => b.x + b.w / 2 > at.x && b.x + b.w / 2 < at.x + at.w && b.y + b.h / 2 > at.y && b.y + b.h / 2 < at.y + at.h
  const blocks = [...boxesOf('.hint.on').map((box) => ({ box, weight: 6 })), ...(avoid ? boxesOf(avoid).filter((b) => !inside(b)).map((box) => ({ box, weight: 0.5 })) : [])]
  const { spot } = findSpot(w, hgt, at, 14, side ? ['right', 'left', 'top', 'bottom'] : ['top', 'bottom', 'right', 'left'], blocks)
  sheet.dataset.side = spot.side
  const box = boxAt(spot, w, hgt, at, 14) ?? { x: Math.max(8, Math.min(innerWidth - w - 8, at.x)), y: Math.max(8, Math.min(innerHeight - hgt - 8, at.y - hgt - 14)) }
  sheet.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`
}

/** Показать подсказку у точки или прямоугольника экрана. Для предметов сцены вызывай её сам. */
export function showTip(tip: Tip, place: Place, by: unknown = null) {
  if (hushed) return
  settle()
  shut(inner)
  owner = by
  if (!fill(layer, tip)) { hideTip(); return }
  layer.classList.toggle('stay', !!tip.stay)
  put(layer, place, tip.avoid, tip.beside && by instanceof Element ? by.closest(tip.beside) : null)
}
/** Вещь лежит на самой подсказке: её листок открывается рядом, а подсказка остаётся. */
function showInner(tip: Tip, place: Place) {
  if (hushed || !isOn(layer) || !fill(inner, tip)) { shut(inner); return }
  put(inner, place, undefined, layer)
}

/** Разложить подсказку на листки. false: показывать нечего. */
function fill(sheet: HTMLElement, tip: Tip): boolean {
  if (!sheet.isConnected) document.body.append(sheet)
  const found = new Set<string>(tip.words)
  if (tip.about) rich(tip.about, found)
  const text = tip.text ? tip.text.split('\n').map((line) => h('p', null, rich(line, found))) : null
  const live = tip.demo && hasDemo(tip.demo) ? demo(tip.demo, { level: tip.level }) : null, words = !!(tip.title || tip.body || text)
  const best = tip.best && h('p', { class: 'tip-best' }, h('b', null, 'Как лучше: '), tip.best[0]!.toLowerCase() + tip.best.slice(1))
  const main = (words || (tip.foot && !live && !best)) && h('div', { class: 'tip' }, tip.title && h('div', { class: 'tip-title' }, tip.title, tip.sign && [' ', glyph(tip.sign)]), tip.body?.(), text, !live && best, tip.foot && h('div', { class: 'tip-foot' }, tip.foot))
  const lead = tip.lead && h('p', { class: 'tip-lead' }, tip.lead())
  const show = (live || lead || (best && !main)) && h('div', { class: `tip tip-demo${tip.late ? ' late' : ''}` }, lead, live, best, !main && tip.foot && h('div', { class: 'tip-foot' }, tip.foot))
  const side = [...found].slice(0, tip.words?.length ? 3 : 2).map((k) => { const t = terms.get(k)!, now = t.live?.(); return h('p', { class: 'tip-term' }, t.glyph ? glyph(t.glyph) : h('i'), h('span', null, h('b', null, `${t.title}.`), ` ${glue((now?.text ?? t.text).replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a))}`, now?.body)) })
  if (!main && !show && !side.length) return false
  // Листки стоят столбиком: слова сразу под фразой, где они встретились, сценка дальше всех от предмета. Она приходит позже, и дыры между листками нет.
  sheet.replaceChildren(...[main, side.length && h('div', { class: 'tip tip-side' }, side), show].filter((x): x is HTMLDivElement => !!x))
  sheet.classList.add('on')
  return true
}
function shut(sheet: HTMLElement) {
  sheet.classList.remove('on')
  // Спрятанная сценка не должна играть дальше: без страницы она останавливается сама.
  window.setTimeout(() => { if (!isOn(sheet)) sheet.replaceChildren() }, 180)
}
export function hideTip(by: unknown = null) {
  if (by !== null && by !== owner) return
  clearTimeout(timer)
  settle()
  waiting = null
  owner = null
  layer.classList.remove('stay')
  shut(layer)
  shut(inner)
}

/** Подсказка для элемента интерфейса: по наведению и по фокусу с клавиатуры. */
export function tip(el: HTMLElement, make: () => Tip | null, delay = 140) {
  const open = (wait: number) => {
    clearTimeout(timer)
    waiting = el
    timer = window.setTimeout(() => {
      waiting = null
      const t = el.isConnected ? make() : null, r = el.getBoundingClientRect(), place = { x: r.x, y: r.y, w: r.width, h: r.height }
      if (t) layer.contains(el) ? showInner(t, place) : showTip(t, place, el)
    }, wait)
  }
  el.addEventListener('pointerenter', () => {
    // Мышь вернулась с подсказки на саму вещь: всё уже сказано.
    if (owner === el && isOn(layer)) { settle(); return }
    // Мышь идёт к открытой подсказке мимо соседей: они заговорят, только если она на них остановится.
    if (!hushed) open(nearing() ? GRACE : delay)
  })
  // Мышь тронулась после тишины и всё ещё над этой вещью: теперь о ней можно рассказать. Движение доходит и до внешних вещей, но говорит только самая внутренняя.
  el.addEventListener('pointermove', () => { if (!wary || hushed) return; wary = false; if (owner !== el && waiting !== el) open(delay) })
  el.addEventListener('pointerleave', () => {
    clearTimeout(timer)
    waiting = null
    if (layer.contains(el)) shut(inner)
    else if (owner === el && layer.classList.contains('stay')) { far = { now: Infinity, was: Infinity, at: 0 }; linger() }
    else hideTip(el)
  })
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) { hushed = null; open(0) } })
  el.addEventListener('blur', () => hideTip(el))
  el.addEventListener('click', () => { clearTimeout(timer); waiting = null; hideTip(el) })
}
