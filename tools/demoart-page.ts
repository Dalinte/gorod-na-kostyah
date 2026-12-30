// Страница съёмки для живых сценок: те же модели и тот же свет, что на столе, но камера ровная.
// Камера без перспективы, поэтому куски складываются в поле клетка к клетке.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { BUILDINGS, PIECES } from '../src/content/index.ts'
import type { DieKindId, Paint, Pips } from '../src/core/types.ts'
import { waterPaint } from '../src/scene/ambient.ts'
import { DIE_KINDS, DieView } from '../src/scene/die.ts'
import { Models } from '../src/scene/models.ts'
import { EAST, NORTH, SOUTH, WEST, tileModel, type Dir } from '../src/scene/path.ts'
import { Soil, SUN } from '../src/scene/soil.ts'
import { Stage } from '../src/scene/stage.ts'
import { candleRoom } from '../src/scene/world.ts'
import { DICE_ROWS, FIELD, FLAT, HOUSE, PITCH, ROADS, SLAB, TALL } from '../src/ui/demoview.ts'

declare global { interface Window { shots?: string[]; take?: (name: string) => string } }

const stage = new Stage(document.querySelector('canvas')!, { background: null, room: candleRoom(), ambient: 0.62, exposure: 1.12, sun: { color: '#ffd8a8', intensity: 3.5, area: 7 } })
const { renderer, scene, sun } = stage
const fill = new THREE.DirectionalLight('#7f9ad0', 0.75)
fill.position.set(9, 6, -7)
scene.add(fill)
renderer.setPixelRatio(1)

const models = new Models()
await Promise.all([
  models.load(['../models/buildings.glb', '../models/world.glb']), models.load(['../models/land_suburb.glb'], undefined, 'suburb:'),
  fetch('../models/parts.json').then(async (r) => { models.parts = await r.json() }),
])
// Металл и зеркало отражают комнату: в комнате при свечах они чёрные, поэтому кубики снимаем в светлой, как портреты для карт.
const night = scene.environment, pmrem = new THREE.PMREMGenerator(renderer), day = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
const soil = new Soil(stage, candleRoom(), fill), water = waterPaint(stage)

/** Земля ловит тень, сама остаётся прозрачной. */
const catcher = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.42, color: '#1a1206' }))
catcher.receiveShadow = true
catcher.position.y = 0.002

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
const away = (pitch: number) => new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(24)
/** Кубики снимаем почти сверху: иначе точки передней стороны спорят с выпавшей гранью. */
const DICE_PITCH = 1.24
const SHARP = 2

/** Снять кадр: прямоугольник в единицах поля вокруг точки `at`, `px` точек на единицу. */
function shoot(what: THREE.Object3D, box: { l: number; r: number; t: number; b: number }, px: number, at = new THREE.Vector3(), shade = true, pitch = PITCH): HTMLCanvasElement {
  const w = Math.round((box.r - box.l) * px), h = Math.round((box.t - box.b) * px)
  Object.assign(camera, { left: box.l, right: box.r, top: box.t, bottom: box.b })
  camera.position.copy(at).add(away(pitch)); camera.lookAt(at); camera.updateProjectionMatrix()
  sun.target.position.copy(at); sun.position.copy(at).addScaledVector(SUN, 13.3); sun.target.updateMatrixWorld()
  scene.add(what)
  if (shade) scene.add(catcher)
  renderer.setSize(w * SHARP, h * SHARP, false)
  renderer.setClearColor(0, 0)
  renderer.shadowMap.needsUpdate = true
  renderer.render(scene, camera)
  const small = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = small.getContext('2d')!
  c.imageSmoothingQuality = 'high'
  c.drawImage(renderer.domElement, 0, 0, w, h)
  scene.remove(what, catcher)
  return small
}
const url = (c: HTMLCanvasElement, quality = 0.84) => c.toDataURL('image/webp', quality)
function sheet(cols: number, rows: number, w: number, h: number, each: (i: number) => HTMLCanvasElement | null): HTMLCanvasElement {
  const out = Object.assign(document.createElement('canvas'), { width: cols * w, height: rows * h }), c = out.getContext('2d')!
  for (let i = 0; i < cols * rows; i++) { const one = each(i); if (one) c.drawImage(one, (i % cols) * w, Math.floor(i / cols) * h) }
  return out
}

