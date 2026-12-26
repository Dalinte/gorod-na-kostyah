import { settings } from '../app/settings.ts'

/** Куда прилетают вещи: места на столе отдаёт index.ts. */
export interface Spots { tray: () => Element; pieces: () => Element; stones: () => Element; hooks: () => Element; board: () => Element }

/** Вещь перелетает дугой туда, где теперь лежит. Снимок положения берут до команды: после неё карты уже нет. */
export function fly(art: Element | null, from: DOMRect | undefined, to: Element) {
  if (!art || !from || settings.calm) return
  const copy = art.cloneNode(true) as HTMLElement, end = to.getBoundingClientRect()
  Object.assign(copy.style, { position: 'fixed', left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, margin: '0', zIndex: '65', pointerEvents: 'none' })
  document.body.append(copy)
  const dx = end.left + end.width / 2 - from.left - from.width / 2, dy = end.top + end.height / 2 - from.top - from.height / 2, small = Math.min(1, Math.max(0.35, end.height / from.height))
  void copy.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 70}px) scale(1.12)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${dx}px, ${dy}px) scale(${small})`, opacity: 0.85 },
  ], { duration: 460, easing: 'cubic-bezier(.45,.05,.35,1)' }).finished.finally(() => copy.remove())
}
