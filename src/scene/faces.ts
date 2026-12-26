import { BUILDINGS } from '../content/index.ts'
import type { Burst } from './fx.ts'

/**
 * Чем здание отвечает кубику. Не пятьдесят отдельных эффектов, а по одному характеру на семейство:
 * кузнецы сыплют искрами, зеркальщики бликуют, шулеры швыряют карты, дорожники поднимают пыль, торговцы звенят монетами.
 */
export const SPARKS: Burst = { shape: 'spark', mode: 'streak', colors: ['#ffd27a', '#ff9a3c', '#fff2c0'], light: 1, size: 0.085, grow: 0.35, life: 0.5, speed: 2.7, spread: 0.72, gravity: 6, drag: 1.1, stretch: 0.42 }
export const EMBERS: Burst = { shape: 'glow', colors: ['#ff7a20', '#ffb84a'], light: 1, size: 0.1, grow: 0.25, life: 0.85, speed: 0.9, spread: 0.7, gravity: -0.7, drag: 1.6, around: 0.1 }
export const FIRE: Burst = { shape: 'flame', colors: ['#ff7a20', '#ffa83a', '#ffd978'], light: 0.9, size: 0.24, grow: 0.3, life: 0.38, speed: 0.6, spread: 0.35, gravity: -1.4, around: 0.08, spin: 0.6 }
export const GLINT: Burst = { shape: 'glint', colors: ['#e6f8ff', '#bfe6ff', '#ffffff'], light: 1, size: 0.34, grow: 0.4, life: 0.42, speed: 0.4, spread: 1, around: 0.2, spin: 1.4 }
export const FLASHES: Burst = { shape: 'spark', mode: 'streak', colors: ['#d4f2ff', '#8fd0f0', '#ffffff'], light: 1, size: 0.09, grow: 0.2, life: 0.32, speed: 2.4, spread: 1, drag: 3, stretch: 0.5 }
export const CARDS: Burst = { shape: 'card', mode: 'tumble', colors: ['#fff6e0', '#ffe9c4', '#f0dcff'], size: 0.2, life: 1, speed: 2, spread: 0.6, gravity: 3, drag: 1.7, spin: 8 }
export const CONFETTI: Burst = { shape: 'bit', mode: 'tumble', colors: ['#b98ae8', '#ffcf4a', '#ff6a5a', '#62d6c4', '#fff0c8'], size: 0.11, life: 1.1, speed: 2.3, spread: 0.75, gravity: 2.6, drag: 1.9, spin: 12 }
export const DUST: Burst = { shape: 'smoke', colors: ['#d6c39c', '#bda77f'], alpha: 0.5, size: 0.17, grow: 2.3, life: 0.6, speed: 0.75, spread: 1, gravity: -0.1, drag: 3, around: 0.08, spin: 1 }
export const PEBBLES: Burst = { shape: 'stone', colors: ['#c2baab', '#a19889', '#d8d0c0'], size: 0.075, life: 0.75, speed: 1.9, spread: 0.6, gravity: 8, spin: 9 }
export const COINS: Burst = { shape: 'coin', mode: 'tumble', colors: ['#ffd257', '#f4bd42', '#ffe690'], size: 0.15, life: 0.95, speed: 2.5, spread: 0.36, gravity: 7, spin: 9 }
export const PETALS: Burst = { shape: 'petal', mode: 'tumble', colors: ['#ffb3cf', '#ff8fb8', '#ffe3ee', '#bfe07a'], size: 0.12, life: 1.2, speed: 1.5, spread: 0.9, gravity: 1.2, drag: 1.7, spin: 5 }
export const MOTES: Burst = { shape: 'glow', colors: ['#ffe9b0', '#ffd27a'], light: 1, size: 0.13, grow: 0.3, life: 0.8, speed: 1.1, spread: 0.8, gravity: -0.6, drag: 2, around: 0.18 }
export const BEAM: Burst = { shape: 'beam', mode: 'pillar', colors: ['#ffe39a'], light: 1, size: 0.72, grow: 1.12, life: 0.6, alpha: 0.75, rise: 0.12 }
export const DROPS: Burst = { shape: 'drop', colors: ['#9fdcf2', '#d8f4ff'], size: 0.075, life: 0.6, speed: 2.1, spread: 0.55, gravity: 7 }
export const STEAM: Burst = { shape: 'smoke', colors: ['#ffffff', '#e8f0f4'], alpha: 0.55, size: 0.22, grow: 2.4, life: 0.85, speed: 0.9, spread: 0.45, gravity: -0.6, drag: 1.7, around: 0.1, spin: 1 }
export const SOUND: Burst = { shape: 'ring', colors: ['#ffe2a0'], light: 1, size: 0.34, grow: 3.4, life: 0.42, alpha: 0.8, rise: 0.02 }
export const PAINTS: Burst = { shape: 'drop', colors: ['#e0458a', '#4a7fd8', '#ffcf3a', '#5cc47a'], size: 0.11, life: 0.75, speed: 2.1, spread: 0.7, gravity: 6 }
export const SHARDS: Burst = { shape: 'shard', mode: 'tumble', colors: ['#ffc05a', '#ffe2a8', '#fff6e0', '#f0932b'], light: 0.35, size: 0.16, life: 0.9, speed: 2.8, spread: 0.85, gravity: 7.5, spin: 10 }
export const GLASS: Burst = { ...SHARDS, colors: ['#8fe0c8', '#d8fff2', '#ffffff'], size: 0.11, life: 0.7 }
/** Щепки: кубик стал деревянным. */
export const CHIPS: Burst = { ...SHARDS, colors: ['#c98a4a', '#8a5a2c', '#e6b478'], size: 0.1, life: 0.6 }
export const WISPS: Burst = { shape: 'smoke', colors: ['#8fe0a8', '#c8ffd8'], light: 0.8, alpha: 0.5, size: 0.18, grow: 2, life: 0.9, speed: 0.7, spread: 0.6, gravity: -0.7, drag: 1.5, around: 0.12 }
export const SMOKE: Burst = { shape: 'smoke', colors: ['#6a625c', '#4c4540'], alpha: 0.55, size: 0.2, grow: 2.6, life: 1, speed: 0.6, spread: 0.6, gravity: -0.5, drag: 1.6, around: 0.08, spin: 1 }
export const STARS: Burst = { shape: 'star', colors: ['#ffd84a', '#ff7ab8', '#8fe0ff', '#b98aff'], light: 0.7, size: 0.2, grow: 0.5, life: 0.75, speed: 1.9, spread: 1, drag: 2.4, spin: 6 }
/** Кольцо по земле: приземление, удар, волна. */
export const WAVE: Burst = { shape: 'ring', mode: 'flat', colors: ['#ffe2a8'], light: 1, size: 0.5, grow: 3, life: 0.4, alpha: 0.7, rise: 0.02 }
export const FLASH: Burst = { shape: 'glow', colors: ['#ffe9b0'], light: 1, size: 0.8, grow: 1.5, life: 0.2, rise: 0.01, alpha: 0.7 }

