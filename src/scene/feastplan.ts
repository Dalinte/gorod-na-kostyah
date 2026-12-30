import { COMBOS } from '../content/index.ts'
import type { AmuletId, ComboId, DieKindId, GameEvent, Pips } from '../core/types.ts'

// Праздник редкой комбинации: что праздновать, кто в нём участвует и в какую секунду что происходит.
// Расписание одно на картинку и на звук, поэтому каждый удар слышно в тот же миг, когда его видно.

/** Кубик на празднике: вид, а копия голубая и прозрачная. */
export interface Actor { kind: DieKindId; twin: boolean }
export interface Pomp {
  combo: ComboId
  name: string
  /** Восемь одинаковых: праздник полный. Семь празднуем скромнее. */
  big: boolean
  /** Общая грань комбинации и кубики, которые её собрали. */
  pips: Pips
  dice: readonly Actor[]
  /** Приз: монеты и амулеты на выбор. На последней победе в игре приза уже нет. */
  coins: number
  amulets: readonly AmuletId[]
}

const SHOWN = 8
/** Редкая комбинация среди событий хода. null: праздновать нечего. Проигранную игру не празднуем. */
export function pompOf(events: readonly GameEvent[]): Pomp | null {
  const score = events.find((e) => e.e === 'combo')
  // В Столице редкую комбинацию могла собрать и малая казна: тогда праздник о ней и о гранях, которые видела она.
  const small = score?.e === 'combo' && score.small && COMBOS.find((c) => c.id === score.small!.combo)!.prize ? score.small : undefined
  const made = small ?? (score?.e === 'combo' ? score : undefined), def = made && COMBOS.find((c) => c.id === made.combo)
  if (!made || !def?.prize || events.some((e) => e.e === 'runLost')) return null
  const riders = new Map<number, Actor & { pips: Pips }>()
  for (const e of events) {
    if (e.e === 'depart' || e.e === 'twin') riders.set(e.runner, { kind: e.kind, twin: e.e === 'twin', pips: e.pips })
    else if (e.e === 'kind') riders.get(e.runner)!.kind = e.to
    else if (e.e === (small ? 'shown' : 'arrive')) riders.get(e.runner)!.pips = e.pips
  }
  // Копий бывает десятки: на празднике стоят сами кубики, а копии занимают оставшиеся места. Джокер показывает общую грань.
  const all = made.runners.flatMap((r) => riders.get(r) ?? []).sort((a, b) => Number(a.twin) - Number(b.twin)), count = (p: Pips) => all.filter((r) => r.pips === p).length
  const pips = all.reduce<Pips>((best, r) => (count(r.pips) > count(best) ? r.pips : best), all[0]?.pips ?? 6), size = 'same' in def.shape ? def.shape.same : SHOWN
  const coins = events.reduce((n, e) => n + (e.e === 'money' && e.why === 'combo' ? e.coins : 0), 0), gift = events.flatMap((e) => (e.e === 'rewardWaiting' && e.reward.kind === 'amulet' && e.reward.combo ? [e.reward.options] : []))[0]
  return { combo: def.id, name: def.name, big: size >= SHOWN, pips, dice: all.slice(0, size).map(({ kind, twin }) => ({ kind, twin })), coins, amulets: gift ?? [] }
}

/** Когда что случается, в секундах от начала. */
export interface FeastPlan {
  /** Сколько летит кубик и когда каждый касается стола. */
  fall: number
  lands: readonly number[]
  /** Слово бьёт в стол, кубики подпрыгивают, летят монеты. */
  slam: number
  /** Появляется приз. */
  prize: number
  /** Когда каждая монета приза улетает в запас и сколько она летит. */
  coins: readonly number[]
  fly: number
  end: number
}

/** `again`: в этой игре такое уже праздновали, и второй раз это короткая вспышка. `pace`: во сколько раз быстрее играет игрок. */
export function feastPlan({ dice, big, coins }: Pick<Pomp, 'big' | 'coins'> & { dice: readonly unknown[] }, again: boolean, pace = 1): FeastPlan {
  // Полный праздник раскрывается, как барабаны игрового автомата: кубики падают по одному, и только потом слово.
  const at = again ? { fall: 0.2, first: 0.2, step: 0.008, slam: 0.02, prize: 0.02, coins: 0.17, next: 0.02, fly: 0.3, rest: 0.09, bare: 0.62 }
    : big ? { fall: 0.36, first: 0.34, step: 0.07, slam: 0.07, prize: 0.2, coins: 0.86, next: 0.042, fly: 0.4, rest: 0.18, bare: 1.1 }
    : { fall: 0.26, first: 0.26, step: 0.036, slam: 0.05, prize: 0.08, coins: 0.46, next: 0.05, fly: 0.34, rest: 0.14, bare: 0.8 }
  const lands = dice.map((_, i) => at.first + i * at.step), slam = (lands.at(-1) ?? at.first) + at.slam, purse = Array.from({ length: coins }, (_, i) => slam + at.coins + i * at.next)
  const end = coins ? purse.at(-1)! + at.fly + at.rest : slam + at.bare, k = again ? 1 : 1 / pace
  return { fall: at.fall * k, lands: lands.map((t) => t * k), slam: slam * k, prize: (slam + at.prize) * k, coins: purse.map((t) => t * k), fly: at.fly * k, end: end * k }
}

/** Праздник начался, а потом кончился сам или по щелчку. Рисует его интерфейс, а звук подхватывает отсюда: между собой они не знакомы. */
export interface Show { pomp: Pomp; plan: FeastPlan; again: boolean }
const ears = new Set<(show: Show | null) => void>()
export const onFeast = (listen: (show: Show | null) => void) => { ears.add(listen) }
export const tellFeast = (show: Show | null) => { for (const listen of ears) listen(show) }

/** Короткая радость в самом лотке: редкая комбинация уже сложилась, а кубики ещё не поехали. `hop`: через сколько секунд подпрыгивает следующий. */
export const JOY = { from: 0.06, hop: 0.055, burst: 0.05 } as const
export const joyTime = (dice: number) => JOY.from + JOY.hop * dice + JOY.burst
const fans = new Set<(dice: number, big: boolean) => void>()
export const onJoy = (listen: (dice: number, big: boolean) => void) => { fans.add(listen) }
export const tellJoy = (dice: number, big: boolean) => { for (const listen of fans) listen(dice, big) }
