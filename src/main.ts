import type { RunState } from './core/types.ts'
import { Game } from './app/app.ts'
import { mountTutorial } from './app/tutorial.ts'

/** Экран сбоя живёт в index.html: он должен работать, даже если этот файл не загрузился. */
declare function bootFailed(why?: unknown): void

/** Рабочая сборка открывает записи ядра: `?fixture=launch-rich` город перед запуском, `?state=shop` состояние экрана. */
async function record(): Promise<RunState | undefined> {
  if (import.meta.env.MODE !== 'work') return undefined
  const query = new URLSearchParams(location.search), state = query.get('state'), fixture = query.get('fixture')
  if (!state && !fixture) return undefined
  const files = import.meta.glob<{ default: Record<string, RunState> }>('../tests/fixtures/*.json')
  const file = (await files[`../tests/fixtures/${state ? 'states' : fixture}.json`]!()).default
  return file[state ?? 'before']
}

async function open() {
  const [{ core }, { createScene }, { mountUi }, { mountSound }, shown] = await Promise.all([
    import('./core/index.ts'), import('./scene/index.ts'), import('./ui/index.ts'), import('./audio/index.ts'), record(),
  ])
  const root = document.querySelector<HTMLElement>('#ui')!, labels = Object.assign(document.createElement('div'), { id: 'fx' })
  root.before(labels)
  const game = new Game(core, !shown)
  const scene = await createScene(game, document.querySelector<HTMLCanvasElement>('#scene')!, labels)
  const ui = mountUi(game, root, scene)
  if (!shown) mountTutorial(game, ui, scene)
  mountSound(game)
  game.start(scene, shown)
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
