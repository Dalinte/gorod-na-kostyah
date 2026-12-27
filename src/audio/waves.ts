/**
 * Мастерская звука: чистые функции, которые считают волны ударов, струн и звона. Ни браузера, ни случая снаружи:
 * одинаковое зерно даёт одинаковую волну. Предмет описан модами: это частоты, на которых он звенит, и сколько каждая живёт.
 */
export const RATE = 48000
export type Wave = Float32Array<ArrayBuffer>
/** Частота, сила и время затухания в e раз. */
type Mode = readonly [freq: number, amp: number, tau: number]

export function dice(seed: number): () => number {
  let a = (seed * 0x9e3779b1) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const blank = (seconds: number): Wave => new Float32Array(Math.ceil(seconds * RATE))

/** Удар по предмету. `soft` это время касания: чем мягче боёк, тем плавнее начало и меньше верха. */
function strike(out: Wave, modes: readonly Mode[], at = 0, level = 1, soft = 0.0004) {
  const from = Math.round(at * RATE)
  for (const [freq, amp, tau] of modes) {
    if (freq > 9000) continue
    // Вращение вектора вместо синуса на каждую точку: втрое быстрее.
    const w = (2 * Math.PI * freq) / RATE, c = Math.cos(w), s = Math.sin(w), fade = Math.exp(-1 / (tau * RATE)), rise = Math.exp(-1 / (soft * RATE))
    const end = Math.min(out.length, from + Math.ceil(tau * 8 * RATE))
    let x = 1, y = 0, e = amp * level, r = 1
    for (let i = from; i < end; i++) {
      out[i]! += y * e * (1 - r)
      const nx = x * c - y * s
      y = x * s + y * c; x = nx
      e *= fade; r *= rise
    }
  }
}

interface Hiss { at?: number; level?: number; tau: number; attack?: number; low?: number; high?: number }
/** Шорох: шум между `high` и `low` герц. Два прохода среза убирают электронное шипение сверху. */
function hiss(out: Wave, rnd: () => number, o: Hiss) {
  const from = Math.round((o.at ?? 0) * RATE), attack = (o.attack ?? 0.0003) * RATE, tau = o.tau * RATE, end = Math.min(out.length, from + Math.ceil(attack + tau * 7))
  const a = 1 - Math.exp((-2 * Math.PI * (o.low ?? 3000)) / RATE), b = 1 - Math.exp((-2 * Math.PI * (o.high ?? 20)) / RATE)
  // Срез отнимает силу: возвращаем её, чтобы уровень не зависел от полосы.
  const level = (o.level ?? 1) * Math.min(6, 1 / Math.sqrt(a))
  let l1 = 0, l2 = 0, h = 0
  for (let i = from; i < end; i++) {
    const t = i - from
    l1 += a * (rnd() * 2 - 1 - l1); l2 += a * (l1 - l2); h += b * (l2 - h)
    out[i]! += (l2 - h) * level * (t < attack ? t / attack : Math.exp((attack - t) / tau))
  }
}

/** Низкий удар с просевшей высотой: стол, барабан, земля. */
function boom(out: Wave, from: number, to: number, drop: number, tau: number, level = 1, at = 0) {
  const start = Math.round(at * RATE)
  let phase = 0
  for (let i = start; i < out.length; i++) {
    const t = (i - start) / RATE
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t / drop))) / RATE
    out[i]! += Math.sin(phase) * level * Math.exp(-t / tau) * (1 - Math.exp(-t / 0.0015))
  }
}

/** Пик ровно единица, тихий хвост отрезан, конец без щелчка. */
function finish(out: Wave, floor = 0.003): Wave {
  let peak = 0, mean = 0
  for (const v of out) mean += v
  mean /= out.length
  for (let i = 0; i < out.length; i++) { out[i]! -= mean * Math.min(1, i / 200); peak = Math.max(peak, Math.abs(out[i]!)) }
  let last = out.length - 1
  while (last > 0 && Math.abs(out[last]!) < peak * floor) last--
  const n = Math.min(out.length, last + 480), fade = Math.min(480, n), cut = out.slice(0, n)
  for (let i = 0; i < n; i++) cut[i] = (cut[i]! / (peak || 1)) * (i > n - fade ? (n - i) / fade : 1)
  return cut
}

