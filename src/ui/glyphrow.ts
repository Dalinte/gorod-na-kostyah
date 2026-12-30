import type {
  Action, AmuletDef, Amount, BuildingDef, ComboDef, Condition, Counter, DieKindDef, Effect, GuildId, Level, Num, NumTable, PieceDef, Pips, RoadDef, RuleId, ServiceId, StepDef, Trigger, TrialDef,
} from '../core/types.ts'
import { COMBOS } from '../content/combos.ts'
import type { MarkId } from './glyphart.ts'
import { numAt } from './num.ts'

// Строка значков «условие ▸ что будет». Собирается из `effects`, поэтому говорит ровно то, что делает ядро.
// Страницы здесь нет: лист всех строк и тесты читают те же данные.

export type Token =
  /** `off`: значок перечёркнут, такого нет или так нельзя. */
  | { is: 'mark'; id: MarkId; off?: true; fresh?: true }
  | { is: 'face'; pips: Pips; fresh?: true }
  /** Прошлый кубик и нынешний: как они должны относиться друг к другу. */
  | { is: 'pair'; a: Pips; b: Pips; sign: '=' | '>' | '<' | '+' | '≠'; dyed?: true; fresh?: true }
  /** `was`: каким число было на прошлом уровне. `unit`: единица, которую пишем, только если она сменилась. */
  | { is: 'n'; text: string; was?: string; bad?: true; fresh?: true; unit?: true }
  | { is: 'then' }
  | { is: 'gap' }

export type Rowed = BuildingDef | DieKindDef | PieceDef | AmuletDef | TrialDef | StepDef
interface Clause { when: Token[]; does: Token[] }

const mark = (id: MarkId, off?: boolean): Token => (off ? { is: 'mark', id, off: true } : { is: 'mark', id })
const face = (pips: Pips): Token => ({ is: 'face', pips })
const n = (text: string, bad?: boolean): Token => (bad ? { is: 'n', text, bad: true } : { is: 'n', text })
const pair = (a: Pips, b: Pips, sign: Extract<Token, { is: 'pair' }>['sign'], dyed?: true): Token => ({ is: 'pair', a, b, sign, ...(dyed && { dyed }) })
const PREV = { same: pair(4, 4, '='), lower: pair(5, 3, '>'), next: pair(3, 4, '<'), seven: pair(6, 1, '+'), paint: pair(4, 4, '=', true) } as const

/** 1234 → «1 234», 0.5 → «½», 1.75 → «1,75». */
const FRACTIONS: Record<string, string> = { '0.5': '½', '0.33': '⅓', '0.25': '¼' }
export const spell = (x: number): string => FRACTIONS[(Math.round(x * 100) / 100).toString()]
  ?? (Number.isInteger(x) ? String(x).replace(/\B(?=(\d{3})+$)/g, '\u00a0') : x.toLocaleString('ru-RU', { maximumFractionDigits: 2 }))
const signed = (x: number): Token => n(`${x < 0 ? '−' : '+'}${spell(Math.abs(x))}`, x < 0)

/** Чем показать то, что считают. */
const COUNTED: Record<Counter, MarkId> = {
  pips: 'die', points: 'points', range: 'cells', steps: 'road', visits: 'pass', charge: 'heat', emptySides: 'empty', paints: 'paint', buildings: 'house', streetCells: 'road',
  twins: 'copy', broken: 'glass', graves: 'grave', arrived: 'die', arrivedKinds: 'kinds', coins: 'coin', rerollsLeft: 'reroll',
}
/** Что меняет правило, если это просто «на столько больше или меньше». */
const RULED: Partial<Record<RuleId, MarkId>> = {
  range: 'cells', rerolls: 'reroll', freeRerolls: 'reroll', launches: 'turn', trayMax: 'blank', hooks: 'amulet', shopAmulets: 'amulet',
}
/** Предел больше этого значит «сколько угодно». */
const ENDLESS = 90

