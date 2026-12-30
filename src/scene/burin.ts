import * as THREE from 'three'
import { DIE, type DieView } from './die.ts'
import { SHARDS, SPARKS } from './faces.ts'
import type { Burst, Fx } from './fx.ts'
import type { Stage } from './stage.ts'

/** Латунная стружка из-под резца и короткие искры. */
const CURLS: Burst = { ...SHARDS, colors: ['#ffd98a', '#e0a83a', '#fff0c0'], light: 0.25, size: 0.055, life: 0.5, speed: 1.5, spread: 0.7, gravity: 6 }
const HOT: Burst = { ...SPARKS, size: 0.06, life: 0.3, speed: 2.1, spread: 0.6, gravity: 5 }
const GLOW: Burst = { shape: 'glow', colors: ['#ffd27a'], light: 1, size: 0.2, grow: 0.6, life: 0.12, alpha: 0.8 }
const BLINK: Burst = { shape: 'glint', colors: ['#fff2c4'], light: 1, size: 0.4, grow: 0.35, life: 0.26, spin: 0.8 }

let tool: THREE.Group | null = null
/** Резец гравёра: стальное жало, латунное кольцо и деревянная ручка. Остриё в начале координат, ручка уходит вверх и вправо от зрителя. */
export function burin(): THREE.Group {
  if (tool) return tool.clone()
  const steel = new THREE.MeshStandardMaterial({ color: '#dfe6ee', roughness: 0.22, metalness: 0.9 }), brass = new THREE.MeshStandardMaterial({ color: '#e0ab3c', roughness: 0.3, metalness: 0.85 }), wood = new THREE.MeshStandardMaterial({ color: '#8a4a22', roughness: 0.55 })
  const rod = (top: number, low: number, tall: number, y: number, m: THREE.Material, sides = 12) => { const x = new THREE.Mesh(new THREE.CylinderGeometry(top, low, tall, sides), m); x.position.y = y; x.castShadow = true; return x }
  const g = new THREE.Group()
  g.add(rod(0.024, 0.004, 0.09, 0.045, steel, 4), rod(0.022, 0.024, 0.16, 0.17, steel, 4), rod(0.034, 0.03, 0.045, 0.27, brass), rod(0.047, 0.036, 0.13, 0.355, wood), rod(0.03, 0.047, 0.05, 0.445, wood))
  const lean = new THREE.Group()
  g.rotation.set(-0.5, 0, -0.62)
  lean.add(g)
  tool = lean
  return tool.clone()
}

const tip = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)

/**
 * Резец проходит по стороне `side` слева направо: прежние точки уходят под него, а за ним остаётся латунная пластина грани `face`.
 * `seconds`: сколько он идёт. `gone`: кубика больше нет или его подменили, тогда всё сразу кончается.
 */
export function carve(stage: Stage, fx: Fx, view: DieView, side: number, face: number, seconds: number, size = 1, gone: () => boolean = () => false): Promise<void> {
  const knife = burin()
  knife.scale.setScalar(size)
  knife.visible = false
  stage.scene.add(knife)
  let t = 0, spent = 0
  return new Promise((done) => {
    stage.animate((dt) => {
      t += dt
      const k = Math.min(1, t / seconds)
      if (gone()) { view.carve(side, face, 1); knife.removeFromParent(); done(); return false }
      view.carve(side, face, k)
      // Жало ходит вверх и вниз: это штрихи, а не росчерк.
      view.edge(side, k, 0.5 + 0.27 * Math.sin(k * 26), tip)
      knife.visible = true
      knife.position.copy(tip).addScaledVector(up, 0.01 + 0.012 * Math.abs(Math.sin(k * 40)))
      for (; spent < k * 11; spent++) { fx.burst(HOT, 3, tip, SPRAY, tip.y - DIE * 0.98 * size); if (spent % 2 === 0) fx.burst(CURLS, 1, tip, SPRAY, tip.y - DIE * 0.98 * size); fx.burst(GLOW, 1, tip) }
      if (k < 1) return
      knife.removeFromParent()
      view.edge(side, 0.5, 0.5, tip)
      fx.burst(BLINK, 2, tip.addScaledVector(up, 0.03), up, -99, 1)
      done()
      return false
    })
  })
}
const SPRAY = new THREE.Vector3(0.55, 1, 0.35)