// ───────── Стук ─────────

/** Кость о камень: сухой щелчок с двумя-тремя призвуками и коротким телом камня. */
export function clack(seed: number): Wave {
  const r = dice(seed + 11), out = blank(0.09), bone = 1600 + r() * 900, stone = 235 + r() * 110
  const hit = (at: number, level: number) => {
    strike(out, [
      [bone, 1, 0.0085], [bone * (1.44 + r() * 0.1), 0.62, 0.0062], [bone * (1.88 + r() * 0.12), 0.34, 0.004],
      [stone, 0.62, 0.0135], [stone * (1.72 + r() * 0.2), 0.45, 0.0105], [stone * 3.1, 0.35, 0.007],
    ], at, level, 0.00025)
    hiss(out, r, { at, level: 0.55 * level, tau: 0.0022, low: 5200, high: 600 })
  }
  hit(0, 1)
  // Кубик редко ложится сразу всей гранью: половина ударов с тихим вторым касанием.
  if (seed % 2) hit(0.012 + r() * 0.011, 0.22 + r() * 0.16)
  return finish(out)
}

/** Кость о кость: выше и суше камня. */
export function click(seed: number): Wave {
  const r = dice(seed + 41), out = blank(0.05), f = 2050 + r() * 700
  strike(out, [[f, 1, 0.0055], [f * 1.5, 0.45, 0.004], [f * 0.42, 0.55, 0.006], [430 + r() * 120, 0.4, 0.008]], 0, 1, 0.0003)
  hiss(out, r, { level: 0.2, tau: 0.0018, low: 3500, high: 700 })
  return finish(out)
}

/** Кубик упал на сукно: глухое тело, кость слышна едва. */
export function felt(seed: number): Wave {
  const r = dice(seed + 71), out = blank(0.16), f = 165 + r() * 50
  strike(out, [[f, 1, 0.022], [f * 1.9, 0.5, 0.015], [f * 3.4, 0.22, 0.009], [1500 + r() * 500, 0.16, 0.0045]], 0, 1, 0.0011)
  hiss(out, r, { level: 0.35, tau: 0.012, low: 850, high: 90 })
  return finish(out)
}

/** Дерево по дереву: ставни, ящик, ворота. */
export function wood(seed: number): Wave {
  const r = dice(seed + 101), out = blank(0.22), f = 270 + r() * 90
  strike(out, [[f, 1, 0.03], [f * 2.1, 0.5, 0.017], [f * 3.3, 0.24, 0.01], [f * 0.52, 0.5, 0.03]], 0, 1, 0.0007)
  hiss(out, r, { level: 0.22, tau: 0.006, low: 1600, high: 150 })
  return finish(out)
}

/** Камень мостовой лёг на землю. */
export function cobble(seed: number): Wave {
  const r = dice(seed + 131), out = blank(0.2), f = 380 + r() * 150
  strike(out, [[f, 1, 0.017], [f * 1.63, 0.6, 0.012], [f * 2.7, 0.3, 0.008], [150 + r() * 30, 0.8, 0.028]], 0, 1, 0.0005)
  hiss(out, r, { level: 0.35, tau: 0.009, low: 1800, high: 200 })
  hiss(out, r, { at: 0.03, level: 0.07, tau: 0.028, low: 2200, high: 500 })
  return finish(out)
}

/** Тяжёлый удар по столу: итог казны, дом встал на землю. */
export function table(seed: number, heavy: boolean): Wave {
  const r = dice(seed + 151), out = blank(heavy ? 0.7 : 0.4), k = heavy ? 1 : 1.35
  boom(out, 128 * k, 62 * k, 0.028, heavy ? 0.14 : 0.075)
  strike(out, [[142 * k, 0.5, 0.06], [233 * k, 0.4, 0.036], [417 * k, 0.26, 0.018], [705 * k, 0.12, 0.01]], 0, 1, 0.0012)
  hiss(out, r, { level: 0.3, tau: 0.02, low: 700, high: 60 })
  // Стол отзывается: мелочь на нём подскочила.
  if (heavy) for (let i = 0; i < 3; i++) strike(out, [[620 + r() * 500, 0.05, 0.012], [300 + r() * 90, 0.07, 0.016]], 0.06 + i * 0.045 + r() * 0.02)
  return finish(out)
}

