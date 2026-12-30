import type { App } from '../app/contract.ts'
import { paceOf, settings } from '../app/settings.ts'
import { BUILDINGS } from '../content/index.ts'
import { isStar } from '../core/stars.ts'
import type { Cell, DieKindId, LaunchEvent, Source } from '../core/types.ts'
import type { Hit } from './bank.ts'
import type { Sound } from './engine.ts'
import { ladder, major, midi, penta } from './scale.ts'
import type { Voice } from './waves.ts'

type Of<E extends LaunchEvent['e']> = Extract<LaunchEvent, { e: E }>
const GUILD = new Map(BUILDINGS.map((b) => [b.id as string, (b.guild ?? 'town') as Voice]))
/** Насколько голос громче или тише прочих: ровняем на слух частоты, а не пик. */
const LEVEL: Record<Voice, number> = { town: 0.19, smith: 0.155, mirror: 0.11, cheat: 0.19, road: 0.175, painter: 0.13, monk: 0.095, glass: 0.11, grave: 0.22 }
/** Кубик из чего сделан: чуть другая высота стука. */
const HEFT: Partial<Record<DieKindId, number>> = { iron: 0.74, lead: 0.68, gold: 0.84, marble: 0.9, jade: 0.95, glass: 1.18, ice: 1.14, mirror: 1.1, nimble: 1.12, wood: 0.8 }
const near = (gain: number) => gain * (0.82 + Math.random() * 0.36)
/** Столько секунд кубики катятся на соседнюю клетку. Остальной такт они стоят и слушают дома, и стучать им нечем. */
const ROLL = 0.2

/** Кран: пропускает не больше `rate` звуков в секунду, но первые `burst` сразу. Так толпа не превращается в шум. */
class Tap {
  private left: number
  private at = 0
  private readonly rate: number
  private readonly burst: number
  constructor(rate: number, burst: number) { this.rate = rate; this.burst = burst; this.left = burst }
  open(now: number): boolean {
    this.left = Math.min(this.burst, this.left + Math.max(0, now - this.at) * this.rate)
    this.at = now
    if (this.left < 1) return false
    this.left--
    return true
  }
}

/**
 * Звук запуска. События одного кадра собираются вместе и только потом звучат: видно, сколько их,
 * и толпа из шестидесяти кубиков стучит ровной дробью, а не шестьюдесятью ударами в одну точку.
 */
export class LaunchSound {
  private readonly app: App
  private readonly s: Sound
  private batch: LaunchEvent[] = []
  private chains = new Map<number, number>()
  private kinds = new Map<number, DieKindId>()
  private bridges = new Set<string>()
  private stars = new Set<string>()
  private taps!: Record<'act' | 'arrive' | 'coin' | 'small' | 'paint' | 'big', Tap>
  private tick = 0
  private tickAt = 0
  /** Сколько длится переезд на самом деле, со всеми ускорениями. */
  private rollTime = ROLL
  private arrived = 0
  private coming = 5
  private steps = 0
  private width = 9
  private running = false
  /** Кому и в каком такте здание вырезало другую грань: эту перемену уже озвучил резец. */
  private cut = ''

  constructor(app: App, sound: Sound) { this.app = app; this.s = sound; this.reset() }

  /** Событие запуска. При пропуске звучит только итог. */
  hear(e: LaunchEvent, skipped: boolean) {
    if (!this.running) { this.reset(); this.running = true; this.s.hush(0.1, 0.5) }
    if (skipped && e.e !== 'total') return
    if (!this.batch.length) queueMicrotask(() => { const all = this.batch; this.batch = []; this.flush(all) })
    this.batch.push(e)
  }
  /** Запуск закончился, музыка возвращается. */
  done() { if (this.running) { this.running = false; this.s.hush(1, 2.4, 1.1) } }

  private reset() {
    const run = this.app.run, board = run?.board
    this.chains.clear(); this.kinds.clear()
    this.taps = { act: new Tap(10, 3), arrive: new Tap(13, 2), coin: new Tap(7, 2), small: new Tap(6, 2), paint: new Tap(5, 2), big: new Tap(4, 2) }
    this.tick = 0; this.tickAt = this.s.now; this.rollTime = ROLL / paceOf(); this.arrived = 0; this.steps = 0
    this.bridges = new Set(board?.pieces.filter((p) => p.def === 'bridge').map((p) => p.cell.join()) ?? [])
    this.stars = new Set(board?.pieces.filter(isStar).map((p) => p.cell.join()) ?? [])
    this.width = Math.max(6, ...(board?.streets.flatMap((s) => s.cells.map((c) => c[0])) ?? []))
    // Ядро уже знает, сколько кубиков доедет: по этому числу делим лесенку казны.
    this.coming = Math.max(1, this.app.forecast()?.runners.filter((r) => r.fate === 'arrived').length ?? run?.tray.length ?? 5)
    if (this.coming > 14) this.taps.act = new Tap(7, 2)
  }

