import type { Cell, LaunchEvent } from '../core/types.ts'

/**
 * Партитура хода: в какую секунду показать каждое событие. Чистый расчёт, без сцены.
 * Как в настольной игре: кубики шагнули на клетку, дома ответили по очереди, кубики поехали дальше. Дом отвечает сразу всем, кто стоит рядом с ним:
 * одно число расходится по кубикам. Кто отвечает впервые за ход, говорит дольше, знакомый короче, поэтому каждый дом успеваешь увидеть, а повторы не тянутся.
 * Ход до CALM секунд идёт как есть. Дальше город растёт, а ход почти нет: ответы сжимаются и звучат уже на ходу, и дольше LIMIT он не бывает.
 * До четырнадцати секунд оставлен запас на миг удара и на редкий долгий кадр.
 */
export const LIMIT = 13.4, CALM = 10.5
const PACE = {
  lead: 0.3,
  /** Переезд на соседнюю клетку. */
  roll: 0.21,
  /** Ответ дома: первый за ход, второй и дальше, всё короче. */
  answer: [0.36, 0.26, 0.2, 0.17, 0.14],
  /** Сколько подарок виден по дороге от дома к кубику: новое число читают дольше. */
  reach: [0.32, 0.27, 0.24, 0.22, 0.2],
  /** Звезда под кубиком отвечает короче дома: число поднимается прямо с неё. */
  star: [0.3, 0.22, 0.17, 0.14],
  /** Кубикам одного дома подарки вылетают по очереди: следующий выходит, когда прошлый уже отлетел от крыши. */
  stagger: 0.1,
  /** Доля переезда, на которую заходит последний ответ: число ещё садится, а кубик уже трогается. Чем теснее ответы, тем она больше. */
  overlap: 0.5, overlapMax: 0.92,
  /** Сильнее этого переезд не сжимается. На трёх кругах Ярмарки тактов вдвое больше обычного: после `longRide` кубики разгоняются, чтобы ход не тянулся. */
  rollLeast: 0.68, longRide: 42,
  /** То, что случилось без дома: амулет, деталь, сам кубик. */
  aside: 0.12,
  arrive: 0.16, stall: 0.3,
  /** Последние кубики долетают до чаши, и сумма замирает. */
  breath: 0.45,
  combo: 0.85, set: 0.5, step: 0.5, stepEase: 0.86, stepMin: 0.16, hush: 0.26, total: 1.35,
}
/** События, ради которых стоит задержаться, и на сколько. Второй раз за ход такое же событие показываем вдвое короче. */
const SPECIAL: Partial<Record<LaunchEvent['e'], number>> = { twin: 0.26, face: 0.2, jump: 0.34, break: 0.24, burn: 0.16, wild: 0.2, engrave: 0.24, kind: 0.2, leave: 0.26, paint: 0.1, revive: 0.2, coins: 0.1 }
/** Это случается с самим домом или с казной. Остальное ждёт, пока подарок долетит до кубика. */
const AT_HOME = new Set<LaunchEvent['e']>(['coins', 'counter', 'charge', 'treasury', 'revive'])
/** Прибавка без хитростей: такой ответ дом даёт сразу всем. */
const PLAIN = new Set<LaunchEvent['e']>(['points', 'counter'])
/** Мелочи, которые кубик получает, едва встав на клетку: от амулета, от детали, от себя самого. У всех кубиков они случаются разом. */
const SMALL = new Set<LaunchEvent['e']>(['points', 'range', 'sign'])
/** Прибавка меньше этой мелочь: её видно и на числе самого кубика, время на неё не тратим. */
export const TRIFLE = 6
export const isCount = (e: LaunchEvent) => e.e === 'combo' || e.e === 'paintSet' || e.e === 'scoreStep' || e.e === 'total'

type Act = Extract<LaunchEvent, { e: 'act' }>
/** `gives`: что дом даёт кубику этим ответом, `land`: когда это долетит. У звезды действие одно, сама прибавка: её начало это `time`, а кубик получает её в `land`. */
export interface Cue { time: number; event: LaunchEvent; gives?: readonly LaunchEvent[]; land?: number }
export interface Score {
  /** Когда кубики встают на клетку этого такта; последнее число это конец езды. */
  starts: readonly number[]
  /** Когда они трогаются дальше. До этого отвечают дома. */
  leaves: readonly number[]
  /** Число срабатываний в такте: от него зависит, сколько искр сыпать. */
  acts: readonly number[]
  cues: readonly Cue[]
  last: number
  end: number
}

