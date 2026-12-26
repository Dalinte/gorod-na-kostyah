import type { MountSound } from '../app/contract.ts'
import { onSettings, settings } from '../app/settings.ts'
import { BUILDINGS } from '../content/index.ts'
import type { LaunchEvent } from '../core/types.ts'
import { degree, PENTATONIC, Sound } from './engine.ts'
import { Lute } from './music.ts'

/** Ля в малой октаве. Все звуки запуска настроены в один лад, поэтому любая цепочка звучит складно. */
const ROOT = 220
const tone = (n: number) => degree(ROOT, PENTATONIC, n)

/** Звук слушает приложение и сам ничего не решает: кость по камню, наковальня, стекло, монеты, казна. */
export const mountSound: MountSound = (app) => {
  const s = new Sound(), lute = new Lute(s)
  onSettings((x) => { s.volume('sfx', x.sfx); s.volume('music', x.music * 0.8); lute.on = x.music > 0 })

  const guild = new Map(BUILDINGS.map((b) => [b.id, b.guild ?? 'town']))
  const last = new Map<string, number>()
  /** Толпа кубиков не должна превращаться в шум: один и тот же звук не чаще, чем раз в gap секунд. */
  const free = (name: string, gap: number) => { if (s.now - (last.get(name) ?? -9) < gap) return false; last.set(name, s.now); return true }
  const wide = (cell?: readonly [number, number]) => (cell ? Math.max(-0.7, Math.min(0.7, (cell[0] - 4) / 6)) : 0)

  const clack = (gain: number, at = 0, pan = 0) => s.noise({ freq: 1700 + Math.random() * 1300, q: 2.4, gain, decay: 0.035, at, pan })
  const thud = (freq: number, gain: number, at = 0) => { s.note({ freq, type: 'sine', gain, decay: 0.16, bend: -9, at }); s.noise({ freq: 260, q: 0.8, gain: gain * 0.7, decay: 0.09, at, type: 'lowpass' }) }
  const coin = (at = 0, gain = 0.13) => { s.note({ freq: 1318, type: 'square', gain: gain * 0.4, decay: 0.07, at }); s.note({ freq: 1760, type: 'triangle', gain, decay: 0.34, partial: 12, at: at + 0.06 }) }

  let chain = new Map<number, number>(), arrived = 0
  const strike: Record<string, (note: number, gain: number, pan: number) => void> = {
    smith: (n, g, pan) => { s.note({ freq: tone(n) * 2, type: 'triangle', gain: g, decay: 0.32, partial: 17, pan }); s.noise({ freq: 5200, q: 1.5, gain: g * 0.6, decay: 0.03, pan }) },
    mirror: (n, g, pan) => s.note({ freq: tone(n) * 4, type: 'sine', gain: g * 0.8, attack: 0.012, decay: 0.55, partial: 19, pan }),
    cheat: (n, g, pan) => { s.noise({ freq: 3600, q: 0.9, gain: g * 0.8, decay: 0.045, type: 'highpass', pan }); s.note({ freq: tone(n) * 2, type: 'sawtooth', gain: g * 0.3, decay: 0.12, pan }) },
    road: (n, g, pan) => { s.note({ freq: tone(n), type: 'triangle', gain: g * 1.2, decay: 0.13, pan }); s.noise({ freq: 700, q: 3, gain: g, decay: 0.05, pan }) },
    town: (n, g, pan) => s.note({ freq: tone(n) * 2, type: 'triangle', gain: g * 0.9, decay: 0.22, partial: 12, pan }),
  }

  const beat = (e: LaunchEvent) => {
    switch (e.e) {
      case 'depart':
        if (e.t === 0) { chain = new Map(); arrived = 0 }
        thud(120, 0.22); break
      case 'move': if (free('move', 0.045)) clack(0.055, 0, wide(e.to)); break
      case 'act': {
        const n = (chain.get(e.runner) ?? 0) + 1
        chain.set(e.runner, n)
        const def = app.run?.board.buildings.find((b) => b.id === e.building)?.def, kind = guild.get(def ?? '') ?? 'town'
        if (free('act' + kind, 0.05)) (strike[kind] ?? strike.town!)(Math.min(12, n), e.again ? 0.07 : 0.11, wide(e.cell))
        break
      }
      case 'twin': if (free('twin', 0.06)) { s.note({ freq: tone(7) * 2, type: 'sine', gain: 0.08, decay: 0.3, bend: 7 }); s.note({ freq: tone(9) * 2, type: 'sine', gain: 0.07, decay: 0.34, at: 0.07 }) } break
      case 'face': if (free('face', 0.05)) { clack(0.1); clack(0.08, 0.05) } break
      case 'range': if (e.to > e.from && free('range', 0.08)) s.note({ freq: 330, type: 'sine', gain: 0.09, decay: 0.2, bend: 12 }); break
      case 'jump': s.note({ freq: 260, type: 'triangle', gain: 0.13, decay: 0.26, bend: 10 }); break
      case 'wild': for (const k of [5, 7, 9, 11]) s.note({ freq: tone(k) * 2, gain: 0.06, decay: 0.2, at: (k - 5) * 0.03 }); break
      case 'engrave': s.noise({ freq: 6400, q: 6, gain: 0.12, decay: 0.12 }); s.note({ freq: tone(10) * 2, gain: 0.08, decay: 0.5, partial: 17 }); break
      case 'coins': if (free('coin', 0.05)) coin(); break
      case 'stones': thud(210, 0.12); break
      case 'burn': s.noise({ freq: 900, q: 0.5, gain: 0.16, decay: 0.5, type: 'lowpass' }); break
      case 'break': s.noise({ freq: 3400, q: 0.7, gain: 0.26, decay: 0.32, type: 'highpass' }); for (let i = 0; i < 5; i++) s.note({ freq: 1800 + Math.random() * 2600, type: 'sine', gain: 0.05, decay: 0.2, at: i * 0.035 }); break
      case 'stall': s.note({ freq: 170, type: 'triangle', gain: 0.18, decay: 0.42, bend: -10 }); break
      case 'arrive': if (free('arrive', 0.04)) { s.note({ freq: tone(Math.min(16, arrived)) * 2, gain: 0.14, decay: 0.42, partial: 12 }); thud(150, 0.08) } arrived++; break
      case 'combo': for (const k of [0, 2, 4]) s.note({ freq: tone(k + 5), gain: 0.13, decay: 0.7, partial: 12, at: k * 0.035 }); break
      case 'scoreStep': s.note({ freq: tone(8 + (chain.size % 5)) * 2, gain: 0.12, decay: 0.3, partial: 7 }); s.noise({ freq: 4200, q: 4, gain: 0.05, decay: 0.05 }); break
      case 'total': {
        thud(74, 0.5)
        for (const k of [0, 2, 3, 5]) s.note({ freq: tone(k), gain: 0.15, decay: 1.2, partial: 12, at: 0.03 + k * 0.02 })
        const share = Math.min(1, e.total / Math.max(1, e.tribute))
        for (let i = 0; i < Math.round(share * 9); i++) coin(0.12 + i * 0.055, 0.08)
        break
      }
      default: break
    }
  }
  app.on('beat', ({ event, skipped }) => { if (!skipped || event.e === 'total') beat(event) })

  app.on('city', (e) => {
    switch (e.e) {
      case 'rolled': { const n = Math.max(1, e.rerolled.length || e.dice.length); for (let i = 0; i < n * 3; i++) clack(0.16 * (1 - i / (n * 4)), 0.18 + Math.random() * 0.42, Math.random() - 0.5); thud(140, 0.14, 0.22); break }
      case 'built': case 'moved': thud(96, 0.34, 0.3); clack(0.12, 0.34); clack(0.1, 0.42); break
      case 'raised': thud(96, 0.3, 0.1); for (const k of [5, 7, 9]) s.note({ freq: tone(k) * 2, gain: 0.1, decay: 0.4, partial: 12, at: 0.14 + (k - 5) * 0.05 }); break
      case 'razed': s.noise({ freq: 500, q: 0.6, gain: 0.3, decay: 0.4, type: 'lowpass' }); break
      case 'paved': case 'streetGone': for (let i = 0; i < 4; i++) thud(230 + i * 22, 0.1, i * 0.06); break
      case 'pieceLaid': case 'pieceBack': thud(180, 0.2); clack(0.1, 0.03); break
      case 'dieGained': for (let i = 0; i < 4; i++) clack(0.14, i * 0.07); break
      case 'amuletHung': for (let i = 0; i < 4; i++) s.note({ freq: 2100 + i * 310, type: 'sine', gain: 0.05, decay: 0.3, partial: 7, at: i * 0.05 }); break
      case 'decree': thud(110, 0.34); s.note({ freq: tone(7), gain: 0.12, decay: 0.6, partial: 12, at: 0.08 }); break
      case 'money': if (e.coins) coin(); break
      case 'roundWon': [0, 2, 4, 5, 7].forEach((k, i) => s.note({ freq: tone(k + 2) * 2, gain: 0.13, decay: 0.5, partial: 12, at: i * 0.09 })); break
      case 'runWon': [0, 2, 4, 5, 4, 5, 7, 9].forEach((k, i) => s.note({ freq: tone(k + 2) * 2, gain: 0.15, decay: 0.8, partial: 12, at: i * 0.13 })); break
      case 'runLost': [5, 4, 2, 0].forEach((k, i) => s.note({ freq: tone(k), type: 'triangle', gain: 0.16, decay: 0.9, at: i * 0.22 })); break
      default: break
    }
  })
  app.on('refused', () => { s.note({ freq: 150, type: 'square', gain: 0.05, decay: 0.09 }); s.note({ freq: 126, type: 'square', gain: 0.05, decay: 0.12, at: 0.09 }) })
  let lit = app.profile.lit.length
  app.on('profile', (p) => { if (p.lit.length > lit) for (const k of [3, 5, 7, 10]) s.note({ freq: tone(k) * 2, type: 'sine', gain: 0.1, attack: 0.02, decay: 0.9, partial: 12, at: (k - 3) * 0.07 }); lit = p.lit.length })
  addEventListener('pointerdown', (e) => { if (settings.sfx > 0 && (e.target as Element | null)?.closest?.('button:not(:disabled),[role=button]')) { s.noise({ freq: 900, q: 2.5, gain: 0.1, decay: 0.03 }); s.note({ freq: 300, type: 'sine', gain: 0.05, decay: 0.05 }) } })
}
