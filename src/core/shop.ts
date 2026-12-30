// Лавка после раунда: полки, мастера, амулеты, награды и развилка.
import { COMBOS, COUNTER, DICE, LANDS, PRICES, ROAD_LEVELS, ROADS, RUN, SERVICES } from '../content/index.ts'
import { raise, refreshOffersPrice } from './build.ts'
import { sizeOf } from './combos.ts'
import { amuletDef, amuletEffects, buildingDef, compiled, dieDef, openOf, roadDef } from './defs.ts'
import { lessonRound } from './lesson.ts'
import { meet, newTo, newcomer, others, pickAmulets, pickDice, pickWares, tells, type Swapped } from './offers.ts'
import { fitOf, roomy, STRANGER } from './props.ts'
import { chance, weighted } from './rng.ts'
import { giveReward, paySpared, roundsIn, settleRewards, startRound } from './round.ts'
import { hooksFull, rulesNow, rulesOf } from './rules.ts'
import { addDie, isTrialRound, roundIsWon, type Draft, type Events, type Handler } from './state.ts'
import type { AmuletId, Face, Refusal, RoadLevel, RunState, ServiceId, ShopItem } from './types.ts'

// ───────── Деньги после раунда ─────────

/** «После раунда» у амулетов и зданий: монеты и заряд. */
function roundEnd(s: Draft, ev: Events) {
  const give = (coins: number) => {
    s.coins += coins
    if (coins) ev.push({ e: 'money', coins, why: 'amulet' })
  }
  const count = (per: string, charge: number) =>
    per === 'coins' ? s.coins : per === 'charge' ? charge : per === 'buildings' ? s.board.buildings.length : 0
  const run = (effects: ReturnType<typeof compiled>, charge: number): number => {
    for (const e of effects.on.roundEnd ?? []) for (const a of e.actions) {
      const n = typeof a.amount === 'number' ? a.amount
        : Math.floor(Math.min(a.amount.max, a.amount.base + Math.floor(count(a.amount.per, charge) / a.amount.each) * a.amount.times))
      if (a.op === 'coins') give(n)
      if (a.op === 'charge') charge += n
      if (a.op === 'discharge') charge = 0
    }
    return charge
  }
  s.amulets = s.amulets.map((a) => {
    const charge = run(amuletEffects(a), a.charge)
    return charge === a.charge ? a : { ...a, charge }
  })
  for (const b of s.board.buildings) run(compiled(buildingDef(b.def), b.level), 0)
}

/** Прибавка к правилу до конца забега: клетки, места в лотке. */
function moreRule(s: Draft, ev: Events, rule: 'range' | 'trayMax', add: number) {
  if (!add) return
  s.extraRules = { ...s.extraRules, [rule]: (s.extraRules[rule] ?? 0) + add }
  ev.push({ e: 'ruleGained', rule, to: rulesNow(s)[rule] })
}