export interface Face {
  /** Цвет вспышки самого здания и прибавки над ним. */
  tone: string
  /** Что вылетает и сколько штук. */
  throws: readonly (readonly [Burst, number])[]
  /** Что взлетает у самого кубика. */
  touch?: readonly [Burst, number]
}

const FACES = {
  fire: { tone: '#ff9a4a', throws: [[SPARKS, 11], [EMBERS, 4], [FIRE, 2]], touch: [SPARKS, 5] },
  mirror: { tone: '#a8e2ff', throws: [[GLINT, 3], [FLASHES, 7]], touch: [GLINT, 1] },
  cards: { tone: '#d8a8ff', throws: [[CARDS, 3], [CONFETTI, 8]] },
  dust: { tone: '#ffd890', throws: [[DUST, 4], [PEBBLES, 7]], touch: [DUST, 2] },
  coins: { tone: '#ffd860', throws: [[COINS, 5], [MOTES, 3]] },
  petals: { tone: '#ffc8dc', throws: [[PETALS, 10]] },
  light: { tone: '#ffe2a0', throws: [[MOTES, 9]], touch: [MOTES, 3] },
  grace: { tone: '#fff0c0', throws: [[BEAM, 1], [MOTES, 8]] },
  water: { tone: '#a8e4f8', throws: [[DROPS, 11], [STEAM, 1]] },
  steam: { tone: '#e8f4ff', throws: [[STEAM, 5], [SPARKS, 4]] },
  sound: { tone: '#ffe0a0', throws: [[SOUND, 1], [MOTES, 3]] },
  show: { tone: '#ffb0a0', throws: [[STARS, 3], [CONFETTI, 7]] },
  paint: { tone: '#ffa0d0', throws: [[PAINTS, 10]] },
  glass: { tone: '#a8f4dc', throws: [[GLASS, 7], [GLINT, 2]] },
  wisps: { tone: '#a8ffc8', throws: [[WISPS, 5]] },
} satisfies Record<string, Face>

