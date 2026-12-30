import type { ProfileState, RunState } from '../core/types.ts'
import { AMULETS, BUILDINGS, COMBOS, DICE, GUILDS, LANDS, LESSONS, PIECES, RING_SIGN, ROADS, STAR, TRIALS } from '../content/index.ts'
import { lessonSeed } from '../core/lesson.ts'

/** Предметы, с которыми игрок встретился в забеге: по ним открывается справочник. */
export function itemsOf(run: RunState): Set<string> {
  return new Set<string>([
    ...run.board.buildings.map((b) => b.def), ...run.board.pieces.map((p) => p.def), ...run.pieceBox, ...run.dice.map((d) => d.kind),
    ...run.amulets.map((a) => a.id), ...run.trials, ...run.nextTrials,
    ...(run.offers ?? []).flatMap((o) => ('def' in o ? [o.def] : [])), ...(run.shop?.items ?? []).flatMap((i) => ('def' in i ? [i.def] : [])),
    ...run.rewards.flatMap((r) => ('options' in r ? r.options : [])),
  ])
}

const known = new Set<string>([AMULETS, BUILDINGS, COMBOS, DICE, GUILDS, LANDS, PIECES, [STAR, RING_SIGN], ROADS, TRIALS].flatMap((list) => (list as readonly { id: string }[]).map((x) => x.id)))

/** Профиль первой версии: свечи, дома, победы и рекорды целы, уроков в нём ещё не было. */
export function fromFirst(old: unknown, from: number): ProfileState | null {
  if (from !== 1) return null
  const { tutorial: _, ...kept } = old as Omit<ProfileState, 'version' | 'lessons'> & { tutorial?: string }
  return { ...kept, version: 2, lessons: [] }
}

/** Можно ли продолжить сохранённый забег: после обновления игра обязана знать в нём каждый предмет. Урок, который с тех пор переделали, начинается заново. */
export function intact(run: RunState): boolean {
  try {
    const decrees = (run.shop?.items ?? []).flatMap((i) => ('combo' in i ? [i.combo] : []))
    return (!run.lesson || (LESSONS.some((l) => l.id === run.lesson) && run.seed === lessonSeed(run.lesson))) && [...itemsOf(run), run.land, ...run.guilds, ...(run.roads ?? []), ...(run.road ? [run.road] : []), ...Object.keys(run.comboLevels), ...decrees].every((id) => known.has(id))
  } catch { return false }
}