export const openShop: Handler<'openShop'> = (s, _c, ev) => {
  if (s.phase !== 'build' || !roundIsWon(s)) return 'wrongPhase'
  if (s.offers || s.rewards.length) return 'offerWaiting'
  const lesson = lessonRound(s), shelf = lesson?.shop
  if (lesson && !shelf) return startRound(s, ev, s.round + 1, null)
  const rules = rulesNow(s)
  s.phase = 'shop'
  s.coins += rules.roundCoins
  ev.push({ e: 'money', coins: rules.roundCoins, why: 'round' })
  // У сохранений, где раунд выигран до обновления игры, эта плата ещё впереди.
  paySpared(s, ev)
  delete s.spared
  moreRule(s, ev, 'range', rules.roundRange)
  roundEnd(s, ev)

  const reward = s.road ? roadDef(s.road).reward : {}
  if (reward.coins) {
    s.coins += reward.coins
    ev.push({ e: 'money', coins: reward.coins, why: 'road' })
  }
  moreRule(s, ev, 'range', reward.range ?? 0)
  if (reward.dice) giveReward(s, ev, { kind: 'die', options: pickDice(s, s.rng.shop, reward.dice), why: 'road' })
  if (reward.amulets) giveReward(s, ev, { kind: 'amulet', options: pickAmulets(s, s.rng.shop, reward.amulets), why: 'road' })
  for (let i = 0; i < (reward.upgrade ?? 0); i++) giveReward(s, ev, { kind: 'upgrade', why: 'road' })
  if (isTrialRound(s.round) && !lesson) giveReward(s, ev, { kind: 'amulet', options: pickAmulets(s, s.rng.shop, 3), why: 'trial' })

  s.shop = { items: shelf ? wares(s, shelf) : makeShelves(s), servicesUsed: [], services: lesson ? [] : mastersFor(s), refreshPrice: refreshPrice(s, 0), refreshes: 0 }
  // Новичок знакомится с Зодчим в первой же лавке, и до следующего броска новому больше не место.
  if (!lesson && newcomer(s) && s.round === 1) tells(s)
  ev.push({ e: 'shopOpened', shop: s.shop })
}

/** Прибавка клеток нужна Дорожникам: остальным Каменотёс и награда «2 клетки» приходят реже. */
const longRoad = (s: RunState) => (s.guilds.includes('road') ? 1 : STRANGER)

/** Кто сегодня за прилавком. Мастера, которому сейчас нечего делать, не зовём. В первом своём городе приходит один Зодчий: за раз одно новое. */
function mastersFor(s: Draft): ServiceId[] {
  if (s.land === LANDS[0]!.id) return COUNTER.first.slice(0, newcomer(s) ? 1 : s.round)
  const rules = rulesNow(s), idle: Partial<Record<ServiceId, boolean>> = { mason: roomy(s), architect: s.board.buildings.every((b) => b.level > 2), joiner: rules.trayMax >= RUN.trayLimit, buyer: s.dice.length <= RUN.minDice }
  const out: ServiceId[] = []
  while (out.length < COUNTER.seats) {
    const left = (Object.keys(COUNTER.weight) as ServiceId[]).filter((id) => !idle[id] && !out.includes(id))
    if (!left.length) break
    out.push(weighted(s.rng.shop, left, (id) => (COUNTER.weight[id] ?? 0) * (id === 'mason' ? longRoad(s) : 1)))
  }
  return out
}

const refreshPrice = (s: Draft, times: number) => {
  const rules = rulesNow(s), paid = times - rules.freeRefreshes
  return paid < 0 ? 0 : PRICES.refreshShop + paid + rules.shopPrice
}

/** Полка урока: только амулеты, которые он назвал. */
function wares(s: Draft, shelf: readonly AmuletId[]): ShopItem[] {
  const fresh = newTo(s), items = shelf.map((def): ShopItem => ({ kind: 'amulet', def, price: PRICES.amulet[amuletDef(def).rarity], sold: false, ...fresh(def) }))
  meet(s, shelf)
  return items
}

/**
 * На полке два амулета и ещё одна вещь: кубик или улучшение комбинации. `gone`: что игрок с неё уже сменил за монеты.
 * Места заняты: новый амулет один, на обмен, а рядом и кубик, и улучшение. Амулет уже куплен: их на новой полке нет совсем, второго лавка не продаст.
 * В первом своём городе на полке всё знакомое: в первой лавке новое Зодчий, а сразу за второй начинается первое испытание. Свитков там нет, до них ещё дойдёт.
 */