/** Здания, чья черта сильнее их семейства. */
const OWN: Record<string, keyof typeof FACES> = {
  garden: 'petals', chapel: 'grace', mill: 'water', fountain: 'water', quench: 'steam', belfry: 'sound', echo: 'sound', post: 'sound', theatre: 'show', jester: 'show', inn: 'light', arch: 'light', pawnshop: 'coins',
  candleshop: 'light', altar: 'fire', vespers: 'sound', chandelier: 'mirror', rainbowHouse: 'show', kaleidoscope: 'show', annealer: 'fire', glassworks: 'fire', bellows: 'steam',
}
const BY_GUILD: Record<string, keyof typeof FACES> = { smith: 'fire', mirror: 'mirror', cheat: 'cards', road: 'dust', painter: 'paint', monk: 'grace', glass: 'glass', grave: 'wisps' }

const known = new Map<string, Face>()
export function faceOf(def: string): Face {
  let face = known.get(def)
  if (!face) {
    const b = BUILDINGS.find((x) => x.id === def), name = OWN[def] ?? (b?.tags?.includes('trade') ? 'coins' : b?.tags?.includes('fire') ? 'fire' : BY_GUILD[b?.guild ?? '']) ?? 'light'
    known.set(def, (face = FACES[name]))
  }
  return face
}

/** Где у здания его главная черта: оттуда летят искры и туда смотрит глаз. Остальным хватает середины фасада. */
export const HEARTS: Record<string, readonly [number, number, number]> = {
  forge: [0.02, 0.46, 0.3], furnace: [0, 0.3, 0.42], bakery: [-0.1, 0.24, 0.42], hammer: [0.27, 0.32, 0.26], brander: [0, 0.36, 0.3], blast: [0, 0.4, 0.4],
  grinder: [0.2, 0.5, 0.25], mirrorshop: [0, 0.42, 0.36], crooked: [0.26, 0.3, 0.36], optician: [0, 0.42, 0.36], quench: [0, 0.95, 0.05], fountain: [0, 0.72, 0.1], mill: [0.13, 0.4, 0.34], belfry: [0, 0.86, 0.2], echo: [0.02, 0.82, 0.28],
  chapel: [0, 0.03, 0.1], market: [0, 0.3, 0.4], mint: [0, 0.4, 0.42], pawnshop: [0, 0.5, 0.36], theatre: [0, 0.7, 0.3], gambling: [0, 0.5, 0.36], jester: [0, 0.8, 0.15],
}
/** Трубы: отсюда вьётся дым. Второе число это густота, третье цвет. */
export const CHIMNEYS: Record<string, readonly (readonly [number, number, number, ('smoke' | 'steam' | 'ember')?])[]> = {
  mill: [[-0.33, 0.86, -0.28]], bakery: [[-0.17, 0.9, 0.1, 'ember']], forge: [[-0.24, 1.04, -0.28, 'ember']], mirrorshop: [[0.3, 0.86, -0.3]], twinhouse: [[-0.33, 0.92, -0.22], [0.33, 0.92, -0.22]], portraitist: [[0.28, 0.92, -0.28]],
  crooked: [[0.19, 1.18, -0.24]], pawnshop: [[0.15, 1.12, -0.28]], inn: [[0.23, 1.24, -0.25]], factory: [[-0.2, 1.17, -0.2], [0.2, 1.17, -0.2]], furnace: [[0, 1.12, 0, 'ember']], blast: [[0, 1.26, 0, 'ember']], quench: [[0, 1.18, 0, 'steam']],
  glassworks: [[-0.3, 0.84, -0.3, 'ember']], annealer: [[0.26, 0.72, -0.26, 'ember']], gravedigger: [[0.02, 0.82, -0.24]], candleshop: [[0.1, 1.1, 0.1]],
}
