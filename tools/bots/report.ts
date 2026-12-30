// Таблицы прогона: победы, раунды, пары гильдий, что берут и что пропускают.
import { AMULETS, BUILDINGS, COMBOS, DICE, GUILDS, LANDS, PIECES, ROAD_LEVELS, ROADS, SERVICES, TRIALS } from '../../src/content/index.ts'
import type { Outcome, BotName } from './play.ts'
import type { RoundNote } from './game.ts'

export const BOT: Record<BotName, string> = { random: 'наугад', novice: 'ученик', clever: 'толковый', master: 'мастер' }
const mean = (l: readonly number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)
const at = (l: readonly number[], q: number) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))]! : 0 }
const pct = (x: number) => `${Math.round(x * 100)}%`
const num = (x: number) => (x >= 10000 ? `${Math.round(x / 1000)}т` : x >= 100 ? String(Math.round(x)) : x.toFixed(1)).replace('.', ',')
export const groups = <T>(list: readonly T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>()
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x])
  return m
}
export function table(head: readonly string[], rows: readonly (readonly (string | number)[])[]) {
  console.log(`| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|`)
  for (const r of rows) console.log(`| ${r.join(' | ')} |`)
  console.log()
}

const landName = (id: string) => LANDS.find((l) => l.id === id)!.name
const NAMES = new Map<string, string>([
  ...BUILDINGS.map((x) => [`b:${x.id}`, x.name] as const), ...DICE.map((x) => [`d:${x.id}`, x.name] as const), ...PIECES.map((x) => [`p:${x.id}`, x.name] as const),
  ...AMULETS.map((x) => [`a:${x.id}`, x.name] as const), ...COMBOS.map((x) => [`c:${x.id}`, `Указ: ${x.name}`] as const), ...ROADS.map((x) => [`r:${x.id}`, `${ROAD_LEVELS[x.level].name}: ${x.text}`] as const),
  ...Object.entries(SERVICES).map(([id, x]) => [`s:${id}`, x.name] as const),
])
const guildOf = (code: string) => { const g = BUILDINGS.find((b) => `b:${b.id}` === code)?.guild; return g === undefined ? '' : g === null ? 'общее' : GUILDS.find((x) => x.id === g)!.name.toLowerCase() }

const banName = (ban: Outcome['order']['ban']) => (ban === 'road' ? ', без дороги' : ban ? ', не тянет руками' : '')

/** Победы по землям, ботам и ступеням. */
export function wins(all: readonly Outcome[]) {
  const rows: (string | number)[][] = []
  for (const [, list] of groups(all, (x) => [x.order.land, x.order.bot, x.order.step, x.order.open, x.order.ban ?? '', x.order.fresh ? 'f' : '', x.order.again ?? 0, x.order.love ?? '', x.order.gift ?? '', x.order.old ? 'o' : ''].join())) {
    const { order } = list[0]!, lost = groups(list.filter((x) => x.failed !== null), (x) => String(x.failed)), last = list.flatMap((x) => (x.win ? [x.notes.at(-1)!] : []))
    const rounds = LANDS.find((l) => l.id === order.land)!.tributes.length
    const shops = list.flatMap((x) => x.notes.slice(1, -1).map((n) => n.coins))
    const won = list.flatMap((x) => x.notes.filter((n) => x.failed === null || n.round < x.failed))
    const end = (f: (n: RoundNote) => number, show = num) => (last.length ? show(mean(last.map(f))) : '')
    rows.push([
      landName(order.land) + (order.old ? ', по-старому' : '') + banName(order.ban) + (order.fresh ? ', первый забег' : '') + (order.again ? `, переигрывает ${order.again}` : '') + (order.love ? `, любит ${NAMES.get(`b:${order.love}`)}` : '') + (order.gift ? `, с первого хода ${order.gift.map((id) => NAMES.get(`a:${id}`)).join(' и ')}` : ''), BOT[order.bot], order.step, order.open, list.length, pct(list.filter((x) => x.win).length / list.length),
      Array.from({ length: rounds }, (_, i) => pct((lost.get(String(i + 1))?.length ?? 0) / list.length).replace('%', '')).join(' '),
      num(mean(won.map((n) => n.launches))), num(mean(list.map((x) => x.replays ?? 0))), end((n) => n.amulets), num(mean(shops)), end((n) => n.cells), end((n) => n.free, pct), end((n) => n.buildings), end((n) => n.dice),
      num(mean(list.map((x) => x.ms)) / 1000),
    ])
  }
  table(['Земля', 'Бот', 'Ступень', 'Открыто', 'Забегов', 'Победы', 'Проигрыши по раундам, %', 'Запусков за раунд', 'Переиграно', 'Амулетов', 'Монет без дела', 'Клеток улицы', 'Пусто', 'Зданий', 'Кубиков', 'Секунд'], rows)
}

