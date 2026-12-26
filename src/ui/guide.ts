import { h } from './dom.ts'
import { rich, type Place } from './tip.ts'

// Обучение: подсказка стоит рядом с предметом, о котором говорит, и гаснет, когда игрок сделал нужное.
export interface Step {
  /** Уникальное имя: показанные шаги хранятся в профиле и второй раз не приходят. */
  id: string
  text: string
  /** Где стоит предмет. null означает «ещё не на экране», тогда подсказка ждёт. Функция вызывается каждый кадр. */
  at: () => Place | null
  /** Имя действия, после которого шаг закончен. Его сообщает игра через guide.did(). Без него есть кнопка «Понятно». */
  until?: string
  /** Затемнить всё, кроме предмета. */
  spot?: boolean
}

// Подсказка может лечь на клетку, куда игрок ставит дом: мышь проходит сквозь неё, а сама она бледнеет под курсором.
// Если подсказка появилась под неподвижной мышью, она остаётся яркой, пока мышь не тронется: иначе её не прочесть.
const mouse = { x: -1, y: -1, moved: 0 }
addEventListener('pointermove', (e) => { mouse.moved += Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y); mouse.x = e.clientX; mouse.y = e.clientY }, { passive: true })

export class Guide {
  enabled = true
  private queue: Step[] = []
  private now: Step | null = null
  private frame = 0
  private readonly bubble = h('div', { class: 'hint', role: 'status' })
  private readonly ring = h('div', { class: 'spot' })
  private readonly seen: Set<string>
  private readonly save: (seen: string[]) => void

  constructor(seen: string[], save: (seen: string[]) => void) { this.seen = new Set(seen); this.save = save }

  /** Поставить шаги в очередь. Уже показанные пропускаются. */
  add(...steps: Step[]) {
    if (!this.enabled) return
    this.queue.push(...steps.filter((s) => !this.seen.has(s.id) && s !== this.now && !this.queue.some((q) => q.id === s.id)))
    if (!this.now) this.next()
  }
  /** Игра сообщает о действии: 'placed', 'launched'. */
  did(action: string) {
    // Шаг ещё ждал очереди, а игрок уже справился сам: объяснять нечего.
    const passed = this.queue.filter((s) => s.until === action)
    if (passed.length) { this.queue = this.queue.filter((s) => s.until !== action); for (const s of passed) this.seen.add(s.id); this.save([...this.seen]) }
    if (this.now?.until === action) this.done()
  }
  has(id: string) { return this.seen.has(id) }
  get active() { return this.now?.id ?? null }
  /** Пропустить обучение целиком. */
  skip() { for (const s of [...(this.now ? [this.now] : []), ...this.queue]) this.seen.add(s.id); this.save([...this.seen]); this.queue = []; this.now = null; this.hide() }
  reset() { this.seen.clear(); this.save([]) }

  private done() {
    if (this.now) { this.seen.add(this.now.id); this.save([...this.seen]) }
    this.now = null
    this.hide()
    window.setTimeout(() => this.next(), 260)
  }
  private hide() { cancelAnimationFrame(this.frame); this.bubble.classList.remove('on'); this.ring.classList.remove('on') }
  private next() {
    if (this.now) return
    const step = (this.now = this.queue.shift() ?? null)
    if (!step) return
    this.bubble.replaceChildren(h('p', null, rich(step.text)), ...(step.until ? [] : [h('button', { class: 'hint-ok', onclick: () => this.done() }, 'Понятно')]))
    this.ring.classList.toggle('dim', !!step.spot)
    document.body.append(this.ring, this.bubble)
    const follow = () => {
      this.frame = requestAnimationFrame(follow)
      const p = step.at()
      if (p && !this.bubble.classList.contains('on')) mouse.moved = 0
      this.bubble.classList.toggle('on', !!p)
      this.ring.classList.toggle('on', !!p)
      if (!p) return
      const box = this.bubble.getBoundingClientRect()
      this.bubble.classList.toggle('ghost', !!step.until && mouse.moved > 12 && mouse.x > box.left && mouse.x < box.right && mouse.y > box.top && mouse.y < box.bottom)
      const w = p.w ?? 0, hgt = p.h ?? 0, bw = this.bubble.offsetWidth, bh = this.bubble.offsetHeight, gap = 26
      if (p.side === 'right') {
        const y = Math.max(12, Math.min(innerHeight - bh - 12, p.y + hgt / 2 - bh / 2))
        this.bubble.dataset.side = 'right'
        this.bubble.style.setProperty('--tail', `${Math.max(20, Math.min(bh - 20, p.y + hgt / 2 - y))}px`)
        this.bubble.style.transform = `translate(${Math.round(Math.min(innerWidth - bw - 12, p.x + w + gap))}px, ${Math.round(y)}px)`
        Object.assign(this.ring.style, { left: `${p.x - 8}px`, top: `${p.y - 8}px`, width: `${w + 16}px`, height: `${hgt + 16}px` })
        return
      }
      const fits = p.y + hgt + gap + bh < innerHeight - 12, above = !(p.side === 'bottom' && fits) && p.y - bh - gap > 8, x = Math.max(12, Math.min(innerWidth - bw - 12, p.x + w / 2 - bw / 2)), y = above ? p.y - bh - gap : Math.min(innerHeight - bh - 12, p.y + hgt + gap)
      this.bubble.dataset.side = above ? 'top' : 'bottom'
      this.bubble.style.setProperty('--tail', `${Math.max(24, Math.min(bw - 24, p.x + w / 2 - x))}px`)
      this.bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
      Object.assign(this.ring.style, { left: `${p.x - 8}px`, top: `${p.y - 8}px`, width: `${w + 16}px`, height: `${hgt + 16}px` })
    }
    follow()
  }
}