type Kind = 'building' | 'die' | 'piece' | 'amulet' | 'rule'
const kindOf = (def: Rowed): Kind => ('guild' in def ? 'building' : 'fromAct' in def || 'step' in def ? 'rule' : 'tip' in def ? (/^(ramp|bump|sign|bridge|square)/.test(def.id) || 'sign' in def || 'bridge' in def ? 'piece' : 'die') : 'amulet')

/** `ones`: писать и единицы. Так строки двух уровней совпадают по устройству, и видно «2 → 1». */
function clausesOf(def: Rowed, level: Level, ones: boolean): Clause[] {
  const kind = kindOf(def), table: NumTable = 'num' in def ? def.num : {}
  const at = (v: Num | undefined, or = 0) => (v === undefined ? or : typeof v === 'number' ? v : numAt(table, v, level))
  const count = (x: number): Token[] => (x > 1 ? [n(spell(x))] : ones && x === 1 ? [{ is: 'n', text: '1', unit: true }] : [])
  const actions = (e: Effect) => (Array.isArray(e.do) ? e.do : [e.do]) as readonly Action[]
  const charging = def.effects.find((e) => actions(e).some((a) => a.op === 'charge'))
  /** Растёт ли от уровня что-нибудь, кроме предела. Если нет, предел надо показать. */
  const grows = (e: Effect) => JSON.stringify(e.do).match(/"(add|mul|count|each|times|base|cells)":"([abc])"/g)?.some((m) => { const v = table[m.at(-2) as 'a']; return typeof v === 'object' && new Set(v).size > 1 }) ?? false

  /** Сколько: «+4», «+1…11». */
  function gives(amount: Amount | undefined, what: MarkId, e: Effect, out: Clause[], when: Token[]): Token[] {
    if (amount === undefined) return []
    if (typeof amount !== 'object') { const x = at(amount); return x ? [signed(x), mark(what)] : [] }
    const base = at(amount.base), each = at(amount.each, 1), times = at(amount.times, 1), max = amount.max === undefined ? Infinity : at(amount.max)
    const between = (lo: number, hi: number) => [n(lo === hi ? `+${spell(lo)}` : `+${spell(lo)}…${spell(hi)}`), mark(what)]
    const of = (x: number) => Math.min(max, base + Math.floor(x / each) * times)
    switch (amount.per) {
      // Свои точки грани и ещё столько: «+⚅ +4», а не «+8…10», по которому не понять, от чего число меняется.
      case 'pips': {
        if (each === 1 && times === 1 && max === Infinity) return [n('+'), mark('pips'), ...(base ? [signed(base)] : []), mark(what)]
        const list = (e.if?.pips ?? [1, 2, 3, 4, 5, 6]).map(of)
        return between(Math.min(...list), Math.max(...list))
      }
      // Жар растёт до предела. Без предела дом копит чужое: сколько и за что, скажет своя часть строки.
      case 'charge': return !base ? [] : max === Infinity ? [signed(base), mark(what)] : [...between(base, max), mark('heat')]
      case 'visits': return between(of(1), max === Infinity ? of(3) : max)
      // Доля от очков самого кубика. Мелкую прибавку сверх основы скажет фраза.
      case 'points': return base ? [signed(base), mark(what)] : each > 1 ? [n(`+${spell(1 / each)}`), mark(what), ...(max < Infinity ? [n('≤'), n(spell(max))] : [])] : times > 1 ? [mark(what), n(`×${spell(times)}`)] : [mark(what)]
      case 'range': if (times < 0) return [signed(base), mark(what), n('−'), mark('cells')]
    }
    if (amount.per === 'arrivedKinds') { out.push({ when: [mark('kinds')], does: [signed(times), mark(what)] }); return [] }
    // «За каждые 3 клетки +1»: то, что считают, встаёт на место условия.
    const own = when.filter((t) => !(t.is === 'mark' && t.id === 'die'))
    if (base > 0) out.push({ when, does: [signed(base), mark(what)] })
    out.push({ when: [...own, ...count(each), mark(COUNTED[amount.per])], does: [signed(times), mark(what)] })
    return []
  }

  function rule(id: RuleId, add: number): Clause {
    const simple = RULED[id]
    if (add <= -ENDLESS && simple) return { when: [], does: [mark(simple, true)] }
    if (simple) return { when: [], does: [signed(add), mark(simple)] }
    switch (id) {
      case 'departMax': return { when: [], does: [n('≤'), n(spell(99 + add)), mark('die')] }
      case 'visitLimit': return { when: [mark('house')], does: [n('≤'), n(spell(99 + add)), mark('pass')] }
      case 'tributePct': return { when: [], does: [mark('goal'), n(`${add < 0 ? '−' : '+'}${Math.abs(add)}%`, add > 0)] }
      case 'shopPrice': return { when: [mark('shop')], does: [n(`+${add}`, true), mark('coin')] }
      case 'roundCoins': case 'spareCoins': return { when: [mark('goal')], does: [signed(add), mark('coin')] }
      case 'onceLimit': return { when: [mark('once')], does: [n(`×${add + 1}`)] }
      case 'worthlessPips': return { when: [face(add as Pips)], does: [n('0', true), mark('points')] }
      case 'paleTwins': return { when: [mark('copy')], does: [n('0', true), mark('points')] }
      case 'twinsCanTwin': return { when: [mark('copy')], does: [mark('copy')] }
      case 'twinsInCombo': return { when: [], does: [mark('copy'), n('='), mark('die')] }
      case 'oneIsSix': return { when: [], does: [pair(1, 6, '=')] }
      case 'firstActTwice': return { when: [mark('house')], does: [mark('repeat'), n(`×${add + 1}`)] }
      case 'rowGap': return { when: [], does: [face(2), face(3), mark('blank'), face(5)] }
      case 'paintGain': return { when: [mark('paint')], does: [mark('mult'), n(`×${add + 1}`)] }
      case 'noHelp': return { when: [], does: [mark('near', true)] }
      case 'rain': return { when: [], does: [mark('forever', true), mark('paint', true)] }
      case 'hideForecast': return { when: [mark('die')], does: [n('?')] }
      case 'comboOnce': return { when: [], does: [mark('repeat', true)] }
      case 'strikeTop': case 'immune': return { when: [], does: [mark('house', true)] }
      case 'firm': return { when: [], does: [mark('flip', true)] }
      case 'gain': return { when: [], does: [mark('points'), n(`×${add + 1}`)] }
      case 'comboWeight': return { when: [mark('die')], does: [n(spell(add + 1)), mark('die')] }
    }
    return { when: [], does: [] }
  }

  const out: Clause[] = [], based = JSON.stringify(def.effects).includes('"base"')
  for (const e of def.effects) {
    // Горн греется от каждого проезда, и об этом говорит его «+1…11».
    if (e === charging && based && e.on === 'pass') continue
    const when = whenOf(e, kind, at, count, grows(e)), does: Token[] = e.to === 'street' ? [mark('crowd')] : []
    for (const a of actions(e)) switch (a.op) {
      case 'points': {
        if (a.mul !== undefined) { const m = at(a.mul); does.push(...(m === 0.5 ? [n('−½', true), mark('points')] : [mark('points'), n(`×${spell(m)}`)])) }
        else does.push(...gives(a.add, 'points', e, out, when))
        break
      }
      case 'sum': does.push(...gives(a.add, 'points', e, out, when)); break
      case 'coins': does.push(...gives(a.add, 'coin', e, out, when)); break
      case 'mult': if (a.mul === undefined) does.push(...gives(a.add, 'mult', e, out, when)); else does.push(mark('mult'), n(`×${spell(at(a.mul))}`)); break
      case 'charge': {
        const x = at(a.add), order = def.effects.find((o) => JSON.stringify(o.do).includes('"charge"') && o.if?.order)?.if!.order
        if (x && (!based || e.on !== 'pass')) does.push(signed(x), mark('points'), ...(order ? [{ is: 'then' } as Token, mark(order)] : []))
        break
      }
      case 'face': {
        const x = at(a.add)
        if (a.flip) does.push(mark('flip'))
        else if (a.set) does.push(PREV.same)
        else if (x >= 5) does.push(face(6))
        else does.push(...(Math.abs(x) > 1 ? [signed(x)] : ones && x === 1 ? [{ is: 'n', text: '+1', unit: true } as Token] : []), mark(x > 0 ? 'faceUp' : 'faceDown'))
        break
      }
      case 'range': { const x = at(a.add); if (!actions(e).some((b) => b.op === 'back')) does.push(signed(x), mark('cells')); break }
      case 'back': does.push(mark('back'), n(spell(at(a.cells))), mark('road')); break
      case 'twin': { const x = at(a.count, 1); does.push(...(x > 1 ? [n(spell(x))] : []), mark('copy'), ...(a.flip ? [mark('flip')] : [])); break }
      case 'repeat': does.push(mark('repeat')); break
      // «Через раз» это половина работ соседа.
      case 'encore': { const x = at(a.nth); does.push(...(x > 1 ? [n(spell(1 / x))] : ones ? [{ is: 'n', text: '1', unit: true } as Token] : []), mark('repeat')); break }
      case 'boost': { const x = at(a.add); if (x) does.push(signed(x), mark('points')); break }
      case 'wild': does.push(mark('wild')); break
      case 'engrave': does.push(...(a.pips === 'prev' ? [PREV.same] : a.pips ? [face(a.pips)] : []), signed(at(a.add)), mark('points'), mark('forever')); break
      case 'paint': does.push(...(a.color === 'prev' ? [mark('prev'), mark('paint')] : [mark(a.color === 'all' ? 'dyes' : a.color)])); break
      case 'kind': does.push(mark(a.to === 'wood' ? 'wood' : 'glass')); break
      case 'leave': does.push(mark('grave')); break
      case 'revive': does.push(mark('die')); break
      case 'burn': does.push(mark('fire')); break
      case 'break': does.push(mark('glass')); break
      // Поправка к стеклянному кубику: сколько домов он выдержит или во сколько раз умножит очки.
      case 'tune': when.splice(0, when.length, mark('glass')); does.push(...(a.key === 'b' ? [signed(at(a.add)), mark('house')] : [mark('points'), n(`×${spell(3 + at(a.add))}`)])); break
      case 'rule': { const r = rule(a.rule, at(a.add)); if (r.does.length) out.push(r); break }
    }
    if (does.length) out.push({ when, does })
  }
  // Сначала то, ради чего предмет берут. Запреты и беды идут следом.
  const plain = (c: Clause) => c.when.every((t) => t.is === 'mark' && t.id === 'die')
  const later = (c: Clause) => (based && kind === 'building' && !plain(c) ? .3 : 0) + (c.does.some((t) => t.is === 'mark' && (t.off || ['glass', 'fire'].includes(t.id))) && !c.does.some((t) => t.is === 'n') ? 1 : 0) + (kind === 'building' && c.does.some((t) => t.is === 'mark' && t.id === 'coin') ? .5 : 0)
  return tidy(kind === 'rule' ? out : [...out].sort((a, b) => later(a) - later(b)))
}

