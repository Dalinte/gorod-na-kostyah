import type { App } from '../app/contract.ts'
import { onSettings, set, settings, type Settings } from '../app/settings.ts'
import { h } from './dom.ts'
import type { Screens } from './screens.ts'
import { candlesFor } from './text.ts'

/** Доска с вопросом «точно?» перед тем, что нельзя вернуть. */
export function confirm(screens: Screens, title: string, text: string, yes: string, act: () => void) {
  const el = h('div', { class: 'veil' }, h('div', { class: 'board menu' }, h('h2', null, title), h('p', { class: 'lead' }, text),
    h('div', { class: 'slip-row' }, h('button', { class: 'patch', type: 'button', autofocus: true, onclick: () => screens.close(el) }, 'Остаться'), h('button', { class: 'plate', type: 'button', onclick: () => { screens.close(el); act() } }, yes))))
  screens.show(el)
}

/** Настройки: ползунки это костяшки на латунных прутьях. */
export function openSettings(screens: Screens, onHints?: (on: boolean) => void) {
  const slider = (name: 'music' | 'sfx', label: string) => {
    const input = h('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': label }), value = h('b')
    const paint = () => { input.value = String(Math.round(settings[name] * 100)); input.style.setProperty('--v', `${input.value}%`); value.textContent = `${input.value}%` }
    input.addEventListener('input', () => { set({ [name]: Number(input.value) / 100 }); paint() })
    paint()
    return h('label', { class: 'opt' }, h('span', null, label), input, value)
  }
  const toggle = (name: 'calm' | 'hints', label: string, text: string) => {
    const el = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-label': label, onclick: () => { set({ [name]: !settings[name] }); paint(); if (name === 'hints') onHints?.(settings.hints) } }, h('i'))
    const paint = () => el.setAttribute('aria-checked', String(settings[name]))
    paint()
    return h('div', { class: 'opt' }, h('span', null, label, h('small', null, text)), el)
  }
  const speeds = h('div', { class: 'speeds', role: 'group', 'aria-label': 'Скорость запуска' }, ([1, 2, 4] as Settings['speed'][]).map((s) => h('button', { class: 'coin-pick', type: 'button', 'data-s': s, onclick: () => set({ speed: s }) }, `×${s}`)))
  onSettings((s) => { for (const b of speeds.children) b.setAttribute('aria-pressed', String(Number((b as HTMLElement).dataset.s) === s.speed)) })
  const el = h('div', { class: 'veil' }, h('div', { class: 'board menu settings' }, h('h2', null, 'Настройки'), slider('music', 'Музыка'), slider('sfx', 'Звуки'),
    h('div', { class: 'opt' }, h('span', null, 'Скорость запуска'), speeds),
    toggle('calm', 'Меньше движения', 'Кубики ложатся сразу, стол не вздрагивает.'), toggle('hints', 'Подсказки обучения', 'Объясняют новые предметы, когда ты видишь их впервые.'),
    h('button', { class: 'plate', type: 'button', autofocus: true, onclick: () => screens.close(el) }, 'Готово')))
  screens.show(el)
}

export function openPause(app: App, screens: Screens, go: { codex: () => void; board: () => void; title: () => void }) {
  const item = (label: string, act: () => void, cls = 'patch', focus = false) => h('button', { class: cls, type: 'button', autofocus: focus, onclick: act }, label)
  const el = h('div', { class: 'veil' }, h('div', { class: 'board menu' }, h('h2', null, 'Игра ждёт'),
    item('Продолжить', () => screens.close(el), 'plate', true), item('Комбинации', () => { screens.close(el); go.board() }), item('Справочник', go.codex), item('Настройки', () => openSettings(screens)),
    item('На заставку', () => { screens.close(el); go.title() }),
    item('Сдаться', () => confirm(screens, 'Закончить забег?', app.candles() ? `Город разберут. Ты получишь ${candlesFor(app.candles())} за пройденные раунды.` : 'Город разберут. Свечей за него пока не положено.', 'Сдаться', () => { screens.close(el); app.send({ type: 'giveUp' }) }))))
  const was = app.paused
  screens.show(el, { onClose: () => app.pause(was) })
  app.pause(true)
}
