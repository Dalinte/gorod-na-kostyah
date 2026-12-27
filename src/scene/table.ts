import * as THREE from 'three'
import type { Candle } from './ambient.ts'
import type { Stage } from './stage.ts'

/** Точек в запечённом свете стола. На экране его закрывают земля и интерфейс, а сам свет мягкий. */
const WIDE = 1536, TALL = 1024
/** Запас вокруг видимого стола: камера чуть ходит за мышью и наклоняется к казне. */
const SPARE = 1.6
/** Цвет огня свечи. */
export const CANDLE = new THREE.Color('#ff9d48')

/**
 * Стол занимает весь экран, а свет на нём почти не меняется. Поэтому его настоящий материал рисуем один раз
 * в развёртку: белым и чёрным. Их разность это рассеянный свет, который красит дерево, а чёрный проход это блик.
 * Третьим полем лежит свет двух свечей: он дрожит, поэтому складывается отдельно.
 * Пока стол пуст, на нём остаётся прежний материал: по нему катается кубик ожидания, и ему нужна тень.
 */
export class Table {
  readonly mesh: THREE.Mesh
  private readonly stage: Stage
  private readonly raw: THREE.MeshStandardMaterial
  private readonly oven = new THREE.MeshStandardMaterial({ roughness: 0.5, envMapIntensity: 0.7, fog: false })
  private readonly fields = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(WIDE, TALL, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }))
  private readonly at = { uField: { value: new THREE.Vector4(0, 0, 1, 1) }, uFlames: { value: false }, uFlameA: { value: new THREE.Vector4() }, uFlameB: { value: new THREE.Vector4() } }
  private readonly done: THREE.ShaderMaterial
  private readonly glow = new THREE.Vector2()

  constructor(stage: Stage, wood: THREE.Texture) {
    this.stage = stage
    wood.updateMatrix()
    this.raw = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.5, envMapIntensity: 0.7 })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 40).rotateX(-Math.PI / 2), this.raw)
    this.mesh.receiveShadow = true
    this.mesh.position.y = -0.4
    // Стол дальше всех: сначала рисуем то, что его закрывает.
    this.mesh.renderOrder = 4
    const m = this.oven
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.at)
      s.vertexShader = 'uniform vec4 uField;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec3 spread = (modelMatrix * vec4(transformed, 1.)).xyz;
        gl_Position = vec4((spread.x - uField.x) / uField.z, (uField.y - spread.z) / uField.w, 0., 1.);`)
      s.fragmentShader = `uniform bool uFlames; uniform vec4 uFlameA, uFlameB;
        // Свеча: рассеянный свет и блик по той же формуле, что у точечного источника.
        vec2 flame(vec4 light, vec3 at, vec3 n, vec3 v) {
          vec3 way = light.xyz - at; float d = length(way); vec3 l = way / d;
          float nl = max(0., dot(n, l)), fall = min(1., d / 7.), cut = 1. - fall * fall * fall * fall, e = light.w * nl * pow(max(d, .06), -1.6) * cut * cut;
          vec3 h = normalize(l + v); float a2 = .0625, nh = max(0., dot(n, h)), nv = max(.001, dot(n, v)), k = nh * nh * (a2 - 1.) + 1.;
          float shine = a2 / (3.14159 * k * k) * .5 / max(.0001, nl * sqrt(a2 + (1. - a2) * nv * nv) + nv * sqrt(a2 + (1. - a2) * nl * nl));
          return e * vec2(.31831, shine * (.04 + .96 * pow(1. - max(0., dot(v, h)), 5.)));
        }\n` + s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
          if (uFlames) { vec3 at = -vViewPosition, v = normalize(vViewPosition); gl_FragColor = vec4(flame(uFlameA, at, normal, v), flame(uFlameB, at, normal, v)); }`)
    }
    m.customProgramCacheKey = () => 'oven'
    const [a, b, c] = this.fields.map((f) => f.texture)
    this.done = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uWood: { value: wood }, uWoodAt: { value: wood.matrix }, uField: this.at.uField, uWhite: { value: a }, uBlack: { value: b }, uCandles: { value: c }, uGlow: { value: this.glow }, uInk: { value: CANDLE } },
      fog: true,
      vertexShader: /* glsl */`
        uniform mat3 uWoodAt; uniform vec4 uField; varying vec2 vWood, vField;
        #include <fog_pars_vertex>
        void main() {
          vec3 place = (modelMatrix * vec4(position, 1.)).xyz;
          vWood = (uWoodAt * vec3(uv, 1.)).xy;
          vField = vec2((place.x - uField.x) / uField.z, (uField.y - place.z) / uField.w) * .5 + .5;
          vec4 mvPosition = viewMatrix * vec4(place, 1.);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uWood, uWhite, uBlack, uCandles; uniform vec2 uGlow; uniform vec3 uInk; varying vec2 vWood, vField;
        #include <fog_pars_fragment>
        void main() {
          vec3 wood = texture2D(uWood, vWood).rgb, shine = texture2D(uBlack, vField).rgb; vec4 f = texture2D(uCandles, vField);
          vec3 c = wood * (texture2D(uWhite, vField).rgb - shine) + shine;
          c += uInk * (wood * dot(uGlow, f.xz) + dot(uGlow, f.yw));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    })
  }

  /** Запечь свет для этой камеры. Земля и свечи уже стоят: их тени тоже останутся на столе. */
  bake(candles: readonly Candle[]) {
    const { renderer, scene, camera } = this.stage, y = this.mesh.position.y, ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p = new THREE.Vector3()
    const box = new THREE.Box2()
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      ray.setFromCamera(new THREE.Vector2(u, v), camera)
      if (ray.ray.intersectPlane(floor, p)) box.expandByPoint(new THREE.Vector2(p.x, p.z))
    }
    box.expandByScalar(SPARE)
    const mid = box.getCenter(new THREE.Vector2()), half = box.getSize(new THREE.Vector2()).multiplyScalar(0.5)
    this.at.uField.value.set(mid.x, mid.y, half.x, half.y)
    candles.forEach((c, i) => { const v = i ? this.at.uFlameB.value : this.at.uFlameA.value; p.copy(c.top).applyMatrix4(camera.matrixWorldInverse); v.set(p.x, p.y, p.z, c.power) })
    // Сначала обычный кадр: он обновит карту тени. Потом на сцене остаются только стол и источники света.
    const target = renderer.getRenderTarget(), shown = scene.children.filter((o) => o.visible && o !== this.mesh && !(o as THREE.Light).isLight)
    this.mesh.material = this.oven
    renderer.shadowMap.needsUpdate = true
    renderer.setRenderTarget(this.fields[2]!)
    renderer.render(scene, camera)
    for (const o of shown) o.visible = false
    const pass = (field: number, ink: string, flames: boolean) => { this.oven.color.set(ink); this.at.uFlames.value = flames; renderer.setRenderTarget(this.fields[field]!); renderer.render(scene, camera) }
    pass(0, '#fff', false); pass(1, '#000', false); pass(2, '#000', true)
    for (const o of shown) o.visible = true
    renderer.setRenderTarget(target)
    this.mesh.material = this.done
  }

  /** Стол снова пуст: свет считается честно. */
  raise() { this.mesh.material = this.raw }

  /** Свечи дрожат: сила первой и второй. */
  flicker(a: number, b: number) { this.glow.set(a, b) }
}