  private pan(cell: Cell) { return (cell[0] / this.width - 0.5) * 1.3 }
  private house(id: number) { return this.app.run?.board.buildings.find((b) => b.id === id) }
  private voiceOf(source: Source): Voice | null { return source.by === 'building' ? GUILD.get(this.house(source.id)?.def ?? '') ?? 'town' : null }
  private placeOf(source: Source): number {
    const cell = source.by === 'building' ? this.house(source.id)?.cell : source.by === 'piece' ? source.cell : undefined
    return cell ? this.pan(cell) : 0
  }

  private flush(events: readonly LaunchEvent[]) {
    const s = this.s, now = s.now, moves: Of<'move'>[] = [], acts: Of<'act'>[] = []
    for (const e of events) {
      if (e.e === 'move') moves.push(e)
      else if (e.e === 'act') acts.push(e)
      // Звезда отвечает кубику, как здание: дома с таким номером нет, и звучит голос города.
      else if (e.e === 'points' && e.source.by === 'piece' && this.stars.has(e.source.cell.join())) acts.push({ t: e.t, e: 'act', building: -1, runner: e.runner, cell: e.source.cell })
      else this.one(e, now)
    }
    if (moves.length) this.roll(moves, now)
    if (acts.length) this.answer(acts, now)
  }

  // ───────── Стук ─────────

  /** Переезд: кубики ложатся гранями друг за другом слева направо, пока катятся. */
  private roll(moves: Of<'move'>[], now: number) {
    const t = moves.at(-1)!.t
    if (t > this.tick) { this.rollTime = Math.max(0.03, Math.min(ROLL / paceOf(), (now - this.tickAt) / (t - this.tick))); this.tick = t; this.tickAt = now }
    const time = this.rollTime, room = Math.max(1, Math.round(time * 21)), n = moves.length, count = Math.min(n, room)
    moves.sort((a, b) => a.to[0] - b.to[0])
    // Чем больше кубиков стоит за одним ударом, тем он увесистее, но не громче в разы.
    const gain = (settings.speed > 1 ? 0.32 : 0.38) * (n > count ? 1 + 0.13 * Math.log2(n / count) : 1) * (count > 3 ? 0.82 : 1)
    for (let i = 0; i < count; i++) {
      const e = moves[Math.floor((i * n) / count)]!, at = time * (count === 1 ? 0.96 : 0.42 + (0.56 * i) / (count - 1)), rate = (HEFT[this.kinds.get(e.runner) ?? 'bone'] ?? 1) * (0.95 + Math.random() * 0.1)
      const on: Hit = this.bridges.has(e.to.join()) ? 'wood' : 'clack', pan = this.pan(e.to)
      this.s.hit(on, { gain: near(gain) * (on === 'wood' ? 0.8 : 1), at, pan, rate, rank: 0 })
      // Когда кубиков мало, слышна и половина оборота: «т-тук».
      if (n <= 3 && time > 0.12) this.s.hit('clack', { gain: near(0.17), at: time * 0.47 + i * 0.03, pan: pan - 0.04, rate: rate * 1.07, rank: 0 })
    }
  }

  // ───────── Здания ─────────

  private answer(acts: Of<'act'>[], now: number) {
    for (const e of acts) this.chains.set(e.runner, (this.chains.get(e.runner) ?? -1) + 1)
    // Мелодию ведёт кубик с самой длинной цепочкой, остальные подпевают.
    const loud = new Map<string, { e: Of<'act'>; n: number }>()
    for (const e of acts) {
      const kind = GUILD.get(this.house(e.building)?.def ?? '') ?? 'town', n = this.chains.get(e.runner)!, best = loud.get(kind)
      if (!best || n > best.n) loud.set(kind, { e, n })
    }
    const list = [...loud].sort((a, b) => b[1].n - a[1].n).slice(0, 3)
    list.forEach(([kind, { e, n }], i) => {
      if (!this.taps.act.open(now)) return
      const voice = kind as Voice
      this.s.note(voice, ladder(n), { gain: near(LEVEL[voice]) * (e.again ? 0.6 : 1) * (i ? 0.6 : 1), pan: this.pan(e.cell), at: i * 0.018 })
    })
  }

  // ───────── Всё остальное ─────────

