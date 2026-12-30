import type { App } from '../app/contract.ts'
import { newsMark } from '../app/news.ts'
import { settings } from '../app/settings.ts'
import { LESSONS, NEWS } from '../content/index.ts'
import { lessonOf, lessonRound } from '../core/lesson.ts'
import type { NewsDef, RunState } from '../core/types.ts'
import { comboName } from './account.ts'
import { h, num } from './dom.ts'
import { glyph } from './glyph.ts'
import { token } from './look.ts'
import { DEAF, faceOf, paperCard, pressBySpace } from './news.ts'
import { helpers } from './score.ts'
import { amount } from './text.ts'
import type { Turns } from './turns.ts'

/** Первый свой город: сразу после последнего урока. */
export const FIRST_CITY = { land: 'suburb', guilds: ['smith', 'mirror'] } as const

/**
 * Конец урока. Прошёл: праздник и карточка следующей новой вещи.
 * Не прошёл: поле остаётся открытым, и под зданиями видно, кто сколько принёс. Совета нет: причину игрок находит сам, а подсказку мы предлагаем со второй неудачи.
 */
export class LessonEnd {
  readonly el = h('section', { class: 'lesson-end' })
  private readonly app: App
  private readonly turns: Turns
  /** Записать урок в профиль и сразу начать следующее, без экранов между ними. */
  private readonly next: (start: () => void) => void
  private shown: RunState | null = null
  private off = () => {}

  constructor(app: App, turns: Turns, next: (start: () => void) => void) { this.app = app; this.turns = turns; this.next = next }

  update(run: RunState) {
    if (this.shown === run) return
    this.shown = run
    this.off()
    const won = run.phase === 'won', since = performance.now()
    /** Первые мгновения щелчок не слушаем: игрок мог ещё торопить кубики. */
    const awake = (act: () => void) => () => { if (performance.now() - since < DEAF) return; this.leave(); act() }
    this.el.classList.toggle('won', won)
    this.el.setAttribute('aria-label', won ? 'Урок пройден' : 'Не хватило очков')
    this.off = pressBySpace(won ? this.win(run, awake) : this.miss(run, awake))
    this.app.cue(won ? 'scroll' : 'slide')
  }

  private win(run: RunState, awake: (act: () => void) => () => void): () => void {
    const at = LESSONS.findIndex((l) => l.id === run.lesson), later = LESSONS[at + 1]
    // После последнего урока начинается свой город: карточка говорит, сколько в нём раундов.
    const news = NEWS.find((n) => n.id === (later ? later.rounds[0].news : 'town')) as NewsDef
    const go = awake(() => this.next(() => { if (later) this.app.startLesson(later.id); else this.app.startRun({ ...FIRST_CITY }) }))
    this.app.sendProfile({ type: 'hint', id: newsMark(news.id) })
    this.el.replaceChildren(
      h('div', { class: 'finish' }, token('medal'), h('h1', null, later ? 'Готово!' : 'Уроки пройдены!')),
      paperCard({ ...faceOf(this.app, news), button: later ? 'Дальше' : 'В свой город' }, go),
      !settings.calm && h('div', { class: 'paper-rain', 'aria-hidden': 'true' }, Array.from({ length: 46 }, (_, i) => h('i', { style: { '--x': `${(i * 37) % 101}%`, '--d': `${((i * 53) % 90) * 9}ms`, '--t': `${1500 + ((i * 71) % 12) * 110}ms`, '--r': `${((i * 97) % 14) * 60 - 400}deg`, '--c': ['#d2452f', '#f0c04c', '#4f93d2', '#5aa85f', '#f0ddb4'][i % 5] } }))) || '')
    return go
  }

  /**
   * Доска на месте доски счёта: чем кончился ход, сколько не хватило и большая кнопка там же, где была «Запустить». Что привёз каждый кубик, стоит над ним в лотке.
   * Перед раундом была лавка: «Ещё раз» оставляет купленное и начинает с броска, а сменить покупку предлагает своя кнопка. Иначе возврат в лавку читался бы как «ты купил не то».
   */
  private miss(run: RunState, awake: (act: () => void) => () => void): () => void {
    const last = this.turns.list.at(-1), bought = !!lessonOf(run)?.rounds[run.round - 2]?.shop, again = awake(() => void this.app.send({ type: 'replayRound', ...(bought && { from: 'first' }) })), other = awake(() => void this.app.send({ type: 'replayRound' })), help = awake(() => { this.app.help(); this.app.send({ type: 'replayRound' }) })
    this.el.replaceChildren(
      h('div', { class: 'miss-page' },
        last && h('div', { class: 'score-combo plain' }, comboName(last.combo.id)),
        last && h('div', { class: 'miss-sum' }, h('div', { class: 'score-row' }, h('b', { class: 'score-sum' }, num(last.sum)), glyph('points'), h('i', null, '×'), h('b', { class: 'score-mult' }, amount(last.mult)), h('i', null, '='), h('b', { class: 'score-total' }, num(last.total))), helpers(this.app, last)),
        h('h1', null, `Не хватило ${num(run.tribute - run.gathered)}`)),
      h('div', { class: 'miss-bar' },
        h('button', { class: 'plate', type: 'button', autofocus: true, onclick: again }, 'Ещё раз'),
        h('div', { class: 'miss-more' },
          bought && h('button', { class: 'patch', type: 'button', onclick: other }, 'Сменить амулет'),
          !!run.again && !!lessonRound(run)?.help && h('button', { class: 'patch', type: 'button', onclick: help }, 'Подсказка'))))
    return again
  }

  /** Экран ушёл: клавиши снова принадлежат столу. */
  leave() { this.off(); this.off = () => {}; this.shown = null }
}
