import type { App, Cue } from '../app/contract.ts'
import { settings } from '../app/settings.ts'
import { BUILDINGS } from '../content/index.ts'
import type { Cell, CityEvent, RunState } from '../core/types.ts'
import type { Play, Sound } from './engine.ts'
import { JOY, joyTime, type Show } from '../scene/feastplan.ts'
import { CUT, TOSS, cutStep, tossTime, wasPips } from '../scene/remade.ts'
import { midi, penta } from './scale.ts'
import type { Voice } from './waves.ts'

const GUILD = new Map(BUILDINGS.map((b) => [b.id as string, (b.guild ?? 'town') as Voice]))
/** Что нажимается: всё это звучит одним тихим касанием. */
const PRESS = 'button:not(:disabled),[role=button],[role=switch],a[href]'

/** Руки игрока: кубики в сукне, дома на земле, покупки, экраны. */
export class HandSound {
  private readonly app: App
  private readonly s: Sound
  private readonly last = new Map<string, number>()
  private lit: number
  private seen: RunState | null

  constructor(app: App, sound: Sound, root: Element | null) {
    this.app = app; this.s = sound; this.lit = app.profile.lit.length; this.seen = app.run
    addEventListener('pointerdown', (e) => {
      const on = e.target instanceof Element ? e.target.closest(PRESS) : null
      if (!on || e.button !== 0) return
      // Кубик в лотке это кость, а не кнопка.
      if (on.classList.contains('seat')) this.s.hit('click', { gain: 0.075, bus: 'hand' })
      else this.press()
    })
    addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && document.activeElement?.matches(PRESS)) this.press() })
    // Открылась книга, меню или новый экран: перелистнули лист.
    if (root) new MutationObserver((list) => {
      if (list.some((m) => [...m.addedNodes].some((n) => n instanceof Element && n.matches('.veil, .place-screen')))) this.page()
    }).observe(root, { childList: true })
  }

  /** Один и тот же звук не чаще, чем раз в `gap` секунд. */
  private free(name: string, gap: number) {
    const now = performance.now() / 1000
    if (now - (this.last.get(name) ?? -9) < gap) return false
    this.last.set(name, now)
    return true
  }
  private press() { if (this.free('press', 0.05)) this.s.hit('wood', { gain: 0.055, rate: 1.45, bus: 'hand' }) }
  private page() { if (this.free('page', 0.5)) this.s.hit('page', { gain: 0.1, bus: 'hand' }) }
  private pan(cell?: Cell) { return cell ? Math.max(-0.6, Math.min(0.6, (cell[0] - 4) * 0.15)) : 0 }
  private place(id: number): Cell { return this.app.run?.board.buildings.find((b) => b.id === id)?.cell ?? [4, 3] }

  /** Дом встал на землю, и его гильдия коротко отозвалась: игрок сразу узнаёт её голос. */
  private land(cell: Cell, at: number, voice?: Voice) {
    const pan = this.pan(cell)
    this.s.hit('thump', { gain: 0.42, at, pan }); this.s.hit('cobble', { gain: 0.13, at: at + 0.025, pan }); this.s.hit('cobble', { gain: 0.07, at: at + 0.09, pan, rate: 1.2 })
    if (voice) this.s.note(voice, penta(0), { gain: 0.15, at: at + 0.09, pan })
  }

  city(e: CityEvent) {
    const s = this.s
    switch (e.e) {
      case 'rolled': this.toss(e.rerolled.length || e.dice.length); this.recut(e.dice.filter((t) => !e.rerolled.length || e.rerolled.includes(t.die))); break
      // Дом падает на землю через треть секунды, перенос идёт чуть дольше.
      case 'built': this.land(e.building.cell, 0.3, GUILD.get(e.building.def)); break
      case 'moved': s.hit('wood', { gain: 0.1, rate: 0.9, pan: this.pan(e.from) }); this.land(e.to, 0.42); break
      case 'raised': {
        const pan = this.pan(this.place(e.building))
        s.hit('thump', { gain: 0.26, pan }); s.hit('wood', { gain: 0.16, at: 0.07, pan }); s.hit('wood', { gain: 0.13, at: 0.15, pan, rate: 1.2 })
        for (let i = 0; i < 3; i++) s.note('town', penta(3 + i * 2), { gain: 0.2, at: 0.16 + i * 0.08, pan })
        break
      }
      case 'razed': s.hit('bone', { gain: 0.16, rate: 0.6 }); for (let i = 0; i < 4; i++) s.hit(i % 2 ? 'wood' : 'cobble', { gain: 0.2 - i * 0.03, at: 0.03 + i * 0.075, rate: 0.85 }); break
      // Сколько клеток легло, столько камней и слышно, но не больше шести. У кольца в две клетки своих камней нет: слышно его концы.
      case 'paved': if (this.free('paved', 0.12)) { const own = e.street.cells, cells = own.length ? own : [e.street.from, e.street.into], n = Math.min(6, Math.max(3, Math.round(cells.length / 3))); for (let i = 0; i < n; i++) s.hit('cobble', { gain: 0.2 * (0.8 + Math.random() * 0.3), at: i * 0.055, pan: this.pan(cells[Math.floor((i * cells.length) / n)]), rate: 0.94 + i * 0.03 }) } break
      case 'streetGone': for (let i = 0; i < 3; i++) s.hit('cobble', { gain: 0.14, at: i * 0.05, rate: 1 - i * 0.06 }); break
      case 'pieceLaid': s.hit('wood', { gain: 0.17, pan: this.pan(e.piece.cell) }); s.hit('cobble', { gain: 0.16, at: 0.03, pan: this.pan(e.piece.cell) }); break
      case 'pieceBack': s.hit('wood', { gain: 0.13, rate: 0.85, pan: this.pan(e.cell) }); break
      case 'pieceGained': s.hit('wood', { gain: 0.16 }); s.hit('wood', { gain: 0.1, at: 0.08, rate: 1.15 }); break
      case 'dieGained': s.hit('felt', { gain: 0.26 }); s.hit('click', { gain: 0.1, at: 0.02 }); s.hit('felt', { gain: 0.14, at: 0.12 }); s.note('town', penta(5), { gain: 0.15, at: 0.05 }); break
      case 'faceChanged': s.hit('chisel', { gain: 0.17 }); break
      case 'amuletHung': s.hit('chain', { gain: 0.17 }); break
      case 'amuletRaised': s.hit('chain', { gain: 0.14 }); s.hit('chisel', { gain: 0.13, at: 0.09 }); s.note('brass', penta(3), { gain: 0.1, at: 0.16 }); break
      case 'decree': s.hit('page', { gain: 0.09 }); s.hit('thump', { gain: 0.4, at: 0.17 }); s.hit('wood', { gain: 0.12, at: 0.175, rate: 0.75 }); s.note('brass', penta(3), { gain: 0.11, at: 0.24 }); break
      case 'ruleGained': s.hit('thump', { gain: 0.22 }); s.note('town', penta(4), { gain: 0.17, at: 0.06 }); break
      case 'money': this.purse(e.coins); break
      case 'roundWon': [0, 2, 3, 5].forEach((n, i) => s.note('lute', penta(n + 2), { gain: 0.24, at: i * 0.13, rank: 2 })); s.note('brass', penta(5), { gain: 0.12, at: 0.39 }); break
      case 'roundStarted': s.hit('rim', { gain: 0.24 }); s.hit('drum', { gain: 0.34, at: 0.2 }); s.note('lute', penta(0), { gain: 0.2, at: 0.2 }); s.note('lute', penta(3), { gain: 0.18, at: 0.23 }); break
      case 'shopOpened': s.hit('chain', { gain: 0.08, rate: 1.1 }); s.hit('wood', { gain: 0.14, at: 0.03, rate: 0.8 }); break
      case 'roadsShown': case 'rewardWaiting': this.page(); break
      case 'offered': if (this.free('offered', 0.3)) for (let i = 0; i < Math.min(3, e.offers.length); i++) s.hit('page', { gain: 0.045, at: 0.12 + i * 0.09, rate: 1.25 }); break
      case 'buildingClosed': s.hit('wood', { gain: 0.2, rate: 0.7 }); break
      // Осознанная тишина: `dieSold` звучит деньгами, `runWon` и `runLost` доигрывает лютня.
      default: break
    }
  }

  /** Деньги. Пришли: монеты сыплются. Ушли: одна легла на прилавок. */
  private purse(coins: number) {
    const s = this.s
    if (coins > 0) { const n = Math.min(6, 1 + Math.ceil(coins / 2)); for (let i = 0; i < n; i++) s.hit('coin', { gain: 0.105 * (1 - i * 0.09), at: i * 0.07 + Math.random() * 0.015, rate: 0.95 + Math.random() * 0.12 }) }
    if (coins < 0 && this.free('pay', 0.1)) { s.hit('coin', { gain: 0.11, rate: 0.86 }); s.hit('wood', { gain: 0.09, at: 0.035 }) }
  }

  /** Бросок: кубики вылетают из руки, падают на сукно, подскакивают дважды и катятся, задевая друг друга. */
  private toss(n: number) {
    const s = this.s, pace = 1 / Math.max(1, settings.speed * 0.75)
    if (settings.calm) { for (let i = 0; i < Math.min(3, n); i++) s.hit('felt', { gain: 0.2, at: i * 0.05 }); return }
    // Кость гремит в ладони, пока кубики летят.
    for (let i = 0; i < Math.min(4, n + 1); i++) s.hit('click', { gain: 0.05 + i * 0.012, at: i * 0.055 * pace, pan: -0.25 + i * 0.05 })
    const shown = Math.min(7, n), loud = shown > 3 ? 0.8 : 1
    for (let i = 0; i < shown; i++) {
      const time = (TOSS.fly + i * TOSS.next + Math.random() * TOSS.spare) * pace, pan = shown === 1 ? 0 : (i / (shown - 1) - 0.5) * 0.8, o = (gain: number, k: number, rate = 1): Play => ({ gain: gain * loud * (0.85 + Math.random() * 0.3), at: time * k + Math.random() * 0.02, pan, rate })
      s.hit('felt', o(0.36, 0.44)); s.hit('clack', o(0.075, 0.44))
      s.hit('felt', o(0.19, 0.68, 1.1)); s.hit('felt', o(0.1, 0.82, 1.2))
      if (i) s.hit('click', o(0.1, 0.5 + Math.random() * 0.35))
    }
  }

  /** Выпали переделанные грани: резец скребёт по каждой, коротко и вполголоса. Больше трёх разом уже шум. */
  private recut(thrown: readonly { die: number; face: number }[]) {
    if (settings.calm) return
    const cuts = thrown.filter((t) => { const die = this.app.run?.dice.find((d) => d.id === t.die); return die && wasPips(die, t.face) }).length, pace = Math.max(1, settings.speed * 0.75)
    for (let i = 0; i < Math.min(3, cuts); i++) this.s.hit('chisel', { gain: 0.085 * (i ? 0.7 : 1), at: (tossTime(thrown.length) + CUT.hold + i * cutStep(cuts)) / pace, pan: -0.15 + i * 0.15, rate: 1.05 + i * 0.05 })
  }

  /** Редкая комбинация в лотке: по ноте на прыжок каждого кубика, всё выше, и в конце звон с монетами. */
  joy(dice: number, big: boolean) {
    const s = this.s, end = joyTime(dice), loud = big ? 1 : 0.72
    for (let i = 0; i < dice; i++) { s.note('mirror', penta(2 + i), { gain: 0.085 * loud, at: JOY.from + i * JOY.hop, pan: (i / dice - 0.5) * 0.5 }); s.hit('click', { gain: 0.05 * loud, at: JOY.from + i * JOY.hop }) }
    for (const n of big ? [72, 79, 84] : [72, 79]) s.note('brass', midi(n), { gain: 0.1 * loud, at: end, rank: 2 })
    for (let i = 0; i < (big ? 6 : 3); i++) s.hit('coin', { gain: 0.075 * loud, at: end + 0.04 + i * 0.075, rate: 0.95 + Math.random() * 0.15, pan: Math.random() * 0.5 - 0.25 })
  }

  /**
   * Праздник Джекпота. В первый раз удары идут за кубиками, каждый на ступень выше, потом слово бьёт аккордом и играет фанфара.
   * Дальше в той же игре это один звонкий удар и монеты. Пропустили щелчком: всё замолкает.
   */
  feast(show: Show | null) {
    const s = this.s, tag = 'feast'
    if (!show) { s.quiet(tag, 0.16); s.hush(1, 1.6, 0.2); return }
    const { plan, again, pomp } = show, loud = pomp.big ? 1 : 0.78, at = plan.slam, mid = (i: number, n: number) => (n > 1 ? i / (n - 1) - 0.5 : 0)
    s.hush(0.1, 0.12)
    if (!again) plan.lands.forEach((t, i) => {
      s.hit('felt', { gain: 0.3 * loud, at: t, pan: mid(i, plan.lands.length) * 0.8, tag }); s.hit('clack', { gain: 0.1 * loud, at: t, tag })
      s.note('brass', penta(i), { gain: 0.13 * loud, at: t, pan: mid(i, plan.lands.length) * 0.8, rank: 2, tag }); s.hit('drum', { gain: (0.1 + i * 0.022) * loud, at: t, rate: 1.15, tag })
    })
    const chord = (notes: readonly number[], when: number, gain: number) => notes.forEach((n, i) => s.note('lute', midi(n), { gain: gain * loud, at: when + i * 0.012, pan: mid(i, notes.length) * 0.7, rank: 2, tag }))
    s.hit('table', { gain: (again ? 0.42 : 0.7) * loud, at, rank: 2, tag })
    chord(again ? [48, 55, 60, 64, 67, 72] : [36, 43, 48, 55, 60, 64, 67, 72, 76], at, 0.24)
    for (const n of again ? [72, 79] : [72, 76, 79]) s.note('brass', midi(n), { gain: 0.13 * loud, at: at + 0.01, rank: 2, tag })
    if (!again) {
      // Фанфара: три ступени вверх и долгая верхняя.
      const beat = pomp.big ? 0.15 : 0.12
      ;[[67, 72, 76], [69, 74, 77], [71, 74, 79], [72, 76, 79, 84]].forEach((notes, i) => { const t = at + 0.32 + i * beat; chord(notes, t, 0.2); s.note('brass', midi(notes.at(-1)!), { gain: 0.12 * loud, at: t, rank: 2, tag }) })
      s.note('monk', midi(84), { gain: 0.1 * loud, at: at + 0.32 + 3 * beat, rank: 2, tag }); s.hit('drum', { gain: 0.3 * loud, at: at + 0.32 + 3 * beat, tag })
    }
    const rain = again ? 5 : 15, long = again ? 0.3 : 1.1
    for (let i = 0; i < rain * loud; i++) s.hit('coin', { gain: 0.085 * loud * (1 - (i / rain) * 0.5), at: at + 0.05 + long * (i / rain) ** 1.3, pan: Math.random() - 0.5, rate: 0.9 + Math.random() * 0.24, rank: 0, tag })
    // Монеты приза звенят в запасе, каждая чуть выше.
    plan.coins.forEach((t, i) => { s.hit('coin', { gain: 0.12, at: t + plan.fly, pan: -0.55, rate: 0.95 + i * 0.03, tag }); if (i === plan.coins.length - 1) s.note('brass', midi(84), { gain: 0.1, at: t + plan.fly, pan: -0.5, rank: 2, tag }) })
  }

  /** Состояние сменилось без событий: кубик переставили, амулет перевесили, шаг отменили. */
  state(run: RunState | null, quiet: boolean) {
    const was = this.seen
    this.seen = run
    if (!run || !was || !quiet || run.seed !== was.seed) return
    if (run.tray !== was.tray && run.tray.length && run.tray.length === was.tray.length) { this.s.hit('felt', { gain: 0.22 }); this.s.hit('click', { gain: 0.07, at: 0.01 }) }
    else if (run.amulets !== was.amulets && run.amulets.length === was.amulets.length) this.s.hit('chain', { gain: 0.07 })
    else if (run.board !== was.board || run.offers !== was.offers) { this.s.hit('page', { gain: 0.06, rate: 0.9 }); this.s.hit('wood', { gain: 0.1, at: 0.05, rate: 0.85 }) }
  }

  /** Звук к анимации интерфейса. Предметы въезжают по одному, поэтому каждый чуть отличается высотой. */
  cue(name: Cue) {
    if (name === 'slide') this.s.hit('slide', { gain: 0.22, rate: 0.95 + Math.random() * 0.1 })
    else { this.last.set('page', performance.now() / 1000); this.s.hit('scroll', { gain: 0.17 }) }
  }

  /** Взял вещь в руку: лёгкий подъём с дерева. */
  hold(kind: string) { if (kind !== 'empty' && this.free('hold', 0.08)) this.s.hit('wood', { gain: 0.09, rate: 1.2 }) }
  /** Нельзя: два мягких касания пальцем по дереву, без упрёка. */
  refuse() { if (this.free('no', 0.2)) { this.s.hit('wood', { gain: 0.15, rate: 0.72 }); this.s.hit('wood', { gain: 0.11, at: 0.1, rate: 0.64 }) } }

  /** Окно в старом городе зажглось: спичка, тепло и тихий колокол. */
  window(lit: number) {
    if (lit > this.lit) { this.s.hit('flame', { gain: 0.13 }); [0, 2, 4].forEach((n, i) => this.s.note('mirror', penta(n + 3), { gain: 0.12, at: 0.14 + i * 0.12, pan: i * 0.2 - 0.2 })); this.s.note('monk', penta(5), { gain: 0.1, at: 0.42 }) }
    this.lit = lit
  }
}