/** Условие: на что смотрит предмет. */
function whenOf(e: Effect, kind: Kind, at: (v: Num | undefined, or?: number) => number, count: (x: number) => Token[], grows: boolean): Token[] {
  const c: Condition = e.if ?? {}, about: Token[] = [], place: Token[] = []
  const limit = e.perLaunch === undefined ? 0 : at(e.perLaunch)
  if (c.pips && c.pips.length < 5) about.push(...c.pips.map(face))
  if (c.twin) about.push(mark('copy'))
  if (c.kind) about.push(mark(c.kind === 'wood' ? 'wood' : 'glass'))
  if (c.painted) about.push(mark('dyed'))
  if (c.buried) about.push(mark('grave'), mark('die'))
  // Чья могила, уже сказала первая часть строки: «первый ▸ деревянный, могила ▸ кубик».
  if (c.order && e.on !== 'grave') about.push(mark(c.order))
  if (c.prev) about.push(PREV[c.prev])
  if (c.newFace) about.push(pair(5, 2, '≠'))
  if (c.combo) about.push(...COMBOS.find((x) => x.id === c.combo![0])!.sample.map(face))
  if (c.minPoints !== undefined) about.push(n('≥'), n(spell(at(c.minPoints))), mark('points'))
  if (c.maxPoints !== undefined) about.push(n('≤'), n(spell(at(c.maxPoints))), mark('points'))
  if (c.minActs !== undefined) about.push(n('≥'), n(spell(at(c.minActs))), mark('house'))
  if (c.maxActs !== undefined) about.push(n('≤'), n(spell(at(c.maxActs))), mark('house'))
  if (c.visit !== undefined) about.push(n(`${at(c.visit)}-й`), mark('pass'))
  if (c.maxArrived !== undefined) about.push(n('≤'), n(spell(c.maxArrived)), mark('die'))
  if (c.maxStreet !== undefined) about.push(n('≤'), n(spell(c.maxStreet)), mark('road'))
  if (c.noReroll) about.push(mark('reroll', true))
  if (c.lastLaunch) about.push(mark('lastTurn'))
  if (c.turning) place.push(mark('corner'))
  if (c.terrain === 'water') place.push(mark('water'))
  if (c.alone) place.push(mark('near', true))
  // «За каждые 8 проездов»: число и то, что считают, как у «3 кубика ▸ +1».
  const every = c.nth !== undefined && (at(c.nth) > 1 || count(1).length) ? count(at(c.nth)) : []
  if (every.length) place.push(mark(e.on === 'act' ? 'house' : 'pass'))
  const said = [...every, ...about, ...place]
  const base = subject(e, kind, c)
  // «Первые 3 кубика»: предел стоит у самого кубика. У граней и прочих условий его скажет фраза.
  if (limit && limit < ENDLESS && e.on === 'pass' && !place.length && (!about.length || !grows)) {
    if (limit > 1 || count(1).length) return [n(spell(limit)), ...(c.pips && c.pips.length < 5 ? [] : [mark('die')]), ...said]
    if (!about.length) return [mark('first')]
  }
  // Дом-хозяин события стоит впереди условия, если сам в нём ещё не назван.
  const host = base?.is === 'mark' && ['near', 'house', 'trade', 'copy'].includes(base.id) && !said.some((t) => t.is === 'mark' && t.id === base.id)
  return said.length ? (host ? [base, ...said] : said) : base ? [base] : []
}

