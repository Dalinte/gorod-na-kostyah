import './path.css'
import type { App } from '../app/contract.ts'
import { settings } from '../app/settings.ts'
import { BASE_RULES, LESSONS } from '../content/index.ts'
import { lessonOf } from '../core/lesson.ts'
import type { LaunchEvent, RunState } from '../core/types.ts'
import type { Account } from './account.ts'
import { onReflow } from './count.ts'
import { h, num, plural } from './dom.ts'
import { glyph } from './glyph.ts'
import type { Ledger } from './ledger.ts'
import { land, seal, token, trial } from './look.ts'
import { coins } from './text.ts'
import { tip } from './tip.ts'
import { playedOf } from './turns.ts'

/** Место нынешнего хода: сюда прилетает итог казны и здесь остаётся. */
export const turnSpot = () => document.querySelector<HTMLElement>('.path-turn.now')

/** Раунды впереди, которым хватает места: два ближних и последний. Ноль это пропуск между ними. */
const ahead = (now: number, all: number): number[] => {
  const near = [now + 1, now + 2].filter((n) => n <= all)
  return all <= now + 2 ? near : [...near, ...(all > now + 3 ? [0] : []), all]
}
/** Сколько карт раунда ещё лежит на выбор. */
const cardsDue = (run: RunState) => (run.offers ? 1 : 0) + run.picksLeft
/** Что приносит лишний ход. `paid`: монеты уже в запасе. `card`: карта ещё ждёт или её уже взяли. null: карт за него нет. */
interface Spare { coins: number; paid: boolean; card: 'due' | 'taken' | null }
/** Золотые звёздочки, которые разлетаются от ленты. Угол и дальность у каждой свои, но всегда одни и те же. */
const sparks = (n: number) => Array.from({ length: n }, (_, i) => h('i', { style: { '--a': `${((i * 360) / n + ((i * 47) % 23)).toFixed(0)}deg`, '--far': `${(8.5 + ((i * 31) % 7)).toFixed(1)}rem`, '--late': `${(i * 37) % 160}ms`, '--big': (0.7 + ((i * 13) % 5) * 0.16).toFixed(2) } }))
/** Длинное число пишется мельче: места у пластин одинаковые. */
const digits = (n: number) => String(Math.round(n)).length

/** Что сделать с целью и чем грозит провал. `soon`: сколько принесёт нынешний бросок, если это уже известно. */
function threat(run: RunState, soon?: number): string {
  const left = run.tribute - run.gathered, n = run.launchesLeft
  if (left <= 0) return 'Цель собрана.'
  if (run.phase === 'lost') return `Не хватило ${num(left)}.`
  if (soon !== undefined && soon >= left) return 'Этого броска хватит.'
  // На последнем ходу рядом стоит табличка с тем же числом.
  const todo = n > 1 ? `Собери ${run.gathered ? 'ещё ' : ''}${num(left)} за ${n} ${plural(n, 'ход', 'хода', 'ходов')}.` : soon === undefined ? `Собери ${run.gathered ? 'ещё ' : ''}${num(left)} за этот ход.` : `Этому броску не хватает ${num(left - soon)}.`
  return `${todo}\nНе соберёшь: ${run.lesson ? 'раунд начнётся заново' : 'раунд проигран'}.`
}

/**
 * Полоса пути: ходы нынешнего раунда, цель, лавка и раунды впереди.
 * Здесь и только здесь видно, сколько собрано и сколько ходов осталось.
 */
export class Path {
  readonly el: HTMLElement
  private readonly app: App
  private readonly ledger: Ledger
  private readonly line = h('div', { class: 'path-line' })
  private readonly gold = h('i', { class: 'path-gold' })
  private readonly pale = h('i', { class: 'path-pale' })
  private readonly goal = h('b', { class: 'path-sum' })
  private readonly flag = h('div', { class: 'path-goal' })
  /** Последний ход, а прогноза мало: сколько ещё не хватает. */
  private readonly short = h('span', { class: 'path-short', role: 'status' })
  /** Лента под полосой: раунд пройден. */
  private readonly ribbon = h('div', { class: 'path-win', role: 'status' })
  private turns: HTMLElement[] = []
  private key = ''
  private round = ''
  /** Убрать с полосы лишнее, если она шире своего места. */
  private trim = () => {}
  /** Казна уже посчитала ход, а состояние придёт, когда доиграет сцена. */
  private landed = false
  /** Когда уйдёт лента `say`. */
  private said = 0