function makeShelves(s: Draft, gone?: Swapped): ShopItem[] {
  const r = s.rng.shop, rules = rulesNow(s), up = rules.shopPrice, open = openOf(s.unlocked).combos
  const waiting = s.rewards.flatMap((x) => (x.kind === 'amulet' ? x.options : [])), count = s.shop?.hung ? 0 : hooksFull(s) ? 1 : rules.shopAmulets, both = count < rules.shopAmulets
  // Новичок, который собирал раунды с первого хода, особых кубиков ещё не видел: тогда их нет и на полке.
  const first = newcomer(s), early = first && !DICE.some((d) => d.id !== 'bone' && s.known!.includes(d.id)), withDie = (chance(r, 0.5) || both || first) && !early, { amulets, dice: kinds } = pickWares(s, r, count, waiting, withDie, gone, first), fresh = newTo(s)
  const items: ShopItem[] = [
    ...amulets.map((def): ShopItem => ({ kind: 'amulet', def, price: PRICES.amulet[amuletDef(def).rarity] + up, sold: false, ...fresh(def) })),
    ...kinds.map((def): ShopItem => ({ kind: 'die', def, price: PRICES.die[dieDef(def).rarity] + up, sold: false, ...fresh(def) })),
  ]
  meet(s, [...amulets, ...kinds])
  if (early || (kinds.length && !both)) return items
  // Комбинацию, на которую не хватит кубиков, лавка не улучшает и не называет.
  const dice = s.dice.reduce((n, d) => n + (d.kind === 'double' ? 2 : 1), 0), within = COMBOS.filter((c) => open.has(c.id) && c.up > 0 && sizeOf(c) <= dice)
  const fit = fitOf(s)
  items.push({ kind: 'decree', combo: weighted(r, others(gone, [within]), (c) => fit(c.id)).id, price: PRICES.decree + up, sold: false })
  return items
}

// ───────── Покупки ─────────

/** Лавка открыта и наград никто не ждёт. */
const shopReady = (s: Draft): Refusal | null => (s.phase !== 'shop' || !s.shop ? 'wrongPhase' : s.rewards.length ? 'offerWaiting' : null)
const pay = (s: Draft, ev: Events, price: number) => {
  s.coins -= price
  if (price) ev.push({ e: 'money', coins: -price, why: 'buy' })
}

/** Повесить амулет. Свободных мест нет: он занимает место `index`, а прежний уходит насовсем. */
function hang(s: Draft, ev: Events, id: string, index?: number): Refusal | void {
  const amulet = { id, charge: 0 }
  if (!hooksFull(s)) {
    s.amulets = [...s.amulets, amulet]
    ev.push({ e: 'amuletHung', index: s.amulets.length - 1, amulet })
    return
  }
  if (index === undefined) return 'noHooks'
  const old = s.amulets[index]
  if (!old) return 'noSuchThing'
  s.amulets = s.amulets.map((a) => (a === old ? amulet : a))
  s.dropped = [...(s.dropped ?? []), old.id]
  ev.push({ e: 'amuletHung', index, amulet, instead: old.id })
}

export const buy: Handler<'buy'> = (s, c, ev) => {
  const wait = shopReady(s)
  if (wait) return wait
  const item = s.shop!.items[c.item]
  if (!item || item.sold) return 'noSuchThing'
  if (item.kind === 'amulet' && s.shop!.hung) return 'oneAmulet'
  if (s.coins < item.price) return 'notEnoughCoins'
  pay(s, ev, item.price)
  s.shop = { ...s.shop!, items: s.shop!.items.map((x) => (x === item ? { ...item, sold: true } : x)), ...(item.kind === 'amulet' ? { hung: true } : {}) }
  if (item.kind === 'amulet') return hang(s, ev, item.def, c.amulet)
  if (item.kind === 'die') return addDie(s, ev, item.def, rulesNow(s).trayMax, c.swap)
  const level = (s.comboLevels[item.combo] ?? 0) + 1
  s.comboLevels = { ...s.comboLevels, [item.combo]: level }
  ev.push({ e: 'decree', combo: item.combo, level })
}

