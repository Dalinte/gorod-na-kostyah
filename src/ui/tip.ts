import { h } from './dom.ts'
import { boxAt, boxesOf, findSpot, type Box } from './room.ts'

// Подсказка по наведению. Термины в тексте пишутся как [[звон]] и сразу раскрываются карточками рядом:
// игроку не надо ловить мышью вложенные подсказки.
export interface Tip {
  title?: string
  text?: string
  /** Готовая разметка между заголовком и текстом: числа, теги, картинка. */
  body?: () => Node
  /** Мелкая строка внизу: клавиша или цена. */
  foot?: string
  /** Текст, который игрок уже видит на самом предмете: из него берутся только термины. */
  about?: string
}
/** `side`: с какой стороны подсказке обучения стоять лучше всего. `on`: она может лечь и на сам предмет, в этот прямоугольник. */
export type Place = { x: number; y: number; w?: number; h?: number; side?: 'right' | 'left' | 'bottom'; on?: Box }

const terms = new Map<string, { title: string; text: string }>()
/** Словарь терминов: ключ это слово в скобках [[...]]. Форма слова задаётся так: [[звон|звона]]. */
export function defineTerms(list: Record<string, { title: string; text: string }>) { for (const [k, v] of Object.entries(list)) terms.set(k, v) }

/** Текст с терминами в узлы. found собирает встреченные термины. */
export function rich(text: string, found?: Set<string>): Node[] {
  return text.split(/(\[\[[^\]]+\]\])/).filter(Boolean).map((part) => {
    if (!part.startsWith('[[')) return document.createTextNode(part)
    const [key, shown] = part.slice(2, -2).split('|') as [string, string?]
    if (terms.has(key)) found?.add(key)
    else console.warn(`Нет термина «${key}» в словаре`)
    return h('b', { class: 'term' }, shown ?? key)
  })
}

const layer = h('div', { class: 'tips', 'aria-hidden': 'true' })
let timer = 0, owner: unknown = null
/** Чьё пояснение вот-вот откроется. */
let waiting: HTMLElement | null = null

// Стол сменился под неподвижной мышью: пояснение прячется и молчит, пока игрок не тронет мышь.
const mouse = { x: -1, y: -1 }
let hushed: { x: number; y: number } | null = null, wary = false
addEventListener('pointermove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY
  if (hushed && Math.hypot(mouse.x - hushed.x, mouse.y - hushed.y) > 3) { hushed = null; for (const wake of wakers) wake() }
}, { passive: true, capture: true })
/** Кого позвать, когда мышь тронулась после тишины: пояснения вещей сцены открывает не браузер, а сама сцена. */
const wakers = new Set<() => void>()
export const onTipsWake = (wake: () => void) => wakers.add(wake)
/** Игрок что-то сделал: прежнее пояснение больше не о том, на что он смотрит. */
export function hushTips() { hideTip(); hushed = { ...mouse }; wary = true }

/** Пояснение не ложится на подсказку обучения и на имя комбинации. */
function put(place: Place) {
  const w = layer.offsetWidth, hgt = layer.offsetHeight, at = { x: place.x, y: place.y, w: place.w ?? 0, h: place.h ?? 0 }
  const blocks = [...boxesOf('.hint.on').map((box) => ({ box, weight: 6 })), ...boxesOf('.tray-combo.on, .box-tools>*').map((box) => ({ box, weight: 1 }))]
  const box = boxAt(findSpot(w, hgt, at, 14, ['top', 'bottom', 'right', 'left'], blocks).spot, w, hgt, at, 14) ?? { x: Math.max(8, Math.min(innerWidth - w - 8, at.x)), y: Math.max(8, Math.min(innerHeight - hgt - 8, at.y - hgt - 14)) }
  layer.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`
}

/** Показать подсказку у точки или прямоугольника экрана. Для предметов сцены вызывай её сам. */
export function showTip(tip: Tip, place: Place, by: unknown = null) {
  if (hushed) return
  owner = by
  if (!layer.isConnected) document.body.append(layer)
  const found = new Set<string>()
  if (tip.about) rich(tip.about, found)
  const text = tip.text ? tip.text.split('\n').map((line) => h('p', null, rich(line, found))) : null
  const main = h('div', { class: 'tip' }, tip.title && h('div', { class: 'tip-title' }, tip.title), tip.body?.(), text, tip.foot && h('div', { class: 'tip-foot' }, tip.foot))
  const side = [...found].slice(0, 3).map((k) => { const t = terms.get(k)!; return h('div', { class: 'tip tip-term' }, h('div', { class: 'tip-title' }, t.title), h('p', null, t.text.replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a))) })
  layer.replaceChildren(main, ...(side.length ? [h('div', { class: 'tip-side' }, side)] : []))
  layer.classList.add('on')
  put(place)
}
export function hideTip(by: unknown = null) {
  if (by !== null && by !== owner) return
  clearTimeout(timer)
  waiting = null
  layer.classList.remove('on')
  owner = null
}

/** Подсказка для элемента интерфейса: по наведению и по фокусу с клавиатуры. */
export function tip(el: HTMLElement, make: () => Tip | null, delay = 140) {
  const open = (wait: number) => {
    clearTimeout(timer)
    waiting = el
    timer = window.setTimeout(() => {
      waiting = null
      const t = el.isConnected ? make() : null, r = el.getBoundingClientRect()
      if (t) showTip(t, { x: r.x, y: r.y, w: r.width, h: r.height }, el)
    }, wait)
  }
  el.addEventListener('pointerenter', () => { if (!hushed) open(delay) })
  // Мышь тронулась после тишины и всё ещё над этой вещью: теперь о ней можно рассказать.
  el.addEventListener('pointermove', () => { if (wary && !hushed && owner !== el && waiting !== el) { wary = false; open(delay) } })
  el.addEventListener('pointerleave', () => { clearTimeout(timer); waiting = null; hideTip(el) })
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) { hushed = null; open(0) } })
  el.addEventListener('blur', () => hideTip(el))
  el.addEventListener('click', () => { clearTimeout(timer); waiting = null; hideTip(el) })
}