  constructor(app: App, ledger: Ledger) {
    this.app = app
    this.ledger = ledger
    this.el = h('section', { class: 'path', 'aria-label': 'Путь' }, this.line, this.ribbon)
    tip(this.flag, () => {
      const run = this.app.run
      if (run && this.el.classList.contains('between')) return { title: `Раунд ${run.round + 1}`, body: () => this.about(run, run.round + 1, (run.round + 1) % 3 === 0 && !run.lesson) }
      return run && { title: 'Цель раунда', text: threat(run, run.phase === 'tray' && !this.app.busy && !this.app.rules().hideForecast ? this.app.forecast()?.total : undefined) }
    })
    onReflow(() => this.trim())
  }

  /**
   * `played`: сыгранные ходы раунда с разбором. `trials`: игрок уже знает об испытаниях. `coins`: и о монетах.
   * `between`: игрок стоит в лавке. Прошлый раунд свёрнут в монету, палатка горит, раскрыт следующий.
   */
  update(run: RunState, played: readonly Account[], know: { trials: boolean; coins: boolean; between: boolean }) {
    this.landed = false
    const all = this.rounds(run), done = playedOf(run), places = done + run.launchesLeft, won = run.gathered >= run.tribute
    const key = JSON.stringify([run.seed, run.lesson, run.round, all, done, places, won, won && [run.phase, cardsDue(run)], run.phase === 'lost', played.map((a) => a.total), run.gathered, run.tribute, know])
    if (key !== this.key) {
      this.key = key
      this.draw(run, played, know, { all, done, places, won })
      const round = `${run.seed} ${run.round + Number(know.between)}`
      if (this.round && this.round !== round && !settings.calm) this.play('fold')
      this.round = round
    }
    this.guess(run)
  }

  /** Прогноз броска: бледное число на месте нынешнего хода и бледная полоса в жёлобе. */
  guess(run: RunState, hidden = false) {
    if (this.el.classList.contains('between')) { this.fill(0, 0, 1); this.el.classList.remove('enough', 'short'); return }
    const fog = this.app.rules().hideForecast > 0, now = this.turns[playedOf(run)], f = run.phase === 'tray' && !hidden && !this.app.busy && !fog ? this.app.forecast() : null
    this.fill(run.gathered, run.gathered + (f?.total ?? 0), run.tribute)
    this.el.classList.toggle('enough', !!f?.enough || run.gathered >= run.tribute)
    // Последний ход: до броска видно, сколько он должен принести, после броска сколько ещё не хватает. Кубики едут: считает казна. В тумане прогноза нет, и молчим.
    const miss = run.tribute - run.gathered - (f?.total ?? 0), open = run.phase === 'build' || (run.phase === 'tray' && (hidden || !this.app.busy)), lost = run.phase === 'lost'
    // Раунд проигран, а игрок ещё смотрит на город: без этих слов не понять, что вообще случилось.
    // Весь раунд один ход, и ничего ещё не собрано: не хватает ровно цели, а она стоит рядом. В уроке о проигрыше говорит доска внизу.
    this.el.classList.toggle('short', miss > 0 && (lost ? !run.lesson : run.launchesLeft === 1 && open && !fog && miss < run.tribute))
    if (miss > 0) this.short.textContent = `${lost ? 'не хватило' : 'ещё'} ${num(miss)}`
    if (!now?.classList.contains('now')) return
    now.classList.toggle('guess', !!f)
    now.replaceChildren(f ? h('b', { class: `d${digits(f.total)}` }, num(f.total)) : token('die'))
  }