export const refreshShop: Handler<'refreshShop'> = (s, _c, ev) => {
  const wait = s.lesson ? 'wrongPhase' : shopReady(s)
  if (wait) return wait
  const shop = s.shop!, times = (shop.refreshes ?? 0) + 1
  if (s.coins < shop.refreshPrice) return 'notEnoughCoins'
  pay(s, ev, shop.refreshPrice)
  const swapped = [...(shop.swapped ?? []), ...shop.items.map((x) => (x.kind === 'decree' ? x.combo : x.def))]
  s.shop = { ...shop, items: makeShelves(s, { ids: swapped, shown: shop.items.length }), swapped, refreshes: times, refreshPrice: refreshPrice(s, times) }
  ev.push({ e: 'shopOpened', shop: s.shop })
}

function servicePrice(s: RunState, id: ServiceId, building?: number): number {
  const def = SERVICES[id], up = def.priceUp ?? 0
  if (id === 'buyer') return 0
  const level = s.board.buildings.find((b) => b.id === building)?.level ?? 1
  const times = id === 'architect' ? level - 1 : s.servicesDone?.[id] ?? 0
  return def.price + up * times + rulesNow(s).shopPrice
}

export const service: Handler<'service'> = (s, c, ev) => {
  const wait = s.lesson ? 'wrongPhase' : shopReady(s)
  if (wait) return wait
  const shop = s.shop!, id = c.service, def = SERVICES[id]
  if (!def) return 'noSuchThing'
  if (shop.servicesUsed.includes(id)) return 'alreadyUsed'
  if (shop.services && !shop.services.includes(id)) return 'noSuchThing'
  const price = servicePrice(s, id, c.building)
  if (s.coins < price) return 'notEnoughCoins'
  const amount = def.amount ?? 0
  pay(s, ev, price)
  let refusal: Refusal | void = undefined
  switch (id) {
    case 'architect': refusal = raise(s, ev, c.building ?? -1, 1); break
    case 'engraver': refusal = engrave(s, ev, c, amount); break
    case 'mason': moreRule(s, ev, 'range', amount); break
    case 'joiner':
      if (rulesNow(s).trayMax >= RUN.trayLimit) return 'wrongPhase'
      moreRule(s, ev, 'trayMax', amount)
      break
    case 'buyer': {
      if (!s.dice.some((d) => d.id === c.die)) return 'noSuchThing'
      // Последние кубики не купит: лоток тут же пополнился бы костяными, и монеты вышли бы даром.
      if (s.dice.length <= RUN.minDice) return 'wrongPhase'
      s.dice = s.dice.filter((d) => d.id !== c.die)
      s.sample = s.sample.filter((q) => q.die !== c.die)
      s.coins += amount
      ev.push({ e: 'dieSold', die: c.die!, coins: amount })
      break
    }
  }
  if (refusal) return refusal
  s.shop = { ...shop, servicesUsed: [...shop.servicesUsed, id] }
  s.servicesDone = { ...s.servicesDone, [id]: (s.servicesDone?.[id] ?? 0) + 1 }
}

function engrave(s: Draft, ev: Events, c: Parameters<typeof service>[1], amount: number): Refusal | void {
  const die = s.dice.find((d) => d.id === c.die), was = die?.faces[c.face ?? -1], how = c.engrave
  if (!die || !was || !how) return 'noSuchThing'
  let to: Face
  if ('pips' in how) {
    if (!Number.isInteger(how.pips) || how.pips < 1 || how.pips > 6 || how.pips === was.pips) return 'noSuchThing'
    to = { ...was, pips: how.pips }
  } else if ('gold' in how) {
    if (!openOf(s.unlocked).features.has('engraveGold') || was.gold) return 'noSuchThing'
    to = { ...was, gold: true }
  } else to = { ...was, engraved: was.engraved + amount }
  s.dice = s.dice.map((d) => (d === die ? { ...d, faces: d.faces.map((f) => (f === was ? to : f)) } : d))
  ev.push({ e: 'faceChanged', die: die.id, face: c.face!, to })
}

// ───────── Дальше по дороге ─────────

