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
import { Models } from './models.ts'
import { Ride } from './ride.ts'
import { Scales } from './tally.ts'
import { Stage } from './stage.ts'
import { candleRoom, World } from './world.ts'
import './scene.css'

export const createScene: CreateScene = async (app, canvas, overlay) => {
  const stage = new Stage(canvas, { background: '#1e1410', room: candleRoom(), ambient: 0.7, exposure: 1.06, sun: { color: '#ffdcb4', intensity: 3.2, area: 8.5 }, fov: 30 })
  const models = new Models()
  await Promise.all([
    ...['./models/buildings.glb', './models/world.glb'].map((url) => models.load([url]).catch(() => console.info(`Пока нет файла ${url}`))),
    fetch('./models/parts.json').then(async (r) => { models.parts = r.ok ? await r.json() : {} }).catch(() => {}),
  ])
  const halos = new Halos(stage), world = new World(stage, models, halos), grade = new Grade(stage), fx = new Fx(stage), labels = new Labels(stage, overlay)
  const city = new City(stage, models, fx, halos), scales = new Scales(stage, models, fx, labels), ride = new Ride(stage, city, labels, fx, scales, world, grade)
  stage.scene.add(city.group)
  city.lamps = () => world.lamps()
  city.onThud = (power) => world.shake(power)
  const build = new Build(app, stage, models, city, overlay)

  const pace = () => {
    stage.speed = app.paused ? 0 : settings.speed
    ride.calm = world.still = settings.calm
    stage.lively = !settings.calm && document.hasFocus()
  }
  onSettings(pace)
  app.on('paused', pace)
  addEventListener('focus', pace)
  addEventListener('blur', pace)
  addEventListener('pointermove', (e) => { if (!settings.calm) world.glance((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1) })

  let shown: RunState | null = null, ready: Promise<void> = Promise.resolve()

  const guess = () => {
    const f = app.run?.phase === 'tray' ? app.forecast() : null
    if (app.run?.phase === 'tray') ride.prepare(app.run)
    if (f && !app.rules().hideForecast) scales.forecast(f)
    else scales.hide()
    stage.invalidate()
  }
  app.on('state', guess)

  const scene: Scene & { stage: Stage; parts: object } = {
    /** Для снимков и замеров: ручной ход кадров, число вызовов отрисовки, внутренности. */
    stage, parts: { city, world, fx, labels, scales, ride, grade, halos },
    show(run) {
      shown = run
      ready = ready.then(async () => {
        if (shown !== run) return
        const land = run ? LANDS.find((l) => l.id === run.land)! : null
        if (world.ground?.land.id !== land?.id) city.clear()
        await world.show(land)
        build.enter(world.ground)
        if (!run || !world.ground) { city.clear(); scales.stand(null); scales.hide(); return }
        const [x, y] = land!.treasuries[0]!
        scales.stand(world.ground.at([x + 1, y]))
        city.sync(run, world.ground, false)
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
      const g = world.ground, run = app.run
      if (!g || !run) return null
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