/** О ком речь, если условий нет. */
function subject(e: Effect, kind: Kind, c: Condition): Token | null {
  const help = (Array.isArray(e.do) ? e.do : [e.do]) as readonly Action[]
  switch (e.on satisfies Trigger) {
    // Постоянная помощь: кому именно, говорит цель.
    case 'always': return e.to === 'neighbours' || e.to === 'sides' ? mark('near') : e.to === 'city' ? mark(help.some((a) => a.op === 'boost' && a.tag === 'fire') ? 'fire' : 'house') : null
    case 'pass': return mark(kind === 'die' ? 'house' : 'die')
    case 'act': return mark(c.tag === 'fire' ? 'fire' : c.tag === 'trade' ? 'trade' : kind === 'building' ? 'near' : 'house')
    case 'depart': case 'arrive': return mark('die')
    case 'twin': return mark('copy')
    case 'stall': return mark('stall')
    case 'lost': case 'broken': return mark('glass')
    case 'grave': return mark('grave')
    case 'turn': return mark('corner')
    case 'step': return mark('road')
    case 'launchEnd': return mark('turn')
    case 'roundEnd': return mark('goal')
    default: return null
  }
}

const key = (t: readonly Token[]) => JSON.stringify(t)

/** Одинаковое не повторяется, а «A ▸ B» и «B ▸ C» идут цепочкой. */
function tidy(list: Clause[]): Clause[] {
  const out: Clause[] = []
  for (const c of list) {
    if (!c.does.length || out.some((x) => key(x.when) === key(c.when) && key(x.does) === key(c.does))) continue
    const same = c.when.length ? out.find((x) => key(x.when) === key(c.when)) : undefined, last = out.at(-1)
    if (same) same.does.push(...c.does)
    else if (last && c.when.length && key(last.does) === key(c.when)) last.does.push({ is: 'then' }, ...c.does)
    else out.push({ when: [...c.when], does: [...c.does] })
  }
  return out
}

