import * as THREE from 'three'
import type { Stage } from './stage.ts'

/** Вода: по ней бежит рябь и вспыхивают блики. Считает видеокарта по часам фона, поэтому в покое вода замирает сама. */
export function waterPaint(stage: Stage): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#b9d8e6', roughness: 0.16, metalness: 0.08, envMapIntensity: 1.1 })
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = stage.breath
    s.vertexShader = 'varying vec3 vPlace;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPlace = (modelMatrix * vec4(position, 1.)).xyz;')
    s.fragmentShader = 'uniform float uTime; varying vec3 vPlace;\n' + s.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 w = vPlace.xz; float t = uTime;
        vec2 slope = vec2(
          cos(w.x * 5.1 + w.y * 2.3 + t * 1.1) * .5 + cos(w.y * 6.7 - w.x * 3.2 + t * 1.7) * .35 + cos((w.x + w.y) * 12. - t * 2.3) * .2,
          cos(w.y * 4.7 - w.x * 1.9 + t * 1.3) * .5 + cos(w.y * 8.3 + w.x * 3.1 - t * 1.9) * .3 + cos((w.x - w.y) * 13. + t * 2.1) * .2);
        normal = normalize(normal + (viewMatrix * vec4(slope.x, 0., slope.y, 0.)).xyz * .11);`)
      .replace('#include <opaque_fragment>', `
        // Светлые гребни и редкие искры там, где рябь сложилась.
        float crest = slope.x * .5 + slope.y * .5;
        outgoingLight += diffuseColor.rgb * smoothstep(.45, .95, crest) * .22 + vec3(1., .86, .62) * pow(smoothstep(.62, 1., crest), 3.) * .55;
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'water'
  return m
}

const MOTES = 46

/** Пылинки в свете свечи: медленно плывут над городом. Один вызов отрисовки, движение целиком в видеокарте. */
export class Dust {
  readonly points: THREE.Points
  private readonly at: THREE.BufferAttribute
  constructor(stage: Stage) {
    this.at = new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3)
    const g = new THREE.BufferGeometry(), phase = new Float32Array(MOTES)
    for (let i = 0; i < MOTES; i++) phase[i] = (i * 0.618034) % 1
    g.setAttribute('position', this.at)
    g.setAttribute('phase', new THREE.BufferAttribute(phase, 1))
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uTime: stage.breath, uSize: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float phase; uniform float uTime, uSize; varying float vShow;
        void main() {
          float t = uTime * .05 + phase * 7.; vec3 p = position;
          p += vec3(sin(t * 3.1 + phase * 40.) * .5, sin(t * 2.3 + phase * 17.) * .3, cos(t * 2.7 + phase * 29.) * .4);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize * (.6 + fract(phase * 13.)) / -mv.z;
          vShow = .5 + .5 * sin(uTime * (.4 + phase * .5) + phase * 60.);
        }`,
      fragmentShader: 'varying float vShow; void main() { float d = 1. - min(1., length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(vec3(1., .78, .46) * d * d * vShow * .5, 1.); }',
    }))
    this.points.frustumCulled = false
    // Пока города нет, пылинкам негде плыть: без места они слиплись бы в одно пятно.
    this.points.visible = false
    this.points.renderOrder = 10
    stage.onResize((_, h) => { (this.points.material as THREE.ShaderMaterial).uniforms.uSize!.value = h * 0.1 * Math.min(devicePixelRatio, 2) })
  }
  /** Рассыпать пылинки над полем. */
  spread(cols: number, rows: number) {
    for (let i = 0; i < MOTES; i++) this.at.setXYZ(i, -1 + ((i * 0.7548) % 1) * (cols + 1), 0.9 + ((i * 0.5698) % 1) * 1.6, -0.6 + ((i * 0.3247 + 0.2) % 1) * (rows + 0.6))
    this.at.needsUpdate = true
    this.points.visible = true
  }
}

/** Два огня: где горят и как сильно. */
const FIRES = { uFireA: { value: new THREE.Vector4() }, uFireB: { value: new THREE.Vector4() } }
/**
 * Честный свет свечей для немногих мелких вещей: самих свечей и медного бортика, в котором они отражаются.
 * Формулы те же, что у точечного источника, но считает их только этот материал, а не вся сцена.
 */
export function byCandles(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const m = material.clone()
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, FIRES)
    s.fragmentShader = 'uniform vec4 uFireA, uFireB;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      for (int i = 0; i < 2; i++) {
        vec4 fire = i == 0 ? uFireA : uFireB; vec3 way = (viewMatrix * vec4(fire.xyz, 1.)).xyz - geometryPosition; float far = length(way);
        IncidentLight lamp; lamp.direction = way / far; lamp.color = vec3(1., .3372, .0648) * fire.w * getDistanceAttenuation(far, 7., 1.6); lamp.visible = true;
        RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      }`)
  }
  m.customProgramCacheKey = () => 'candles'
  return m
}

