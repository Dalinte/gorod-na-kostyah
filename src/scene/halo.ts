import * as THREE from 'three'
import type { Stage } from './stage.ts'

const MAX = 700, STRIDE = 8

/** Мягкое сияние окон, фонарей и печей. Все огни города это один вызов отрисовки, мерцание считает видеокарта. */
export class Halos {
  /** Сила всех огней: под меню и в миг счёта город темнеет, а окна горят ярче. */
  readonly power = { value: 1 }
  private readonly data = new Float32Array(MAX * STRIDE)
  private readonly buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE)
  private readonly geometry = new THREE.InstancedBufferGeometry()
  private count = 0

  constructor(stage: Stage) {
    const g = this.geometry
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('spot', new THREE.InterleavedBufferAttribute(this.buffer, 4, 0))
    g.setAttribute('ink', new THREE.InterleavedBufferAttribute(this.buffer, 4, 4))
    g.instanceCount = 0
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: stage.breath, uPower: this.power }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute vec4 spot, ink; uniform float uTime, uPower; varying vec2 vAt; varying vec4 vInk;
        void main() {
          vec4 mv;
          if (spot.w < 0.) mv = viewMatrix * vec4(spot.xyz + vec3(position.x, 0., position.y * -.8) * -spot.w, 1.);
          else {
            mv = viewMatrix * vec4(spot.xyz, 1.);
            // Ореол стоит чуть ближе к камере, чем окно: стена его не режет.
            mv.xyz *= 1. - spot.w * .42 / length(mv.xyz);
            mv.xy += position.xy * spot.w;
          }
          gl_Position = projectionMatrix * mv;
          float t = uTime * (1.3 + fract(ink.w * 7.31)) + ink.w * 40.;
          float steady = step(1.5, ink.w);
          vInk = vec4(ink.rgb * uPower * mix(.9 + .1 * sin(t * 3.1) + .07 * sin(t * 7.7) * sin(t * 1.9), 1., steady), steady);
          vAt = position.xy * 2.;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vAt; varying vec4 vInk;
        void main() {
          float d = 1. - min(1., length(vAt));
          // Огонь собран в точку, а знак у основания дома ровный и тает только за его краем.
          gl_FragColor = vec4(vInk.rgb * mix(d * d * .55 + pow(d, 6.) * .45, smoothstep(0., .62, d), vInk.w), 1.);
        }`,
    }))
    mesh.frustumCulled = false
    mesh.renderOrder = 10
    stage.scene.add(mesh)
  }

  start() { this.count = 0 }
  add(x: number, y: number, z: number, size: number, color: THREE.Color, force = 1) {
    if (this.count >= MAX) return
    const o = this.count++ * STRIDE, d = this.data
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size
    // Зеркала и линзы светят слабее окон: в комнате при свечах главный свет тёплый.
    const k = (color.b > color.r ? 0.26 : 0.5) * (size > 0.8 ? 0.6 : 1) * force
    d[o + 4] = color.r * k; d[o + 5] = color.g * k; d[o + 6] = color.b * k; d[o + 7] = (x * 0.37 + z * 0.73 + y) % 1
  }
  /** Пятно света на земле: у ворот, у казны, под домом. `steady`: горит ровно, это знак, а не пламя. */
  pool(x: number, y: number, z: number, size: number, color: THREE.Color, force: number, steady = false) {
    if (this.count >= MAX) return
    const o = this.count++ * STRIDE, d = this.data
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = -size
    d[o + 4] = color.r * force; d[o + 5] = color.g * force; d[o + 6] = color.b * force; d[o + 7] = steady ? 2 : (x * 0.37 + z * 0.73) % 1
  }
  finish() { this.geometry.instanceCount = this.count; this.buffer.needsUpdate = true }
}
