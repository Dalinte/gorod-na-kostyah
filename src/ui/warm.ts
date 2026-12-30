import type { App } from '../app/contract.ts'
import type { BuildingId, RunState } from '../core/types.ts'
import { BUILDINGS, LANDS, LESSONS } from '../content/index.ts'
import { warmDice } from './dieart.ts'
import { thumbOf } from './look.ts'
import { bring } from './sheets.ts'

// Картинки едут заранее: сначала то, что понадобится следующим, остальное потом. Не успели, и на их месте стоят силуэты из sheets.ts.
// Сама заставка важнее: пока она не открылась, прогрев отнимал бы у её картины сеть.

const files = (...names: string[]) => names.map((name) => `${name}.webp`)
const houses = (ids: readonly BuildingId[]) => ids.map(thumbOf).filter((x) => x !== null)

/** Стол: с него начинается и урок, и свой город. */
const TABLE = files('tray', 'path', 'props', 'resources', 'offerbox', 'panel-wood', 'panel-paper', 'paper', 'rack', 'ribbon')
/** Уроки ведут в лавку, а из зданий показывают только свои. */
const SCHOOL = [...houses(LESSONS.flatMap((l) => l.rounds.flatMap((r) => [...r.turns.flatMap((t) => t.cards ?? []), ...(r.town?.houses ?? []).map((x) => x.def)]))), ...files('shop', 'amulets-1')]
/** Прилавок своего города и то, что бывает в нём позже. */
const COUNTER = files('masters', 'shop', 'amulets-1', 'amulets-2', 'amulets-3'), TOWN = files('roads', 'trials', 'trials-2', 'piecebox', 'defeat')
/** Сборы и старый город: сюда игрок приходит после конца игры. */
const CAMP = [...files('guilds', 'title'), ...LANDS.map((l) => `land-${l.id}.webp`), ...files('oldcity', 'houses', 'victory')]
const REST = houses(BUILDINGS.map((b) => b.id))

/** Здания, которые придут среди карт этого города. */
const housesOf = (run: RunState) => houses([...run.board.buildings.map((b) => b.def), ...BUILDINGS.filter((b) => !b.guild || run.guilds.includes(b.guild)).map((b) => b.id)])

/** Порядок зависит от того, где игрок сейчас: на уроке, в своём городе или ещё на заставке. */
export function order({ run, nextLesson }: Pick<App, 'run' | 'nextLesson'>): readonly string[] {
  const first = run?.lesson || (!run && nextLesson()) ? [...TABLE, ...SCHOOL, ...COUNTER, ...TOWN, ...CAMP]
    : run ? [...TABLE, ...COUNTER, ...housesOf(run), ...TOWN, ...CAMP] : [...CAMP, ...TABLE, ...COUNTER, ...TOWN]
  return [...new Set([...first, ...REST])]
}

export function warmUp(app: App) {
  const asked = new Set<string>()
  // Каждый раз смотрим заново: начался свой город, и мастера обгоняют то, что ждало своей очереди.
  const next = (): void => {
    const file = order({ run: app.run, nextLesson: () => app.nextLesson() }).find((x) => !asked.has(x))
    if (!file) return
    asked.add(file)
    void bring(file).then(next)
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
