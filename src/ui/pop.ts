import { h } from './dom.ts'
import type { Place } from './tip.ts'
import { hideTip } from './tip.ts'

// Маленькая карточка с действиями у предмета: перенести или снести дом, продать амулет.
let open: { el: HTMLElement; owner: unknown; off: () => void } | null = null

export function closePop() {
  if (!open) return false
  open.off()
  const { el } = open
  open = null
  el.classList.remove('on')
  window.setTimeout(() => el.remove(), 160)
  return true
}
export const popOwner = () => open?.owner ?? null

export function showPop(at: Place | DOMRect, owner: unknown, ...kids: Node[]) {
  const place = at instanceof DOMRect ? { x: at.x, y: at.y, w: at.width, h: at.height } : at
  closePop()
  hideTip()
  const el = h('div', { class: 'slip sheet', role: 'dialog' }, kids)
  document.body.append(el)
  const w = el.offsetWidth, tall = el.offsetHeight, gap = 14, wide = place.w ?? 0, high = place.h ?? 0, above = place.y - tall - gap, below = place.y + high + gap
  // Высокая карточка не помещается ни над предметом, ни под ним: тогда она встаёт сбоку, и сам предмет остаётся виден.
  const beside = above < 8 && below + tall > innerHeight - 8, right = place.x + wide + gap
  const x = !beside ? place.x + wide / 2 - w / 2 : right + w < innerWidth - 8 ? right : place.x - w - gap, y = beside ? place.y + high / 2 - tall / 2 : above < 8 ? below : above
  el.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, x)))}px`
  el.style.top = `${Math.round(Math.max(8, Math.min(innerHeight - tall - 8, y)))}px`
  requestAnimationFrame(() => el.classList.add('on'))
  // Щелчок мимо закрывает карточку. Тот щелчок, который её открыл, уже идёт: слушаем со следующего.
  const outside = (e: Event) => { if (!el.contains(e.target as Node)) closePop() }
  const timer = window.setTimeout(() => addEventListener('pointerdown', outside, true))
  open = { el, owner, off: () => { clearTimeout(timer); removeEventListener('pointerdown', outside, true) } }
  el.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true })
}

// Отказ: короткая фраза у курсора говорит, что сделать.
const oops = h('div', { class: 'oops sheet', role: 'alert' })
const mouse = { x: 0, y: 0 }
let timer = 0
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY }, { passive: true })
export function sayNo(text: string) {
  if (!oops.isConnected) document.body.append(oops)
  hideTip()
  oops.replaceChildren(h('span', null, text))
  const x = mouse.x || innerWidth / 2, y = mouse.y || innerHeight * 0.6, w = oops.offsetWidth, tall = oops.offsetHeight
  oops.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, x + 18)))}px, ${Math.round(Math.max(8, Math.min(innerHeight - tall - 8, y - tall - 16)))}px)`
  oops.classList.add('on')
  clearTimeout(timer)
  timer = window.setTimeout(() => oops.classList.remove('on'), 1400 + text.length * 34)
}
