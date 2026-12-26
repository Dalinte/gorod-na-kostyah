import type { CreateScene, MountSound, MountUi, Scene } from './app/contract.ts'
import type { CoreApi, RunState } from './core/types.ts'
import { Game } from './app/app.ts'
import { mockCore, mockState } from './app/mock.ts'
import { mountTutorial } from './app/tutorial.ts'

/** Экран сбоя живёт в index.html: он должен работать, даже если этот файл не загрузился. */
declare function bootFailed(why?: unknown): void

// Части игры подключаются, когда появляются: пока папка исполнителя пуста, вместо неё работает заглушка.
const parts = import.meta.glob(['./core/index.ts', './scene/index.ts', './ui/index.ts', './audio/index.ts'])
const load = async <T>(path: string): Promise<Partial<T>> => ((await parts[path]?.()) ?? {}) as Partial<T>

const query = new URLSearchParams(location.search)
const mock = query.get('mock')
// ?fixture=launch-rich открывает настоящую запись ядра, ?state=shop настоящее состояние экрана. Только в рабочей сборке.
const records = import.meta.env.MODE === 'work' ? import.meta.glob<{ default: Record<string, RunState> }>('../tests/fixtures/*.json') : {}
const file = async (name: string) => (await records[`../tests/fixtures/${name}.json`]?.())?.default
const record = query.has('state') ? (await file('states'))?.[query.get('state')!] : query.has('fixture') ? (await file(query.get('fixture')!))?.before : undefined
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!
const root = document.querySelector<HTMLElement>('#ui')!
const overlay = Object.assign(document.createElement('div'), { id: 'fx' })
root.before(overlay)

/** Пустая сцена: события запуска идут по часам, городу взяться неоткуда. */
const noScene: Scene = {
  show() {}, skip() {}, place: () => null,
  async play(_before, events, _after, onBeat) {
    for (const event of events) if ('t' in event) { await new Promise((ok) => setTimeout(ok, 12)); onBeat(event, false) }
  },
}

async function open() {
  const [{ core }, { createScene }, { mountUi }, { mountSound }] = await Promise.all([
    load<{ core: CoreApi }>('./core/index.ts'), load<{ createScene: CreateScene }>('./scene/index.ts'),
    load<{ mountUi: MountUi }>('./ui/index.ts'), load<{ mountSound: MountSound }>('./audio/index.ts'),
  ])
  const game = new Game(mock || !core ? mockCore : core, !mock && !record)
  const scene = (await createScene?.(game, canvas, overlay)) ?? noScene
  const ui = mountUi?.(game, root, scene)
  if (ui && !mock && !record) mountTutorial(game, ui, scene)
  mountSound?.(game)
  game.start(scene, mock ? mockState(mock) : record)
  Object.assign(window, { game, scene })
  await firstLook()
}

/** Заставка открывается целиком: ждём её картинку и заголовочный шрифт, но не дольше трёх секунд. */
function firstLook() {
  const picture = new Image()
  picture.src = `${import.meta.env.BASE_URL}ui/title.webp`
  const all = Promise.all([picture.decode(), document.fonts.load('800 2rem Alegreya', 'Город')]).catch(() => {})
  return Promise.race([all, new Promise((ok) => setTimeout(ok, 3000))])
}

// `ready` ждут сценарии снимков: он означает, что экран загрузки уже убран.
open().then(() => {
  const boot = document.querySelector<HTMLElement>('#boot')
  boot?.classList.add('done')
  setTimeout(() => { boot?.remove(); Object.assign(window, { ready: true }) }, 600)
}, bootFailed)
