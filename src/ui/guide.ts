import { h } from './dom.ts'
import { rich, type Place } from './tip.ts'

// Подсказка обучения стоит рядом с предметом, о котором говорит. Что и когда сказать, решает src/app/tutorial.ts.
export interface Hint {
  id: string
  text: string
  /** Где стоит предмет. null означает «сейчас не на экране», тогда подсказка прячется. Функция вызывается каждый кадр. */
  at: () => Place | null
  /** Есть кнопка «Понятно». Без неё подсказка ждёт, пока игрок сделает то, о чём она просит. */
  closes: boolean
}

// Подсказка может лечь на клетку, куда игрок ставит дом: мышь проходит сквозь неё, а сама она бледнеет под курсором.
// Если подсказка появилась под неподвижной мышью, она остаётся яркой, пока мышь не тронется: иначе её не прочесть.
const mouse = { x: -1, y: -1, moved: 0 }
addEventListener('pointermove', (e) => { mouse.moved += Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y); mouse.x = e.clientX; mouse.y = e.clientY }, { passive: true })

export class Guide {
  /** Что сказано прямо сейчас. */
  now: Hint | null = null
  /** Сколько миллисекунд игрок видел нынешнюю подсказку. */
  seenFor = 0
  private frame = 0
  private last = 0
  private readonly bubble = h('div', { class: 'hint', role: 'status' })
  private readonly ring = h('div', { class: 'spot' })
  private readonly closed: () => void

  /** `closed` зовётся, когда игрок нажал «Понятно». */
  constructor(closed: () => void) { this.closed = closed }

  show(hint: Hint) {
    this.hide()
    this.now = hint
    this.seenFor = 0
    this.last = performance.now()
    this.bubble.replaceChildren(h('p', null, rich(hint.text)), ...(hint.closes ? [h('button', { class: 'hint-ok', onclick: () => this.closed() }, 'Понятно')] : []))
    document.body.append(this.ring, this.bubble)
    this.follow()
  }

  hide() {
    this.now = null
    cancelAnimationFrame(this.frame)
    this.bubble.classList.remove('on')
    this.ring.classList.remove('on')
  }

  private follow = () => {
    const hint = this.now
    if (!hint) return
    this.frame = requestAnimationFrame(this.follow)
    const p = hint.at(), time = performance.now()
    if (p) this.seenFor += Math.min(100, time - this.last)
    this.last = time
    if (p && !this.bubble.classList.contains('on')) mouse.moved = 0
    this.bubble.classList.toggle('on', !!p)
    this.ring.classList.toggle('on', !!p)
    if (!p) return
    const box = this.bubble.getBoundingClientRect()
    this.bubble.classList.toggle('ghost', !hint.closes && mouse.moved > 12 && mouse.x > box.left && mouse.x < box.right && mouse.y > box.top && mouse.y < box.bottom)
    this.stand(p)
  }

  private stand(p: Place) {
    const w = p.w ?? 0, hgt = p.h ?? 0, bw = this.bubble.offsetWidth, bh = this.bubble.offsetHeight, gap = 26
    Object.assign(this.ring.style, { left: `${p.x - 8}px`, top: `${p.y - 8}px`, width: `${w + 16}px`, height: `${hgt + 16}px` })
    const beside = p.side === 'right' ? p.x + w + gap : p.side === 'left' ? p.x - gap - bw : -1
    if (beside > 8 && beside + bw < innerWidth - 8) {
      const y = Math.max(12, Math.min(innerHeight - bh - 12, p.y + hgt / 2 - bh / 2))
      this.bubble.dataset.side = p.side!
      this.bubble.style.setProperty('--tail', `${Math.max(20, Math.min(bh - 20, p.y + hgt / 2 - y))}px`)
      this.bubble.style.transform = `translate(${Math.round(beside)}px, ${Math.round(y)}px)`
      return
    }
    const fits = p.y + hgt + gap + bh < innerHeight - 12, above = !(p.side === 'bottom' && fits) && p.y - bh - gap > 8
    const x = Math.max(12, Math.min(innerWidth - bw - 12, p.x + w / 2 - bw / 2)), y = above ? p.y - bh - gap : Math.min(innerHeight - bh - 12, p.y + hgt + gap)
    this.bubble.dataset.side = above ? 'top' : 'bottom'
    this.bubble.style.setProperty('--tail', `${Math.max(24, Math.min(bw - 24, p.x + w / 2 - x))}px`)
    this.bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
  }
}
