import type { App } from '../app/contract.ts'
import { onSettings, set, settings } from '../app/settings.ts'
import { h } from './dom.ts'
import { tip } from './tip.ts'

const ICONS = {
  undo: '<path d="M9 7 4 12l5 5M4.5 12H14a5.5 5.5 0 0 1 0 11h-2"/>',
  board: '<rect x="4" y="5" width="18" height="16" rx="2"/><path d="M4 10.3h18M4 15.7h18M13 5v16"/>',
  menu: '<path d="M5 8h16M5 13h16M5 18h16"/>',
} as const
const sign = (name: keyof typeof ICONS) => { const el = h('span', { class: 'knob-sign' }); el.innerHTML = `<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`; return el }

/** Круглые латунные кнопки у правого края: отмена, скорость, комбинации, меню. Пауза живёт в меню и на клавише P. */
export class Tools {
  readonly el: HTMLElement
  private readonly app: App
  readonly undo: HTMLButtonElement
  readonly speed: HTMLButtonElement
  readonly board: HTMLButtonElement

  constructor(app: App, open: { board: () => void; menu: () => void }) {
    this.app = app
    const button = (title: string, key: string, kid: Node, click: () => void, text?: string) => {
      const el = h('button', { class: 'knob', type: 'button', 'aria-label': title, onclick: click }, kid)
      tip(el, () => ({ title, text, foot: `Клавиша ${key}` }))
      return el
    }
    const speed = h('span', { class: 'speed' })
    this.undo = button('Отменить', 'Z', sign('undo'), () => app.undo(), 'Вернёт прошлый шаг.')
    this.speed = button('Скорость', 'F', speed, () => this.nextSpeed(), 'Как быстро едут кубики.')
    this.board = button('Комбинации', 'Tab', sign('board'), open.board, 'Все комбинации и множители.')
    this.el = h('section', { class: 'tools', 'aria-label': 'Управление' }, this.undo, this.speed, this.board, button('Меню', 'Esc', sign('menu'), open.menu))
    onSettings((s) => { speed.textContent = `×${s.speed}` })
    this.update()
  }

  nextSpeed() { set({ speed: settings.speed === 1 ? 2 : settings.speed === 2 ? 4 : 1 }) }
  togglePause() { this.app.pause(!this.app.paused) }

  update() { this.undo.disabled = !this.app.canUndo }
}
