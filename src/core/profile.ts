// Профиль: свечи, дома старого города, победы.
import { CANDLES, LESSONS, OLD_CITY } from '../content/index.ts'
import { isTrialRound } from './state.ts'
import type { LandId, NodeDef, ProfileCommand, ProfileState, RunState } from './types.ts'

const wonIn = (p: ProfileState, land: LandId) => p.wins[land] !== undefined
/** Дом рядом с горящим, и победа, которая для него нужна, уже есть. */
export const nodeReady = (p: ProfileState, n: NodeDef) =>
  !p.lit.includes(n.id) && (!n.afterWin || wonIn(p, n.afterWin)) && (!n.needs.length || n.needs.some((id) => p.lit.includes(id)))

/** Бесплатные дома зажигаются сами: площадь сразу, ворота после победы. */
function lightFree(p: ProfileState): ProfileState {
  const free = OLD_CITY.filter((n) => n.cost === 0 && nodeReady(p, n)).map((n) => n.id)
  return free.length ? { ...p, lit: [...p.lit, ...free] } : p
}

export function newProfile(): ProfileState {
  return lightFree({
    version: 2, candles: 0, lit: [], wins: {}, runs: 0, seen: [], hints: [], tutorial: 'new', lessons: [], best: { launch: 0, die: 0, arrived: 0 },
  })
}

/** Свечи за забег: за раунды, испытания, победу и первую победу на этой ступени. */
export function candlesFor(p: ProfileState, run: RunState): number {
  if (run.lesson) return 0
  const won = run.phase === 'won', rounds = run.stats.roundsWon
  let n = rounds * CANDLES.roundWon
  for (let r = 1; r <= rounds; r++) if (isTrialRound(r)) n += CANDLES.trialWon
  if (won) {
    n += CANDLES.runWon
    const best = p.wins[run.land]
    if (best === undefined || run.step > best) n += CANDLES.firstWin
  }
  return p.runs === 0 ? Math.max(n, CANDLES.firstRunMin) : n
}

function seenIn(run: RunState): string[] {
  return [
    ...run.board.buildings.map((b) => b.def), ...run.board.pieces.map((x) => x.def), ...run.pieceBox,
    ...run.dice.map((d) => d.kind), ...run.amulets.map((a) => a.id), ...run.trials,
    ...(run.offers ?? []).flatMap((o) => ('def' in o ? [o.def] : [])),
    ...(run.shop?.items ?? []).flatMap((i) => ('def' in i ? [i.def] : [])),
    ...run.rewards.flatMap((r) => ('options' in r ? r.options : [])),
  ]
}

export function applyProfile(profile: ProfileState, command: ProfileCommand): { profile: ProfileState; candles: number } {
  switch (command.type) {
    case 'lightNode': {
      const node = OLD_CITY.find((n) => n.id === command.node)
      if (!node || !nodeReady(profile, node) || profile.candles < node.cost) return { profile, candles: 0 }
      return { profile: lightFree({ ...profile, candles: profile.candles - node.cost, lit: [...profile.lit, node.id] }), candles: -node.cost }
    }
    case 'finishRun': {
      const { run } = command, { stats } = run
      if (run.phase !== 'won' && run.phase !== 'lost') return { profile, candles: 0 }
      const seen = [...new Set([...profile.seen, ...seenIn(run)])]
      if (run.lesson) {
        const fresh = run.phase === 'won' && !profile.lessons.includes(run.lesson)
        return { profile: { ...profile, seen, lessons: fresh ? [...profile.lessons, run.lesson] : profile.lessons }, candles: 0 }
      }
      const candles = candlesFor(profile, run)
      const next: ProfileState = {
        ...profile, candles: profile.candles + candles, runs: profile.runs + 1,
        wins: run.phase === 'won' ? { ...profile.wins, [run.land]: Math.max(profile.wins[run.land] ?? 0, run.step) } : profile.wins,
        seen,
        tutorial: run.tutorial && profile.tutorial === 'new' ? 'done' : profile.tutorial,
        best: {
          launch: Math.max(profile.best.launch, stats.bestLaunch), die: Math.max(profile.best.die, stats.bestDie),
          arrived: Math.max(profile.best.arrived, stats.mostArrived),
        },
      }
      return { profile: lightFree(next), candles }
    }
    case 'seen': {
      const seen = [...new Set([...profile.seen, ...command.ids])]
      return { profile: seen.length === profile.seen.length ? profile : { ...profile, seen }, candles: 0 }
    }
    case 'hint': return { profile: profile.hints.includes(command.id) ? profile : { ...profile, hints: [...profile.hints, command.id] }, candles: 0 }
    case 'lessons': return { profile: { ...profile, lessons: command.set === 'skip' ? LESSONS.map((l) => l.id) : [] }, candles: 0 }
    case 'tutorial': return { profile: { ...profile, tutorial: command.state, hints: command.state === 'new' ? [] : profile.hints }, candles: 0 }
  }
}
