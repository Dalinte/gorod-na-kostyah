import * as THREE from 'three'
import type { CreateScene, Scene } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { LANDS } from '../content/index.ts'
import { onSettings, settings } from '../app/settings.ts'
import { Build } from './build.ts'
import { City } from './city.ts'
import { Labels } from './labels.ts'
import { Models } from './models.ts'
import { Ride } from './ride.ts'
import { Scales } from './tally.ts'
import { Stage } from './stage.ts'
import { World } from './world.ts'
import './scene.css'

export const createScene: CreateScene = async (app, canvas, overlay) => {
  const stage = new Stage(canvas, { background: '#1e1410', ambient: 0.42, sun: { color: '#ffd9a0', intensity: 3.1, area: 8.5 }, fov: 30 })
  const models = new Models()
  for (const url of ['./models/buildings.glb', './models/world.glb']) {
    try { await models.load([url]) } catch { console.info(`Пока нет файла ${url}`) }
  }
  const world = new World(stage, models), city = new City(stage, models)
  stage.scene.add(city.group)
  const labels = new Labels(stage, overlay), scales = new Scales(labels), ride = new Ride(stage, city, labels)
  const build = new Build(app, stage, models, city, overlay)
  const pace = () => { stage.speed = app.paused ? 0 : settings.speed }
  onSettings(pace)
  app.on('paused', pace)

  let shown: RunState | null = null, ready: Promise<void> = Promise.resolve()

  const guess = () => {
    const f = app.run?.phase === 'tray' ? app.forecast() : null
    if (f && !app.rules().hideForecast) scales.forecast(f)
    else scales.hide()
    stage.invalidate()
  }
  app.on('state', guess)

  const scene: Scene = {
    show(run) {
      shown = run
      ready = ready.then(async () => {
        if (shown !== run) return
        const land = run ? LANDS.find((l) => l.id === run.land)! : null
        if (world.ground?.land.id !== land?.id) city.clear()
        await world.show(land)
        build.enter(world.ground)
        if (!run || !world.ground) { city.clear(); scales.at = null; scales.hide(); return }
        const [x, y] = land!.treasuries[0]!
        scales.at = world.ground.at([x + 1, y], 1.5)
        city.sync(run, world.ground, false)
        guess()
      })
    },
    async play(before, events, after, onBeat) {
      shown = after
      await ready
      if (events.some((e) => 't' in e)) await ride.play(before, events, world.ground!, scales, onBeat)
      if (world.ground) city.sync(after, world.ground, true)
    },
    skip() { ride.skip() },
    place(what) {
      const g = world.ground, run = app.run
      if (!g || !run) return null
      const [low, high, wide] = what === 'gate' || what === 'treasury' ? [0, 1.5, 0.7] : what === 'street' ? [0, 0.2, 0.5] : [0, 1, 0.5]
      const cell = typeof what === 'object' ? ('cell' in what ? what.cell : city.houses.get(what.building)?.cell)
        : what === 'gate' ? run.board.streets[0]!.cells[0]! : what === 'treasury' ? run.board.streets[0]!.cells.at(-1)! : run.board.streets[0]!.cells[Math.floor(run.board.streets[0]!.cells.length / 2)]!
      if (!cell) return null
      const p = g.at(cell), side = what === 'gate' ? -1 : what === 'treasury' ? 1 : 0
      const pts = [[-wide, low], [wide, low], [-wide, high], [wide, high]].map(([dx, dy]) => stage.project(new THREE.Vector3(p.x + side + dx!, p.y + dy!, p.z)))
      const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y), x = Math.min(...xs), y = Math.min(...ys)
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
    },
  }
  return scene
}
