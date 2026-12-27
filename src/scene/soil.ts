import * as THREE from 'three'
import type { Stage } from './stage.ts'

/** Кусок стола, для которого нарисована крошка: больше любой земли. Точек хватает на одну крошку на экране. */
const PLOT = new THREE.Vector4(-3.5, -3, 16, 12), GRAIN = [2048, 1536] as const

/**
 * Свет комнаты в девяти числах: сферические гармоники от той же комнаты, которую отражают латунь и кость.
 * Земля матовая, отражений в ней не видно, а карта окружения стоила бы ей двух выборок на каждую точку.
 */
function skyOf(room: THREE.Scene, samples = 4096): THREE.Vector3[] {
  room.updateMatrixWorld(true)
  const lamps: { back: THREE.Matrix4; w: number; h: number; color: THREE.Color }[] = [], air = new THREE.Color()
  room.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const { color } = o.material as THREE.MeshBasicMaterial
    if (o.geometry instanceof THREE.PlaneGeometry) lamps.push({ back: o.matrixWorld.clone().invert(), w: o.geometry.parameters.width / 2, h: o.geometry.parameters.height / 2, color })
    else air.copy(color)
  })
  const out = Array.from({ length: 9 }, () => new THREE.Vector3()), dir = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), basis: number[] = []
  for (let i = 0; i < samples; i++) {
    // Точки на сфере разложены ровно, по спирали.
    const y = 1 - ((i + 0.5) / samples) * 2, r = Math.sqrt(1 - y * y), turn = i * 2.399963
    dir.set(Math.cos(turn) * r, y, Math.sin(turn) * r)
    let near = Infinity, seen = air
    for (const lamp of lamps) {
      a.set(0, 0, 0).applyMatrix4(lamp.back); b.copy(dir).applyMatrix4(lamp.back).sub(a)
      const t = -a.z / b.z
      if (t > 0 && t < near && Math.abs(a.x + b.x * t) < lamp.w && Math.abs(a.y + b.y * t) < lamp.h) { near = t; seen = lamp.color }
    }
    THREE.SphericalHarmonics3.getBasisAt(dir, basis)
    for (let k = 0; k < 9; k++) out[k]!.addScaledVector(a.set(seen.r, seen.g, seen.b), (basis[k]! * 4 * Math.PI) / samples)
  }
  return out
}

/** Земля настольного макета: трава из мелкой крошки с пятнами светлее и темнее. Крошку рисуем один раз в текстуру. */
export class Soil {
  readonly material: THREE.MeshLambertMaterial
  private readonly crumbs = new THREE.WebGLRenderTarget(...GRAIN, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 })

  constructor(stage: Stage, room: THREE.Scene, fill: THREE.DirectionalLight) {
    this.draw(stage.renderer)
    const { sun } = stage, lit = (l: THREE.DirectionalLight) => new THREE.Vector3(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity / Math.PI)
    const sky = skyOf(room).map((v) => v.multiplyScalar(stage.scene.environmentIntensity / Math.PI))
    // Солнце едет за серединой города, поэтому его сторона всегда одна.
    const uniforms = {
      uCrumbs: { value: this.crumbs.texture }, uPlot: { value: PLOT }, uSky: { value: sky }, uSun: { value: lit(sun) }, uSunAt: { value: SUN }, uFill: { value: lit(fill) }, uFillAt: { value: fill.position.clone().normalize() },
    }
    const m = (this.material = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(0.7, 0.8, 0.74) }))
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      // Солнце, отсвет и свет комнаты у плоской грани одинаковы по всей грани: считаем их в вершинах.
      s.vertexShader = `uniform vec3 uSky[9], uSun, uSunAt, uFill, uFillAt; uniform vec4 uPlot; varying vec3 vSun, vRest; varying vec2 vCrumb; varying float vSheen;
        vec3 sky(vec3 n) {
          return uSky[0] * .886227 + 1.023328 * (uSky[1] * n.y + uSky[2] * n.z + uSky[3] * n.x) + .858086 * (uSky[4] * n.x * n.y + uSky[5] * n.y * n.z + uSky[7] * n.x * n.z)
            + uSky[6] * (.743125 * n.z * n.z - .247708) + uSky[8] * .429043 * (n.x * n.x - n.y * n.y);
        }\n` + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
        vec3 facing = normalize(inverseTransformDirection(transformedNormal, viewMatrix));
        vSun = uSun * max(0., dot(facing, uSunAt)); vRest = uFill * max(0., dot(facing, uFillAt)) + max(vec3(0.), sky(facing));
        vSheen = .35 + .65 * max(0., facing.y);
        vCrumb = ((modelMatrix * vec4(position, 1.)).xz - uPlot.xy) / uPlot.zw;`)
      let f = s.fragmentShader
      for (const name of ['normal_fragment_begin', 'normal_fragment_maps', 'lights_lambert_fragment', 'lights_fragment_begin', 'lights_fragment_maps', 'lights_fragment_end', 'aomap_fragment', 'envmap_fragment']) f = f.replace(`#include <${name}>`, '')
      s.fragmentShader = '#undef USE_ENVMAP\nuniform sampler2D uCrumbs; varying vec3 vSun, vRest; varying vec2 vCrumb; varying float vSheen;\n' + f
        .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
        .replace('#include <color_fragment>', `#include <color_fragment>
          // Крошка видна только на зелёном: камень стены и дерево бортика остаются гладкими.
          float grass = smoothstep(.02, .1, diffuseColor.g - max(diffuseColor.r * .92, diffuseColor.b));
          vec2 crumb = texture2D(uCrumbs, vCrumb).rg;
          diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.66, .74, .72), vec3(1.2, 1.1, .86), smoothstep(.25, .8, crumb.x)) * (.8 + crumb.y * .4), grass);`)
        .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', `float lit = getShadowMask();
          // Слабый блик шероховатой травы: в тени от комнаты, на солнце от него. На крутых гранях его меньше. Подобран по кадрам с полным материалом.
          vec3 outgoingLight = diffuseColor.rgb * (vRest + vSun * lit) + (vec3(.0133, .0083, .0069) + vec3(.007, .003, .003) * lit) * vSheen;`)
    }
    m.customProgramCacheKey = () => 'soil'
  }

  /** Пятна в красном, крошка в зелёном: та же случайность, что раньше считалась для каждой точки каждого кадра. */
  private draw(renderer: THREE.WebGLRenderer) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { uPlot: { value: PLOT } }, depthTest: false, depthWrite: false,
      vertexShader: 'uniform vec4 uPlot; varying vec2 vAt; void main() { vAt = uPlot.xy + (position.xy * .5 + .5) * uPlot.zw; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vAt;
        float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(grain(i), grain(i + vec2(1., 0.)), f.x), mix(grain(i + vec2(0., 1.)), grain(i + vec2(1., 1.)), f.x), f.y); }
        void main() { gl_FragColor = vec4(cloud(vAt * .9) * .6 + cloud(vAt * 2.7 + 7.) * .4, cloud(vAt * 26.) * .6 + cloud(vAt * 55.) * .4, 0., 1.); }`,
    }))
    const scene = new THREE.Scene(), was = renderer.getRenderTarget()
    sheet.frustumCulled = false
    scene.add(sheet)
    renderer.setRenderTarget(this.crumbs)
    renderer.render(scene, new THREE.Camera())
    renderer.setRenderTarget(was)
    sheet.geometry.dispose(); sheet.material.dispose()
  }
}
/** Откуда светит солнце. */
export const SUN = new THREE.Vector3(-8, 10.5, -1.6).normalize()
