import { settings } from '../app/settings.ts'
import { num } from './dom.ts'

/** Плавно меняет число в подписи. */
export function countTo(el: HTMLElement, to: number, ms = 700, show: (n: number) => string = num) {
  const from = Number(el.dataset.n ?? to)
  el.dataset.n = String(to)
  if (from === to || settings.calm) { el.textContent = show(to); return }
  const start = performance.now(), mark = (el.dataset.run = String(start))
  const step = (now: number) => {
    if (el.dataset.run !== mark) return
    const k = Math.min(1, (now - start) / ms), soft = 1 - (1 - k) ** 3
    el.textContent = show(Math.round(from + (to - from) * soft))
    if (k < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

const acts: (() => void)[] = []
/** Позвать, когда ширина слов меняется без нас: загрузился шрифт игры, сменился размер окна или стол вышел из-за заставки. */
export function onReflow(act: () => void) {
  acts.push(act)
  void document.fonts.ready.then(act)
  let wait = 0
  addEventListener('resize', () => { clearTimeout(wait); wait = window.setTimeout(act, 120) })
}

/** Стол снова виден. Пока его закрывали заставка или старый город, ширины у него не было, и подгонять было нечего. */
export const reflow = () => { for (const act of acts) act() }

/** Текст стоит в своей рамке, каким бы длинным ни вышло число: лишнее ужимается целиком. */
export function squeeze(el: HTMLElement, room: number) {
  el.style.setProperty('--fit', '1')
  const wide = el.scrollWidth
  if (wide > room && room > 0) el.style.setProperty('--fit', (room / wide).toFixed(3))
}
