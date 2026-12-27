import { h } from './dom.ts'
import { boxAt, boxesOf, costOf, findSpot, type Box, type Side, type Spot } from './room.ts'
import { rich, type Place } from './tip.ts'

// Подсказка обучения стоит рядом с предметом, о котором говорит. Что и когда сказать, решает src/app/tutorial.ts.
export interface Hint {
  id: string
  text: string
  /** Где стоит предмет. null означает «сейчас не на экране», тогда подсказка прячется. Функция вызывается каждый кадр. */
  at: () => Place | null
  /** Есть кнопка «Понятно». Без неё подсказка ждёт, пока игрок сделает то, о чём она просит. */
  closes: boolean
  /** Рука показывает движение: щёлкает по месту `from` или ведёт от него к `to`. */
  hand?: { from: () => Place | null; to?: () => Place | null }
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
    this.spot = null
    this.over = false
    this.lies = null
    this.bubble.style.width = ''
    this.seenFor = 0
    this.last = performance.now()
    this.bubble.replaceChildren(h('p', null, rich(hint.text)), ...(hint.closes ? [h('button', {
      class: 'hint-ok', onclick: () => this.closed(),
      // Нажатие целиком принадлежит кнопке: даже если подсказка успеет уйти, отпущенная кнопка мыши не достанется дому под ней.
      onpointerdown: (e: PointerEvent) => (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId),
    }, 'Понятно', h('kbd', null, 'Пробел'))] : []))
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

  private spot: Spot | null = null
  /** Где подсказка стоит сейчас. */
  private lies: Box | null = null
  /** Рядом с предметом места нет: подсказка лежит на нём самом. */
  private over = false
  private judged = 0
  /** Где был предмет, когда выбирали место: он мог ещё ехать. */
  private judgedAt = { x: 0, y: 0 }
  private stand(p: Place) {
    const w = p.w ?? 0, hgt = p.h ?? 0, at = { x: p.x, y: p.y, w, h: hgt }
    Object.assign(this.ring.style, { left: `${p.x - 8}px`, top: `${p.y - 8}px`, width: `${w + 16}px`, height: `${hgt + 16}px` })
    // Мышь над подсказкой: игрок читает её или целится в «Понятно». Сдвинься она сейчас, щелчок достался бы тому, что под ней.
    const l = this.lies
    if (l && mouse.x > l.x - 12 && mouse.x < l.x + l.w + 12 && mouse.y > l.y - 12 && mouse.y < l.y + l.h + 12) return
    let bw = this.bubble.offsetWidth, bh = this.bubble.offsetHeight
    // Место выбираем несколько раз в секунду и без нужды не меняем: прыгающую подсказку не прочесть.
    const now = performance.now()
    if (!this.over && (!this.spot || now - this.judged > 300 || !boxAt(this.spot, bw, bh, at, GAP))) {
      const rode = Math.hypot(p.x - this.judgedAt.x, p.y - this.judgedAt.y) > 12
      this.judged = now
      this.judgedAt = { x: p.x, y: p.y }
      const sides: Side[] = [...new Set<Side>([p.side ?? 'top', 'top', 'bottom', 'right', 'left'])], blocks = blocksOf(at), best = findSpot(bw, bh, at, GAP, sides, blocks)
      if (!this.spot || rode || costOf(this.spot, bw, bh, at, GAP, sides, blocks) > best.cost + 3) this.spot = best.spot
      this.over = !!p.on && best.cost > 3
    }
    if (this.over && p.on) {
      this.bubble.dataset.side = 'on'
      this.bubble.style.width = `${p.on.w}px`
      bh = this.bubble.offsetHeight
      this.lay({ x: Math.max(8, Math.min(innerWidth - p.on.w - 8, p.on.x)), y: p.on.y + p.on.h - bh, w: p.on.w, h: bh })
      return
    }
    const { side } = this.spot!, box = boxAt(this.spot!, bw, bh, at, GAP) ?? { x: 12, y: 12 }
    this.bubble.dataset.side = side
    this.bubble.style.setProperty('--tail', side === 'left' || side === 'right' ? `${Math.max(20, Math.min(bh - 20, p.y + hgt / 2 - box.y))}px` : `${Math.max(24, Math.min(bw - 24, p.x + w / 2 - box.x))}px`)
    this.lay({ x: box.x, y: box.y, w: bw, h: bh })
  }
  private lay(box: Box) {
    this.lies = box
    this.bubble.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`
  }
}

const GAP = 26
/** Чего подсказка не закрывает: сначала то, из чего выбирают, потом остальные вещи стола. */
const CHOICES = '.ware, .smith, .card, .charm, .gift, .sign, .headline>*, .shop-title, .trial-card, .box-tools:not(.away)>*, .aim-note.on, .tray-bar>button:not(.hide), .tray-combo.on, .dock.in, .scales:not([data-mode=off]) .scales-board, .ledger-place.on .tally:not(.under), .shop-side>*'
const THINGS = '.tray, .abacus, .rounds, .res:not(.gone), .knob:not(.gone), .hooks:not(.gone), .box.in, .piecebox:not(.empty)'
function blocksOf(at: Box): { box: Box; weight: number }[] {
  const inside = (a: Box, b: Box) => a.x >= b.x - 2 && a.y >= b.y - 2 && a.x + a.w <= b.x + b.w + 2 && a.y + a.h <= b.y + b.h + 2
  // Сам предмет подсказки считается отдельно, поэтому вещи внутри него пропускаем. И вещь, на которой он лежит, тоже: кнопка стоит на лотке.
  // Под кубиком в лотке есть пустая полоска, её закрывать можно.
  const all = [...boxesOf(CHOICES).map((box) => ({ box, weight: 3 })), ...boxesOf('.seat').map((b) => ({ box: { ...b, h: b.h * 0.86 }, weight: 3 })), ...boxesOf(THINGS).map((box) => ({ box, weight: 0.6 }))]
  return all.filter((x) => !inside(x.box, at) && !inside(at, x.box))
}
