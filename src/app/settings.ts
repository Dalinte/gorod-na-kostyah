// Настройки игрока. Меняются через set(), подписчики узнают сразу, значение переживает перезагрузку.
export interface Settings { music: number; sfx: number; speed: 1 | 2 | 4; calm: boolean; hints: boolean }

/**
 * Все игры открываются с одного адреса, и хранилище браузера у них общее: каждое имя начинается с `kosti.`
 * Прежняя запись называлась просто `settings`, её могла оставить соседняя игра, поэтому её не читаем.
 */
const KEY = 'kosti.settings'
const defaults: Settings = { music: 0.5, sfx: 0.8, speed: 1, calm: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, hints: true }
const listeners = new Set<(s: Settings) => void>()

function read(): Settings {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { ...defaults } }
}
export const settings: Settings = read()

export function set(patch: Partial<Settings>) {
  Object.assign(settings, patch)
  try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* хранилище закрыто: настройки живут до перезагрузки */ }
  for (const l of listeners) l(settings)
}
/** Вызывается сразу с текущими значениями и потом при каждом изменении. */
export function onSettings(l: (s: Settings) => void) { listeners.add(l); l(settings) }
