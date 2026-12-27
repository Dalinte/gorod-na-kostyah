import type { App } from '../app/contract.ts'
import { onSettings, set, settings, type Settings } from '../app/settings.ts'
import { onDesk } from './desk.ts'
import { h } from './dom.ts'
import type { Screens } from './screens.ts'
import { candlesFor } from './text.ts'

/** Доска с вопросом «точно?» перед тем, что нельзя вернуть. */
export function confirm(screens: Screens, title: string, text: string, yes: string, act: () => void) {
  const el = h('div', { class: 'veil' }, h('div', { class: 'board menu' }, h('h2', null, title), h('p', { class: 'lead' }, text),
    h('div', { class: 'slip-row' }, h('button', { class: 'patch', type: 'button', autofocus: true, onclick: () => screens.close(el) }, 'Остаться'), h('button', { class: 'plate', type: 'button', onclick: () => { screens.close(el); act() } }, yes))))
  screens.show(el)
}

export const skipLessons = (screens: Screens, act: () => void) => confirm(screens, 'Пропустить уроки?', 'Вернуть их можно в настройках.', 'Пропустить', act)

/** Чистый лист: профиль и забег стираются, игра открывается заново. Громкость и скорость остаются. */
function wipe() {
  for (const key of ['kosti.profile', 'kosti.run', 'kosti.ledger', 'kosti.forever', 'kosti.income']) try { localStorage.removeItem(key) } catch { /* хранилище закрыто: стирать нечего */ }
  location.reload()
}

const SPEEDS: readonly (readonly [Settings['speed'], string])[] = [[1, 'Обычная'], [2, 'Быстрая']]

/** Настройки: ползунки это костяшки на латунных прутьях. */
export function openSettings(app: App, screens: Screens, go: { lessons: () => void }) {
  const slider = (name: 'music' | 'sfx', label: string) => {
    const input = h('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': label }), value = h('b')
    const paint = () => { input.value = String(Math.round(settings[name] * 100)); input.style.setProperty('--v', `${input.value}%`); value.textContent = `${input.value}%` }
    input.addEventListener('input', () => { set({ [name]: Number(input.value) / 100 }); paint() })
    paint()
    return h('label', { class: 'opt' }, h('span', null, label), input, value)
  }
  const toggle = (name: 'calm' | 'hints', label: string) => {
    const el = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-label': label, onclick: () => { set({ [name]: !settings[name] }); paint() } }, h('i'))
    const paint = () => el.setAttribute('aria-checked', String(settings[name]))
    paint()
    return h('div', { class: 'opt' }, h('span', null, label), el)
  }
  const speeds = h('div', { class: 'speeds', role: 'group', 'aria-label': 'Скорость' }, SPEEDS.map(([s, name]) => h('button', { class: 'coin-pick', type: 'button', 'data-s': s, onclick: () => set({ speed: s }) }, name)))
  onSettings((s) => { for (const b of speeds.children) b.setAttribute('aria-pressed', String(Number((b as HTMLElement).dataset.s) === s.speed)) })
  const patch = (label: string, act: () => void) => h('button', { class: 'patch', type: 'button', onclick: act }, label)
  const taught = app.nextLesson() === null, fresh = !app.profile.runs && !app.profile.lessons.length
  // О быстрой скорости игрок узнаёт от кнопки на столе. До неё молчим и здесь.
  const paced = app.profile.runs > 0 || settings.speed > 1 || (!!app.run && onDesk(app.run, app.profile).has('pace'))
  const el = h('div', { class: 'veil' }, h('div', { class: 'board menu settings' }, h('h2', null, 'Настройки'), slider('music', 'Музыка'), slider('sfx', 'Звуки'),
    paced && h('div', { class: 'opt' }, h('span', null, 'Скорость'), speeds), toggle('calm', 'Меньше движения'), toggle('hints', 'Подсказки в игре'),
    h('div', { class: 'slip-row' },
      taught && patch('Пройти уроки заново', () => confirm(screens, 'Пройти уроки заново?', app.run ? 'Нынешняя игра закончится.' : 'Свечи и дома останутся.', 'Начать уроки', () => { screens.close(el); go.lessons() })),
      !fresh && patch('Начать с чистого листа', () => confirm(screens, 'Начать с чистого листа?', 'Свечи, дома, победы и начатая игра пропадут навсегда.', 'Стереть всё', wipe))),
    h('button', { class: 'plate', type: 'button', autofocus: true, onclick: () => screens.close(el) }, 'Готово')))
  screens.show(el)
}

export function openPause(app: App, screens: Screens, go: { codex: () => void; board: () => void; title: () => void; settings: () => void; skip: () => void }) {
  const item = (label: string, act: () => void, cls = 'patch', focus = false) => h('button', { class: cls, type: 'button', autofocus: focus, onclick: act }, label), leave = (act: () => void) => () => { screens.close(el); act() }
  const lesson = !!app.run?.lesson
  const el = h('div', { class: 'veil' }, h('div', { class: 'board menu' }, h('h2', null, 'Пауза'), item('Продолжить', () => screens.close(el), 'plate', true),
    ...(lesson ? [] : [item('Комбинации', leave(go.board)), item('Справочник', go.codex)]), item('Настройки', go.settings), item('На заставку', leave(go.title)),
    lesson ? item('Пропустить уроки', () => skipLessons(screens, leave(go.skip)), 'link')
      : item('Сдаться', () => confirm(screens, 'Закончить игру?', app.candles() ? `Ты получишь ${candlesFor(app.candles())}.` : 'Свечей за неё пока нет.', 'Сдаться', leave(() => void app.send({ type: 'giveUp' }))))))
  const was = app.paused
  screens.show(el, { onClose: () => app.pause(was) })
  app.pause(true)
}