  /** Казна назвала итог: он встаёт на место хода золотой пластиной. Пока число летит сюда по сцене, оно скрыто, и пластина его ждёт. */
  beat(event: LaunchEvent) {
    const now = turnSpot()
    if (event.e !== 'total' || this.landed || !now) return
    this.landed = true
    const sum = h('b', { class: `d${digits(event.total)}` }, num(event.total))
    now.classList.remove('guess')
    now.replaceChildren(sum)
    const land = () => {
      now.classList.remove('now')
      now.classList.add('done', 'land')
      this.fill(event.gathered, event.gathered, event.tribute)
      this.el.classList.toggle('enough', event.gathered >= event.tribute)
    }
    queueMicrotask(() => {
      if (sum.style.visibility !== 'hidden') { land(); return }
      new MutationObserver((_, watch) => { if (sum.style.visibility !== 'hidden') { watch.disconnect(); if (sum.isConnected) land() } }).observe(sum, { attributes: true, attributeFilter: ['style'] })
    })
  }

  /** Цель собрана: флаг взлетает и становится золотым, под полосой разворачивается лента. `big`: построен весь город. */
  feast(words?: string, big = false) {
    clearTimeout(this.said)
    this.el.classList.remove('say')
    if (words) {
      this.ribbon.replaceChildren(h('b', null, words), ...(settings.calm ? [] : sparks(big ? 22 : 12)))
      this.ribbon.classList.toggle('big', big)
      this.el.classList.add('cheer')
    }
    if (settings.calm) return
    // Монеты лишних ходов ещё лежат на своих местах: каждая бледнеет, когда вылетит.
    for (const t of this.spares) t.classList.remove('paid')
    this.play('feast')
  }
  /** Праздник кончился: лента уходит под полосу, монеты уже в запасе. */
  rest() { clearTimeout(this.said); this.el.classList.remove('cheer', 'say'); for (const t of this.spares) t.classList.add('paid') }
  /** Лента без праздника: называет, что сменилось на поле, и сама уходит. Игру не держит. */
  say(words: string) {
    clearTimeout(this.said)
    this.ribbon.replaceChildren(h('b', null, words))
    this.ribbon.classList.remove('big')
    this.el.classList.add('cheer', 'say')
    this.said = window.setTimeout(() => this.rest(), 2200)
  }

  /** Откуда вылетают награды раунда: флаг и место лишнего хода. */
  readonly prize = (): Element => this.flag
  readonly spare = (i: number): Element | undefined => { const place = this.spares[i]; place?.classList.add('paid'); return place }
  private get spares() { return this.turns.filter((t) => t.classList.contains('spare')) }

  private play(name: 'fold' | 'feast') { this.el.classList.remove(name); void this.el.offsetWidth; this.el.classList.add(name) }
  private rounds(run: RunState) { return lessonOf(run)?.rounds.length ?? land(run.land).tributes.length }