/** Ответ одному кубику. `who`: все, кого он задел: Вечерний звон платит каждому, кто сейчас на дороге. `star`: отвечает звезда. */
interface Part { act: Act | null; star: number | null; rest: LaunchEvent[]; who: Set<number> }
/** Одно действие такта: ответ дома или то, что случилось без него. */
interface Beat {
  parts: Part[]
  /** Номер дома, у звёзд числа меньше NOBODY. */
  building: number
  /** Простые прибавки: к этому действию можно присоединить и другие кубики. */
  plain: boolean
  size: number
  reach: number
  /** Через сколько после начала такта оно начинается. */
  from: number
}
const NOBODY = -1
const apart = (a: Part, b: Part) => ![...a.who].some((r) => b.who.has(r))

/** Разложить такт на действия. Порядок событий каждого кубика и всей казны не меняется, вперёд уходят только мелочи и простые прибавки того же дома другим кубикам. */
function beatsOf(events: readonly LaunchEvent[], stars: readonly string[]): Beat[] {
  const small: Beat = { parts: [], building: NOBODY, plain: true, size: 0, reach: 0, from: 0 }, out: Beat[] = [small]
  let now: Part | null = null
  /** Можно ли показать эту часть вместе с действием `at`: с её кубиками после него не случилось ничего особенного. */
  const joins = (part: Part, at: number) => out.slice(at + 1).every((b) => b.plain || b.parts.every((p) => apart(p, part)))
  const close = () => {
    const part = now
    now = null
    if (!part || (!part.act && !part.rest.length)) return
    // Мелочь уходит вперёд, только если с её кубиком в этом такте ещё ничего не случилось.
    if (!part.act && part.star === null && part.rest.every((e) => SMALL.has(e.e)) && out.slice(1).every((b) => b.parts.every((p) => apart(p, part)))) { small.parts.push(part); return }
    const building = part.star ?? part.act?.building ?? NOBODY, plain = part.star !== null || (!!part.act && !part.act.again && part.rest.every((e) => PLAIN.has(e.e)))
    // Тот же дом уже отвечал в этом такте другому кубику: отвечает и этому.
    const at = plain ? out.findLastIndex((b) => b.plain && b.building === building && b.parts.every((p) => apart(p, part))) : -1
    if (at > 0 && joins(part, at)) out[at]!.parts.push(part)
    else out.push({ parts: [part], building, plain, size: 0, reach: 0, from: 0 })
  }
  for (const e of events) {
    if (e.e === 'move' || e.e === 'depart') { close(); continue }
    // Звезда платит едва кубик на неё въехал: это её ответ, а не мелочь амулетов.
    const star = e.e === 'points' && e.source.by === 'piece' ? stars.indexOf(at(e.source.cell)) : -1
    if (star >= 0 && e.e === 'points') { close(); now = { act: null, star: NOBODY - 1 - star, rest: [e], who: new Set([e.runner]) }; close(); continue }
    if (e.e === 'act' || e.e === 'arrive' || e.e === 'stall') close()
    now ??= { act: e.e === 'act' ? e : null, star: null, rest: [], who: new Set() }
    if (e.e !== 'act') now.rest.push(e)
    if ('runner' in e) now.who.add(e.runner)
  }
  close()
  return small.parts.length ? out : out.slice(1)
}

const at = (c: Cell) => c[0] + ',' + c[1]

