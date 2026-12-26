import {
  brass, chain, chisel, clack, click, cobble, coin, drum, felt, flame, lute, page, RATE, scroll, shatter, slide, table, VOICES, whoosh, wood,
  type Voice, type Wave,
} from './waves.ts'

/** Удары: у каждого несколько вариантов, чтобы один и тот же звук не строчил пулемётом. */
const HITS = {
  clack: [10, clack], click: [4, click], felt: [6, felt], wood: [4, wood], cobble: [5, cobble], coin: [5, coin], chain: [2, chain],
  thump: [2, (i: number) => table(i, false)], table: [1, (i: number) => table(i, true)], drum: [1, (i: number) => drum(i, false)], rim: [1, (i: number) => drum(i, true)],
  glass: [3, (i: number) => shatter(i, true)], bone: [2, (i: number) => shatter(i, false)], chisel: [2, chisel], whoosh: [2, whoosh], flame: [2, flame], page: [3, page], slide: [3, slide], scroll: [2, scroll],
} as const satisfies Record<string, readonly [number, (seed: number) => Wave]>
export type Hit = keyof typeof HITS
export type Tuned = Voice | 'brass' | 'lute'

/** Ноты, на которых посчитаны голоса. Соседние получаются из них небольшим сдвигом скорости. */
const grid = (from: number, to: number, step: number) => { const out: number[] = []; for (let n = from; n <= to; n += step) out.push(440 * 2 ** ((n - 69) / 12)); return out }
const SPAN = grid(60, 84, 4), LUTE = grid(38, 86, 3)

export interface Take { buffer: AudioBuffer; rate: number }

/** Склад готовых звуков. Каждый считается один раз: заранее понемногу или в миг, когда понадобился. */
export class Bank {
  private readonly ready = new Map<string, AudioBuffer>()
  private readonly last = new Map<Hit, number>()
  private queue: (() => void)[] | null = null

  hit(name: Hit): Take {
    const [count, make] = HITS[name], before = this.last.get(name) ?? -1
    // Любой вариант, кроме прошлого.
    const i = count === 1 ? 0 : (before + 1 + Math.floor(Math.random() * (count - 1))) % count
    this.last.set(name, i)
    return { buffer: this.take(name + i, () => make(i)), rate: 1 }
  }

  note(voice: Tuned, freq: number): Take {
    const near = (voice === 'lute' ? LUTE : SPAN).reduce((a, b) => (Math.abs(Math.log(b / freq)) < Math.abs(Math.log(a / freq)) ? b : a))
    return { buffer: this.take(voice + Math.round(near), () => this.tuned(voice, near)), rate: freq / near }
  }

  /** Посчитать всё заранее, пока страница свободна. Один звук занимает несколько миллисекунд, поэтому кадры не страдают. */
  warm() {
    if (this.queue) return
    const jobs: (() => void)[] = []
    // Сначала то, что звучит чаще всего и раньше всего.
    for (const name of ['clack', 'felt', 'wood', 'page', 'click'] as const) for (let i = 0; i < HITS[name][0]; i++) jobs.push(() => this.take(name + i, () => HITS[name][1](i)))
    for (const f of LUTE) jobs.push(() => this.note('lute', f))
    for (const v of ['town', 'smith', 'mirror', 'cheat', 'road', 'brass', 'painter', 'monk', 'glass', 'grave'] as const) for (const f of SPAN) jobs.push(() => this.note(v, f))
    for (const name of Object.keys(HITS) as Hit[]) for (let i = 0; i < HITS[name][0]; i++) jobs.push(() => this.take(name + i, () => HITS[name][1](i)))
    this.queue = jobs
    const later = (work: (left: () => number) => void) => ('requestIdleCallback' in window
      ? requestIdleCallback((d) => work(() => d.timeRemaining()), { timeout: 1500 })
      : setTimeout(() => work(() => 0), 60))
    const work = (left: () => number) => {
      do jobs.shift()?.(); while (jobs.length && left() > 7)
      if (jobs.length) later(work)
    }
    later(work)
  }

  private tuned(voice: Tuned, freq: number) { return voice === 'lute' ? lute(freq) : voice === 'brass' ? brass(freq) : VOICES[voice](freq) }

  private take(key: string, make: () => Wave): AudioBuffer {
    let buffer = this.ready.get(key)
    if (!buffer) {
      const wave = make()
      buffer = new AudioBuffer({ length: wave.length, sampleRate: RATE })
      buffer.copyToChannel(wave, 0)
      this.ready.set(key, buffer)
    }
    return buffer
  }
}
