import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Models } from './models.ts'
import { EAST, NORTH, same, SOUTH, WEST, type Dir } from './path.ts'

const color = new THREE.Color()
/** Брус: середина, стороны, краска. */
const beam = (x: number, y: number, z: number, w: number, h: number, d: number, css: string) => {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), n = g.attributes.position!.count, c = color.set(css)
  return g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3))
}

/** Настил во всю клетку на четырёх сваях. Перила стоят там, куда дорога не выходит. */
function deck(open: readonly Dir[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], EDGE = 0.455
  for (let i = 0; i < 7; i++) parts.push(beam(-0.4275 + i * 0.1425, -0.028, 0, 0.134, 0.056, 0.99, ['#8a5f38', '#7a5230', '#94683f'][(i * 2) % 3]!))
  for (const z of [-0.4, 0.4]) parts.push(beam(0, -0.09, z, 0.98, 0.07, 0.08, '#5a3b20'))
  for (const x of [-EDGE, EDGE]) for (const z of [-EDGE, EDGE]) parts.push(beam(x, -0.06, z, 0.085, 0.56, 0.085, '#6b4526'), beam(x, 0.235, z, 0.11, 0.035, 0.11, '#a57a4a'))
  for (const side of [NORTH, EAST, SOUTH, WEST]) if (!open.some((d) => same(d, side))) for (const [y, thick] of [[0.185, 0.045], [0.1, 0.032]] as const) {
    const long = 2 * EDGE - 0.08
    parts.push(beam(side[0] * EDGE, y, side[1] * EDGE, side[0] ? 0.045 : long, thick, side[0] ? long : 0.045, '#8d6239'))
  }
  return mergeGeometries(parts)!
}

/** Площадки моста, на котором дорога поворачивает или сливается. Стороны те же, что у мостовой `road_turn` и `road_join`, поэтому и поворот у них общий. */
export function furnishDecks(models: Models) {
  const paint = models.meshes('bridge')[0]?.material ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
  for (const [name, open] of [['deck_turn', [SOUTH, EAST]], ['deck_join', [NORTH, EAST, SOUTH]], ['deck_cross', [NORTH, EAST, SOUTH, WEST]]] as const) models.put(name, new THREE.Mesh(deck(open), paint))
}
