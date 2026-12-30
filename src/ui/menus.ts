import type { App } from '../app/contract.ts'
import type { DeskItem, RunState } from '../core/types.ts'
import { onSettings, set, settings, type Settings } from '../app/settings.ts'
import { onDesk } from './desk.ts'
import { h } from './dom.ts'
import { roundDone } from './action.ts'
import { glyph } from './glyph.ts'
import type { MarkId } from './glyphart.ts'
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
  for (const key of ['kosti.profile', 'kosti.run', 'kosti.ledger', 'kosti.forever', 'kosti.income', 'kosti.jackpot']) try { localStorage.removeItem(key) } catch { /* хранилище закрыто: стирать нечего */ }
  location.reload()
}

/** Клавиши стола и что они делают. `with`: вещь, без которой клавиша пока ничего не даёт, и тогда о ней молчим. */
const KEYS: readonly { caps: readonly string[]; does: string; with?: DeskItem }[] = [
  { caps: ['Пробел'], does: 'Нажимает большую кнопку' },
  { caps: ['R'], does: 'Перебрасывает выбранные кубики' },
  { caps: ['1', '2', '3'], does: 'Выбирают карту или цель', with: 'offers' },
  { caps: ['Z'], does: 'Отменяет прошлый шаг', with: 'undo' },
  { caps: ['Tab'], does: 'Показывает все комбинации', with: 'board' },
  { caps: ['E'], does: 'Раскрывает разбор хода' },
  { caps: ['F'], does: 'Меняет скорость кубиков', with: 'pace' },
  { caps: ['P'], does: 'Ставит игру на паузу', with: 'pace' },
  { caps: ['Esc'], does: 'Открывает меню и закрывает окна' },
]
/** Список клавиш: на самих кнопках их не пишем. */
export function openKeys(app: App, screens: Screens) {
  const here = app.run && onDesk(app.run, app.profile), works = (item?: DeskItem) => !item || (here ? here.has(item) : app.profile.runs > 0)
  const el = h('div', { class: 'veil' }, h('div', { class: 'board menu' }, h('h2', null, 'Клавиши'),
    h('dl', { class: 'keys' }, KEYS.filter((k) => works(k.with)).map((k) => [h('dt', null, k.caps.map((cap) => h('kbd', null, cap))), h('dd', null, k.does)])),
    h('button', { class: 'plate', type: 'button', autofocus: true, onclick: () => screens.close(el) }, 'Понятно')))
  screens.show(el)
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
  const toggle = (name: 'hints', label: string) => {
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
    paced && h('div', { class: 'opt' }, h('span', null, 'Скорость'), speeds), toggle('hints', 'Подсказки в игре'),
    h('div', { class: 'opt' }, h('span', null, 'Клавиши'), h('button', { class: 'coin-pick', type: 'button', onclick: () => openKeys(app, screens) }, 'Показать')),
    h('div', { class: 'slip-row' },
      taught && patch('Пройти уроки заново', () => confirm(screens, 'Пройти уроки заново?', app.run ? 'Нынешняя игра закончится.' : 'Свечи и дома останутся.', 'Начать уроки', () => { screens.close(el); go.lessons() })),
      !fresh && patch('Начать с чистого листа', () => confirm(screens, 'Начать с чистого листа?', 'Свечи, дома, победы и начатая игра пропадут навсегда.', 'Стереть всё', wipe))),
    h('button', { class: 'plate', type: 'button', autofocus: true, onclick: () => screens.close(el) }, 'Готово')))
  screens.show(el)
}

/** Кнопка, вторая по важности после латунной: из зелёной кожи и со значком. Одно действие на всех экранах выглядит одинаково. */
const second = (sign: MarkId, label: string) => (act: () => void) => h('button', { class: 'patch second', type: 'button', onclick: act }, glyph(sign), label)
export const anew = second('anew', 'Начать с первого раунда'), retry = second('retry', 'Начать с первого хода'), newGame = second('begin', 'Новая игра')

/** Сколько свечей принесёт нынешняя игра, если закончить её сейчас. */
export const reaps = (app: App) => (app.candles() ? `Ты получишь ${candlesFor(app.candles())}.` : 'Свечей за эту игру пока нет.')

/** Раунд уже идёт, и начало у него своё. В первом раунде оно то же, что у всей игры: хватает «Начать с первого раунда». */
const underway = (run: RunState) => !run.lesson && run.round > 1 && !roundDone(run) && (run.phase === 'tray' || (run.phase === 'build' && run.launch > 1))

export function openPause(app: App, screens: Screens, go: { codex: () => void; board: () => void; title: () => void; settings: () => void; skip: () => void; retry: () => void; restart: () => void; giveUp: () => void }) {
  const item = (label: string, act: () => void, cls = 'patch', focus = false) => h('button', { class: cls, type: 'button', autofocus: focus, onclick: act }, label), leave = (act: () => void) => () => { screens.close(el); act() }
  const { run } = app, lesson = !!run?.lesson
  const el = h('div', { class: 'veil' }, h('div', { class: 'board menu pause' }, h('h2', null, 'Пауза'), item('Продолжить', () => screens.close(el), 'plate', true),
    // Вторые после главной. Раунд начинается заново без вопроса: за этим сюда и пришли. Игра кончается насовсем, поэтому о ней спрашиваем. До первого хода возвращаться некуда.
    !!run && underway(run) && retry(leave(go.retry)),
    !lesson && !!run?.stats.launches && anew(() => confirm(screens, 'Начать с первого раунда?', `Земля и гильдии останутся, а здания и кубики придут другие. ${reaps(app)}`, 'Начать', leave(go.restart))),
    h('div', { class: 'menu-pairs' }, ...(lesson ? [] : [item('Комбинации', leave(go.board)), item('Справочник', go.codex)]), item('Настройки', go.settings), item('Клавиши', () => openKeys(app, screens)), item('Главное меню', leave(go.title)),
      lesson ? null : item('Сдаться', () => confirm(screens, 'Закончить игру?', reaps(app), 'Сдаться', leave(go.giveUp)))),
    lesson && item('Пропустить уроки', () => skipLessons(screens, leave(go.skip)), 'link')))
  const was = app.paused
  screens.show(el, { onClose: () => app.pause(was) })
  app.pause(true)
}
