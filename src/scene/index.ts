import * as THREE from 'three'
import type { App, CreateScene, Scene } from '../app/contract.ts'
import type { GameEvent, RunState } from '../core/types.ts'
import { LANDS } from '../content/index.ts'
import { onSettings, paceOf, settings } from '../app/settings.ts'
import { Build } from './build.ts'
import { City } from './city.ts'
import { furnishDecks } from './deck.ts'
import { Fx } from './fx.ts'
import { Grade } from './grade.ts'
import { Halos } from './halo.ts'
import { Labels } from './labels.ts'
import { Models, twice } from './models.ts'
import { Own } from './own.ts'
import { EVERYWHERE, reachOf } from './reach.ts'
import { Ride } from './ride.ts'
import { Signs } from './signs.ts'
import { Scales } from './tally.ts'
import { Stage } from './stage.ts'
import { Wait } from './wait.ts'
import { Weather } from './weather.ts'
import { candleRoom, World } from './world.ts'
import './scene.css'

/** Город под меню: только то, что видно на столе. */
const DISPLAY = {
  land: 'suburb', closedBuilding: null,
  board: {
    streets: [{ id: 'main', cells: [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2]] }], pieces: [],
    buildings: (['forge', 'mirrorshop', 'bakery', 'tavern', 'mill', 'chapel', 'market'] as const).map((def, i) => ({ id: i + 1, def, level: 1, counters: [], cell: ([[2, 2], [2, 0], [4, 1], [1, 3], [4, 3], [5, 1], [0, 1]] as const)[i]! })),
  },
} as unknown as RunState

/** Через сколько миллисекунд без мыши и клавиш фон замирает. */
const REST = 60000
/** Сколько миллисекунд игрок смотрит на пустой стол, прежде чем на нём появится кубик ожидания. */
const PATIENCE = 500

/** Сцена, которая открывается пустой: стол и свет уже есть, дома доедут. */
export interface CityScene extends Scene {
  /**
   * Привезти модели. Зовут, когда заставка уже на экране: ей они не нужны.
   * Отказ приходит, только если игрок уже ждёт город, а две попытки подряд не удались.
   */
  load(): Promise<void>
}

