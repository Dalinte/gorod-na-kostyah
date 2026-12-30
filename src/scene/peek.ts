import type { App } from '../app/contract.ts'
import { h } from '../ui/dom.ts'
import { glyph } from '../ui/glyph.ts'
import { stoneRow } from './stones.ts'
import { another, early, firstCity, giftsOf, puzzled, SIGN, signed, touchWord, type Worth } from './worth.ts'

/** Где мышь была до этого события. Новая карта может лечь под неподвижную мышь: игрок её не выбирал, и город молчит, пока мышь не сдвинется. */
const mouse = { x: NaN, y: NaN }
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY }, { passive: true })
const still = (e: PointerEvent) => e.clientX === mouse.x && e.clientY === mouse.y

/**
 * Мышь на карте дома: город показывает её числа на клетках, а подсказка карты говорит, сколько даст лучшее место, ведь сама она закрывает часть поля.
 * `grows`: карта поднимет дом, который уже стоит. Поставить второй такой же тоже можно, поэтому подсказка называет оба числа.
 * В уроке вместо звёзд касания, как и на клетках, а в задаче урока и в первом своём городе подсказка молчит: место игрок ищет сам.
 * Возвращает нижнюю строку для `cardTip`. Город ещё считает, и строка пуста, но место под неё уже занято: слова придут, а подсказка не дёрнется.
 */
export function peek(app: App, card: HTMLElement, offer: number, grows: boolean): () => string | undefined {
  let sum: { best: Worth | null; raise: Worth | null } | undefined, on = false, off = () => {}
  const write = () => {
    const card = app.run?.offers?.[offer], bare = early(app.run)
    const line = (name: string, w: Worth | null) => { const [main] = giftsOf(w); return main ? [h('span', null, `${name}: `, bare ? [h('b', { class: 'ink' }, touchWord(w!.touches ?? 0)), stoneRow(w!.touches ?? 0)] : h('b', null, signed(w![main]), glyph(SIGN[main])))] : [] }
    const says = sum && [...line('Улучшение', sum.raise), ...line(grows && card?.kind === 'building' ? another(app.run!, card.def) : 'Лучшее место', sum.best)]
    document.querySelector('.tips.on .tip-demo .tip-foot')?.replaceChildren(h('span', { class: `peek${grows ? ' two' : ''}` }, says?.length === 0 ? 'Прибавки пока не будет.' : says))
  }
  const enter = () => {
    off()
    on = true
    sum = undefined
    off = app.on('weighed', (x) => { if (!card.isConnected) off(); else if (x.offer === offer) { sum = x; write() } })
    app.hover({ offer })
  }
  const leave = () => { if (!on) return; off(); on = false; sum = undefined; app.hover(null) }
  card.addEventListener('pointerenter', (e) => { if (!still(e)) enter() })
  card.addEventListener('pointermove', (e) => { if (!on && !still(e)) enter() })
  card.addEventListener('pointerleave', leave)
  // Подсказка открывается и с клавиатуры, тогда и числа приходят вместе с ней.
  card.addEventListener('focus', () => { if (card.matches(':focus-visible')) enter() })
  card.addEventListener('blur', () => { if (!card.matches(':hover')) leave() })
  // Подсказку соберут сразу после этого вопроса: если город уже досчитал, строка заполнится до первого кадра.
  return () => { if (app.rules().hideForecast || puzzled(app.run) || firstCity(app)) return undefined; queueMicrotask(write); return '\u00a0' }
}
