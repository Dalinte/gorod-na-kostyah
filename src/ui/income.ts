import type { App } from '../app/contract.ts'
import { slot } from '../app/save.ts'
import { ROAD_LEVELS } from '../content/index.ts'
import type { GameEvent, RoadLevel, RunState } from '../core/types.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import { amulet, amuletArt, road, token } from './look.ts'
import { coins } from './text.ts'
import { tip } from './tip.ts'

/** Одна прибавка раунда: за сам раунд, за лишний ход, за путь или от амулета. `id`: какой путь, какой амулет. */
interface Part { why: 'round' | 'spare' | 'road' | 'trial' | 'amulet'; coins: number; id?: string }
interface Kept { of: string; parts: readonly Part[] }
/** «Награда за сложную цель». */
export const GOAL: Record<RoadLevel, string> = { easy: 'лёгкую', normal: 'среднюю', hard: 'сложную' }
/** В каком порядке стоят бирки. */
const ORDER: readonly Part['why'][] = ['round', 'spare', 'road', 'trial', 'amulet']

/** Амулеты, которые платят в конце раунда. */
const payers = (run: RunState) => run.amulets.filter((a) => amulet(a.id).effects.some((e) => e.on === 'roundEnd' && (Array.isArray(e.do) ? e.do : [e.do]).some((d) => d.op === 'coins')))

/** Откуда взялись монеты раунда: бирки рядом с запасом, пока открыта лавка. */
export class Income {
  readonly el = h('div', { class: 'income', 'aria-label': 'Монеты за раунд' })
  private readonly app: App
  /** Запись лежит рядом с забегом: после перезагрузки посреди лавки бирки на месте. */
  private readonly box = slot<Kept>('kosti.income', 1)
  private kept: Kept | null
  private drawn = ''

  constructor(app: App) { this.app = app; this.kept = this.box.load() }

  /** Монеты пришли: запоминаем, за что каждая. За лишние ходы платят в миг победы, за остальное при выходе в лавку. */
  note(run: RunState, events: readonly GameEvent[]) {
    const money = events.flatMap((e) => (e.e === 'money' && e.coins > 0 ? [e] : [])), paid = money.filter((e) => e.why === 'amulet'), from = payers(run), known = from.length === paid.length
    const before = this.kept?.of === this.of(run) && !money.some((e) => e.why === 'spare') ? this.kept.parts.filter((p) => p.why === 'spare') : []
    this.kept = {
      of: this.of(run), parts: [...before, ...money.flatMap((e): Part[] => {
        switch (e.why) {
          case 'round': return [{ why: 'round', coins: e.coins }]
          case 'spare': return Array.from({ length: Math.max(1, run.launchesLeft) }, () => ({ why: 'spare', coins: e.coins / Math.max(1, run.launchesLeft) }))
          case 'road': return [{ why: 'road', coins: e.coins, id: run.road ?? undefined }]
          case 'trial': return [{ why: 'trial', coins: e.coins }]
          case 'amulet': return [{ why: 'amulet', coins: e.coins, ...(known ? { id: from[paid.indexOf(e)]!.id } : {}) }]
          default: return []
        }
      })].sort((a, b) => ORDER.indexOf(a.why) - ORDER.indexOf(b.why)),
    }
    this.box.save(this.kept)
  }

  update(run: RunState) {
    const parts = run.phase !== 'shop' ? [] : this.kept?.of === this.of(run) ? this.kept.parts : this.plain(run), key = JSON.stringify([this.of(run), parts])
    if (key === this.drawn) return
    this.drawn = key
    this.el.replaceChildren(...parts.map((p, i) => {
      const chip = h('span', { class: 'income-chip', style: { '--i': i } }, h('b', null, `+${p.coins}`), this.sign(p))
      tip(chip, () => ({ title: this.say(p), text: `${coins(p.coins)}.` }))
      return chip
    }))
  }

  private of(run: RunState) { return `${run.seed} ${run.round}` }

  /** Записи нет, лавку открыли ещё в прошлой версии игры: то, что следует из правил. */
  private plain(run: RunState): Part[] {
    const rules = this.app.rules(), gift = run.road ? road(run.road).reward.coins ?? 0 : 0
    return [
      { why: 'round', coins: rules.roundCoins }, ...Array.from({ length: rules.spareCoins ? run.launchesLeft : 0 }, (): Part => ({ why: 'spare', coins: rules.spareCoins })),
      ...(gift ? [{ why: 'road' as const, coins: gift, id: run.road! }] : []),
    ]
  }

  private sign(p: Part): HTMLElement {
    switch (p.why) {
      case 'round': return token('flagWon')
      case 'spare': return token('die')
      // Дорога на значке ничего не говорила: награду дали за цель, которую игрок выбрал сам, так её и зовём.
      case 'road': return p.id ? h('span', { class: 'income-word' }, ROAD_LEVELS[road(p.id).level].name) : glyph('road')
      case 'trial': return glyph('trial')
      case 'amulet': return p.id ? amuletArt(p.id) : glyph('amulet')
    }
  }
  private say(p: Part): string {
    switch (p.why) {
      case 'round': return 'За раунд'
      case 'spare': return 'За лишний ход'
      case 'road': return p.id ? `Награда за ${GOAL[road(p.id).level]} цель` : 'Награда за цель'
      case 'trial': return 'Награда за испытание'
      case 'amulet': return p.id ? amulet(p.id).name : 'От амулета'
    }
  }
}