  private one(e: LaunchEvent, now: number) {
    const s = this.s, taps = this.taps
    switch (e.e) {
      case 'depart':
        this.kinds.set(e.runner, e.kind)
        s.hit('wood', { gain: 0.13, rate: 0.8, pan: -0.6 })
        s.hit('clack', { gain: 0.17, at: 0.05, pan: -0.55, rate: HEFT[e.kind] ?? 1 })
        break
      case 'sign': if (e.turned && taps.small.open(now)) s.hit('wood', { gain: 0.07, rate: 1.5, pan: this.pan(e.cell) }); break
      case 'face': if (this.cut !== `${e.runner} ${e.t}` && taps.big.open(now)) { s.hit('click', { gain: 0.17, pan: this.placeOf(e.source) }); s.hit('clack', { gain: 0.24, at: 0.1, pan: this.placeOf(e.source) }) } break
      case 'range':
        if (e.to > e.from && taps.small.open(now)) { const pan = this.placeOf(e.source); s.note('town', penta(2), { gain: 0.1, pan }); s.note('town', penta(4), { gain: 0.12, at: 0.06, pan }) }
        break
      case 'twin': {
        this.kinds.set(e.runner, e.kind)
        this.chains.set(e.runner, this.chains.get(e.of) ?? -1)
        // Два одинаковых стука и отражённая нота.
        if (taps.big.open(now)) { const pan = this.pan(e.cell); s.hit('click', { gain: 0.12, pan: pan - 0.1 }); s.hit('click', { gain: 0.12, at: 0.055, pan: pan + 0.1 }); s.note('mirror', penta(7), { gain: 0.1, at: 0.02, pan }) }
        break
      }
      case 'jump': if (taps.big.open(now)) { s.hit('whoosh', { gain: 0.12, pan: this.pan(e.from) }); s.hit('clack', { gain: 0.3, at: 0.24 / paceOf(), pan: this.pan(e.to), rate: 0.9 }) } break
      case 'wild': if (taps.big.open(now)) for (let i = 0; i < 4; i++) s.note('mirror', penta(4 + i), { gain: 0.07, at: i * 0.05, pan: this.placeOf(e.source) }); break
      case 'engrave': this.cut = `${e.runner} ${e.t}`; if (taps.big.open(now)) s.hit('chisel', { gain: 0.2, pan: this.placeOf(e.source) }); break
      case 'coins': if (e.add > 0 && taps.coin.open(now)) { s.hit('coin', { gain: 0.13, pan: this.placeOf(e.source) }); if (e.add > 1) s.hit('coin', { gain: 0.1, at: 0.08, pan: this.placeOf(e.source) }) } break
      case 'burn': if (taps.big.open(now)) s.hit('flame', { gain: 0.24, pan: this.placeOf(e.source) }); break
      case 'break': {
        const kind = this.kinds.get(e.runner)
        if (taps.big.open(now)) s.hit(kind === 'glass' || kind === 'ice' || kind === 'mirror' ? 'glass' : 'bone', { gain: 0.3, pan: this.placeOf(e.source), rank: 2 })
        break
      }
      case 'stall': {
        if (!taps.big.open(now)) break
        // Кубик докрутился и осел: удары реже и ниже, последний глухой.
        const pan = this.pan(e.cell)
        for (let i = 0; i < 3; i++) s.hit('clack', { gain: 0.19 - i * 0.04, at: i * 0.075 + i * i * 0.022, pan, rate: 0.92 - i * 0.08 })
        s.hit('felt', { gain: 0.26, at: 0.36, pan, rate: 0.85 })
        break
      }
      case 'paint': if (taps.paint.open(now)) s.note('painter', penta(1 + e.paints.length * 2), { gain: 0.3, pan: this.placeOf(e.source), rate: 0.97 + Math.random() * 0.06 }); break
      case 'kind':
        this.kinds.set(e.runner, e.to)
        if (taps.big.open(now)) { const pan = this.placeOf(e.source); s.note(e.to === 'glass' || e.to === 'ice' ? 'glass' : 'mirror', penta(3), { gain: 0.12, pan }); s.note('glass', penta(6), { gain: 0.1, at: 0.09, pan }) }
        break
      case 'leave': {
        // Кубик остался у здания: оно отвечает своим голосом на октаву ниже, спокойно и долго.
        const voice = this.voiceOf(e.source) ?? 'monk', pan = this.pan(e.cell)
        s.hit('whoosh', { gain: 0.07, pan })
        s.note(voice, penta(0), { gain: LEVEL[voice] * 0.9, at: 0.3 / paceOf(), pan }); s.note(voice === 'monk' ? 'grave' : 'monk', penta(3), { gain: 0.13, at: 0.36 / paceOf(), pan })
        break
      }
      case 'revive': s.note('grave', penta(3), { gain: 0.26, pan: this.placeOf(e.source) }); s.hit('clack', { gain: 0.2, at: 0.16 }); s.note('town', penta(5), { gain: 0.2, at: 0.2 }); s.note('town', penta(7), { gain: 0.2, at: 0.32 }); break
      case 'arrive': this.arrive(e, now); break
      case 'treasury': if (taps.small.open(now)) s.note('brass', penta(5), { gain: 0.07, pan: 0.55 }); break
      case 'combo': this.combo(e); break
      case 'paintSet': {
        this.steps++
        s.note('painter', penta(4 + this.steps), { gain: 0.3 })
        for (let i = 0; i < Math.min(5, e.runners.length); i++) s.note('town', penta(3 + this.steps + i), { gain: 0.17, at: 0.03 + i * 0.045, pan: i * 0.12 - 0.24 })
        break
      }
      case 'scoreStep': {
        // Гиря на чашу и ступень вверх: каждая прибавка выше прошлой.
        const n = Math.min(11, 4 + this.steps++)
        s.note('brass', penta(n), { gain: 0.17, rank: 2 }); s.note('lute', penta(n - 2), { gain: 0.16, at: 0.012, pan: -0.15 })
        s.hit('thump', { gain: 0.1, rate: 1.25 })
        break
      }
      case 'total': this.total(e); break
      // Осознанная тишина: `points` от зданий, `counter` и `charge` уже слышны в голосе здания, `dieLost` в огне и хрусте, `twinMerged` в толпе не нужен.
      default: break
    }
  }

