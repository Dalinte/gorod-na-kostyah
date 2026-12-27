import './sheets.css'
import { GHOSTS } from './ghosts.ts'

// Рисунки едут по сети. Здесь видно, что уже приехало, а остальному на его месте стоит силуэт со спокойным бликом:
// игрок видит, что здесь будет картинка, а не карточка с одним текстом.

export const url = (file: string) => `${import.meta.env.BASE_URL}ui/${file}`

/** Приехало и разобрано: такой рисунок встаёт сразу. */
const here = new Set<string>()
const coming = new Map<string, Promise<void>>()
/** Картинку, на которую никто не смотрит, браузер забывает: держим её сами. */
const kept: HTMLImageElement[] = []

/** Привезти рисунок и заранее его разобрать. `now`: он уже нужен на экране и едет раньше остальных. */
export function bring(file: string, now = false): Promise<void> {
  const old = coming.get(file)
  if (old) return old
  const image = new Image()
  if (now) image.fetchPriority = 'high'
  image.src = url(file)
  // Обрыв сети: силуэт уходит, и браузер ещё раз просит рисунок сам, когда рисует вещь.
  const done = image.decode().then(() => { here.add(file); kept.push(image) }, () => { coming.delete(file) })
  coming.set(file, done)
  return done
}

/** Силуэты тех, кого на листах нет: здание, кубик и открытка с городком. */
const drawn = (box: string, body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box}">${body}</svg>`)}`
const HOUSE = drawn('48 48', '<path d="M10 44V25l-4 1 11-14V6h6v5l5-3 16 18-4-1v19z"/>'), DIE = drawn('48 48', '<path d="M24 4 41 12v22L24 45 7 34V12z"/>')
const LAND = drawn('90 60', '<rect x="1" y="1" width="88" height="58" rx="2" opacity=".34"/><circle cx="71" cy="14" r="4.6" opacity=".5"/><path d="M1 43q17-13 35-4t33-4 20 4v18q0 2-2 2H3q-2 0-2-2z" opacity=".4"/><path d="M9 51v-8l-1.500.5 6.500-6.500 6.500 6.500-1.500-.5v8zM24 51V38l-2 .7 5-5.700v-3h2.500v1l1.500-1.200 8 8.900-2-.7v13zM42 51V26h-1.500v-6h3v2.500h3V20h3v2.500h3V20h3v6H54v25zM58 51V39l-2 .7 8-9 8 9-2-.7v12zM74 51v-7l-1.500.5 6-6 6 6-1.500-.5v7z"/>')

/** Поставить силуэт, пока не исполнится `until`. `of` и `at`: размер и место рисунка на листе, как у самого рисунка. */
function veil(el: HTMLElement, shape: string, until: Promise<unknown>, of = '', at = '') {
  el.classList.add('ghost')
  el.style.setProperty('--shape', `url("${shape}")`)
  if (of) { el.style.setProperty('--of', of); el.style.setProperty('--at', at) }
  void until.then(() => { el.classList.replace('ghost', 'came') })
}
/** Рисунок с листа. */
export function sheetGhost(el: HTMLElement, sheet: string, of: string, at: string): HTMLElement {
  const ghost = GHOSTS[sheet], file = `${sheet}.webp`
  if (ghost && !here.has(file)) veil(el, `data:image/webp;base64,${ghost}`, bring(file, true), of, at)
  return el
}
/** Отдельная картинка: земля или здание. */
export function pictureGhost(el: HTMLElement, file: string): HTMLElement {
  if (!here.has(file)) veil(el, file.startsWith('land-') ? LAND : HOUSE, bring(file, true))
  return el
}
/** Портрет кубика: его не везут, а снимают на месте. */
export const dieGhost = (el: HTMLElement, until: Promise<unknown>) => veil(el, DIE, until)
