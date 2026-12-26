import { warmDice } from './dieart.ts'
import { picture } from './look.ts'

// Пока игрок смотрит на заставку, готовим то, что понадобится потом: портреты кубиков и картины больших экранов.
// Сама заставка важнее: пока она не открылась, прогрев отнимал бы у её картины сеть.
const FIRST = ['props', 'offerbox', 'abacus', 'resources', 'combos', 'amulets-1', 'guilds', 'houses', 'oldcity', 'shop', 'masters']

export function warmUp() {
  const all = Object.keys(import.meta.glob('/public/ui/*.webp')).map((p) => p.split('/').at(-1)!.replace('.webp', ''))
  const queue = [...FIRST, ...all.filter((name) => !FIRST.includes(name))]
  const next = () => {
    const name = queue.shift()
    if (!name) return
    const image = new Image()
    image.onload = image.onerror = next
    image.src = picture(`${name}.webp`)
  }
  const start = () => { warmDice(); next(); next() }
  const idle = () => { if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2500 }); else setTimeout(start, 800) }
  // `opened` ставит src/main.ts, когда экран загрузки убран. Если флажка нет, начинаем через десять секунд сами.
  const since = performance.now(), wait = window.setInterval(() => {
    if (!(window as { opened?: true }).opened && performance.now() - since < 10_000) return
    clearInterval(wait)
    idle()
  }, 150)
}
