import * as THREE from 'three'
import type { CreateScene, Scene } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { LANDS } from '../content/index.ts'
import { onSettings, settings } from '../app/settings.ts'
import { Build } from './build.ts'
import { City } from './city.ts'
import { Fx } from './fx.ts'
import { Grade } from './grade.ts'
import { Halos } from './halo.ts'
import { Labels } from './labels.ts'
import { Models, twice } from './models.ts'
import { Ride } from './ride.ts'
import { Scales } from './tally.ts'
import { Stage } from './stage.ts'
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

export const createScene: CreateScene = async (app, canvas, overlay) => {
  const stage = new Stage(canvas, { background: '#1e1410', room: candleRoom(), ambient: 0.62, exposure: 1.12, sun: { color: '#ffd8a8', intensity: 3.5, area: 8.5 }, fov: 30, adaptive: true })
  const models = new Models()
  // Без зданий и ворот играть нельзя: сбой не прячем, его покажет экран загрузки.
  await Promise.all([
    models.load(['./models/buildings.glb', './models/world.glb']),
    twice(async () => { const r = await fetch('./models/parts.json'); if (!r.ok) throw new Error('Не загрузились подвижные части зданий'); models.parts = await r.json() }),
  ])
  const halos = new Halos(stage), world = new World(stage, models, halos), grade = new Grade(stage), fx = new Fx(stage), labels = new Labels(stage, overlay)
  const city = new City(stage, models, fx, halos), scales = new Scales(stage, models, fx, labels), ride = new Ride(stage, city, labels, fx, scales, world, grade)
  stage.scene.add(city.group)
  city.lamps = () => world.lamps()
  city.onThud = (power) => world.shake(power)
  const build = new Build(app, stage, models, city, fx, labels, overlay)

  // Фон живёт, пока окно активно, картинка видна и игрок недавно что-то делал: в покое мини-ПК не греется.
  const root = document.querySelector('#ui')
  let touched = performance.now(), covered = false
  const pace = () => {
    stage.speed = app.paused ? 0 : settings.speed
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
      const now = screens.some((el) => el.classList.contains('on'))
      if (now !== covered) { covered = now; pace() }
    }
    const watch = new MutationObserver(look)
    watch.observe(root, { childList: true })
  }
  addEventListener('pointermove', (e) => { if (!settings.calm) world.glance((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1) }, { passive: true })

  let warm = 0
  let shown: RunState | null = null, ready: Promise<void> = Promise.resolve()

  const guess = () => {
    const f = app.run?.phase === 'tray' ? app.forecast() : null
    // Готовим кубики чуть позже броска: он идёт в лотке в этот же миг, и заминка была бы видна.
    clearTimeout(warm)
    if (app.run?.phase === 'tray') warm = window.setTimeout(() => { if (app.run?.phase === 'tray' && !app.busy) ride.prepare(app.run) }, 800)
    if (f && !app.rules().hideForecast) scales.forecast(f)
    else scales.hide()
    stage.invalidate()
  }
  app.on('state', guess)

  const scene: Scene & { stage: Stage; parts: object } = {
    /** Для снимков и замеров: ручной ход кадров, число вызовов отрисовки, внутренности. */
    stage, parts: { city, world, fx, labels, scales, ride, grade, halos, build },
    show(run) {
      shown = run
      ready = ready.then(async () => {
        if (shown !== run) return
        // Без забега на столе в полутьме стоит маленький город. Заодно земля первого забега уже загружена.
        const land = LANDS.find((l) => l.id === (run ? run.land : 'suburb'))!
        if (world.ground?.land.id !== land.id) {
          // Пока новая земля грузится, на столе пусто и темно, потом свет разгорается.
          city.clear(); scales.stand(null); scales.hide()
          world.group.visible = false
          halos.power.value = 0
          grade.dim(1, true)
        }
        await world.show(land)
        world.group.visible = true
        halos.power.value = 1
        const ground = world.ground!, [x, y] = land.treasuries[0]!
        scales.stand(ground.at([x + 1, y]))
        grade.dim(run ? 0 : 0.9, !run)
        build.enter(run ? ground : null)
        city.sync(run ?? DISPLAY, ground, false)
        guess()
      })
    },
    async play(before, events, after, onBeat) {
      shown = after
      await ready
      if (events.some((e) => 't' in e)) await ride.play(before, events, world.ground!, onBeat)
      if (world.ground) city.sync(after, world.ground, true, events)
    },
    skip() { ride.skip() },
    place(what) {
      // Земля ещё грузится: у стола пока чужие координаты.
      const g = world.ground, run = app.run
      if (!g || !run || g.land.id !== run.land || !world.group.visible) return null
      const [low, high, wide] = what === 'gate' || what === 'treasury' ? [0, 1.5, 0.7] : what === 'street' ? [0, 0.2, 0.5] : [0, 1, 0.5]
      const main = run.board.streets[0]!.cells
      const cell = typeof what === 'object' ? ('cell' in what ? what.cell : city.houses.get(what.building)?.cell) : what === 'gate' ? main[0]! : what === 'treasury' ? main.at(-1)! : main[Math.floor(main.length / 2)]!
      if (!cell) return null
      const p = g.at(cell), side = what === 'gate' ? -1 : what === 'treasury' ? 1 : 0
      const pts = [[-wide, low], [wide, low], [-wide, high], [wide, high]].map(([dx, dy]) => stage.project(new THREE.Vector3(p.x + side + dx!, p.y + dy!, p.z)))
      const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y), x = Math.min(...xs), y = Math.min(...ys)
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
    },
  }
  return scene
}
