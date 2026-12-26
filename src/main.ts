import type { CreateScene, MountSound, MountUi, Scene } from './app/contract.ts'
import type { CoreApi, RunState } from './core/types.ts'
import { Game } from './app/app.ts'
import { mockCore, mockState } from './app/mock.ts'

// Части игры подключаются, когда появляются: пока папка исполнителя пуста, вместо неё работает заглушка.
const parts = import.meta.glob(['./core/index.ts', './scene/index.ts', './ui/index.ts', './audio/index.ts'])
const load = async <T>(path: string): Promise<Partial<T>> => ((await parts[path]?.()) ?? {}) as Partial<T>

const query = new URLSearchParams(location.search)
const mock = query.get('mock')
// ?fixture=launch-rich открывает настоящую запись ядра. Только в рабочей сборке.
const records = import.meta.env.MODE === 'work' ? import.meta.glob<{ default: { before: RunState } }>('../tests/fixtures/*.json') : {}
const record = (await records[`../tests/fixtures/${query.get('fixture')}.json`]?.())?.default.before
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!
const root = document.querySelector<HTMLElement>('#ui')!
const overlay = Object.assign(document.createElement('div'), { id: 'fx' })
root.before(overlay)

const [{ core }, { createScene }, { mountUi }, { mountSound }] = await Promise.all([
  load<{ core: CoreApi }>('./core/index.ts'), load<{ createScene: CreateScene }>('./scene/index.ts'),
  load<{ mountUi: MountUi }>('./ui/index.ts'), load<{ mountSound: MountSound }>('./audio/index.ts'),
])

/** Пустая сцена: события запуска идут по часам, городу взяться неоткуда. */
const noScene: Scene = {
  show() {}, skip() {}, place: () => null,
  async play(_before, events, _after, onBeat) {
    for (const event of events) if ('t' in event) { await new Promise((ok) => setTimeout(ok, 12)); onBeat(event, false) }
  },
}

const game = new Game(mock || !core ? mockCore : core, !mock && !record)
const scene = (await createScene?.(game, canvas, overlay)) ?? noScene
mountUi?.(game, root, scene)
mountSound?.(game)
game.start(scene, mock ? mockState(mock) : record)
Object.assign(window, { game, scene, ready: true })
