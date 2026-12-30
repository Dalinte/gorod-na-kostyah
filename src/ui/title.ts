import './title.css'
import type { App } from '../app/contract.ts'
import { LESSONS } from '../content/index.ts'
import { h } from './dom.ts'
import { icon, land } from './look.ts'
import { newGame } from './menus.ts'

/** Заставка: город под стеклянным колпаком, слева название и одна большая кнопка. */
export class Title {
  readonly el: HTMLElement
  private readonly app: App
  private readonly menu = h('nav', { class: 'title-menu', 'aria-label': 'Меню' })
  private readonly go: { resume: () => void; play: () => void; skip: () => void; city: () => void; codex: () => void; settings: () => void }

  constructor(app: App, go: Title['go']) {
    this.app = app
    this.go = go
    this.el = h('section', { class: 'title place-screen', 'aria-label': 'Город на костях' },
      h('div', { class: 'title-side' }, h('h1', null, h('span', null, 'Город'), h('small', null, 'на'), h('span', null, 'костях')), this.menu))
  }

  update() {
    const { run, profile } = this.app, item = (label: string, act: () => void, cls = 'patch', extra: Node | null = null) => h('button', { class: cls, type: 'button', onclick: act }, label, extra)
    const learning = this.app.nextLesson() !== null && (!run || !!run.lesson), at = LESSONS.findIndex((l) => l.id === (run?.lesson ?? this.app.nextLesson()))
    const note = learning ? (at > 0 ? `Урок ${at + 1}. ${LESSONS[at]!.name}` : '') : run ? `${land(run.land).name}, раунд ${run.round + Number(run.phase === 'shop' || run.phase === 'roads')}` : ''
    this.menu.classList.toggle('learning', learning)
    this.menu.replaceChildren(item(run && !learning ? 'Продолжить' : 'Играть', run ? this.go.resume : this.go.play, 'plate'), ...(note ? [h('p', { class: 'title-note' }, note)] : []),
      ...(learning
        ? [h('div', { class: 'title-links' }, item('Пропустить уроки', this.go.skip, 'link'), item('Настройки', this.go.settings, 'link'))]
        // Свечи и старый город впервые появляются после первого своего забега.
        // Начатая игра ждёт под большой кнопкой, а новую можно начать, не заходя в старый город.
        : [...(run ? [newGame(this.go.play)] : []), ...(profile.runs ? [item('Старый город', this.go.city, 'patch', profile.candles ? h('span', { class: 'cost' }, icon('candle'), String(profile.candles)) : null), item('Справочник', this.go.codex)] : []), item('Настройки', this.go.settings)]))
  }
}
