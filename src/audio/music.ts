import type { Sound } from './engine.ts'
import { midi } from './scale.ts'

/** Где сейчас игрок: от этого зависят темп, регистр и барабан. */
export type Mood = 'menu' | 'build' | 'shop' | 'trial'

/** Такт мелодии: длина в восьмых и нота. В такте шесть восьмых, размер три четверти. */
type Bar = readonly (readonly [length: number, note: number])[]
/** Бас и три средних голоса. */
type Chord = readonly [bass: number, a: number, b: number, c: number]

const Am: Chord = [45, 57, 60, 64], C: Chord = [48, 55, 60, 64], G: Chord = [43, 55, 59, 62], D: Chord = [50, 57, 62, 66], Em: Chord = [40, 55, 59, 64]

/** Тема города: ля дорийский, подъём «раз-и-два» и мягкий спуск. По ней узнают игру. */
const OPEN: Bar = [[3, 69], [1, 71], [2, 72]]
const THEME: readonly Bar[] = [
  OPEN, [[4, 76], [2, 72]], [[3, 74], [1, 72], [2, 71]], [[2, 72], [4, 69]],
  OPEN, [[4, 76], [2, 79]], [[3, 78], [1, 76], [2, 74]], [[6, 76]],
  [[3, 81], [1, 79], [2, 76]], [[4, 79], [2, 76]], [[3, 74], [1, 76], [2, 74]], [[4, 72], [2, 71]],
  OPEN, [[2, 76], [2, 74], [2, 72]], [[3, 71], [1, 72], [2, 71]], [[6, 69]],
]
const UNDER: readonly Chord[] = [Am, Am, G, Am, Am, C, D, Em, Am, C, G, Am, Am, C, G, Am]

/** Та же тема, прочитанная от до: в лавке она светлеет. */
const FAIR_OPEN: Bar = [[3, 60], [1, 62], [2, 64]]
const FAIR: readonly Bar[] = [
  FAIR_OPEN, [[4, 67], [2, 64]], [[3, 66], [1, 64], [2, 62]], [[2, 64], [4, 60]],
  FAIR_OPEN, [[4, 67], [2, 71]], [[3, 69], [1, 67], [2, 66]], [[6, 67]],
  [[3, 72], [1, 71], [2, 67]], [[4, 71], [2, 67]], [[3, 66], [1, 67], [2, 66]], [[4, 64], [2, 62]],
  FAIR_OPEN, [[2, 67], [2, 66], [2, 64]], [[3, 62], [1, 64], [2, 62]], [[6, 60]],
]
const FAIR_UNDER: readonly Chord[] = [C, C, D, C, C, Em, D, G, C, G, D, C, C, Em, G, C]

const CALM: readonly (readonly Chord[])[] = [[Am, Em, C, G, D, Am, Em, Am], [Am, C, G, D, Am, Em, D, Am], [C, G, Am, Em, C, D, Em, Am]]
const FAIR_CALM: readonly (readonly Chord[])[] = [[C, G, Am, Em, C, D, G, C], [C, Em, D, G, C, Am, D, G]]

/** Кусок программы: мелодия с такта `from`, спокойный перебор или тишина. */
type Part = { play: 'theme'; from: number; bars: number; shift?: number } | { play: 'calm'; bars: number } | { play: 'rest'; bars: number }
interface Style { beat: number; drum: boolean; fair: boolean; broken: boolean; parts: readonly Part[] }