export const createScene = (async (app: App, canvas: HTMLCanvasElement, overlay: HTMLElement): Promise<CityScene> => {
  const stage = new Stage(canvas, { background: '#1e1410', room: candleRoom(), ambient: 0.62, exposure: 1.12, sun: { color: '#ffd8a8', intensity: 3.5, area: 8.5 }, fov: 30, adaptive: true })
  const models = new Models()
  const halos = new Halos(stage), world = new World(stage, models, halos), grade = new Grade(stage), weather = new Weather(stage, grade), fx = new Fx(stage), labels = new Labels(stage, overlay)
  const city = new City(stage, models, fx, halos), signs = new Signs(stage, city, overlay), scales = new Scales(stage, models, fx, labels), own = new Own(stage, labels, fx, world), ride = new Ride(stage, city, signs, labels, fx, scales, world, grade, own)
  stage.scene.add(city.group)
  city.lamps = () => world.lamps()
  city.onThud = (power) => world.shake(power)
  city.stars.onChange = () => { signs.star(city.stars.all); city.lights() }
  labels.avoid = () => signs.boxes()
  signs.posed = (count) => world.posed(count)
  signs.scales = scales.sign
  signs.others = () => own.boxes()
  signs.yielded = (numbers) => own.yield(numbers)
  const build = new Build(app, stage, models, city, signs, fx, labels, overlay), wait = new Wait(stage, fx, labels)

  // Фон живёт, пока окно активно, картинка видна и игрок недавно что-то делал: в покое мини-ПК не греется.
  const root = document.querySelector('#ui')
  let touched = performance.now(), covered = false
  /** Идёт праздник Джекпота: он на своём холсте, а город под ним в полутьме. Город замирает и отдаёт видеокарту. */
  let festive = false
  city.stars.hidden = () => covered
  const pace = () => {
    stage.speed = app.paused || festive ? 0 : paceOf()
    ride.calm = world.still = settings.calm
    const idle = performance.now() - touched
    stage.lively = !settings.calm && !covered && document.hasFocus() && idle < REST
    // Игрок задумался: дым и вода идут вдвое реже, на глаз это не видно, а греет меньше.
    stage.rest = idle > REST / 5 ? 57 : 24
    if (!stage.lively) fx.rest()
  }
  onSettings(pace)
  app.on('paused', pace)
  addEventListener('focus', pace)
  addEventListener('blur', pace)
  const stir = () => { const slow = !stage.lively || stage.rest > 24; touched = performance.now(); if (slow) pace() }
  for (const type of ['pointermove', 'pointerdown', 'keydown'] as const) addEventListener(type, stir, { passive: true })
  setInterval(() => { if (stage.lively) pace() }, 5000)
  // Заставка, старый город, лавка и итоги закрывают стол целиком: под ними рисовать нечего.
  if (root) {
    const look = () => {
      const screens = [...root.children].filter((el) => el.classList.contains('place-screen'))
      for (const el of screens) watch.observe(el, { attributes: true, attributeFilter: ['class'] })
      const feast = [...root.children].some((el) => el.classList.contains('jackpot')), now = feast || screens.some((el) => el.classList.contains('on'))
      if (now !== covered || feast !== festive) { covered = now; festive = feast; pace(); mind() }
    }
    const watch = new MutationObserver(look)
    watch.observe(root, { childList: true })
  }
  addEventListener('pointermove', (e) => { if (!settings.calm) world.glance((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1) }, { passive: true })

  // ───────── Город в пути ─────────

  /** Модели на месте. До этого стол пуст, и всё, что просят показать, ждёт. */
  let arrive = () => {}, begin = () => {}
  const furnished = new Promise<void>((ok) => { arrive = ok }), started = new Promise<void>((ok) => { begin = ok })
  /** Игрок смотрит на стол, а города на нём ещё нет. */
  let expected = false, patience = 0, wake: (() => void) | null = null
  const mind = () => {
    if (!expected || covered) { clearTimeout(patience); patience = 0; if (wait.on) { wait.hide(); grade.focus(0) } return }
    wake?.()
    if (patience || wait.on) return
    patience = window.setTimeout(() => {
      patience = 0
      wait.show(world.middle)
      grade.dim(0.15); grade.focus(1, stage.project(world.middle), 0.32)
    }, PATIENCE)
  }
  const expect = (on: boolean) => { expected = on; mind() }
  /** Какой забег сейчас на столе: по нему видно, что начался новый. */
  let known = ''
  /** Город после команды: дома, дорога с красным концом, таблички. */
  const settle = (run: RunState | null, animate: boolean, events: readonly GameEvent[] = []) => {
    const ground = world.ground!, fresh = !!run && run.seed !== known && run.round === 1 && !run.stats.launches && run.phase === 'build'
    known = run?.seed ?? ''
    city.sync(run ?? DISPLAY, ground, animate, events, fresh)
    city.paving.shade((run ? reachOf(run) : EVERYWHERE).beyond)
    own.sync(run, ground)
    signs.sync(run, ground)
    signs.star(run ? city.stars.all : [])
    weather.show(run, ground.land.size)
  }
  /** Пустой тёмный стол: город ещё в пути или меняется земля. Табличка казны прячется вместе с казной. */
  const curtain = () => {
    weather.show(null, [7, 5])
    city.clear(); signs.clear(); own.sync(null, null); scales.stand(null); scales.hide(); build.enter(null)
    world.group.visible = false
    halos.power.value = 0
    grade.dim(1, true)
    root?.classList.add('no-city')
  }
  curtain()

  const goods = () => Promise.all([
    models.load(['./models/buildings.glb', './models/world.glb']),
    twice(async () => { const r = await fetch('./models/parts.json'); if (!r.ok) throw new Error('Не загрузились подвижные части зданий'); models.parts = await r.json() }),
  ])

  let warm = 0, shows = 0
  let ready: Promise<void> = Promise.resolve()

  const guess = () => {
    // Готовим кубики чуть позже броска: он идёт в лотке в этот же миг, и заминка была бы видна.
    clearTimeout(warm)
    if (app.run?.phase === 'tray') warm = window.setTimeout(() => { if (app.run?.phase === 'tray' && !app.busy) ride.prepare(app.run) }, 800)
    // Прогноз живёт на доске у лотка: табличка казны говорит только во время хода.
    scales.hide()
    if (!app.busy) own.guess(app.run)
    stage.invalidate()
  }
  app.on('state', guess)

  const scene: CityScene & { stage: Stage; parts: object } = {
    /** Для снимков и замеров: ручной ход кадров, число вызовов отрисовки, внутренности. */
    stage, parts: { city, signs, world, fx, labels, scales, ride, grade, halos, build, weather, own },
    async load() {
      begin()
      for (;;) {
        try { await goods(); break } catch (why) {
          if (expected && !covered) throw why
          // Игрок ещё в меню: город ему пока не нужен. Повторим, когда он сядет за стол или вернётся сеть.
          await new Promise<void>((ok) => { wake = ok; addEventListener('online', () => ok(), { once: true }) })
          wake = null
        }
      }
      world.furnish(); scales.furnish(); furnishDecks(models)
      arrive()
    },
    show(run) {
      const turn = ++shows, land = LANDS.find((l) => l.id === (run ? run.land : 'suburb'))!
      // Стол пустеет сразу, даже если прошлая просьба ещё в пути: игрок уже ждёт этот город.
      if (!world.holds(land)) { curtain(); expect(!!run) }
      // Землю забега везём вместе с домами. Маленький город под меню подождёт: сначала то, что нужно для игры.
      if (run) void started.then(() => { if (turn === shows) return world.bring(land) })
      ready = ready.then(async () => {
        if (turn !== shows) return
        await furnished
        if (turn !== shows) return
        await world.show(land)
        if (turn !== shows) return
        expect(false)
        world.group.visible = true
        halos.power.value = 1
        const ground = world.ground!, [x, y] = land.treasuries[0]!
        scales.stand(ground.at([x + 1, y]))
        grade.dim(run ? 0 : 0.9, !run)
        build.enter(run ? ground : null)
        // Без забега на столе в полутьме стоит маленький город. Заодно земля первого забега уже загружена.
        settle(run, false)
        guess()
        // `place` снова отвечает: всё, что стоит на экране рядом с городом, занимает свои места.
        root?.classList.remove('no-city')
        if (run) dispatchEvent(new Event('resize'))
      })
    },
    async play(before, events, after, onBeat) {
      await ready
      const rode = events.some((e) => 't' in e)
      if (rode) { signs.launch(true); try { await ride.play(before, events, world.ground!, onBeat) } finally { signs.launch(false) } }
      if (!world.ground) return
      settle(after, true, events)
      if (rode) signs.earn(after, app.shares(before))
    },
    skip() { ride.skip() },
    place(what) {
      // Земля ещё грузится: у стола пока чужие координаты.
      const g = world.ground, run = app.run
      if (!g || !run || g.land.id !== run.land || !world.group.visible) return null
      const [low, high, wide] = what === 'gate' || what === 'treasury' ? [0, 1.5, 0.7] : what === 'street' || what === 'bend' || what === 'bendTo' ? [0, 0.2, 0.5] : [0, 1, 0.5]
      const main = run.board.streets[0]!.cells
      const cell = what === 'bend' ? build.bend() : what === 'bendTo' ? build.bend('to') : typeof what === 'object' ? ('cell' in what ? what.cell : city.houses.get(what.building)?.cell) : what === 'gate' ? main[0]! : what === 'treasury' ? main.at(-1)! : main[Math.floor(main.length / 2)]!
      if (!cell) return null
      const p = g.at(cell), side = what === 'gate' ? -1 : what === 'treasury' ? 1 : 0
      const pts = [[-wide, low], [wide, low], [-wide, high], [wide, high]].map(([dx, dy]) => stage.project(new THREE.Vector3(p.x + side + dx!, p.y + dy!, p.z)))
      const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y), x = Math.min(...xs), y = Math.min(...ys)
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
    },
  }
  return scene
}) satisfies CreateScene
