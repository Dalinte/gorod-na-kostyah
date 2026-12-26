import { degree, type Sound } from './engine.ts'

const DORIAN = [0, 2, 3, 5, 7, 9, 10] as const
/** Четыре такта по кругу: ля, соль, ре, ля. Ступени лада, от которых строится перебор. */
const CHORDS = [0, 6, 3, 0] as const
const FIGURE = [0, 4, 7, 9, 7, 4, 11, 7] as const

/** Тихая лютня и барабан. Мелодия сочиняется на ходу и не повторяется дословно. */
export class Lute {
  on = true
  private readonly sound: Sound
  private step = 0
  private next = 0
  private tune = 7

  constructor(sound: Sound) {
    this.sound = sound
    setInterval(() => this.plan(), 220)
  }

  /** Ноты ставятся чуть вперёд, поэтому ритм ровный, даже когда страница занята. */
  private plan() {
    const now = this.sound.now
    if (!this.on || !now || document.hidden) { this.next = 0; return }
    if (this.next < now) this.next = now + 0.1
    while (this.next < now + 0.6) { this.play(this.next - now); this.next += 0.31 * (this.step % 2 ? 0.94 : 1.06); this.step++ }
  }

  private play(at: number) {
    const bar = Math.floor(this.step / 8), chord = CHORDS[bar % 4]!, i = this.step % 8, root = 110
    const pluck = (n: number, gain: number, delay = 0) => this.sound.note({ freq: degree(root, DORIAN, n), type: 'triangle', gain, attack: 0.006, decay: 1.1, partial: 12, at: at + delay, pan: (n % 5) * 0.08 - 0.16 }, 'music')
    if (i === 0) pluck(chord - 7, 0.16)
    if (Math.random() > 0.14) pluck(chord + FIGURE[i]!, 0.075)
    // Голос сверху вступает через круг и гуляет по ступеням рядом с аккордом.
    if (Math.floor(bar / 4) % 2 && (i === 0 || i === 3 || i === 6)) {
      this.tune = Math.max(chord + 7, Math.min(chord + 15, this.tune + Math.round((Math.random() - 0.5) * 5)))
      pluck(this.tune, 0.1, 0.01)
    }
    if (i === 0 || i === 5) this.sound.note({ freq: 82, type: 'sine', gain: 0.1, decay: 0.18, bend: -7, at }, 'music')
  }
}
