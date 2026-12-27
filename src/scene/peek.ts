import type { App } from '../app/contract.ts'
import { h } from '../ui/dom.ts'
import { glyph } from '../ui/glyph.ts'
import { giftsOf, SIGN, signed, type Worth } from './worth.ts'

/**
 * Мышь на карте дома: город показывает её числа на клетках, а подсказка карты говорит, сколько даст лучшее место, ведь сама она закрывает часть поля.
 * Возвращает нижнюю строку для `cardTip`. Город ещё считает, и строка пуста, но место под неё уже занято: слова придут, а подсказка не дёрнется.
 */
export function peek(app: App, card: HTMLElement, offer: number): () => string | undefined {
  let best: Worth | null | undefined, on = false, off = () => {}
  const write = () => {
    const [main] = giftsOf(best ?? null), says = best === undefined ? null : main ? ['Лучшее место: ', h('b', null, signed(best![main]), glyph(SIGN[main]))] : 'Прибавки пока не будет.'
    document.querySelector('.tips.on .tip-demo .tip-foot')?.replaceChildren(h('span', { class: 'peek' }, says))
  }
  const enter = () => {
    off()
    on = true
    best = undefined
    off = app.on('weighed', (x) => { if (!card.isConnected) off(); else if (x.offer === offer) { best = x.best; write() } })
    app.hover({ offer })
  }
  const leave = () => { if (!on) return; off(); on = false; best = undefined; app.hover(null) }
  card.addEventListener('pointerenter', enter)
  card.addEventListener('pointerleave', leave)
  // Подсказка открывается и с клавиатуры, тогда и числа приходят вместе с ней.
  card.addEventListener('focus', () => { if (card.matches(':focus-visible')) enter() })
  card.addEventListener('blur', () => { if (!card.matches(':hover')) leave() })
  // Подсказку соберут сразу после этого вопроса: если город уже досчитал, строка заполнится до первого кадра.
  return () => { if (app.rules().hideForecast) return undefined; queueMicrotask(write); return '\u00a0' }
}