/** Бубен с тёплой кожей: низкий удар и мягкий хлопок по краю. */
export function drum(seed: number, rim: boolean): Wave {
  const r = dice(seed + 171), out = blank(rim ? 0.3 : 0.9)
  if (rim) { strike(out, [[196, 1, 0.045], [322, 0.5, 0.03], [470, 0.25, 0.018]], 0, 1, 0.0014); hiss(out, r, { level: 0.22, tau: 0.018, low: 1300, high: 150 }) }
  else { boom(out, 112, 73, 0.05, 0.2); strike(out, [[117, 0.35, 0.12], [156, 0.2, 0.08]], 0, 1, 0.003); hiss(out, r, { level: 0.18, tau: 0.025, low: 420, high: 50 }) }
  return finish(out)
}

// ───────── Металл и стекло ─────────

/** Монета о монету. Высокие призвуки гаснут первыми, поэтому звон тёплый. */
export function coin(seed: number): Wave {
  const r = dice(seed + 201), out = blank(0.5), f = 1480 + r() * 520
  const ring = (at: number, level: number, k: number) => strike(out, [[f * k, 1, 0.075], [f * k * 1.51, 0.55, 0.05], [f * k * 2.32, 0.3, 0.028], [f * k * 3.1, 0.1, 0.014], [f * k * 0.37, 0.25, 0.012]], at, level, 0.0004)
  ring(0, 0.6, 1)
  ring(0.034 + r() * 0.02, 1, 1.12 + r() * 0.08)
  return finish(out)
}

/** Латунная гиря или чаша весов на ноте. */
export function brass(freq: number): Wave {
  const out = blank(1.1)
  strike(out, [[freq, 1, 0.21], [freq * 1.004, 0.4, 0.26], [freq * 2.72, 0.26, 0.085], [freq * 4.9, 0.08, 0.03], [235, 0.3, 0.014]], 0, 1, 0.0009)
  return finish(out)
}

/** Связка латуни: амулет повис на крючок. */
export function chain(seed: number): Wave {
  const r = dice(seed + 231), out = blank(0.7)
  for (let i = 0; i < 5; i++) { const f = 1150 + r() * 1300; strike(out, [[f, 1, 0.05], [f * 1.57, 0.4, 0.028], [f * 2.4, 0.14, 0.014]], i * 0.052 + r() * 0.02, 0.9 * 0.72 ** i, 0.0006) }
  strike(out, [[784, 0.5, 0.16], [784 * 2.71, 0.1, 0.05]], 0.05, 1, 0.002)
  return finish(out)
}

/** Кубик или стекло разбились: короткий хруст и россыпь осколков, без свиста. */
export function shatter(seed: number, glass: boolean): Wave {
  const r = dice(seed + 261), out = blank(0.6)
  hiss(out, r, { level: 0.5, tau: 0.014, low: 3200, high: 600 })
  strike(out, [[310, 0.6, 0.016], [540, 0.4, 0.012]])
  for (let i = 0; i < (glass ? 18 : 9); i++) {
    const at = r() ** 2 * (glass ? 0.3 : 0.14), f = glass ? 1500 + r() * 2900 : 900 + r() * 1700, tau = glass ? 0.018 + r() * 0.045 : 0.006 + r() * 0.006
    strike(out, [[f, 1, tau], [f * 1.63, 0.35, tau * 0.5]], at, (0.5 * (0.4 + r())) / (1 + at * 9))
  }
  return finish(out)
}