  /** Кубик упал в чашу: каждый следующий звенит выше прошлого, сколько бы их ни было. */
  private arrive(e: Of<'arrive'>, now: number) {
    const i = this.arrived++
    if (!this.taps.arrive.open(now)) return
    const freq = this.coming <= 10 ? penta(i) : major(Math.min(14, Math.floor((i * 15) / this.coming)))
    // Кубик летит до чаши четверть секунды, чуть вразнобой с соседями.
    const at = (0.25 + ((e.runner * 0.618) % 1) * 0.16 * 0.6) / paceOf(), crowd = this.coming > 14 ? 0.72 : 1
    this.s.note('brass', freq, { gain: 0.18 * crowd, at, pan: 0.5, rank: 2 })
    this.s.hit('clack', { gain: near(0.16) * crowd, at, pan: 0.5, rate: 0.9 })
  }

  /** Комбинация это аккорд. Чем она старше, тем он полнее. */
  private combo(e: Of<'combo'>) {
    const chord = e.mult < 2 ? [60, 67] : e.mult < 4 ? [55, 60, 64, 67] : e.mult < 8 ? [48, 55, 60, 64, 67, 72] : [48, 55, 60, 64, 67, 72, 76, 79]
    this.steps = 0
    this.s.hit('thump', { gain: 0.24 })
    chord.forEach((n, i) => this.s.note('lute', midi(n), { gain: 0.23, at: i * 0.024, pan: (i / chord.length - 0.4) * 0.8, rank: 2 }))
  }

  /** Итог: удар по столу, аккорд и монеты. Доля дани решает, насколько широко и долго. */
  private total(e: Of<'total'>) {
    const s = this.s, share = e.total / Math.max(1, e.tribute), won = e.gathered >= e.tribute
    const tier = share >= 1 || (won && e.gathered - e.total < e.tribute) ? 3 : share >= 0.4 ? 2 : share >= 0.12 ? 1 : 0
    s.hit('table', { gain: [0.42, 0.52, 0.66, 0.8][tier], rank: 2 })
    const chord = [[48, 55, 60], [48, 55, 60, 64], [36, 48, 55, 60, 64, 67], [36, 43, 48, 55, 60, 64, 67, 72, 76]][tier]!
    chord.forEach((n, i) => s.note('lute', midi(n), { gain: 0.24, at: 0.02 + i * 0.02, pan: ((i * 0.618) % 1) * (0.3 + tier * 0.3) - 0.15 * (1 + tier), rank: 2 }))
    if (tier >= 2) s.note('brass', midi(tier === 3 ? 72 : 67), { gain: 0.16, at: 0.03, pan: 0.2, rank: 2 })
    if (tier === 3) { s.note('monk', midi(72), { gain: 0.13, at: 0.1, pan: -0.25, rank: 2 }); s.note('monk', midi(79), { gain: 0.1, at: 0.3, pan: 0.25, rank: 2 }) }
    // Монеты сыплются густо и редеют к концу.
    const coins = Math.round(1 + Math.min(1.6, share) * 14), last = (0.2 + Math.min(1.6, share) * 0.8) / Math.sqrt(paceOf())
    for (let i = 0; i < coins; i++) s.hit('coin', { gain: near(0.105) * (1 - (i / coins) * 0.55), at: 0.1 + last * (i / coins) ** 1.35 + Math.random() * 0.02, pan: 0.35 + (Math.random() - 0.5) * 0.7, rate: 0.9 + Math.random() * 0.22, rank: 1 })
  }
}