const DIRS: Record<string, Dir> = { n: NORTH, e: EAST, s: SOUTH, w: WEST }
const things = new Set([...BUILDINGS.map((b) => b.id), ...PIECES.filter((p) => !p.bridge).map((p) => p.id)])

const takes: Record<string, () => string> = {
  field: () => {
    const land = new THREE.Group(), base = models.make('suburb:land'), pond = models.make('suburb:water')
    base.traverse((o) => { if (o instanceof THREE.Mesh && (o.material as THREE.Material).name === 'matte') o.material = soil.material })
    pond.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = water; o.castShadow = false } })
    land.add(base, pond)
    return url(shoot(land, FIELD, FLAT, undefined, false), 0.86)
  },
  gates: () => {
    const both = new THREE.Group(), gate = models.make('gate'), treasury = models.make('treasury')
    gate.position.set(-1, 0, 2); treasury.position.set(7, 0, 2)
    both.add(gate, treasury)
    return url(shoot(both, FIELD, FLAT))
  },
  road: () => {
    const w = Math.round((SLAB.r - SLAB.l) * FLAT), h = Math.round((SLAB.t - SLAB.b) * FLAT)
    return url(sheet(ROADS.length, 1, w, h, (i) => {
      const name = ROADS[i]!, over = name.startsWith('over-'), arms = [...(over ? name.slice(5) : name)].map((k) => DIRS[k]!), tile = tileModel(arms)
      const slab = models.make(over ? 'bridge' : tile.name)
      slab.rotation.y = over ? (arms[0] === EAST || arms[0] === WEST ? Math.PI / 2 : 0) : tile.yaw
      return shoot(slab, SLAB, FLAT, undefined, over)
    }))
  },
}
for (const id of things) takes[id] = () => {
  renderer.toneMappingExposure = 1.24
  const c = shoot(models.has(id) ? models.house(id).body : new THREE.Group(), HOUSE, TALL)
  renderer.toneMappingExposure = 1.12
  return url(c)
}

/** Кубики: строка это вид, столбец грань сверху. */
const usual = [1, 2, 3, 4, 5, 6].map((pips) => ({ pips: pips as Pips, engraved: 0 }))
for (const [name, rows] of Object.entries(DICE_ROWS)) {
  const S = 0.3, box = { l: -S, r: S, t: S + 0.02, b: -S + 0.02 }, px = 88 / (S * 2)
  takes[name] = () => url(sheet(6, rows.length, 88, 88, (i) => {
    const row = rows[Math.floor(i / 6)]!, dye = row.startsWith('dye:') ? (row.slice(4) === 'all' ? ['red', 'blue', 'yellow'] : [row.slice(4)]) as Paint[] : null
    const view = new DieView({ kind: (dye || row === 'copy' ? 'bone' : row) as DieKindId, faces: usual, born: 'bone' }, row === 'copy')
    if (dye) view.paint(dye)
    // Сросшийся кубик лежит на боку: грань меняем рисунком, а не поворотом, иначе половинки встанут друг на друга.
    if (row === 'double') { view.lay(0, 0.1); view.show(0, (i % 6 + 1) as Pips) } else view.lay(i % 6, 0.1)
    const holder = new THREE.Group()
    holder.add(view.object)
    view.object.position.y = 0.21
    // Кубик на картинке самый светлый: иначе в мелкой сценке он теряется на траве.
    scene.environment = day; renderer.toneMappingExposure = 1.05
    const c = shoot(holder, box, px, new THREE.Vector3(0, 0.21, 0), false, DICE_PITCH)
    scene.environment = night; renderer.toneMappingExposure = 1.12
    view.dispose()
    return c
  }))
}
for (const kind of Object.values(DICE_ROWS).flat()) if (!kind.startsWith('dye:') && kind !== 'copy' && !DIE_KINDS.includes(kind)) console.error(`Нет кубика «${kind}»`)

window.take = (name) => takes[name]!()
window.shots = Object.keys(takes)