/** Резец по кости: три царапины и искра. */
export function chisel(seed: number): Wave {
  const r = dice(seed + 291), out = blank(0.6)
  for (let i = 0; i < 3; i++) { hiss(out, r, { at: i * 0.05, level: 0.5 + i * 0.12, tau: 0.011, attack: 0.006, low: 2900, high: 900 }); strike(out, [[1700 + r() * 500, 0.3, 0.006]], i * 0.05) }
  strike(out, [[1046, 0.55, 0.13], [1046 * 2.74, 0.16, 0.05]], 0.13)
  return finish(out)
}

// ───────── Воздух, вода, бумага ─────────

export function whoosh(seed: number): Wave {
  const r = dice(seed + 311), out = blank(0.3), n = out.length
  let a = 0, b = 0, h = 0
  for (let i = 0; i < n; i++) {
    const k = i / n, bell = Math.sin(Math.PI * k) ** 2, c = 1 - Math.exp((-2 * Math.PI * (320 + 900 * bell)) / RATE)
    a += c * (r() * 2 - 1 - a); b += c * (a - b); h += 0.02 * (b - h)
    out[i] = (b - h) * bell
  }
  return finish(out)
}

/** Огонь занялся: выдох и редкий треск. */
export function flame(seed: number): Wave {
  const r = dice(seed + 331), out = blank(0.8)
  hiss(out, r, { level: 0.6, tau: 0.13, attack: 0.05, low: 620, high: 70 })
  for (let i = 0; i < 8; i++) { const at = 0.05 + r() * 0.42; hiss(out, r, { at, level: 0.45 * r(), tau: 0.0025, low: 2400, high: 500 }); strike(out, [[700 + r() * 900, 0.12, 0.005]], at) }
  return finish(out)
}

/** Лист пергамента. */
export function page(seed: number): Wave {
  const r = dice(seed + 351), out = blank(0.34)
  for (let i = 0; i < 5; i++) hiss(out, r, { at: i * 0.03 + r() * 0.018, level: 0.3 + 0.5 * Math.sin(((i + 0.7) / 5) * Math.PI), tau: 0.016 + r() * 0.012, attack: 0.014, low: 2100, high: 420 })
  hiss(out, r, { at: 0.17, level: 0.5, tau: 0.014, low: 500, high: 90 })
  return finish(out)
}

/** Предмет въехал на стол: шорох по сукну нарастает и кончается мягким касанием через 0,26 с. */
export function slide(seed: number): Wave {
  const r = dice(seed + 371), out = blank(0.5)
  hiss(out, r, { level: 0.5, tau: 0.02, attack: 0.24, low: 780, high: 160 })
  strike(out, [[190 + r() * 40, 1, 0.024], [430 + r() * 60, 0.4, 0.013], [820, 0.12, 0.007]], 0.26, 1.1, 0.0012)
  return finish(out)
}

/** Свиток развернулся: пергамент шуршит волнами, в конце валик касается стола. */
export function scroll(seed: number): Wave {
  const r = dice(seed + 391), out = blank(0.75)
  for (let i = 0; i < 9; i++) hiss(out, r, { at: i * 0.048 + r() * 0.014, level: 0.55 - i * 0.035, tau: 0.02 + r() * 0.012, attack: 0.02, low: 1900, high: 380 })
  strike(out, [[260, 0.5, 0.026], [540, 0.22, 0.014]], 0.47, 0.8, 0.001)
  return finish(out)
}

// ───────── Струна ─────────

