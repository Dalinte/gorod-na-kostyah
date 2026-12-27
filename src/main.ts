import type { RunState } from './core/types.ts'
import { Game } from './app/app.ts'
import { mountNews } from './app/news.ts'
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

/** Экран загрузки. Со страницы он уходит, но не забывается: если город так и не приедет, скажем об этом на нём же. */
const boot = document.querySelector<HTMLElement>('#boot')!
/** Сценарии снимков ждут одного из двух: `opened` экран загрузки убран, `ready` можно играть. */
const tell = (flags: { opened?: true; ready?: true }) => Object.assign(window, flags)

function reveal() {
  boot.classList.add('done')
  setTimeout(() => { if (!boot.classList.contains('bad')) boot.remove(); tell({ opened: true }) }, 600)
}
/** Второй сбой загрузки: экран возвращается с причиной и кнопкой. */
function fail(why: unknown) {
  document.body.append(boot)
  bootFailed(why)
}

async function open() {
  // Картина заставки едет рядом с кодом, а не после него, и раньше картинок, которые понадобятся потом.
  const title = new Image()
  title.fetchPriority = 'high'
  title.src = `${import.meta.env.BASE_URL}ui/title.webp`
  const [{ core }, { createScene }, { mountUi }, { mountSound }, shown] = await Promise.all([
    import('./core/index.ts'), import('./scene/index.ts'), import('./ui/index.ts'), import('./audio/index.ts'), record(),
  ])
  const root = document.querySelector<HTMLElement>('#ui')!, labels = Object.assign(document.createElement('div'), { id: 'fx' })
  root.before(labels)
  const game = new Game(core, !shown)
  const scene = await createScene(game, document.querySelector<HTMLCanvasElement>('#scene')!, labels)
  const ui = mountUi(game, root, scene)
  if (!shown) { mountTutorial(game, ui); mountNews(game, ui) }
  mountSound(game)
  game.start(scene, shown)
  Object.assign(window, { game, scene, ui })
  // Запись ядра открывает сразу город: без моделей показывать нечего.
  if (shown) { await scene.load(); reveal(); setTimeout(() => tell({ ready: true }), 600); return }
  // Заставка это картинка: открываем её, а тяжёлые модели везём следом. Нажмёт игрок раньше, город дождётся на столе.
  await firstLook(title)
  reveal()
  const models = scene.load()
  models.catch(fail)
  // В выпуске играть можно сразу. Сценарии рабочей сборки щёлкают по городу, поэтому ждут и его.
  if (import.meta.env.MODE === 'work') await models.catch(() => {})
  setTimeout(() => tell({ ready: true }), 600)
}

/** Заставка открывается целиком: ждём её картину и заголовочный шрифт, но не дольше трёх секунд. */
function firstLook(title: HTMLImageElement) {
  const all = Promise.all([title.decode(), document.fonts.load('800 2rem Alegreya', 'Город')]).catch(() => {})
  return Promise.race([all, new Promise((ok) => setTimeout(ok, 3000))])
}

open().catch(fail)
