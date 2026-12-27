import type { App } from '../app/contract.ts'
import { newsMark } from '../app/news.ts'
import { settings } from '../app/settings.ts'
import { LESSONS, NEWS } from '../content/index.ts'
import type { RunState } from '../core/types.ts'
import { h, num } from './dom.ts'
import { token } from './look.ts'
import { DEAF, paperCard, pressBySpace, showpiece } from './news.ts'

/** Первый свой город: сразу после последнего урока. */
export const FIRST_CITY = { land: 'suburb', step: 0, guilds: ['smith', 'mirror'], tutorial: false } as const

/** Конец урока. Прошёл: праздник и карточка следующей новой вещи. Не прошёл: одна фраза и ещё одна попытка. */
export class LessonEnd {
  readonly el = h('section', { class: 'lesson-end', 'aria-label': 'Урок закончен' })
  private readonly app: App
  /** Записать урок в профиль и сразу начать следующее, без экранов между ними. */
  private readonly next: (start: () => void) => void
  private shown: RunState | null = null
  private off = () => {}

  constructor(app: App, next: (start: () => void) => void) { this.app = app; this.next = next }

  update(run: RunState) {
    if (this.shown === run) return
    this.shown = run
    this.off()
    const at = LESSONS.findIndex((l) => l.id === run.lesson), lesson = LESSONS[at]!, won = run.phase === 'won', later = LESSONS[at + 1], since = performance.now()
    // После последнего урока начинается свой город, и первая новая вещь в нём это гильдии.
    const news = NEWS.find((n) => n.id === (won ? (later ? later.news : 'guilds') : lesson.news))
    const go = () => {
      if (performance.now() - since < DEAF) return
      this.leave()
      this.next(() => { if (!won) this.app.startLesson(lesson.id); else if (later) this.app.startLesson(later.id); else this.app.startRun({ ...FIRST_CITY }) })
    }
    if (won && news) this.app.sendProfile({ type: 'hint', id: newsMark(news.id) })
    this.el.classList.toggle('won', won)
    this.el.replaceChildren(
      h('div', { class: 'finish' }, won && token('medal'), h('h1', null, won ? (later ? 'Готово!' : 'Уроки пройдены!') : `Не хватило ${num(run.tribute - run.gathered)}`)),
      won
        ? paperCard({ ribbon: 'Новое', title: news!.title, sign: news!.glyph, show: showpiece(news!.demo, news!.glyph), text: news!.text, button: later ? 'Дальше' : 'В свой город' }, go)
        : paperCard({ title: lesson.name, sign: news?.glyph ?? 'reroll', show: showpiece(news?.demo ?? lesson.id, news?.glyph ?? 'reroll'), text: lesson.retry, button: 'Ещё раз' }, go),
      won && !settings.calm && h('div', { class: 'paper-rain', 'aria-hidden': 'true' }, Array.from({ length: 46 }, (_, i) => h('i', { style: { '--x': `${(i * 37) % 101}%`, '--d': `${((i * 53) % 90) * 9}ms`, '--t': `${1500 + ((i * 71) % 12) * 110}ms`, '--r': `${((i * 97) % 14) * 60 - 400}deg`, '--c': ['#d2452f', '#f0c04c', '#4f93d2', '#5aa85f', '#f0ddb4'][i % 5] } }))) || '')
    this.off = pressBySpace(go)
    this.app.cue('scroll')
  }

  /** Экран ушёл: клавиши снова принадлежат столу. */
  leave() { this.off(); this.off = () => {}; this.shown = null }
}