interface Pluck { seconds?: number; bright?: number; ring?: number; at?: number; level?: number; place?: number }
/** Карплус и Стронг: щипок бежит по струне кругами и на каждом круге теряет верх. */
function pluck(out: Wave, freq: number, rnd: () => number, o: Pluck = {}) {
  const damp = 0.5 - 0.3 * Math.min(1, freq / 900), full = RATE / freq - damp, whole = Math.floor(full - 0.2), part = full - whole, all = (1 - part) / (1 + part)
  const line = new Float32Array(whole), soft = 1 - Math.exp((-2 * Math.PI * (o.bright ?? 1900)) / RATE)
  let a = 0, b = 0, sum = 0
  for (let i = 0; i < whole; i++) { a += soft * (rnd() * 2 - 1 - a); b += soft * (a - b); line[i] = b; sum += b }
  // Палец щиплет не у самого края: часть гармоник пропадает, и струна звучит кругло.
  const near = Math.max(1, Math.round(whole * (o.place ?? 0.21))), shape = line.map((v, i) => v - sum / whole - (line[(i - near + whole) % whole]! - sum / whole) * 0.9)
  let peak = 0
  for (const v of shape) peak = Math.max(peak, Math.abs(v))
  line.set(shape.map((v) => v / peak))
  const loss = 10 ** (-3 / (freq * (o.ring ?? 2.4))), from = Math.round((o.at ?? 0) * RATE), level = o.level ?? 1
  let k = 0, past = 0, inp = 0, res = 0
  for (let i = from; i < out.length; i++) {
    const v = line[k]!, low = (v * (1 - damp) + past * damp) * loss
    past = v
    res = all * low + inp - all * res
    inp = low
    line[k] = res
    k = k + 1 === whole ? 0 : k + 1
    out[i]! += v * level * Math.min(1, (i - from) / 60)
  }
}

/** Отзвук корпуса: три широких горба, из-за которых струна звучит деревянной. */
function body(out: Wave, bumps: readonly (readonly [freq: number, q: number, amount: number])[]) {
  const dry = out.slice()
  for (const [f, q, amount] of bumps) {
    const w = (2 * Math.PI * f) / RATE, alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha, b0 = alpha / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - alpha) / a0
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    for (let i = 0; i < out.length; i++) {
      const x = dry[i]!, y = b0 * (x - x2) - a1 * y1 - a2 * y2
      x2 = x1; x1 = x; y2 = y1; y1 = y
      out[i]! += y * amount
    }
  }
}
const LUTE = [[118, 3, 0.8], [235, 3.5, 0.9], [440, 3, 0.5]] as const

/** Струна лютни: парная, вторая расстроена на волосок, поэтому звук живой. */
export function lute(freq: number, seed = 1): Wave {
  const r = dice(seed * 97 + Math.round(freq)), out = blank(Math.min(2.8, 1.5 + 220 / freq)), bright = 1500 + freq * 1.4, ring = 3.4 - Math.min(1.9, freq / 420)
  pluck(out, freq * 0.9994, r, { bright, ring })
  pluck(out, freq * 1.0008, r, { bright: bright * 0.8, ring: ring * 0.9, at: 0.006, level: 0.6 })
  body(out, LUTE)
  hiss(out, r, { level: 0.02, tau: 0.006, low: 1500, high: 200 })
  return finish(out, 0.004)
}

// ───────── Голоса гильдий: одна нота, свой предмет ─────────