/** Сила города против дани. Полная картина бывает только в замере. */
export function rounds(all: readonly Outcome[]) {
  for (const [, list] of groups(all, (x) => [x.order.land, x.order.bot, x.order.step, x.order.ban ?? '', x.order.old ? 'o' : ''].join())) {
    const { order } = list[0]!, byRound = groups(list.flatMap((x) => x.notes), (n: RoundNote) => String(n.round))
    console.log(`${landName(order.land)}, ${BOT[order.bot]}, ступень ${order.step}${banName(order.ban)}${order.old ? ', по-старому' : ''}`)
    table(['Раунд', 'Дань', 'Не собрал', 'Сила: 10%', '25%', '50%', '75%', '90%', 'Запусков', 'Застряло', 'Клеток', 'Пусто', 'Зданий', 'Амулетов', 'Кубиков', 'Ход', 'Монет'], [...byRound].map(([r, n]) => {
      const p = n.map((x) => x.power), avg = (f: (x: RoundNote) => number) => num(mean(n.map(f)))
      return [
        r, num(at(n.map((x) => x.tribute), 0.5)), pct(n.filter((x) => x.gathered < x.tribute).length / n.length), ...[0.1, 0.25, 0.5, 0.75, 0.9].map((q) => num(at(p, q))),
        avg((x) => x.launches), avg((x) => x.stalled), avg((x) => x.cells), pct(mean(n.map((x) => x.free))), avg((x) => x.buildings), avg((x) => x.amulets), avg((x) => x.dice), avg((x) => x.range),
        avg((x) => x.coins),
      ]
    }))
    const own = [...byRound].map(([, n]) => n)
    if (own[0]?.[0]?.lap) console.log(`Кольцо по раундам, клеток: ${own.map((n) => num(mean(n.map((x) => x.lap!)))).join(' ')}. Кругов: ${own.map((n) => num(mean(n.map((x) => x.laps!)))).join(' ')}\n`)
    if (own[0]?.[0]?.runs) console.log(`Обе казны сразу, доля ходов по раундам: ${own.map((n) => pct(mean(n.flatMap((x) => x.runs!.map((r) => (r ? 1 : 0)))))).join(' ')}. Множитель лучшего хода: ${own.map((n) => num(at(n.map((x) => x.mult), 0.5))).join(' ')}\n`)
    const combos = groups(list.flatMap((x) => x.notes.flatMap((n) => n.combos.map((c) => ({ c, third: Math.ceil((n.round * 3) / x.notes.length) })))), (x) => x.c), total = [1, 2, 3].map((t) => [...combos.values()].flat().filter((x) => x.third === t).length)
    console.log('Комбинации в начале, середине и конце забега:', [...combos].sort((a, b) => b[1].length - a[1].length).map(([c, l]) => `${COMBOS.find((x) => x.id === c)!.name} ${[1, 2, 3].map((t) => pct(l.filter((x) => x.third === t).length / Math.max(1, total[t - 1]!)).replace('%', '')).join('/')}`).join(', ') + '\n')
  }
}

/** Во сколько раз испытание ослабляет город: сила этого раунда против середины между соседними. */
export function trials(all: readonly Outcome[]) {
  const by = new Map<string, { drop: number[]; lost: number }>()
  for (const x of all) x.notes.forEach((n, i) => {
    if (n.trials.length !== 1 || !i) return
    const was = x.notes[i - 1]!, next = x.notes[i + 1], t = by.get(n.trials[0]!) ?? { drop: [], lost: 0 }
    // В последнем раунде соседа справа нет: город вырос бы примерно в полтора раза.
    t.drop.push(Math.log(Math.max(1, n.power)) - (next ? (Math.log(Math.max(1, was.power)) + Math.log(Math.max(1, next.power))) / 2 : Math.log(Math.max(1, was.power) * 1.5)))
    if (x.failed === n.round) t.lost++
    by.set(n.trials[0]!, t)
  })
  table(['Испытание', 'Код', 'Встретилось', 'Город сильнее или слабее обычного', 'Проиграно здесь'], [...by].map(([id, t]) => ({ id, t, m: mean(t.drop) })).sort((a, b) => a.m - b.m)
    .map(({ id, t, m }) => [TRIALS.find((q) => q.id === id)!.name, `\`${id}\``, t.drop.length, `×${num(Math.exp(m))}`.replace(/,0$/, ''), pct(t.lost / t.drop.length)]))
}

