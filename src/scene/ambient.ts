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

/** Язычок пламени на свече стола: дрожит сам, стол и край города под ним теплее. */
export class Candle {
  readonly group = new THREE.Group()
  readonly light: THREE.PointLight
  private readonly flame: THREE.Mesh
  private time: number
  constructor(model: THREE.Object3D, power: number, seed: number) {
    this.time = seed
    model.rotation.y = seed
    // Воск просвечивает от собственного пламени.
    model.traverse((o) => { if (o instanceof THREE.Mesh && (o.material as THREE.Material).name === 'matte') { const wax = (o.material as THREE.MeshStandardMaterial).clone(); wax.emissive.set('#ff9a50'); wax.emissiveIntensity = 0.2; o.material = wax } })
    this.group.add(model)
    const box = new THREE.Box3().setFromObject(model)
    this.light = new THREE.PointLight('#ff9d48', power, 7, 1.6)
    this.light.position.set(0, box.max.y + 0.12, 0)
    this.flame = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 3.2; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); mv.z += .2; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec2 vAt; void main() { float d = 1. - min(1., length(vAt)); gl_FragColor = vec4(vec3(1., .55, .2) * d * d * .62 + vec3(1., .9, .6) * pow(d, 7.) * .5, 1.); }',
    }))
    this.flame.position.set(0, box.max.y - 0.05, 0)
    this.flame.renderOrder = 10
    this.group.add(this.light, this.flame)
    this.base = power
  }
  private readonly base: number
  flicker(dt: number) {
    this.time += dt
    const t = this.time, k = 1 + Math.sin(t * 9.1) * 0.05 + Math.sin(t * 23.7) * 0.035 + Math.sin(t * 3.3) * 0.05
    this.light.intensity = this.base * k
    this.flame.scale.set(1 + Math.sin(t * 13.3) * 0.05, k * 1.08, 1)
  }
}
