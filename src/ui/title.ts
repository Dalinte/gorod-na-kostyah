import type { App } from '../app/contract.ts'
import { TUTORIAL_RUN } from '../content/index.ts'
import { h } from './dom.ts'
import { icon, land } from './look.ts'

/** Заставка: город под стеклянным колпаком, слева название и меню. */
export class Title {
  readonly el: HTMLElement
  private readonly app: App
  private readonly menu = h('nav', { class: 'title-menu', 'aria-label': 'Меню' })
  private readonly go: { resume: () => void; city: () => void; setup: () => void; codex: () => void; settings: () => void }

  constructor(app: App, go: Title['go']) {
    this.app = app
    this.go = go
    this.el = h('section', { class: 'title place-screen', 'aria-label': 'Город на костях' },
      h('div', { class: 'title-side' }, h('h1', null, h('span', null, 'Город'), h('small', null, 'на'), h('span', null, 'костях')),
        h('p', { class: 'title-lead' }, 'Кубики катятся по улице, и каждое здание меняет их на ходу.'), this.menu))
  }

  update() {
    const { run, profile } = this.app, item = (label: string, act: () => void, cls = 'patch', extra: Node | null = null) => h('button', { class: cls, type: 'button', onclick: act }, label, extra)
    const newbie = profile.tutorial === 'new' && profile.runs === 0
    this.menu.replaceChildren(...(run
      ? [item('Продолжить забег', this.go.resume, 'plate'), h('p', { class: 'title-note' }, `${land(run.land).name}, раунд ${run.round}`)]
      : newbie
        ? [item('Начать игру', () => this.learn(), 'plate'), item('Пропустить обучение', () => { this.app.sendProfile({ type: 'tutorial', state: 'skipped' }); this.go.setup() })]
        : [item('Собраться в забег', this.go.setup, 'plate')]),
    ...(newbie ? [] : [item('Старый город', this.go.city, 'patch', profile.candles ? h('span', { class: 'cost' }, icon('candle'), String(profile.candles)) : null)]),
    item('Справочник', this.go.codex), item('Настройки', this.go.settings))
  }

  private learn() { this.app.startRun({ land: TUTORIAL_RUN.land, step: 0, guilds: [TUTORIAL_RUN.guilds[0], TUTORIAL_RUN.guilds[1]], seed: TUTORIAL_RUN.seed, tutorial: true }) }
}
