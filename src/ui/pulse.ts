import { settings } from '../app/settings.ts'

// Мерцание рамки подсказки, места под кубик и большой кнопки.
// Бесконечная анимация CSS заставляет браузер собирать страницу заново без остановки, даже когда на ней ничего не движется,
// и каждый кадр сцены от этого дороже на 8 мс. Поэтому яркость ставят редкие часы: пятнадцать раз в секунду,
// одним числом --pulse от 0 до 1 на самом предмете. Что с этим числом делать, написано в стилях предмета.
const GLOWS = '.spot.on, .tray-goal.on, .seat.lead, .go.glow'
/** Сколько миллисекунд длится один вдох и выдох. */
const BREATH = 1400

export function startPulse() {
  setInterval(() => {
    const k = settings.calm ? 1 : (1 + Math.cos((performance.now() / BREATH) * Math.PI * 2)) / 2
    for (const el of document.querySelectorAll<HTMLElement>(GLOWS)) el.style.setProperty('--pulse', k.toFixed(2))
  }, 66)
}