export const leaveShop: Handler<'leaveShop'> = (s, _c, ev) => {
  const wait = shopReady(s)
  if (wait) return wait
  const next = s.round + 1
  s.shop = null
  // Развилки бывают со второй земли и только перед обычным раундом.
  if (s.land === LANDS[0]!.id || isTrialRound(next) || next > roundsIn(s)) return startRound(s, ev, next, null)
  // Улучшать почти нечего или клеток и так с лихвой: такую награду не предлагаем.
  const grown = s.board.buildings.filter((b) => b.level < 3).length < 3, far = roomy(s)
  const roads = (Object.keys(ROAD_LEVELS) as RoadLevel[]).map((level) => weighted(s.rng.roads, ROADS.filter((x) => x.level === level && !(grown && x.reward.upgrade) && !(far && x.reward.range)), (x) => x.weight * (x.reward.range ? longRoad(s) : 1)).id)
  s.phase = 'roads'
  s.roads = roads
  ev.push({ e: 'roadsShown', roads })
}

export const chooseRoad: Handler<'chooseRoad'> = (s, c, ev) => {
  if (s.phase !== 'roads' || !s.roads) return 'wrongPhase'
  const road = s.roads[c.index]
  if (!road) return 'noSuchThing'
  startRound(s, ev, s.round + 1, road)
}

export const takeReward: Handler<'takeReward'> = (s, c, ev) => {
  const reward = s.rewards[0]
  if (!reward) return 'wrongPhase'
  if (reward.kind === 'upgrade') {
    if (c.building !== undefined) {
      const refusal = raise(s, ev, c.building, 1)
      if (refusal) return refusal
    }
  } else if (reward.kind === 'amulet' && hooksFull(s)) {
    // Новому амулету места нет: вместо него игрок улучшает один из своих.
    if (c.option !== undefined) return 'noHooks'
    if (c.amulet !== undefined) {
      const refusal = polish(s, ev, c.amulet)
      if (refusal) return refusal
    }
  } else if (c.amulet !== undefined) return 'noSuchThing'
  else if (c.option !== undefined) {
    const id = reward.options[c.option]
    if (!id) return 'noSuchThing'
    // Кубик в начале забега ложится вместо костяного.
    const start = s.stats.launches === 0
    const swap = c.swap ?? (start ? s.dice.find((d) => d.kind === 'bone')?.id : undefined)
    const refusal = reward.kind === 'amulet' ? hang(s, ev, id) : addDie(s, ev, id, rulesNow(s).trayMax, swap)
    if (refusal) return refusal
  }
  s.rewards = s.rewards.slice(1)
  settleRewards(s, ev)
  if (s.rewards[0]) ev.push({ e: 'rewardWaiting', reward: s.rewards[0] })
}

// ───────── Амулеты ─────────

/** Улучшить свой амулет. Второй раз тот же не улучшают. */
function polish(s: Draft, ev: Events, index: number): Refusal | void {
  const own = s.amulets[index]
  if (!own) return 'noSuchThing'
  if (own.level) return 'maxLevel'
  s.amulets = s.amulets.map((a) => (a === own ? { ...own, level: 2 as const } : a))
  ev.push({ e: 'amuletRaised', index, amulet: own.id })
}

export const orderAmulets: Handler<'orderAmulets'> = (s, c) => {
  if (s.phase === 'won' || s.phase === 'lost') return 'wrongPhase'
  if (c.order.length !== s.amulets.length || new Set(c.order).size !== c.order.length || c.order.some((i) => !s.amulets[i])) return 'noSuchThing'
  s.amulets = c.order.map((i) => s.amulets[i]!)
}

export function priceOf(state: RunState, what: { item: number } | { service: ServiceId; building?: number } | 'refreshShop' | 'refreshOffers'): number {
  if (what === 'refreshShop') return state.shop?.refreshPrice ?? PRICES.refreshShop + rulesOf(state).shopPrice
  if (what === 'refreshOffers') return refreshOffersPrice(state)
  if ('item' in what) return state.shop?.items[what.item]?.price ?? 0
  return servicePrice(state, what.service, what.building)
}
