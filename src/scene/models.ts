import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

/** Окна, фонари и огни: горят своим цветом без освещения. Яркость на всю игру меняется через glow.color. */
export const glow = new THREE.MeshBasicMaterial({ name: 'glow', vertexColors: true })

/** Подвижная часть здания: где её ось и как она движется. Описания лежат в `public/models/parts.json`. */
export interface Part { node: string; at: readonly [number, number, number]; axis: 'x' | 'y' | 'z'; kind: 'spin' | 'swing' | 'pump' }
/** Свет от окна или огня: точка, размер и цвет ореола. */
export interface Lamp { at: THREE.Vector3; size: number; color: THREE.Color }

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

/** Обрыв сети случается на миг: пробуем ещё раз. Второй сбой уходит наружу, его покажет экран загрузки. */
export async function twice<T>(get: () => Promise<T>): Promise<T> {
  try { return await get() } catch { await new Promise((ok) => setTimeout(ok, 700)); return get() }
}

/** Сетка живёт в осях своей модели. Сжатый файл хранит точки мелкими числами, а масштаб кладёт на узел: возвращаем его в точки. */
function flatten(node: THREE.Object3D) {
  node.updateMatrixWorld(true)
  const back = node.matrixWorld.clone().invert(), local = new THREE.Matrix4(), v = new THREE.Vector3(), turn = new THREE.Matrix3()
  node.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o === node) return
    local.multiplyMatrices(back, o.matrixWorld)
    if (local.equals(new THREE.Matrix4())) return
    const g = (o.geometry as THREE.BufferGeometry).clone()
    turn.getNormalMatrix(local)
    for (const name of ['position', 'normal'] as const) {
      const from = g.attributes[name]
      if (!from) continue
      const to = new Float32Array(from.count * 3)
      for (let i = 0; i < from.count; i++) { v.fromBufferAttribute(from, i); if (name === 'position') v.applyMatrix4(local); else v.applyMatrix3(turn).normalize(); v.toArray(to, i * 3) }
      g.setAttribute(name, new THREE.BufferAttribute(to, 3))
    }
    g.boundingBox = g.boundingSphere = null
    o.geometry = g
    o.matrixAutoUpdate = true
    for (let q: THREE.Object3D | null = o; q && q !== node; q = q.parent) { q.position.set(0, 0, 0); q.quaternion.identity(); q.scale.setScalar(1) }
  })
}

/** Наборы моделей: один .glb содержит много именованных узлов, каждый узел это модель. */
export class Models {
  parts: Record<string, Part> = {}
  private readonly nodes = new Map<string, THREE.Object3D>()
  private readonly lit = new Map<string, readonly Lamp[]>()

