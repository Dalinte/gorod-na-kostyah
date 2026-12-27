// Настройки игрока. Меняются через set(), подписчики узнают сразу, значение переживает перезагрузку.
/** `speed`: 1 обычная, 2 быстрая. Во сколько раз быстрее, говорит `paceOf`. `calm`: меньше движения, это решает сама система игрока, а в настройках такой строки нет. */
export interface Settings { music: number; sfx: number; speed: 1 | 2; calm: boolean; hints: boolean }

/**
 * Все игры открываются с одного адреса, и хранилище браузера у них общее: каждое имя начинается с `kosti.`
 * Прежняя запись называлась просто `settings`, её могла оставить соседняя игра, поэтому её не читаем.
 */
const KEY = 'kosti.settings'
const defaults: Settings = { music: 0.5, sfx: 0.8, speed: 1, calm: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, hints: true }
const listeners = new Set<(s: Settings) => void>()

function read(): Settings {
  try {
    const kept: Settings = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
    // Раньше скоростей было три: ×1, ×2 и ×4. Обе ускоренные читаем как быструю.
    return { ...kept, speed: kept.speed > 1 ? 2 : 1, calm: defaults.calm }
  } catch { return { ...defaults } }
}
export const settings: Settings = read()
/** Во сколько раз быстрее идёт ход: одно число для сцены и звука. */
export const paceOf = (speed: Settings['speed'] = settings.speed) => (speed > 1 ? 2.5 : 1)

export function set(patch: Partial<Settings>) {
  Object.assign(settings, patch)
  try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* хранилище закрыто: настройки живут до перезагрузки */ }
  for (const l of listeners) l(settings)
}
/** Вызывается сразу с текущими значениями и потом при каждом изменении. */
export function onSettings(l: (s: Settings) => void) { listeners.add(l); l(settings) }
