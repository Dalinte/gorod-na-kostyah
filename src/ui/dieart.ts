import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { DieKindId, Pips } from '../core/types.ts'
import { DICE } from '../content/index.ts'
import { DIE, DieView } from '../scene/die.ts'
import { h } from './dom.ts'

// Портреты кубиков для карт, лавки и справочника. Снимаются один раз с тех же трёхмерных кубиков, что лежат в лотке.
const SIDE = 224
let shots: Promise<Map<DieKindId, string>> | null = null

async function shoot(): Promise<Map<DieKindId, string>> {
  await new Promise((ok) => setTimeout(ok))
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
  const done = new Map<DieKindId, string>()
  for (const def of DICE) {
    const faces = (def.faces ?? [1, 2, 3, 4, 5, 6]).map((pips) => ({ pips: pips as Pips, engraved: 0 }))
    const view = new DieView({ kind: def.id, faces })
    view.lay(def.id === 'loaded' ? 0 : 4, 0.52)
    view.object.scale.setScalar(def.id === 'double' ? 1.12 : 1.36)
    view.object.position.y = -DIE * 0.02
    scene.add(view.object)
    renderer.render(scene, camera)
    done.set(def.id, canvas.toDataURL('image/webp', 0.92))
    view.dispose()
  }
  scene.environment.dispose()
  pmrem.dispose()
  renderer.dispose()
  renderer.forceContextLoss()
  return done
}

export function dieFigure(kind: DieKindId, cls = ''): HTMLElement {
  const img = h('img', { class: `fig fig-die ${cls}`, alt: '', draggable: 'false' })
  img.style.visibility = 'hidden'
  void (shots ??= shoot()).then((all) => { img.src = all.get(kind) ?? ''; img.style.visibility = '' })
  return img
}
