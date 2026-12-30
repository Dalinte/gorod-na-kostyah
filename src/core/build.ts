// Стройка: карты предложений и здания.
import { PRICES, RUN } from '../content/index.ts'
import { roadFixed } from './lesson.ts'
import { idx, landOf, same } from './board.ts'
import { buildingDef, openOf, pieceDef } from './defs.ts'
import { makeOffers, nextOffers } from './offers.ts'
import { rulesNow } from './rules.ts'
import { isStar } from './stars.ts'
import { addDie, type Draft, type Events, type Handler } from './state.ts'
import { changeBoard, detour, pavedAt } from './street.ts'
import type { Building, BuildingId, Cell, Level, Refusal, RunState } from './types.ts'

/** Поставить здание на пустую клетку или на улицу, которая его обойдёт. */
function place(s: Draft, ev: Events, building: Building, side?: 'left' | 'right'): Refusal | void {
  const land = landOf(s.land), at = idx(land, building.cell)
  if (at < 0) return 'needsCell'
  if (land.ground[at] !== 'grass' || s.board.buildings.some((b) => same(b.cell, building.cell))) return 'cellTaken'
  let streets = s.board.streets
  if (pavedAt(s.board, building.cell)) {
    const fixed = roadFixed(s)
    if (fixed) return fixed
    const way = detour(s.land, s.board, building.cell, side)
    if (typeof way === 'string') return way
    streets = streets.map((x) => (x.id === way.street.id ? { ...x, cells: way.cells } : x))
  }
  // Здание можно поставить и на звезду: она погаснет до следующего раунда.
  return changeBoard(s, ev, { ...s.board, streets, pieces: s.board.pieces.filter((p) => !isStar(p) || !same(p.cell, building.cell)), buildings: [...s.board.buildings, building].sort((a, b) => a.id - b.id) })
}

export function raise(s: Draft, ev: Events, id: number, by: number): Refusal | void {
  const b = s.board.buildings.find((x) => x.id === id)
  if (!b) return 'noSuchThing'
  if (b.level >= 3) return 'maxLevel'
  const level = Math.min(3, b.level + by) as Level
  s.board = { ...s.board, buildings: s.board.buildings.map((x) => (x === b ? { ...b, level } : x)) }
  ev.push({ e: 'raised', building: id, level })
}

function takeBuilding(s: Draft, ev: Events, def: BuildingId, level: Level, at: Cell | undefined, side?: 'left' | 'right'): Refusal | void {
  if (!at) return 'needsCell'
  const here = s.board.buildings.find((b) => same(b.cell, at))
  if (here) return here.def === def ? raise(s, ev, here.id, level) : 'cellTaken'
  if (buildingDef(def).rarity !== 'common' && s.board.buildings.some((b) => b.def === def)) return 'onlyOne'
  const building: Building = { id: s.nextId++, def, cell: [at[0], at[1]], level, counters: [] }
  ev.push({ e: 'built', building })
  return place(s, ev, building, side)
}

export const take: Handler<'take'> = (s, c, ev) => {
  if (s.phase !== 'build' || !s.offers) return 'wrongPhase'
  if (s.rewards.length) return 'offerWaiting'
  const offer = s.offers[c.offer]
  if (!offer) return 'noSuchThing'
  let refusal: Refusal | void = undefined
  switch (offer.kind) {
    case 'building': refusal = takeBuilding(s, ev, offer.def, offer.level, c.at, c.side); break
    case 'die': refusal = addDie(s, ev, offer.def, rulesNow(s).trayMax, c.swap); break
    case 'piece':
      s.pieceBox = [...s.pieceBox, pieceDef(offer.def).id]
      ev.push({ e: 'pieceGained', piece: offer.def })
      break
  }
  if (refusal) return refusal
  nextOffers(s, ev, s.picksLeft, c.offer)
}

export const skipOffer: Handler<'skipOffer'> = (s, _c, ev) => {
  if (s.phase !== 'build' || !s.offers || s.lesson) return 'wrongPhase'
  if (s.rewards.length) return 'offerWaiting'
  s.coins += RUN.skipCoins
  ev.push({ e: 'money', coins: RUN.skipCoins, why: 'skip' })
  nextOffers(s, ev, s.picksLeft)
}

/** Сменить карты за монеты учит Меняльный ряд: первый дом, который игрок зажигает в старом городе. */
export const canRefreshOffers = (s: Pick<RunState, 'lesson' | 'unlocked' | 'offers'>) => !s.lesson && !!s.offers && openOf(s.unlocked).features.has('refreshOffers')
export const refreshOffersPrice = (s: { offerRefreshes: number }) => PRICES.refreshOffers + s.offerRefreshes
export const refreshOffers: Handler<'refreshOffers'> = (s, _c, ev) => {
  if (s.phase !== 'build' || !canRefreshOffers(s)) return 'wrongPhase'
  if (s.rewards.length) return 'offerWaiting'
  const price = refreshOffersPrice(s)
  if (s.coins < price) return 'notEnoughCoins'
  s.coins -= price
  s.offerRefreshes++
  s.swapped = [...(s.swapped ?? []), ...s.offers!.map((o) => o.def)]
  s.offers = makeOffers(s)
  ev.push({ e: 'money', coins: -price, why: 'buy' }, { e: 'offered', offers: s.offers, picksLeft: s.picksLeft })
}

export const moveBuilding: Handler<'moveBuilding'> = (s, c, ev) => {
  if (s.phase !== 'build' || s.lesson) return 'wrongPhase'
  const b = s.board.buildings.find((x) => x.id === c.building)
  if (!b || same(b.cell, c.to)) return 'noSuchThing'
  if (s.coins < RUN.moveBuildingCoins) return 'notEnoughCoins'
  s.coins -= RUN.moveBuildingCoins
  s.board = { ...s.board, buildings: s.board.buildings.filter((x) => x !== b) }
  ev.push({ e: 'money', coins: -RUN.moveBuildingCoins, why: 'buy' }, { e: 'moved', building: b.id, from: b.cell, to: c.to })
  return place(s, ev, { ...b, cell: [c.to[0], c.to[1]] }, c.side)
}

export const razeBuilding: Handler<'razeBuilding'> = (s, c, ev) => {
  if (s.phase !== 'build' || s.lesson) return 'wrongPhase'
  const b = s.board.buildings.find((x) => x.id === c.building)
  if (!b) return 'noSuchThing'
  s.board = { ...s.board, buildings: s.board.buildings.filter((x) => x !== b) }
  s.coins += RUN.razeCoins
  if (s.closedBuilding === b.id) s.closedBuilding = null
  ev.push({ e: 'razed', building: b.id, coins: RUN.razeCoins })
}
