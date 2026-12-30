import * as THREE from 'three'
import type { DieView } from './die.ts'

/**
 * Рамка вокруг кубика: он сам, чуть крупнее и вывернутый наизнанку, поэтому из-за настоящего видна ровная кайма.
 * Лежит внутри кубика и едет, прыгает и крутится вместе с ним.
 */
export interface Rim { parts: readonly { mesh: THREE.Mesh; size: number }[]; paint: THREE.MeshBasicMaterial }
export const RIM = { gold: { color: '#ffcf4d', wide: 0.15 }, pale: { color: '#a98652', wide: 0.09 }, red: { color: '#ff3b22', wide: 0.15 } } as const

export function rimOf(view: DieView, paint = new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, toneMapped: false })): Rim {
  const parts = (view.object.children as THREE.Mesh[]).map((of) => {
    const mesh = new THREE.Mesh(of.geometry, paint)
    mesh.position.copy(of.position); mesh.renderOrder = 3; mesh.visible = false
    return { mesh, size: of.scale.x }
  })
  view.object.add(...parts.map((p) => p.mesh))
  return { parts, paint }
}
/** Рамка вырастает из-за кубика, а не проявляется на месте. */
export function light({ parts, paint }: Rim, look: keyof typeof RIM, glow: number) {
  paint.color.set(RIM[look].color)
  paint.opacity = Math.min(1, glow * 1.6)
  for (const { mesh, size } of parts) { mesh.visible = glow > 0; mesh.scale.setScalar(size * (1 + RIM[look].wide * glow)) }
}

/** Мягкое золотое пятно по форме кубика: одна картинка на всех. К краю оно гаснет раньше, чем начинается сосед, и у каждого кубика свет свой. */
let spot: THREE.CanvasTexture | null = null
export function haloMap() {
  if (spot) return spot
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d')!
  g.shadowColor = 'rgba(255,176,58,1)'; g.fillStyle = 'rgba(255,206,104,1)'
  for (const blur of [30, 16]) { g.shadowBlur = blur; g.beginPath(); g.roundRect(34, 34, 60, 60, 12); g.fill() }
  spot = new THREE.CanvasTexture(c)
  spot.colorSpace = THREE.SRGBColorSpace
  return spot
}