const STYLES: readonly [name: string, how: string, is: (x: Outcome, n: RoundNote) => boolean][] = [
  ['Карусель', 'кубик проезжает кольцо от 2 раз', (_x, n) => n.life.laps >= 2],
  ['Короткая улица', 'до 12 клеток со Стоптанным сапогом', (x, n) => n.cells <= 12 && x.amulets.some((a) => a.def === 'shortBoot')],
  ['Длинная улица', 'от 24 клеток', (_x, n) => n.cells >= 24],
  ['Фабрика двойников', 'от 8 двойников за запуск', (_x, n) => n.life.twins >= 8],
  ['Притон', 'половина кубиков приезжает единицами', (_x, n) => n.life.ones >= 0.5],
  ['Одноцветный набор', 'от 5 кубиков одной краски', (_x, n) => n.life.painted >= 5],
  ['Стекло', 'от 2 стеклянных в казне', (_x, n) => n.life.glass >= 2],
  ['Похороны', 'от 8 могил', (_x, n) => n.life.graves >= 8],
  ['Стриты', 'стрит в последнем раунде', (_x, n) => n.combos.some((c) => c === 'stairs' || c === 'longRun' || c === 'shortRun')],
  ['Одинаковые грани', 'Покер и выше', (_x, n) => n.combos.some((c) => c === 'five' || c === 'six' || c === 'seven' || c === 'eight')],
]
/** Какие города доходят до победы. Один город бывает сразу нескольких видов. */
export function styles(all: readonly Outcome[]) {
  const won = all.filter((x) => x.win), avg = won.length / all.length
  table(['Город', 'Признак', 'Среди побед', 'Среди всех, кто дошёл до последнего раунда', 'Гильдии'], STYLES.map(([name, how, is]) => {
    const end = all.filter((x) => x.notes.length === LANDS.find((l) => l.id === x.order.land)!.tributes.length), list = won.filter((x) => is(x, x.notes.at(-1)!)), every = end.filter((x) => is(x, x.notes.at(-1)!))
    const guilds = [...groups(list.flatMap((x) => x.order.guilds), (g) => g)].sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([g]) => GUILDS.find((x) => x.id === g)!.name.toLowerCase())
    return [name, how, won.length ? pct(list.length / won.length) : '', end.length ? pct(every.length / end.length) : '', guilds.join(', ')]
  }))
  console.log(`Побед ${won.length} из ${all.length}, это ${pct(avg)}\n`)
}

/**
 * Победы пары по силе её гильдий. На восьми забегах пара прыгает на 17%, а у гильдии забегов в семь раз больше,
 * поэтому шансы пары складываются из вкладов двух гильдий: логистическая модель с лёгким притяжением к среднему.
 */
function chances(list: readonly Outcome[]): (a: string, b: string) => number {
  const ids = GUILDS.map((g) => g.id as string), b = [0, ...ids.map(() => 0)]
  const row = (g: readonly string[]) => [0, ...g.map((x) => ids.indexOf(x) + 1)]
  const odds = (g: readonly string[]) => 1 / (1 + Math.exp(-row(g).reduce((s, k) => s + b[k]!, 0)))
  for (let t = 0; t < 3000; t++) {
    const step = b.map((x, k) => (k ? -x : 0))
    for (const x of list) { const miss = (x.win ? 1 : 0) - odds(x.order.guilds); for (const k of row(x.order.guilds)) step[k]! += miss }
    step.forEach((d, k) => { b[k]! += d * 2 / list.length })
  }
  return (x, y) => odds([x, y])
}