/** Точки грани это часть числа, а не ещё один рисунок. */
const drawn = (t: Token) => (t.is === 'mark' && t.id !== 'pips') || t.is === 'face' || t.is === 'pair'
const size = (list: readonly Token[]) => list.filter(drawn).length
/** Больше значков глаз разом не берёт: остальное говорит фраза. */
export const MOST = 5

/** Предметы, которые словами эффектов не описать: указатели, мост, кубик без правил. */
function special(def: Rowed): Clause[] | null {
  if ('sign' in def && def.sign) {
    if ('laps' in def.sign) return [{ when: [mark('die')], does: [mark('repeat')] }]
    if ('loop' in def.sign) return [{ when: [mark('die')], does: [mark('repeat'), ...rowsOf(def, 1).flatMap((c) => c.does)] }]
    if ('every' in def.sign) return [{ when: [n(String(def.sign.every)), mark('die')], does: [mark('corner')] }]
    return [{ when: def.sign.pips.map(face), does: [mark('corner')] }]
  }
  if ('bridge' in def && def.bridge) return [{ when: [mark('road')], does: [mark('water')] }]
  if ('faces' in def && def.faces) { const kinds = [...new Set(def.faces)]; return [{ when: [], does: kinds.flatMap((p) => [n(String(def.faces!.filter((x) => x === p).length)), face(p)]) }] }
  if ('start' in def || 'doubleLastTrial' in def) {
    const s = def as StepDef, own = rowsOf(def, 1)
    return [...(s.start?.range ? [{ when: [], does: [signed(s.start.range), mark('cells') as Token] }] : []), ...(s.start?.dice ? [{ when: [], does: [n(String(s.start.dice), true), mark('die') as Token] }] : []), ...(s.doubleLastTrial ? [{ when: [], does: [n('2', true), mark('trial') as Token] }] : []), ...own]
  }
  if (kindOf(def) === 'die' && !def.effects.length) return [{ when: [], does: [face(1), n('…'), face(6)] }]
  return null
}
const rowsOf = (def: Rowed, level: Level, ones = false) => clausesOf(def, level, ones)
const partsOf = (def: Rowed, level: Level, ones = false) => special(def) ?? rowsOf(def, level, ones)