export const VOICES = {
  /** Кузнецы: молоток по наковальне, глухо и коротко. */
  smith(f: number): Wave {
    const out = blank(0.8), r = dice(f)
    strike(out, [[f, 1, 0.13], [f * 2.76, 0.3, 0.06], [f * 5.4, 0.08, 0.018], [148, 0.55, 0.03], [290, 0.35, 0.016]], 0, 1, 0.0006)
    hiss(out, r, { level: 0.16, tau: 0.004, low: 2600, high: 500 })
    return finish(out)
  },
  /** Зеркальщики: мягкие колокольца, за каждым идёт отражение. */
  mirror(f: number): Wave {
    const out = blank(1.2), bar: Mode[] = [[f, 1, 0.2], [f * 2.003, 0.2, 0.12], [f * 4.02, 0.12, 0.045]]
    strike(out, bar, 0, 1, 0.002); strike(out, bar, 0.1, 0.42, 0.004); strike(out, bar, 0.2, 0.16, 0.006)
    return finish(out)
  },
  /** Шулеры: колода прошуршала, струну прижали пальцем. */
  cheat(f: number): Wave {
    const out = blank(0.5), r = dice(f)
    pluck(out, f, r, { at: 0.052, ring: 0.42, bright: 1500, place: 0.35 })
    for (let i = 0; i < 5; i++) hiss(out, r, { at: i * 0.0125 - i * i * 0.0004, level: 0.2 + i * 0.05, tau: 0.0032, low: 2700, high: 650 })
    body(out, LUTE)
    return finish(out)
  },
  /** Дорожники: деревянный брусок на камне. */
  road(f: number): Wave {
    const out = blank(0.5), r = dice(f)
    strike(out, [[f, 1, 0.075], [f * 3.93, 0.26, 0.02], [f * 9.2, 0.05, 0.006], [196, 0.4, 0.022]], 0, 1, 0.0008)
    hiss(out, r, { level: 0.16, tau: 0.006, low: 1500, high: 200 })
    return finish(out)
  },
  /** Красильщики: капля упала в чан, пузырьки всплыли на ноте. */
  painter(f: number): Wave {
    const out = blank(0.6), r = dice(f), drop = (at: number, k: number, level: number, tau: number) => {
      const from = Math.round(at * RATE)
      let phase = 0
      for (let i = from; i < out.length; i++) {
        const t = (i - from) / RATE
        // Пузырёк всплывает, и его тон ползёт вверх к ноте.
        phase += (2 * Math.PI * f * k * (1 - 0.32 * Math.exp(-t / 0.028))) / RATE
        out[i]! += Math.sin(phase) * level * Math.exp(-t / tau) * (1 - Math.exp(-t / 0.0025))
      }
    }
    drop(0.004, 1, 1, 0.09); drop(0.07, 1.5, 0.4, 0.04); drop(0.115, 2, 0.22, 0.03)
    hiss(out, r, { level: 0.3, tau: 0.02, attack: 0.003, low: 1100, high: 200 })
    hiss(out, r, { at: 0.05, level: 0.08, tau: 0.045, attack: 0.02, low: 1800, high: 500 })
    return finish(out)
  },
  /** Монахи: маленький колокол, негромкий и долгий. */
  monk(f: number): Wave {
    const out = blank(2)
    strike(out, [[f * 0.5, 0.3, 0.42], [f, 1, 0.4], [f * 1.0035, 0.45, 0.46], [f * 2.005, 0.28, 0.22], [f * 3.01, 0.15, 0.13], [f * 4.17, 0.05, 0.06]], 0, 1, 0.0025)
    return finish(out, 0.004)
  },
  /** Стеклодувы: бокал, по которому щёлкнули ногтем. */
  glass(f: number): Wave {
    const out = blank(1)
    strike(out, [[f, 1, 0.2], [f * 1.003, 0.35, 0.24], [f * 2.32, 0.3, 0.1], [f * 4.25, 0.1, 0.035]], 0, 1, 0.0005)
    strike(out, [[2300, 0.1, 0.004], [480, 0.2, 0.008]])
    return finish(out)
  },
  /** Могильщики: ком земли и низкая струна на две октавы ниже. */
  grave(f: number): Wave {
    const out = blank(1.1), r = dice(f)
    pluck(out, f / 4, r, { ring: 1.5, bright: 900, place: 0.3, at: 0.02 })
    body(out, LUTE)
    boom(out, 105, 66, 0.03, 0.06, 0.9)
    hiss(out, r, { level: 0.35, tau: 0.035, low: 480, high: 60 })
    hiss(out, r, { at: 0.05, level: 0.07, tau: 0.04, low: 1500, high: 300 })
    return finish(out)
  },
  /** Общие здания: струна лютни, приглушённая ладонью. */
  town(f: number): Wave {
    const out = blank(0.9), r = dice(f)
    pluck(out, f, r, { ring: 0.9, bright: 1300 + f, place: 0.27 })
    body(out, LUTE)
    return finish(out)
  },
}
export type Voice = keyof typeof VOICES

/** Небольшая комната с деревянными стенами: короткий хвост, верх гаснет раньше низа. */
export function room(seed: number): Wave {
  const r = dice(seed + 401), out = blank(0.95)
  let a = 0, b = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, c = 1 - Math.exp((-2 * Math.PI * (500 + 3300 * Math.exp(-t / 0.16))) / RATE)
    a += c * (r() * 2 - 1 - a); b += c * (a - b)
    out[i] = b * Math.exp(-t / 0.17) * Math.min(1, t / 0.006)
  }
  return finish(out, 0.0005)
}
