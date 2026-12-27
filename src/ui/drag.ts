// Перетаскивание с переменой порядка: одна и та же логика у кубиков в лотке и у амулетов на рейке.
export interface DragRow {
  /** Сколько предметов сейчас в ряду. */
  count(): number
  /** Середина места в ряду в пикселях окна. */
  center(slot: number): number
  /** Можно ли сейчас двигать предметы. */
  ready(): boolean
  click(slot: number): void
  start(slot: number): void
  /** Предмет едет за курсором, `to` это место, куда он сейчас ляжет. */
  move(slot: number, dx: number, dy: number, to: number): void
  end(slot: number, to: number): void
}

const FAR = 7

export function dragRow(el: HTMLElement, slotOf: () => number, row: DragRow) {
  let from = 0, x0 = 0, y0 = 0, to = 0, held = false, dragging = false
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || held) return
    held = true; dragging = false; from = to = slotOf(); x0 = e.clientX; y0 = e.clientY
    el.setPointerCapture(e.pointerId)
  })
  el.addEventListener('pointermove', (e) => {
    if (!held) return
    const dx = e.clientX - x0, dy = e.clientY - y0
    if (!dragging) {
      if (Math.hypot(dx, dy) < FAR || !row.ready() || row.count() < 2) return
      dragging = true
      row.start(from)
    }
    const x = row.center(from) + dx
    to = from
    for (let i = 0, best = Infinity; i < row.count(); i++) { const d = Math.abs(row.center(i) - x); if (d < best) { best = d; to = i } }
    row.move(from, dx, dy, to)
  })
  const stop = (drop: boolean) => {
    if (!held) return
    held = false
    if (dragging) { row.end(from, drop ? to : from); el.blur() }
  }
  el.addEventListener('pointerup', () => stop(true))
  el.addEventListener('pointercancel', () => stop(false))
  // Щелчок приходит и после перетаскивания, и с клавиатуры: первый гасим, второй пропускаем.
  // После мыши фокус снимаем: иначе первый же пробел обводит этот предмет рамкой, и он выглядит выбранным.
  el.addEventListener('click', (e) => { if (dragging) dragging = false; else row.click(slotOf()); if (e.detail > 0) el.blur() })
  el.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!step || !e.shiftKey || !row.ready()) return
    const at = slotOf(), next = at + step
    if (next < 0 || next >= row.count()) return
    e.preventDefault()
    row.start(at); row.end(at, next)
  })
}

/** Порядок, в котором предмет `from` встал на место `to`, а соседи раздвинулись. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