  private draw(run: RunState, played: readonly Account[], know: { trials: boolean; coins: boolean; between: boolean }, at: { all: number; done: number; places: number; won: boolean }) {
    const lesson = LESSONS.findIndex((l) => l.id === run.lesson), shops = lesson < 0 || LESSONS[lesson]!.rounds.some((r) => r.shop)
    // Последняя цель собрана, и забег на ней кончился: лавки и карт за лишние ходы уже не будет.
    const spares = at.places - at.done, over = run.phase === 'won'
    const spare = (i: number): Spare => ({
      coins: know.coins && shops && at.won && !over ? this.app.rules().spareCoins : 0, paid: !!run.spared || run.phase === 'shop',
      card: lesson >= 0 || !at.won || over ? null : i - at.done >= spares - cardsDue(run) ? 'due' : 'taken',
    })
    const { between } = know, round = run.round + Number(between), sum = between ? this.app.tribute(round) : run.tribute, hard = between && know.trials && round % 3 === 0 && lesson < 0
    this.ledger.clear()
    // Праздник уже был: у нарисованных заново вещей он не должен начаться ещё раз.
    this.el.classList.remove('feast')
    // Перед следующим раундом все ходы ещё впереди. В «Коротком дне» их на один меньше.
    this.turns = between ? Array.from({ length: (LESSONS[lesson]?.rounds[run.round]?.turns.length ?? BASE_RULES.launches) - Number(hard && run.nextTrials.includes('shortDay')) }, () => h('span', { class: 'path-turn next' }, token('die')))
      : Array.from({ length: at.places }, (_, i) => this.turn(run, played, i, at.done, at.won, spare(i)))
    this.goal.textContent = num(sum)
    this.goal.className = `path-sum d${digits(sum)}`
    this.flag.replaceChildren(token(between && hard ? 'skull' : 'flag', 'red'), !between && token('flagWon', 'gold') || '', this.goal)
    this.el.classList.toggle('won', at.won && !between)
    this.el.classList.toggle('between', between)
    this.el.classList.toggle('lost', run.phase === 'lost')
    const now = h('div', { class: 'path-now' },
      // Лента «Раунд пройден!» держится полторы секунды. Отвернулся, и победы не видно: поэтому о ней говорит и имя раунда, пока игрок ещё в городе.
      at.all > 1 && h('span', { class: `path-name${between ? '' : at.won ? ' won' : run.phase === 'lost' ? ' lost' : ''}` }, `Раунд ${round}${between ? '' : at.won ? ' пройден' : run.phase === 'lost' ? ' проигран' : ''}`),
      h('div', { class: 'path-turns' }, this.turns.flatMap((t, i) => (i ? [h('i', { class: `path-plus${at.won && !between && i >= at.done ? ' off' : ''}` }, '+'), t] : [t])), h('i', { class: 'path-then' }), this.flag),
      h('div', { class: 'path-trough' }, this.pale, this.gold), this.short)
    const links = (near: boolean) => shops && near ? [h('i', { class: 'path-link' }), this.shop(false), h('i', { class: 'path-link' })] : [h('i', { class: 'path-link long' })]
    const paint = (list: readonly number[], tents: number) => this.line.replaceChildren(
      ...(lesson >= 0 ? [h('span', { class: 'path-lesson' }, `Урок ${lesson + 1}`)] : []),
      ...(round > 1 ? [this.past(round - 1), h('i', { class: 'path-link' })] : []), ...(between && shops ? [this.shop(true), h('i', { class: 'path-link' })] : []), now,
      ...list.flatMap((n, i) => (n ? [...(list[i - 1] === 0 ? [] : links(i < tents)), this.node(run, n, at.all, know.trials && lesson < 0)] : [h('i', { class: 'path-gap' })])))
    // Полоса не достаёт до амулетов: лишнее уходит по одному, первыми дальние палатки, потом второй раунд впереди.
    // Самый первый раунд игры: и цель, и ходы здесь новые, поэтому раунд впереди пока молчит.
    const list = lesson === 0 && round === 1 ? [] : ahead(round, at.all)
    this.trim = () => {
      // До 700 пикселей при 1920. На маленьком экране буквы крупнее своего места, поэтому полосе можно чуть больше, но не до первого амулета.
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), rail = document.querySelector('.hooks:not(.gone)')?.getBoundingClientRect(), free = rail?.width ? (rail.left + rem * 1.4 - innerWidth / 2) * 2 : Infinity
      const wide = () => this.el.isConnected && this.el.offsetWidth > Math.min(free, rem * (rem < 15 ? 48 : 43.8))
      paint(list, 2)
      if (wide()) paint(list, 1)
      if (wide() && list.length > 2) paint(list.filter((_, i) => i !== 1), 1)
    }
    this.trim()
  }

  /** Место хода: сыгранный, нынешний, будущий или оставшийся после победы. */
  private turn(run: RunState, played: readonly Account[], i: number, done: number, won: boolean, spare: Spare): HTMLElement {
    // Разбор первых ходов мог пропасть вместе с хранилищем браузера: всё, что они принесли, стоит на последнем из них.
    const lost = Math.max(0, done - played.length), own = played[i - lost], total = own?.total ?? (i === lost - 1 ? run.gathered - played.reduce((n, a) => n + a.total, 0) : null)
    if (i < done) {
      const el = h('button', { class: 'path-turn done', type: 'button', 'aria-label': `Ход ${i + 1}${total === null ? '' : ` принёс ${num(total)}`}` }, total === null ? h('i', { class: 'path-tick' }) : h('b', { class: `d${digits(total)}` }, num(total)))
      if (own) this.ledger.hang(el, own, i + 1)
      return el
    }
    if (won) {
      const gifts = [spare.coins > 0 && h('span', { class: 'path-coins' }, h('b', { class: 'coins' }, `+${spare.coins}`), glyph('coin')), spare.card && h('i', { class: `path-card${spare.card === 'taken' ? ' taken' : ''}` }, glyph('house'))], any = spare.coins > 0 || !!spare.card
      const el = h('span', { class: `path-turn spare${spare.paid ? ' paid' : ''}` }, any ? gifts : token('die'))
      if (any) tip(el, () => ({ title: 'Лишний ход', text: `Приносит ${[...(spare.coins ? [coins(spare.coins)] : []), ...(spare.card ? ['карту'] : [])].join(' и ')}.` }))
      return el
    }
    const now = i === done && run.phase !== 'lost', el = h('span', { class: `path-turn ${now ? 'now' : 'next'}` }, token('die'))
    tip(el, () => ({ title: `Ход ${i + 1}`, text: now ? (this.app.run?.phase === 'tray' ? 'Столько принесёт этот бросок.' : 'Брось кубики.') : `Осталось ${this.app.run!.launchesLeft} ${plural(this.app.run!.launchesLeft, 'ход', 'хода', 'ходов')}.` }))
    return el
  }

  private past(n: number) {
    const el = h('span', { class: 'path-past', role: 'img', 'aria-label': 'Пройденные раунды' }, n > 1 && h('b', null, String(n)))
    tip(el, () => ({ title: n > 1 ? `Пройдено ${n} ${plural(n, 'раунд', 'раунда', 'раундов')}` : 'Раунд 1 пройден' }))
    return el
  }

  /** `here`: игрок сейчас в этой лавке. */
  private shop(here: boolean) {
    const el = h('span', { class: `path-shop${here ? ' here' : ''}`, role: 'img', 'aria-label': 'Лавка' }, token('tent'))
    tip(el, () => ({ title: 'Лавка', text: here ? 'Ты сейчас здесь.' : 'Открывается после раунда.' }))
    return el
  }

  /** Раунд впереди: флаг с целью, печать испытания, корона последнего. У дальнего ни числа, ни печати: пугать «88 000» в первом раунде рано, спросит сам. В самом первом городе дальние все: после уроков, где целью было 90, и «6000» выглядит невозможным. */
  private node(run: RunState, n: number, all: number, trials: boolean) {
    const far = n > run.round + 2 || (!run.lesson && !this.app.profile.runs), hard = trials && n % 3 === 0, last = n === all, sum = this.app.tribute(n)
    const el = h('span', { class: `path-node${hard && !far ? ' hard' : ''}${last ? ' last' : ''}` }, h('span', { class: 'path-pic' }, token(hard && !far ? 'skull' : 'flag'), last && !run.lesson && token('crown', 'path-crown')), far ? h('b', null, '\u00a0') : h('b', { class: `d${digits(sum)}` }, num(sum)))
    tip(el, () => ({ title: `Раунд ${n}`, body: () => this.about(run, n, hard) }))
    return el
  }

  /** Что ждёт в раунде: цель, награда и правило испытания. Правило дальнего испытания ещё не известно. */
  private about(run: RunState, n: number, hard: boolean) {
    const rules = this.app.rules(), known = hard && n === Math.ceil(run.round / 3) * 3 ? run.nextTrials : []
    return h('div', { class: 'path-about' },
      h('p', null, token('flag'), 'Цель ', h('b', null, num(this.app.tribute(n)))),
      !run.lesson && h('p', null, glyph('coin'), 'Награда ', h('b', null, `+${rules.roundCoins}`), rules.roundRange > 0 && [glyph('cells'), h('b', null, `+${rules.roundRange}`)], hard && n < land(run.land).tributes.length && [glyph('amulet'), 'на выбор']),
      known.map((id) => h('div', { class: 'path-rule' }, seal(id), h('p', null, h('b', null, trial(id).name), trial(id).text))),
      hard && !known.length && h('p', null, token('skull'), 'Испытание меняет одно правило'))
  }

  private fill(got: number, soon: number, goal: number) {
    const part = (n: number) => `${Math.min(100, Math.max(0, (n / Math.max(1, goal)) * 100)).toFixed(1)}%`
    this.gold.style.width = part(got)
    this.pale.style.width = part(soon)
    this.el.style.setProperty('--full', got >= goal ? '1' : '0')
  }
}
