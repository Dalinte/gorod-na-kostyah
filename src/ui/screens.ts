import { hideTip, hushTips } from './tip.ts'

// Экраны лежат стопкой: сверху открытый, под ним игра. Esc закрывает верхний, фокус возвращается туда, откуда пришли.
interface Entry { el: HTMLElement; back: Element | null; closable: boolean; onClose?: () => void; muted: Element[] }

export class Screens {
  private readonly stack: Entry[] = []
  private readonly root: HTMLElement
  /** Что делать по Esc, когда открытых экранов нет: обычно пауза. */
  onEscape: () => void = () => {}

  constructor(root: HTMLElement) {
    this.root = root
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const top = this.stack.at(-1)
      if (!top) this.onEscape()
      else if (top.closable) this.close()
    })
  }
  get open() { return this.stack.length > 0 }

  show(el: HTMLElement, o: { closable?: boolean; onClose?: () => void } = {}) {
    hideTip()
    // Всё, что лежит под новым экраном, не ловит ни мышь, ни клавиатуру, пока он открыт.
    const muted = [...this.root.children].filter((c) => c !== el && !c.hasAttribute('inert'))
    const back = document.activeElement
    for (const c of muted) c.setAttribute('inert', '')
    this.stack.push({ el, back, closable: o.closable ?? true, onClose: o.onClose, muted })
    el.classList.add('screen')
    el.setAttribute('role', 'dialog')
    this.root.append(el)
    requestAnimationFrame(() => el.classList.add('on'))
    ;(el.querySelector<HTMLElement>('[autofocus], button:not(:disabled)') ?? el).focus({ preventScroll: true })
    return el
  }
  /** Начинается другое дело: пауза и настройки под вопросом тоже уходят. */
  closeAll() { while (this.stack.length) this.close() }
  close(el?: HTMLElement) {
    const i = el ? this.stack.findIndex((s) => s.el === el) : this.stack.length - 1
    if (i < 0) return
    hideTip()
    const [entry] = this.stack.splice(i, 1)
    entry!.el.classList.remove('on')
    entry!.el.setAttribute('inert', '')
    window.setTimeout(() => entry!.el.remove(), 260)
    for (const c of entry!.muted) c.removeAttribute('inert')
    if (entry!.back instanceof HTMLElement) entry!.back.focus({ preventScroll: true })
    // Карточка ушла, и под неподвижной мышью оказалась чужая вещь: о ней молчим, пока игрок не тронет мышь.
    hushTips()
    entry!.onClose?.()
  }
}