function join(list: readonly Clause[]): Token[] {
  const out: Token[] = []
  let left = MOST
  for (const c of list) {
    const cost = size(c.when) + size(c.does)
    if (out.length && cost > left) break
    if (out.length) out.push({ is: 'gap' })
    // Стрелка есть только у главного: дальше «у воды +5» понятно и без неё.
    out.push(...c.when, ...(c.when.length && !(out.some((t) => t.is === 'gap')) ? [{ is: 'then' } as Token] : []), ...c.does)
    left -= cost
  }
  return out
}

const plain = (t: Token) => (t.is === 'n' ? 'n' : key([t]))
/** Строка предмета на этом уровне. С `was` видно, что изменит надстройка: «4 → 10». */
export function rowOf(def: Rowed, level: Level = 1, was?: Level): Token[] {
  const now = join(partsOf(def, level))
  if (!was || was === level) return now
  const a = join(partsOf(def, was, true)), b = join(partsOf(def, level, true))
  if (a.length === b.length && a.every((t, i) => plain(t) === plain(b[i]!))) {
    const both = b.map((t, i): Token => { const old = a[i]!; return t.is === 'n' && old.is === 'n' && old.text !== t.text ? { ...t, was: old.text } : t })
    // «За каждый 1 проезд» это просто каждый: единица уходит.
    return both.filter((t) => !(t.is === 'n' && t.unit && !t.was))
  }
  // Устройство сменилось: отмечаем то, чего раньше не было.
  const before = join(partsOf(def, was)).map(key2)
  return now.map((t) => { const i = before.indexOf(key2(t)); if (i >= 0) { before.splice(i, 1); return t } return t.is === 'then' || t.is === 'gap' ? t : { ...t, fresh: true } })
}
const key2 = (t: Token) => key([t])