/** `beat` это длина четверти в секундах. Около трети времени музыка молчит: город слышно, и она не надоедает. */
const STYLES: Record<Mood, Style> = {
  menu: { beat: 0.74, drum: false, fair: false, broken: false, parts: [
    { play: 'theme', from: 0, bars: 16 }, { play: 'calm', bars: 8 }, { play: 'rest', bars: 4 }, { play: 'theme', from: 8, bars: 8, shift: -12 }, { play: 'calm', bars: 8 }, { play: 'rest', bars: 5 },
  ] },
  build: { beat: 0.7, drum: false, fair: false, broken: true, parts: [
    { play: 'calm', bars: 8 }, { play: 'theme', from: 0, bars: 8, shift: -12 }, { play: 'rest', bars: 5 }, { play: 'calm', bars: 8 }, { play: 'theme', from: 8, bars: 8 }, { play: 'rest', bars: 7 },
    { play: 'theme', from: 0, bars: 16, shift: -12 }, { play: 'calm', bars: 8 }, { play: 'rest', bars: 8 },
  ] },
  shop: { beat: 0.56, drum: false, fair: true, broken: true, parts: [
    { play: 'theme', from: 0, bars: 16 }, { play: 'calm', bars: 8 }, { play: 'rest', bars: 5 }, { play: 'theme', from: 8, bars: 8 }, { play: 'rest', bars: 7 },
  ] },
  trial: { beat: 0.76, drum: true, fair: false, broken: false, parts: [
    { play: 'theme', from: 0, bars: 8, shift: -12 }, { play: 'calm', bars: 8 }, { play: 'rest', bars: 3 }, { play: 'theme', from: 8, bars: 8, shift: -12 }, { play: 'calm', bars: 4 }, { play: 'rest', bars: 5 },
  ] },
}

/** Последняя фраза: победа приводит тему в светлое до, поражение медленно укладывает её на низкое ля. */
const ENDINGS: Record<'won' | 'lost', { beat: number; bars: readonly Bar[]; under: readonly Chord[]; last: readonly number[] }> = {
  won: { beat: 0.5, bars: [[[3, 72], [1, 74], [2, 76]], [[3, 79], [1, 78], [2, 76]], [[3, 74], [1, 76], [2, 78]], [[2, 79], [4, 83]]], under: [C, Em, D, G], last: [36, 48, 55, 60, 64, 67, 72, 76, 84] },
  lost: { beat: 0.86, bars: [[[2, 64], [2, 62], [2, 60]], [[3, 59], [1, 60], [2, 59]]], under: [C, G], last: [45, 52, 57] },
}

const shake = (amount: number) => (Math.random() - 0.5) * 2 * amount
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!

/** Лютня играет по тактам: такт ставится целиком чуть заранее, поэтому настроение меняется ровно на его границе. */
export class Lute {
  private readonly sound: Sound
  private mood: Mood = 'menu'
  /** На каком куске остановилось каждое настроение: возвращаясь, музыка продолжает, а не начинает сначала. */
  private readonly place: Record<Mood, number> = { menu: 0, build: 0, shop: 0, trial: 0 }
  private playing: Mood | null = null
  private bar = 0
  private next = 0
  private calm: readonly Chord[] = CALM[0]!
  private top = 72

  constructor(sound: Sound) {
    this.sound = sound
    setInterval(() => this.plan(), 120)
  }

  turn(mood: Mood) { this.mood = mood }

  /** Закончить игру фразой победы или поражения, потом помолчать. */
  end(how: 'won' | 'lost') {
    const s = this.sound
    if (s.silent || !s.heard('music')) return
    const { beat, bars, under, last } = ENDINGS[how], eighth = beat / 2, quiet = how === 'lost' ? 0.8 : 1
    s.cut(0.5); s.hush(1, 0.25)
    let at = 0.55
    bars.forEach((bar, i) => {
      this.chord(under[i]!, at, eighth, quiet, false)
      this.voice(bar, at, eighth, 0, quiet)
      // Последний такт чуть замедляется.
      at += eighth * 6 * (i === bars.length - 1 ? 1.06 : 1)
    })
    last.forEach((n, i) => this.pluck(n, at + i * (how === 'won' ? 0.03 : 0.07), 0.27 * quiet, 2))
    if (how === 'won') { s.hit('drum', { gain: 0.4, at, bus: 'music', rank: 2 }); s.note('monk', midi(72), { gain: 0.2, at: at + 0.1, bus: 'music', rank: 2 }) }
    this.playing = null
    this.next = s.now + at + 9
  }

  private plan() {
    const s = this.sound
    if (s.silent || s.paused || !s.heard('music') || document.hidden) { this.next = 0; return }
    const now = s.now
    // Пауза, скрытая вкладка или долгий кадр: начинаем новый такт отсюда, а не догоняем.
    if (this.next < now) this.next = now + 0.15
    while (this.next < now + 0.4) this.next += this.step(this.next - now)
  }