/** `stars`: клетки, на которых лежат звёзды. */
export function score(events: readonly LaunchEvent[], stars: readonly Cell[] = []): Score {
  const lit = stars.map(at), road = events.filter((e) => !isCount(e)), count = events.filter(isCount), last = road.reduce((m, e) => Math.max(m, e.t), 0)
  const ticks = Array.from({ length: last + 1 }, (_, t) => { const own = road.filter((e) => e.t === t); return { own, acts: own.filter((e) => e.e === 'act').length, beats: beatsOf(own, lit) } })

  // Сколько времени просит каждое действие. Новое за этот ход дольше, знакомое короче.
  const met = new Map<number | LaunchEvent['e'], number>(), meet = (what: number | LaunchEvent['e']) => { const n = met.get(what) ?? 0; met.set(what, n + 1); return n }
  for (const { beats } of ticks) for (const b of beats) {
    const own = b.building !== NOBODY, rest = b.parts.flatMap((p) => p.rest), answer = b.building < NOBODY ? PACE.star : PACE.answer, nth = own ? Math.min(meet(b.building), answer.length - 1) : 0
    if (own) b.reach = PACE.reach[nth]!
    b.size = own ? answer[nth]! + PACE.stagger * (b.parts.length - 1)
      : rest[0]!.e === 'arrive' ? PACE.arrive : rest[0]!.e === 'stall' ? PACE.stall / (meet('stall') ? 2 : 1) : rest.some((e) => e.e === 'range' || (e.e === 'points' && Math.abs(e.to - e.from) >= TRIFLE)) ? PACE.aside : 0
    for (const e of new Set(rest.map((x) => x.e))) if (SPECIAL[e]) b.size += SPECIAL[e] / (meet(e) ? 2 : 1)
  }

  // Счёт в казне: каждый следующий амулет быстрее прошлого.
  let steps = 0
  const tolls = count.map((e) => (e.e === 'combo' ? PACE.combo : e.e === 'paintSet' ? PACE.set : e.e === 'scoreStep' ? Math.max(PACE.stepMin, PACE.step * PACE.stepEase ** steps++) : PACE.total))
  const counting = PACE.breath + PACE.hush + tolls.reduce((s, b) => s + b, 0)

  /** Расписание езды, если ответы сжаты в `k` раз. Вместе с ними, но слабее, сжимается и переезд. */
  const wants = ticks.map(({ beats }) => {
    // Действия идут друг за другом. Если следующее меняет сам кубик, оно ждёт, пока до него долетит прошлый подарок.
    const landed = new Map<number, number>()
    return beats.reduce((from, b) => {
      b.from = b.plain ? from : Math.max(from, ...b.parts.flatMap((p) => [...p.who].map((r) => landed.get(r) ?? 0)))
      b.parts.forEach((p, i) => { for (const r of p.who) landed.set(r, Math.max(landed.get(r) ?? 0, b.from + i * PACE.stagger + b.reach)) })
      return b.from + b.size
    }, 0)
  })
  /** Раньше этого кубики не трогаются: копия выходит из кубика, а прыжок начинается, пока он стоит. */
  const holds = ticks.map(({ beats }) => Math.max(0, ...beats.filter((b) => !b.plain && b.parts.some((p) => p.rest.some((e) => SPECIAL[e.e]))).map((b) => b.from + b.reach)))
  let least = PACE.rollLeast * Math.min(1, PACE.longRide / last)
  const lay = (k: number) => {
    const roll = PACE.roll * Math.max(least, k ** 0.3), over = roll * (PACE.overlapMax + (PACE.overlap - PACE.overlapMax) * k), starts = [PACE.lead], leaves: number[] = []
    wants.forEach((want, t) => {
      // После последнего такта ехать уже некуда: ответы доигрывают целиком.
      leaves.push(starts[t]! + Math.max(0, holds[t]! * k, want * k - (t < last ? over : 0)))
      starts.push(leaves[t]! + (t < last ? roll : 0))
    })
    return { starts, leaves }
  }
  const whole = lay(1).starts.at(-1)! + counting, room = whole <= CALM ? CALM : CALM + (LIMIT - CALM) * (1 - Math.exp((CALM - whole) / (LIMIT - CALM)))
  // Клеток столько, что и самый быстрый переезд не укладывается: тогда кубики едут ещё быстрее. Пять сотых запаса уходят на ответы.
  least = Math.min(least, (0.95 * (room - counting - PACE.lead)) / (last * PACE.roll))
  const fits = (k: number) => lay(k).starts.at(-1)! + counting <= room
  let k = 1
  if (!fits(1)) { let low = 0.005; for (let i = 0; i < 18; i++) { const mid = (low + k) / 2; if (fits(mid)) low = mid; else k = mid } k = low }
  const { starts, leaves } = lay(k)

  const cues: Cue[] = [], landed = new Map<number, number>()
  ticks.forEach(({ own, beats }, t) => {
    const time = starts[t]!
    // О переезде говорим, когда кубики трогаются: стук должен попасть в само движение.
    for (const e of own) if (e.e === 'move' || e.e === 'depart') cues.push({ time: e.e === 'move' ? leaves[t - 1] ?? time : time, event: e })
    for (const b of beats) {
      b.parts.forEach(({ act, star, rest, who }, i) => {
        const own = act || star !== null, from = Math.max(time + (b.from + (own ? i * PACE.stagger : 0)) * k, ...(b.plain ? [] : [...who].map((r) => landed.get(r) ?? 0)))
        if (!own) { for (const e of rest) cues.push({ time: from, event: e }); return }
        const land = from + b.reach * k, far = rest.findIndex((e) => !AT_HOME.has(e.e))
        for (const r of who) landed.set(r, Math.max(landed.get(r) ?? 0, land))
        if (!act) { cues.push({ time: from, event: rest[0]!, gives: rest, land }); return }
        cues.push({ time: from, event: act, gives: rest, land })
        rest.forEach((e, n) => cues.push({ time: far >= 0 && n >= far ? land : from, event: e }))
      })
    }
  })
  let time = starts.at(-1)! + PACE.breath
  count.forEach((e, i) => {
    if (e.e === 'total') time += PACE.hush
    cues.push({ time, event: e })
    time += tolls[i]!
  })
  cues.sort((a, b) => a.time - b.time)
  return { starts, leaves, acts: ticks.map((t) => t.acts), cues, last, end: time }
}
