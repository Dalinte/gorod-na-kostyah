// Находит победный забег бота и пишет его ходы в файл. Потом их повторяет настоящая игра в браузере: tools/steps/replay.ts.
//   npm run replay -- hill smith+mirror 0            земля, гильдии, ступень
//   REPLAY=.shots/replay-hill.json npm run shot -- --steps tools/steps/replay.ts --wait 500
import { mkdirSync, writeFileSync } from 'node:fs'
import { makeRng } from '../src/core/rng.ts'
import type { Command, GuildId, LandId, RunState } from '../src/core/types.ts'
import { Brain, MASTER } from './bots/brain.ts'
import { Game } from './bots/game.ts'
import { opened } from './bots/play.ts'

/** Что должно совпасть после каждого хода. */
export const mark = (s: RunState) => [s.phase, s.round, s.launch, s.gathered, s.coins, s.stones, s.board.buildings.length, s.dice.length, s.amulets.length].join(' ')
export interface Replay { land: LandId; step: number; guilds: [GuildId, GuildId]; seed: string; lit: readonly string[]; moves: { command: Command; after: string }[] }

class Taped extends Game {
  readonly moves: Replay['moves'] = []
  override do(command: Command) {
    const ok = super.do(command)
    if (ok) this.moves.push({ command, after: mark(this.s) })
    return ok
  }
}

const [land = 'hill', pair = 'smith+mirror', step = '0'] = process.argv.slice(2), guilds = pair.split('+') as [GuildId, GuildId], lit = opened('all')
// Минуты хватает на десяток забегов: если победы нет, поменяй гильдии или землю.
for (let n = 0; n < 24 && performance.now() < 60000; n++) {
  const seed = `replay-${n}`, game = new Taped({ land: land as LandId, step: Number(step), guilds, seed, unlocked: lit as never, tutorial: false })
  const bot = new Brain(game, makeRng(seed, 'bot'), MASTER)
  for (let i = 0; !game.over && i < 6000; i++) bot.step()
  console.log(`${seed}: ${game.s.phase}, раунд ${game.s.round}, ходов ${game.moves.length}, очков ${game.s.stats.totalScore}`)
  if (game.s.phase !== 'won') continue
  mkdirSync('.shots', { recursive: true })
  const path = `.shots/replay-${land}.json`
  writeFileSync(path, JSON.stringify({ land, step: Number(step), guilds, seed, lit, moves: game.moves } satisfies Record<keyof Replay, unknown>))
  console.log(path)
  process.exit(0)
}
console.log('Победы не нашлось')
process.exit(1)