/** Язычок пламени на свече стола: дрожит сам, стол и край города под ним теплее. */
export class Candle {
  readonly group = new THREE.Group()
  /** Где горит огонь и как сильно он светит: этот свет запечён в стол, а на край города ложится пятном. */
  readonly top = new THREE.Vector3()
  readonly power: number
  /** Дрожь огня: около единицы. */
  glow = 1
  private readonly flame: THREE.Mesh
  private time: number
  constructor(model: THREE.Object3D, power: number, seed: number) {
    this.time = seed
    model.rotation.y = seed
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const { name } = o.material as THREE.Material
      if (name !== 'matte' && name !== 'metal') return
      const own = byCandles(o.material as THREE.MeshStandardMaterial)
      // Воск просвечивает от собственного пламени.
      if (name === 'matte') { own.emissive.set('#ff9a50'); own.emissiveIntensity = 0.2 }
      o.material = own
    })
    this.group.add(model)
    const box = new THREE.Box3().setFromObject(model)
    this.high = box.max.y + 0.12
    this.flame = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 3.2; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); mv.z += .2; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec2 vAt; void main() { float d = 1. - min(1., length(vAt)); gl_FragColor = vec4(vec3(1., .55, .2) * d * d * .62 + vec3(1., .9, .6) * pow(d, 7.) * .5, 1.); }',
    }))
    this.flame.position.set(0, box.max.y - 0.05, 0)
    this.flame.renderOrder = 10
    this.group.add(this.flame)
    this.power = power
    // Стол рисуется после города, а свеча стоит на столе.
    model.traverse((o) => { if (o instanceof THREE.Mesh) o.renderOrder = 5 })
  }
  private readonly high: number
  /** Свеча встала на место. */
  settle() { this.group.updateMatrixWorld(); this.top.set(0, this.high, 0).applyMatrix4(this.group.matrixWorld) }
  flicker(dt: number) {
    this.time += dt
    const t = this.time, k = 1 + Math.sin(t * 9.1) * 0.05 + Math.sin(t * 23.7) * 0.035 + Math.sin(t * 3.3) * 0.05
    this.glow = k
    this.flame.scale.set(1 + Math.sin(t * 13.3) * 0.05, k * 1.08, 1)
  }
}

/**
 * Свет свечей на краю доски и деревьях рядом. Вместо двух источников, которые считал бы каждый материал сцены,
 * поверх готовых земли и города ложатся два пятна: картинка × (1 + пятно). Стол рисуется позже, на нём этот свет уже запечён.
 */
export class CandlePools {
  readonly mesh: THREE.InstancedMesh
  private readonly glow = { value: new THREE.Vector2(1, 1) }
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uGlow: this.glow, uInk: { value: WARM } }, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
      vertexShader: 'varying vec2 vAt; varying float vForce; uniform vec2 uGlow; attribute vec2 flame; void main() { vAt = position.xz * SIZE; vForce = flame.x * (gl_InstanceID == 0 ? uGlow.x : uGlow.y); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position * SIZE, 1.); }'.replaceAll('SIZE', POOL.toFixed(1)),
      // Та же убыль света, что у источника, в долях дневного света земли. Картинка уже в цвете экрана, поэтому корень.
      fragmentShader: /* glsl */`varying vec2 vAt; varying float vForce; uniform vec3 uInk;
        void main() {
          float d = length(vec3(vAt, .8)), fall = min(1., d / 7.), k = 1. - fall * fall * fall * fall;
          vec3 more = uInk * vForce * pow(d, -1.6) * k * k * .8 / d / 3.2;
          gl_FragColor = vec4((pow(1. + more, vec3(.4545)) - 1.) * smoothstep(POOL, POOL * .7, length(vAt)), 1.);
        }`.replaceAll('POOL', POOL.toFixed(1)),
    }), 2)
    this.mesh.geometry.setAttribute('flame', new THREE.InstancedBufferAttribute(new Float32Array(4), 2))
    this.mesh.frustumCulled = false
    // После земли и до стола.
    this.mesh.renderOrder = 3
    this.mesh.count = 0
  }
  stand(candles: readonly Candle[]) {
    const m = new THREE.Matrix4(), flame = this.mesh.geometry.getAttribute('flame') as THREE.BufferAttribute
    candles.forEach((c, i) => { this.mesh.setMatrixAt(i, m.makeTranslation(c.top.x, 0, c.top.z)); flame.setX(i, c.power) })
    this.mesh.count = candles.length
    this.power = candles.map((c) => c.power)
    candles.forEach((c, i) => { const { value } = i ? FIRES.uFireB : FIRES.uFireA; value.set(c.top.x, c.top.y, c.top.z, c.power) })
    this.mesh.instanceMatrix.needsUpdate = flame.needsUpdate = true
  }
  flicker(a: number, b: number) { this.glow.value.set(a, b); FIRES.uFireA.value.w = this.power[0]! * a; FIRES.uFireB.value.w = this.power[1]! * b }
  private power = [0, 0]
}
/** Цвет пятна. Подобран по кадрам с настоящими источниками света. */
const WARM = new THREE.Vector3(0.8, 0.36, 0.12)
/** Дальше стольких клеток от свечи её света на земле уже не видно. */
const POOL = 4.5