  /** Поставить один такт. Возвращает его длину в секундах. */
  private step(at: number): number {
    if (this.playing !== this.mood) { this.playing = this.mood; this.bar = 0; this.begin() }
    const style = STYLES[this.mood], part = style.parts[this.place[this.mood]! % style.parts.length]!, eighth = style.beat / 2, i = this.bar, final = i === part.bars - 1
    if (part.play === 'theme') {
      const n = part.from + i, shift = part.shift ?? 0
      this.chord((style.fair ? FAIR_UNDER : UNDER)[n]!, at, eighth, 0.9, style.broken && i % 2 === 1)
      this.voice((style.fair ? FAIR : THEME)[n]!, at, eighth, shift, shift ? 1.12 : 1)
    } else if (part.play === 'calm') {
      const chord = this.calm[i % this.calm.length]!
      this.chord(chord, at, eighth, 0.95, !final)
      // Сверху иногда ложится долгая нота: ближайшая к прошлой из этого аккорда.
      if (i % 2 === 0 && Math.random() < 0.75) {
        const near = chord.slice(1).flatMap((v) => [v, v + 12]).filter((v) => v !== this.top && v >= 62 && v <= 79)
        this.top = near.reduce((a, b) => (Math.abs(b - this.top) < Math.abs(a - this.top) ? b : a), near[0] ?? 69)
        this.pluck(this.top, at + eighth * (Math.random() < 0.5 ? 0 : 2), 0.19)
      }
    } else if (i === 0) this.pluck(style.fair ? 48 : 45, at, 0.2)
    if (style.drum) {
      // Барабан не замолкает и в паузах, только тише: испытание рядом.
      const level = part.play === 'rest' ? 0.6 : 1
      this.sound.hit('drum', { gain: 0.42 * level, at: at + 0.004, bus: 'music' })
      if (i % 2) { this.sound.hit('rim', { gain: 0.13 * level, at: at + eighth * 4, bus: 'music' }); this.sound.hit('drum', { gain: 0.2 * level, at: at + eighth * 5, bus: 'music' }) }
      else this.sound.hit('rim', { gain: 0.1 * level, at: at + eighth * 3, bus: 'music' })
    }
    if (++this.bar >= part.bars) { this.bar = 0; this.place[this.mood]++; this.begin() }
    return eighth * 6
  }
  private begin() { this.calm = pick(STYLES[this.mood].fair ? FAIR_CALM : CALM) }

  private voice(bar: Bar, at: number, eighth: number, shift: number, level: number) {
    let t = 0
    for (const [length, note] of bar) { this.pluck(note + shift, at + t * eighth, 0.31 * level * (t === 0 ? 1.08 : 0.94), 2); t += length }
  }

  /** Аккорд под мелодией: бас на раз, средние голоса на два и три или перебором по восьмым. */
  private chord([bass, a, b, c]: Chord, at: number, eighth: number, level: number, broken: boolean) {
    this.pluck(bass, at, 0.27 * level)
    if (broken) [a, b, c, b, a].forEach((n, i) => { if (i < 4 || Math.random() < 0.6) this.pluck(n, at + (i + 1) * eighth, 0.115 * level * (i === 1 ? 1.2 : 1), 0) })
    else { this.pluck(a, at + 2 * eighth, 0.11 * level, 0); this.pluck(b, at + 2 * eighth + 0.018, 0.1 * level, 0); this.pluck(b, at + 4 * eighth, 0.1 * level, 0); this.pluck(c, at + 4 * eighth + 0.018, 0.1 * level, 0) }
  }

  /** Живая рука: каждая нота чуть раньше или позже и чуть громче или тише. */
  private pluck(note: number, at: number, gain: number, rank: 0 | 1 | 2 = 1) {
    this.sound.note('lute', midi(note), { gain: gain * (1 + shake(0.1)), at: Math.max(0, at + shake(0.007)), pan: (note - 62) * 0.013, bus: 'music', rank })
  }
}
