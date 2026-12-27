/** Прямоугольник на экране: середина и стороны в пикселях окна. */
export interface Box { x: number; y: number; w: number; h: number }

/** Просвет между соседними табличками. */
const GAP = 4
/** Размеры, которые пробуем по очереди: сначала все таблички крупные. */
const SIZES = [1, 0.93, 0.86, 0.8, 0.74, 0.68, 0.62]
/** Сколько раз раздвигаем соседей при каждом размере. */
const ROUNDS = 70

const over = (a: Box, b: Box): [number, number] => [(a.w + b.w) / 2 + GAP - Math.abs(a.x - b.x), (a.h + b.h) / 2 + GAP - Math.abs(a.y - b.y)]

/**
 * Расставить таблички так, чтобы они не ложились друг на друга. Чистый расчёт, без сцены.
 * `want`: где каждая хочет стоять при полном размере, `y` это её низ. Тесным сначала помогает сдвиг, и только потом все становятся меньше:
 * таблички одного размера читаются рядом, а сдвинутая дальше `reach` ушла бы к чужому дому.
 * `walls` занято не нами, `roof` это верх, куда нельзя, `least` самый мелкий размер, который ещё читается.
 */
export function spread(want: readonly Box[], walls: readonly Box[], o: { roof: number; reach: number; least: number }): { size: number; shift: { x: number; y: number }[]; clash: number } {
  let best: ReturnType<typeof spread> | null = null
  for (const size of SIZES) {
    if (best && size < o.least) break
    // Под полосу пути табличка не заходит с самого начала, даже если ей никто не мешает.
    const home = want.map((b): Box => ({ x: b.x, y: Math.max(o.roof + (b.h * size) / 2, b.y - (b.h * size) / 2), w: b.w * size, h: b.h * size })), now = home.map((b) => ({ ...b }))
    /** Самая глубокая накладка, которая осталась. */
    let clash = 0
    for (let round = 0; round <= ROUNDS; round++) {
      const last = round === ROUNDS
      clash = 0
      const part = (a: Box, b: Box, still: boolean) => {
        const [x, y] = over(a, b)
        if (x <= 0 || y <= 0) return
        clash = Math.max(clash, Math.min(x, y))
        if (last) return
        // Раздвигаем туда, куда ближе. Поровну, а от чужого уходим целиком.
        const side = x < y, step = (side ? x : y) * (still ? 1 : 0.5), way = side ? Math.sign(a.x - b.x) || 1 : Math.sign(a.y - b.y) || 1
        if (side) { a.x += way * step; if (!still) b.x -= way * step } else { a.y += way * step; if (!still) b.y -= way * step }
      }
      for (let i = 0; i < now.length; i++) { for (const w of walls) part(now[i]!, w, true); for (let j = i + 1; j < now.length; j++) part(now[i]!, now[j]!, false) }
      if (last || clash <= 0) break
      now.forEach((b, i) => {
        const h = home[i]!
        b.x = Math.max(h.x - o.reach, Math.min(h.x + o.reach, b.x))
        b.y = Math.max(o.roof + b.h / 2, h.y - o.reach, Math.min(h.y + o.reach, b.y))
      })
    }
    const got = { size, shift: now.map((b, i) => ({ x: b.x - want[i]!.x, y: b.y + b.h / 2 - want[i]!.y })), clash }
    if (!best || clash < best.clash) best = got
    // Накладку тоньше просвета глаз не видит.
    if (clash <= GAP) return got
  }
  return best!
}