const strength = (x: Outcome) => mean(x.notes.map((n) => Math.log2(Math.max(1, n.power) / n.tribute)))
/** Пары гильдий и сами гильдии: победы и средняя сила к дани. */
export function pairs(all: readonly Outcome[]) {
  for (const [, list] of groups(all, (x) => [x.order.land, x.order.bot, x.order.step].join())) {
    const { order } = list[0]!, avg = list.filter((x) => x.win).length / list.length
    console.log(`${landName(order.land)}, ${BOT[order.bot]}, ступень ${order.step}: в среднем ${pct(avg)}`)
    const name = (g: string) => GUILDS.find((x) => x.id === g)!.name.toLowerCase()
    const row = (title: string, l: readonly Outcome[]) => {
      const w = l.filter((x) => x.win).length / l.length
      const end = l.map((x) => { const n = x.notes.at(-1)!; return Math.log2(Math.max(1, n.power) / n.tribute) })
      return { w, s: mean(l.map(strength)), row: [title, l.length, pct(w), `×${(avg ? w / avg : 0).toFixed(2)}`.replace('.', ','), num(mean(l.map(strength))), num(mean(end))] }
    }
    const head = ['Забегов', 'Победы', 'К средней', 'Сила, степени двойки', 'В последнем раунде'], chance = chances(list)
    table(['Пара', ...head, 'Победы по силе гильдий', 'К средней'], [...groups(list, (x) => [...x.order.guilds].sort().join())].map(([, l]) => {
      const [a, b] = l[0]!.order.guilds, c = chance(a, b)
      return { ...row(l[0]!.order.guilds.map(name).join(' и '), l), c }
    }).sort((a, b) => b.c - a.c).map((x) => [...x.row, pct(x.c), `×${(avg ? x.c / avg : 0).toFixed(2)}`.replace('.', ',')]))
    table(['Гильдия', ...head], GUILDS.map((g) => list.filter((x) => x.order.guilds.includes(g.id))).map((l, i) => ({ l, g: GUILDS[i]! })).filter((x) => x.l.length).map(({ l, g }) => row(name(g.id), l)).sort((a, b) => b.w - a.w || b.s - a.s).map((x) => x.row))
  }
}

/** Амулеты, которые нужны одной гильдии: без неё от них отказываются по делу, поэтому у них своя доля. */
const TIED: Record<string, string> = {
  handMirror: 'mirror', mirrorKey: 'mirror', crookedCrown: 'mirror', jesterCap: 'cheat', brush: 'painter', ribbon: 'painter', censer: 'monk', glassEye: 'glass',
  shovel: 'grave', skull: 'grave', raven: 'grave',
}

/** Что берут из предложенного и как часто с этим выигрывают. */
export function items(all: readonly Outcome[], kinds = 'badpsrc', only = 0) {
  const seen = new Map<string, number>(), took = new Map<string, number>()
  for (const x of all) {
    for (const [k, n] of Object.entries(x.seen)) seen.set(k, (seen.get(k) ?? 0) + n)
    for (const [k, n] of Object.entries(x.took)) took.set(k, (took.get(k) ?? 0) + n)
  }
  const avg = all.filter((x) => x.win).length / all.length
  const own = (x: Outcome, code: string) => (code[0] === 'b' ? x.buildings.some((b) => `b:${b.def}` === code) : code[0] === 'a' ? x.amulets.some((a) => `a:${a.def}` === code) : code[0] === 'd' ? x.dice.some((d) => `d:${d.def}` === code) : !!x.took[code])
  for (const kind of kinds) {
    const list = [...seen].filter(([k, n]) => k[0] === kind && n >= 5).map(([k, n]) => {
      const have = all.filter((x) => own(x, k)), share = (took.get(k) ?? 0) / n
      const gains = have.flatMap((x) => (kind === 'b' ? x.buildings : kind === 'a' ? x.amulets : kind === 'd' ? x.dice : []).filter((b) => `${kind}:${b.def}` === k).map((b) => b.gain))
      const tied = kind === 'a' ? TIED[k.slice(2)] : undefined, own1 = all.filter((x) => tied && x.order.guilds.includes(tied as never))
      const at = (f: 'seen' | 'took') => own1.reduce((s, x) => s + (x[f][k] ?? 0), 0)
      const home = tied ? `${GUILDS.find((g) => g.id === tied)!.name.toLowerCase()}, ${pct(at('took') / Math.max(1, at('seen')))}` : guildOf(k)
      return { k, n, share, row: [NAMES.get(k) ?? k, `\`${k.slice(2)}\``, home, n, pct(share), have.length, have.length ? `${pct(have.filter((x) => x.win).length / have.length)}` : '', 'bad'.includes(kind) && gains.length ? pct(1 - Math.exp(-mean(gains))) : ''] }
    }).sort((a, b) => b.share - a.share)
    if (!list.length) continue
    const title = { b: 'Здания', a: 'Амулеты', d: 'Кубики', p: 'Детали', s: 'Мастера', r: 'Дороги', c: 'Указы' }[kind]
    console.log(`${title}: побед в среднем ${pct(avg)}`)
    table(['Имя', 'Код', 'Гильдия', 'Предложили', 'Взяли', 'Есть в конце, забегов', 'Победы с ним', 'Без него город слабее на'], (only ? [...list.slice(0, only), ...list.slice(-only)] : list).map((x) => x.row))
  }
  console.log(`Отказались от карт: ${num(mean(all.map((x) => x.took.skip ?? 0)))} раза за забег, обновили лавку: ${num(mean(all.map((x) => x.took.refreshShop ?? 0)))}\n`)
}