/** Табличка над домом: главное действие без стрелки. Просто «каждый кубик» не пишем. `when` это условие, `does` то, что дом даёт. */
export function badgeParts(def: Rowed, level: Level = 1): { when: Token[]; does: Token[] } {
  const c = partsOf(def, level)[0]
  if (!c) return { when: [], does: [] }
  const when = c.when.length === 1 && c.when[0]!.is === 'mark' && c.when[0]!.id === 'die' ? [] : c.when, does: Token[] = []
  let left = Math.max(1, 4 - Math.min(3, size(when)))
  for (const t of c.does) { if (drawn(t) && left-- <= 0) break; does.push(t) }
  while (does.length && does.at(-1)!.is === 'n' && c.does[does.length] && drawn(c.does[does.length]!)) does.pop()
  return { when, does }
}
export const badgeOf = (def: Rowed, level: Level = 1): Token[] => { const { when, does } = badgeParts(def, level); return [...when, ...does] }

/** Развилка: что дадут за эту цель. На сколько она выше, сказано словами. */
/** `raise`: вместо нового амулета улучшение своего. */
export function roadRow({ reward: r }: RoadDef, raise = false): Token[] {
  return [
    ...(r.upgrade ? [mark('house'), mark('level')] : []), ...(r.amulets ? [mark('amulet'), ...(raise ? [mark('level')] : [])] : []), ...(r.dice ? [mark('die')] : []),
    ...(r.coins ? [signed(r.coins), mark('coin')] : []), ...(r.range ? [signed(r.range), mark('cells')] : []),
  ]
}

/** Чем занята гильдия. У неё нет эффектов, поэтому её дело названо здесь. */
/** Гильдия одной мыслью: на чём она стоит и что даёт. Остальное скажут её дома. */
export const GUILD_ROWS: Record<GuildId, readonly Token[]> = {
  smith: [mark('die'), { is: 'then' }, mark('points')],
  mirror: [mark('die'), { is: 'then' }, mark('copy')],
  cheat: [face(1), { is: 'then' }, mark('mult')],
  road: [mark('corner'), { is: 'then' }, mark('points')],
  painter: [mark('dyes'), { is: 'then' }, mark('mult')],
  monk: [face(6), { is: 'then' }, mark('mult')],
  glass: [mark('glass'), { is: 'then' }, mark('points'), n('×3')],
  grave: [mark('grave'), { is: 'then' }, mark('forever')],
}

/** Улучшение комбинации: «Сет ×2 → 3». Рисунков в строке бывает пять, комбинацию длиннее называет только имя. */
export const comboRow = (def: ComboDef, was: number, now: number): Token[] =>
  [...(def.sample.length <= 5 ? [...def.sample.map(face), { is: 'then' } as Token] : []), { is: 'n', text: `×${spell(now)}`, was: `×${spell(was)}` }]

/** Работа мастера в лавке. */
export function serviceRow(id: ServiceId, amount = 0): Token[] {
  switch (id) {
    case 'architect': return [mark('house'), { is: 'then' }, mark('level')]
    case 'engraver': return [mark('die'), { is: 'then' }, signed(amount), mark('points'), mark('forever')]
    case 'mason': return [signed(amount), mark('cells')]
    // Пустое место, а не кубик: сам кубик игрок купит отдельно.
    case 'joiner': return [signed(amount), mark('blank')]
    case 'buyer': return [mark('die'), { is: 'then' }, signed(amount), mark('coin')]
  }
}

/** Ширина строки в размерах шрифта: по ней строка ужимается под свою карту. */
export const widthOf = (row: readonly Token[]): number => row.reduce((w, t) => {
  switch (t.is) {
    case 'mark': return w + 1.35
    case 'face': return w + 1.23
    case 'pair': return w + 2.55
    case 'n': return w + t.text.length * 0.54 + (t.was ? t.was.length * 0.54 + 0.9 : 0)
    case 'then': return w + 0.7
    case 'gap': return w + 0.4
  }
}, Math.max(0, row.length - 1) * 0.22)
