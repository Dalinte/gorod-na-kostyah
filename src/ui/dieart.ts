import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { DieKindDef, DieKindId, Pips } from '../core/types.ts'
import { DICE } from '../content/index.ts'
import { DIE, DieView } from '../scene/die.ts'
import { h } from './dom.ts'
import { dieGhost } from './sheets.ts'

// Портреты кубиков для карт, лавки и справочника. Снимаются один раз с тех же трёхмерных кубиков, что лежат в лотке.
const SIDE = 224
/** Каждый портрет готов сам по себе: первые видны сразу, остальных никто не ждёт. */
const shots = new Map(DICE.map((d) => {
  let give!: (src: string) => void
  const src = new Promise<string>((ok) => { give = ok })
  return [d.id, { src, give }] as const
}))
/** Готовые портреты: такой встаёт сразу. */
const taken = new Map<DieKindId, string>()
let started = false

const pause = () => new Promise((ok) => setTimeout(ok))
const cast = (def: DieKindDef) => new DieView({ kind: def.id, faces: (def.faces ?? [1, 2, 3, 4, 5, 6]).map((pips) => ({ pips: pips as Pips, engraved: 0 })) })

async function shoot() {
  await pause()
  const canvas = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE })
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(SIDE, SIDE, false)
  renderer.toneMapping = THREE.NeutralToneMapping
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.8
  const sun = new THREE.DirectionalLight('#ffdca8', 3.2)
  sun.position.set(-3, 8, 5)
  scene.add(sun)
  const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 20)
  camera.position.set(0, 1.62, 1.75)
  camera.lookAt(0, 0, 0)
  // Программ видеокарты всего две, для плотных и прозрачных кубиков: собираем обе в стороне, чтобы кадр игры не замер.
  const samples = DICE.filter((d) => d.id === 'bone' || d.id === 'glass').map(cast)
  scene.add(...samples.map((v) => v.object))
  await renderer.compileAsync(scene, camera)
  for (const v of samples) v.dispose()
  for (const def of DICE) {
    const view = cast(def)
    view.lay(def.id === 'loaded' ? 0 : 4, 0.52)
    view.object.scale.setScalar(def.id === 'double' ? 1.02 : 1.2)
    view.object.position.y = -DIE * 0.02
    scene.add(view.object)
    renderer.render(scene, camera)
    const src = canvas.toDataURL('image/webp', 0.92)
    taken.set(def.id, src)
    shots.get(def.id)!.give(src)
    view.dispose()
    await pause()
  }
  scene.environment.dispose()
  pmrem.dispose()
  renderer.dispose()
  renderer.forceContextLoss()
}

export function warmDice() {
  if (started) return
  started = true
  void shoot()
}

export function dieFigure(kind: DieKindId, cls = ''): HTMLElement {
  const img = h('img', { class: `fig fig-die ${cls}`, alt: '', draggable: 'false' }), ready = taken.get(kind)
  if (ready) { img.src = ready; return img }
  warmDice()
  const shot = shots.get(kind)
  if (shot) dieGhost(img, shot.src.then((src) => { img.src = src }))
  return img
}