  /** prefix различает одноимённые узлы разных файлов: у каждой земли свои `land` и `water`. */
  async load(urls: string[], onProgress?: (done: number, total: number) => void, prefix = '') {
    let done = 0
    await Promise.all(urls.map(async (url) => {
      const { scene } = await twice(() => loader.loadAsync(url))
      for (const node of [...scene.children]) {
        node.position.set(0, 0, 0)
        flatten(node)
        node.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.castShadow = o.receiveShadow = true
          // В glTF свечение не умеет брать цвет из вершин, поэтому материал подменяется здесь.
          if ((o.material as THREE.Material).name === 'glow') { o.material = glow; o.castShadow = false }
        })
        this.nodes.set(prefix + node.name, node)
      }
      onProgress?.(++done, urls.length)
    }))
    return this
  }

  has(name: string) { return this.nodes.has(name) }
  names() { return [...this.nodes.keys()] }

  /** Копия модели. Геометрия и материалы общие, поэтому копии дешёвые. */
  make(name: string): THREE.Object3D {
    const node = this.nodes.get(name)
    if (node) return node.clone()
    console.warn(`Нет модели «${name}»`)
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6).translate(0, 0.3, 0), new THREE.MeshStandardMaterial({ color: '#ff3df2' }))
    box.name = name
    return box
  }

  /** Здание вместе с подвижной частью. */
  house(name: string): { body: THREE.Group; part: THREE.Object3D | null; about: Part | null } {
    const body = new THREE.Group(), about = this.parts[name] ?? null
    body.add(this.make(name))
    if (!about || !this.has(about.node)) return { body, part: null, about: null }
    const part = this.make(about.node)
    part.position.set(...about.at)
    body.add(part)
    return { body, part, about }
  }

  /** Сетки модели: из них собираются пачки одинаковых кусков мостовой. */
  meshes(name: string): THREE.Mesh[] {
    const out: THREE.Mesh[] = []
    this.nodes.get(name)?.traverse((o) => { if (o instanceof THREE.Mesh) out.push(o) })
    return out
  }

  /** Окна и огни модели: светящиеся грани, собранные в пятна по соседству. */
  lamps(name: string): readonly Lamp[] {
    const known = this.lit.get(name)
    if (known) return known
    const spots: { at: THREE.Vector3; color: THREE.Color; area: number }[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), mid = new THREE.Vector3(), tint = new THREE.Color()
    const about = this.parts[name]
    for (const [node, shift] of [[name, null], [about?.node, about?.at]] as const) for (const mesh of node ? this.meshes(node) : []) {
      if (mesh.material !== glow) continue
      const g = mesh.geometry, p = g.attributes.position!, k = g.attributes.color!, index = g.index!
      for (let i = 0; i < index.count; i += 3) {
        const [x, y, z] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
        a.fromBufferAttribute(p, x); b.fromBufferAttribute(p, y); c.fromBufferAttribute(p, z)
        mid.copy(a).add(b).add(c).divideScalar(3)
        const area = b.sub(a).cross(c.sub(a)).length() / 2
        if (shift) mid.add(a.set(...shift))
        tint.setRGB(k.getX(x), k.getY(x), k.getZ(x))
        const near = spots.find((s) => s.at.distanceTo(mid) < 0.15)
        if (!near) { spots.push({ at: mid.clone(), color: tint.clone().multiplyScalar(area), area }); continue }
        near.at.multiplyScalar(near.area).addScaledVector(mid, area).divideScalar(near.area + area)
        near.color.r += tint.r * area; near.color.g += tint.g * area; near.color.b += tint.b * area
        near.area += area
      }
    }
    const lamps = spots.filter((s) => s.area > 0.0006).map((s) => ({ at: s.at, size: Math.min(1.1, 0.2 + Math.sqrt(s.area) * 2.6), color: s.color.multiplyScalar(1 / s.area) }))
    this.lit.set(name, lamps)
    return lamps
  }
}

/** Свои краски одного предмета: вспышка, жар и тусклость. Форма и программа отрисовки остаются общими. */
export interface Coat { flash: { value: THREE.Color }; dim: { value: number } }

export function coat(object: THREE.Object3D): Coat {
  const own: Coat = { flash: { value: new THREE.Color(0, 0, 0) }, dim: { value: 0 } }, made = new Map<THREE.Material, THREE.Material>()
  object.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const base = o.material as THREE.Material
    let m = made.get(base)
    if (!m) {
      m = base.clone()
      m.onBeforeCompile = (s) => {
        s.uniforms.uFlash = own.flash; s.uniforms.uDim = own.dim
        s.fragmentShader = 'uniform vec3 uFlash; uniform float uDim;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
          outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(.32, .5, .18))) * vec3(.34, .36, .42), uDim);
          outgoingLight += diffuseColor.rgb * uFlash * 1.8 + uFlash * .04;
          #include <opaque_fragment>`)
      }
      m.customProgramCacheKey = () => 'paint'
      made.set(base, m)
    }
    o.material = m
  })
  return own
}
export function strip(object: THREE.Object3D) { object.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose() }) }

/** Призрак постройки: одна полупрозрачная окраска поверх формы модели. */
export function ghost(object: THREE.Object3D, color: THREE.ColorRepresentation, opacity = 0.55): THREE.Object3D {
  const material = ghostPaint(color, opacity)
  object.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = material; o.castShadow = false } })
  return object
}
/** Светлая кайма по краям и бледная середина: силуэт здания виден, а клетка под ним не прячется. */
export function ghostPaint(color: THREE.ColorRepresentation, opacity = 0.55): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, transparent: true, opacity, emissive: color, emissiveIntensity: 0.35, depthWrite: true })
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.6);
      outgoingLight += diffuseColor.rgb * rim * 1.2; diffuseColor.a = min(1., diffuseColor.a * (.55 + rim * .9));
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'ghost'
  return m
}
