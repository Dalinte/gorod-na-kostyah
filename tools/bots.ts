// Боты играют настоящим ядром и печатают таблицы для docs/BALANCE.md.
//   npm run bots                                    короткий обзор: все земли, наугад, ученик и толковый
//   npm run bots -- --bots master --lands hill --steps 0,5,10 --runs 60 --show wins,pairs
//   npm run bots -- --lands hill --pairs wave1 --measure --show rounds     сила города по раундам, проигрыш не кончает забег
//   npm run bots -- --lands hill --bots clever --measure --show fit --goal 0.5   подобрать дань под цель
//   npm run bots -- --bots clever --still …                                    дорогу не тянут и зданий на неё не ставят: чего стоит главная механика
//   npm run bots -- --bots clever --lazy …                                     здания на дорогу ставят, а руками её не тянут
//   npm run bots -- --bots clever --old …                                      решает так, будто у земли нет своего правила: нужно ли оно
//   npm run bots -- --bots novice --love chapel …                              одно здание берут всегда и улучшают первым: не решает ли оно всю игру
//   npm run bots -- --bots clever --gift ashes,skeletonKey --measure --show rounds    эти амулеты есть с первого хода: не решают ли они всю игру
//   npm run bots -- --lands suburb --pairs smith+mirror --fresh …               первый забег: новое приходит по одному, как у живого игрока
//   npm run bots -- --again 1 …                                                 проигранный раунд переигрывают, но не больше стольких раз подряд
//   npm run bots -- --patch '{"forge":{"a":[5,8,13]}}' …                   примерить числа, не трогая файлы
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { GUILDS } from '../src/content/index.ts'
import type { GuildId } from '../src/core/types.ts'
import { crowd } from './bots/crowd.ts'
import type { BotName, OpenName, Order, Outcome } from './bots/play.ts'
import { fit } from './bots/fit.ts'
import { items, pairs, rounds, styles, trials, wins } from './bots/report.ts'

const { values: v } = parseArgs({ options: {
  bots: { type: 'string', default: 'random,novice,clever' }, lands: { type: 'string', default: 'suburb,river,hill,harbor,fair,capital' }, steps: { type: 'string', default: '0' },
  pairs: { type: 'string', default: 'all' }, runs: { type: 'string', default: '28' }, seed: { type: 'string', default: 'a' }, open: { type: 'string', default: 'auto' },
  measure: { type: 'boolean', default: false }, still: { type: 'boolean', default: false }, lazy: { type: 'boolean', default: false }, old: { type: 'boolean', default: false }, love: { type: 'string' }, gift: { type: 'string' }, fresh: { type: 'boolean', default: false }, again: { type: 'string', default: '0' }, show: { type: 'string', default: 'wins' }, threads: { type: 'string', default: '4' },
  patch: { type: 'string' }, save: { type: 'string' }, load: { type: 'string' }, kinds: { type: 'string' }, only: { type: 'string', default: '0' }, quiet: { type: 'boolean', default: false }, goal: { type: 'string', default: '0.5' },
} })

const ids = (wave: number) => GUILDS.filter((g) => g.wave <= wave).map((g) => g.id)
const cross = (list: readonly GuildId[]) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b] as [GuildId, GuildId]))
/** `all`, `wave1`, `with:monk` (пары одной гильдии с остальными) или список `smith+mirror,cheat+road`. */
const couples = v.pairs === 'all' ? cross(ids(2)) : v.pairs === 'wave1' ? cross(ids(1))
  : v.pairs.startsWith('with:') ? ids(2).filter((g) => g !== v.pairs.slice(5)).map((g) => [v.pairs.slice(5), g] as [GuildId, GuildId])
    : v.pairs.split(',').map((p) => p.split('+') as [GuildId, GuildId])

// Соседние заказы разные: пары идут по кругу, а порядок гильдий в паре меняется.
const orders: Order[] = []
for (const land of v.lands.split(',')) for (const bot of v.bots.split(',') as BotName[]) for (const step of v.steps.split(',').map(Number)) {
  for (let i = 0; i < Number(v.runs); i++) {
    const [a, b] = couples[i % couples.length]!, turn = Math.floor(i / couples.length) % 2
    const open = v.open === 'auto' ? (land === 'suburb' ? 'start' : land === 'river' ? 'some' : 'all') : v.open as OpenName
    orders.push({ bot, land, step, guilds: turn ? [b, a] : [a, b], seed: `${v.seed}-${i}`, open, measure: v.measure, ...(v.still ? { ban: 'road' as const } : v.lazy ? { ban: 'hands' as const } : null), fresh: v.fresh, again: Number(v.again), ...(v.old ? { old: true } : null), ...(v.love ? { love: v.love } : null), ...(v.gift ? { gift: v.gift.split(',') } : null) })
  }
}
const start = performance.now()
// `--load a.json,b.json` складывает прошлые прогоны вместо нового.
const all = v.load ? v.load.split(',').flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Outcome[]) : await crowd(orders, Number(v.threads), v.patch ?? null, (n) => { if (!v.quiet && process.stderr.isTTY) process.stderr.write(`\r${n} из ${orders.length}`) })
if (v.save) writeFileSync(v.save, JSON.stringify(all))
const show = v.show.split(',')
if (show.includes('wins')) wins(all)
if (show.includes('rounds')) rounds(all)
if (show.includes('pairs')) pairs(all)
if (show.includes('trials')) trials(all)
if (show.includes('styles')) styles(all)
if (show.includes('fit')) fit(all, Number(v.goal))
if (show.includes('items')) items(all, v.kinds, Number(v.only))
const refused = all.reduce<Record<string, number>>((t, x) => { for (const [k, n] of Object.entries(x.refused)) t[k] = (t[k] ?? 0) + n; return t }, {})
if (!v.load) console.log(`${all.length} забегов за ${((performance.now() - start) / 1000).toFixed(0)} с${Object.keys(refused).length ? `, отказы ядра: ${JSON.stringify(refused)}` : ''}`)
