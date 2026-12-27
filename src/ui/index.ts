import './theme.css'
import './hud.css'
import './screens.css'
import type { Lesson, MountUi } from '../app/contract.ts'
import type { DeskItem, GameEvent, RunState, ServiceId, TutorialAnchor } from '../core/types.ts'
import { slot } from '../app/save.ts'
import { onSettings } from '../app/settings.ts'
import { REFUSALS } from '../content/index.ts'
import { Abacus } from './abacus.ts'
import { aidOf } from './aid.ts'
import { accountOf, type Account } from './account.ts'
import { mainAction } from './action.ts'
import { Arrivals } from './arrive.ts'
import { BuildingCard } from './buildingcard.ts'
import { chooseDie } from './choose.ts'
import { openCodex } from './codex.ts'
import { onDesk } from './desk.ts'
import { ComboBoard } from './combos.ts'
import { h, plural } from './dom.ts'
import { End } from './end.ts'
import type { Spots } from './fly.ts'
import { warmestCell } from './heatspot.ts'
import { startPulse } from './pulse.ts'
import { Hooks } from './hooks.ts'
import { Ledger } from './ledger.ts'
import { icon } from './look.ts'
import { confirm, openPause, openSettings } from './menus.ts'
import { Offers } from './offers.ts'
import { bestMove, spareDice } from './order.ts'
import { OldCity } from './oldcity.ts'
import { closePop, sayNo } from './pop.ts'
import { PieceBox, Purse } from './purse.ts'
import { RewardBox, Roads } from './roads.ts'
import { Rounds, TrialSeal } from './rounds.ts'
import { Screens } from './screens.ts'
import { Setup } from './setup.ts'
import { Shop } from './shop.ts'
import { candlesFor, setupTerms } from './text.ts'
import { hideTip, hushTips, tip, type Place } from './tip.ts'
import { Title } from './title.ts'
import { Tools } from './tools.ts'
import { Tray } from './tray.ts'
import { warmUp } from './warm.ts'

export const mountUi: MountUi = (app, root, scene) => {
  setupTerms()
  onSettings((s) => document.documentElement.classList.toggle('calm', s.calm))
  startPulse()
  const screens = new Screens(root)

  // ───────── Стол ─────────
  const abacus = new Abacus(app), rounds = new Rounds(app), seal = new TrialSeal(), hooks = new Hooks(app), purse = new Purse(app)
  const pieces = new PieceBox(app), tray = new Tray(app), dock = new ComboBoard('dock')
  new BuildingCard(app, scene)
  const tools = new Tools(app, { board: () => toggleBoard(), menu: () => screens.onEscape() })
  const spots: Spots = { tray: () => tray.el, pieces: () => pieces.el, range: () => purse.range, hooks: () => hooks.newest, board: () => tools.el }
  const offers = new Offers(app, tray, spots), ledger = new Ledger(app, scene)
  ledger.onOpen = () => lesson?.explained()

  const again = h('button', { class: 'patch again', type: 'button', onclick: () => reroll() })
  const left = h('div', { class: 'rerolls' })
  const go = h('button', { class: 'plate go', type: 'button', onclick: () => act() })
  const waits = h('span', { class: 'waits hide', role: 'status' }, 'Сначала разбери карты')
  tray.bar.append(left, again, waits, go)
  tip(left, () => ({ title: 'Перебросы', text: 'Щёлкни кубики, которые хочешь бросить заново, и перебрось их вместе.' }))
  tip(go, () => { const wait = action()?.wait; return wait ? { text: wait } : null })

  // ───────── Что стоит на столе ─────────
  const arrivals = new Arrivals(app)
  let lesson: Lesson | null = null
  /** Что на столе прямо сейчас. Обучение придерживает предмет, чья подсказка ещё впереди. */
  let here: ReadonlySet<DeskItem> = new Set()
  /** Забег, для которого стол уже разложен: новый и загруженный раскладываются сразу, без движения. */
  let laid = ''
  function lay(run: RunState) {
    const held = lesson?.waits(), still = laid !== run.seed || !!away
    laid = run.seed
    here = new Set([...onDesk(run)].filter((item) => !held?.has(item)))
    const put = (el: HTMLElement, item: DeskItem, from: 'left' | 'right' | 'top', label?: string) => arrivals.set(el, here.has(item), from, still, label)
    put(rounds.el, 'rounds', 'top'); put(hooks.el, 'hooks', 'top', 'Здесь повиснут купленные амулеты'); put(seal.el, 'trial', 'right')
    put(purse.coins, 'coins', 'left', 'Ими платят в лавке'); put(purse.range, 'range', 'left', 'Столько клеток проедет кубик')
    put(tools.undo, 'undo', 'right', 'Вернёт прошлый шаг'); put(tools.speed, 'pace', 'right', 'Ускорит кубики'); put(tools.pause, 'pace', 'right', 'Остановит кубики'); put(tools.board, 'board', 'right')
  }
  /** Дань только что собрана: около секунды стол молчит, карты и подсказки ждут. Пробел обрывает миг. */
  let feast = 0
  const endFeast = () => { clearTimeout(feast); feast = 0; if (app.run) arrange(app.run) }
  /** Забег кончился, но игрок ещё смотрит на казну и свиток. К итогам ведёт большая кнопка. */
  let lingering = false
  /** Карты ждут за краем стола, пока игрок дочитывает подсказку: большая кнопка тогда закрывает её. */
  const action = () => feast ? { label: 'Дальше', run: endFeast }
    : lingering ? { label: 'К итогам', run: () => { lingering = false; paint() }, glow: true }
    : mainAction(app, scene, app.run?.offers && !here.has('offers') ? () => lesson?.nod() : null)

  // ───────── Большие экраны: в каждый миг открыт один или ни одного ─────────
  const codex = () => openCodex(app, screens), options = () => openSettings(screens)
  const shop = new Shop(app, screens, spots), roads = new Roads(app), reward = new RewardBox(app, screens, spots)
  const end = new End(app, (where) => { away = where === 'again' ? 'setup' : 'city'; app.leaveRun() })
  const city = new OldCity(app, { setup: () => go2('setup'), resume: () => go2(null), codex, settings: options, title: () => go2('title') })
  const setup = new Setup(app, () => go2(app.profile.runs ? 'city' : 'title'), (start) => {
    if (!app.run) { start(); return }
    confirm(screens, 'Разобрать прошлый город?', app.candles() ? `Тот забег закончится, ты получишь ${candlesFor(app.candles())}.` : 'Тот забег закончится. Свечей за него пока не положено.', 'Начать новый', () => { app.leaveRun(); start() })
  })
  const title = new Title(app, { resume: () => go2(null), city: () => go2('city'), setup: () => go2('setup'), codex, settings: options })
  /** Где игрок вне забега. null: он за столом, экран выбирает забег. */
  let away: 'title' | 'city' | 'setup' | null = ['state', 'fixture'].some((key) => new URLSearchParams(location.search).has(key)) ? null : 'title'
  let place: HTMLElement | null = null
  function go2(where: typeof away) { away = where; show() }

  /** Какой экран сейчас нужен. */
  function wanted(): HTMLElement | null {
    const run = app.run
    if (away === 'title') return title.el
    if (away === 'setup') return setup.el
    if (away === 'city' || !run) return city.el
    if (run.phase === 'won' || run.phase === 'lost') return lingering ? null : end.el
    // Награда ждёт выбора раньше лавки: она уже лежит на столе, когда лавка открылась.
    if (run.rewards.length) return reward.el
    return run.phase === 'shop' ? shop.el : run.phase === 'roads' ? roads.el : null
  }
  function show() {
    const run = app.run, next = wanted()
    if (next === title.el) title.update()
    if (next === setup.el) { if (place !== next) setup.open(); else setup.update() }
    if (next === city.el) city.update(app.profile, place !== next)
    if (run) {
      if (next === end.el) end.update(run, lifelong(run))
      if (next === shop.el) shop.update(run)
      if (next === roads.el) roads.update(run)
      if (next === reward.el) reward.update(run)
    }
    desk.classList.toggle('hide', !run || !!away)
    desk.dataset.over = next === shop.el ? 'shop' : next === reward.el ? 'reward' : next ? 'full' : ''
    if (next === place) return
    hideTip(); closePop()
    const old = place
    place = next
    if (old) { old.classList.remove('on'); old.setAttribute('inert', ''); window.setTimeout(() => { if (place !== old) old.remove() }, 320) }
    if (next) { next.removeAttribute('inert'); root.append(next); void next.offsetWidth; next.classList.add('on') }
  }

  const frozen = h('div', { class: 'frozen', role: 'status' }, h('b', null, 'Пауза'), 'Нажми P, и кубики поедут дальше.')
  const desk = h('div', { class: 'desk' }, abacus.el, rounds.el, hooks.el, seal.el, purse.el, pieces.el, tools.el, dock.el, offers.el, tray.el, ledger.el, offers.call, frozen)
  root.append(desk)

  function act() {
    const next = action()
    if (!next) return
    if (next.wait) { sayNo(next.wait); offers.nudge(); return }
    next.run()
  }
  function reroll() {
    const run = app.run
    if (!run || run.phase !== 'tray' || app.busy) return
    if (!tray.chosen.size) { sayNo('Сначала выбери кубики для переброса.'); return }
    app.send({ type: 'reroll', dice: [...tray.chosen] })
  }

  function paintBar() {
    const run = app.run
    if (!run) return
    const next = action(), inTray = run.phase === 'tray' && !app.busy, many = tray.chosen.size
    // Одно приглашение за раз: пока открыта подсказка с «Понятно», большой кнопки нет, а пока карты не разобраны, она говорит, что сделать.
    go.classList.toggle('hide', !next || !!next.nod || !!next.wait)
    waits.classList.toggle('hide', !next?.wait)
    waits.textContent = (run.offers?.length ?? 0) > 1 || run.picksLeft ? 'Сначала разбери карты' : 'Сначала возьми карту'
    document.body.classList.toggle('nod', !!next?.nod)
    go.setAttribute('aria-disabled', String(!!next?.wait))
    go.classList.toggle('glow', !!next?.glow)
    if (next) go.replaceChildren(next.label, h('kbd', null, 'Пробел'))
    again.classList.toggle('hide', !inTray)
    left.classList.toggle('hide', !inTray)
    if (!inTray) return
    const only = many === 1 ? run.tray.find((t) => tray.chosen.has(t.die)) : undefined, free = !!only && only.freeRerollsLeft > 0
    again.disabled = !many || (!run.rerollsLeft && !free)
    again.replaceChildren(many ? `Перебросить ${many}` : 'Перебросить', h('kbd', null, 'R'))
    const total = Math.max(app.rules().rerolls, run.rerollsLeft)
    left.replaceChildren(...Array.from({ length: Math.min(total, 6) }, (_, i) => icon('reroll', i < run.rerollsLeft ? 'on' : 'off')),
      h('span', null, free ? 'Бесплатно' : `${run.rerollsLeft} ${plural(run.rerollsLeft, 'переброс', 'переброса', 'перебросов')}`))
  }

  const board = new ComboBoard('big')
  function toggleBoard() {
    if (board.el.isConnected) { screens.close(board.el.parentElement!); return }
    const run = app.run
    board.update(run ? run.unlocked : app.profile.lit, run?.comboLevels ?? {}, run?.usedCombos, !!run && app.rules().comboOnce > 0, !!run?.tutorial)
    board.follow(app)
    screens.show(h('div', { class: 'veil', onclick: () => toggleBoard() }, board.el))
  }

  // ───────── События приложения ─────────
  function paint() {
    const run = app.run
    show()
    if (!run) return
    desk.dataset.phase = run.phase
    desk.classList.toggle('busy', app.busy)
    abacus.update(run); seal.update(run); hooks.update(run); purse.update(run); pieces.update(run, app.hand); tools.update()
    arrange(run)
  }
  /** То, что зависит от нынешней подсказки: какие предметы уже приехали. */
  function arrange(run: RunState) {
    lay(run)
    rounds.update(run, here.has('trial')); offers.update(run, !here.has('offers') || !!feast, here.has('coins'))
    tray.lead(lesson?.about() === 'orderPays' ? bestMove(app) : null)
    dock.update(run.unlocked, run.comboLevels, run.usedCombos, app.rules().comboOnce > 0, run.tutorial, run.stats.launches < 2)
    dock.el.classList.toggle('in', here.has('board') && !run.offers && (run.phase === 'tray' || app.busy))
    dock.follow(app)
    paintBar()
  }
  /** Забег, каким он был до последней перемены: с ним сверяется разбор запуска. */
  let past: RunState | null = null
  /** Сколько очков за весь забег принесло каждое здание: столько было бы меньше без него. */
  const lifelong = (run: RunState): Record<string, number> => { const was = kept.load(); return was?.seed === run.seed ? { ...was.helped } : {} }
  /** Последний разбор лежит рядом с забегом: перезагрузка его не теряет. */
  const kept = slot<{ seed: string; launches: number; account: Account; helped: Record<string, number> }>('ledger', 3)
  // Разбор живёт до следующего броска. В обучении свиток появляется, когда уже есть что разбирать: сработало здание.
  function explain(run: RunState | null, events: readonly GameEvent[]) {
    const show = (account: Account | null) => ledger.show(account, !!run?.tutorial && !account?.helped)
    const fresh = past && run && events.some((e) => e.e === 'total') ? accountOf(past, events, run) : null
    if (run && fresh) {
      const aid = aidOf(app, past!), account = { ...fresh, aid: aid.slice(0, 5) }, helped = lifelong(run)
      for (const x of aid) if (x.by === 'building') helped[x.key] = (helped[x.key] ?? 0) + x.less
      kept.save({ seed: run.seed, launches: run.stats.launches, account, helped })
      show(account)
    }
    else if (!run || run.phase === 'tray') show(null)
    else if (run.seed !== past?.seed) { const was = kept.load(); show(was?.seed === run.seed && was.launches === run.stats.launches ? was.account : null) }
    else ledger.close()
    past = run
  }
  app.on('state', ({ run, events }) => {
    closePop(); hushTips()
    if (events.length) arrivals.moved()
    const launched = events.some((e) => e.e === 'total'), won = launched && !!run && run.gathered >= run.tribute
    explain(run, events)
    clearTimeout(feast); feast = 0
    lingering = launched && (run?.phase === 'won' || run?.phase === 'lost')
    if (won) { feast = window.setTimeout(endFeast, 1150); abacus.feast() }
    // Новый забег начался или старый закончился: уходим с заставки и сборов, после конца идём в старый город.
    if (run && events.length) away = null
    else if (!run && away === null) away = 'city'
    if (events.some((e) => e.e === 'shopOpened')) shop.open()
    tray.update(run, events)
    paint()
  })
  app.on('profile', () => { if (away === 'setup') setup.update(); else if (app.run && place === shop.el) shop.update(app.run) })
  app.on('busy', (on) => { hushTips(); tray.busy(on); paint() })
  app.on('hand', (hand) => { offers.hand(hand); ledger.aside(hand.kind !== 'empty'); if (app.run) pieces.update(app.run, hand) })
  app.on('beat', ({ event, skipped }) => {
    abacus.beat(event); hooks.beat(event, skipped); purse.beat(event)
    if (event.e === 'depart') tray.depart(event.die)
    if (event.e === 'combo') dock.light(event.combo)
  })
  app.on('city', (event) => { if (event.e === 'money') purse.note(event) })
  app.on('refused', async ({ refusal, command }) => {
    // Лоток полон: спрашиваем, какой кубик заменить, и повторяем ту же команду.
    if (refusal === 'needsSwap' && app.run && (command.type === 'buy' || command.type === 'takeReward')) {
      const swap = await chooseDie(app.run, screens, 'Какой кубик заменишь?', 'Лоток полон. Новый кубик ляжет на место выбранного.')
      if (swap !== null) app.send({ ...command, swap })
      return
    }
    // Пока вещь в руке, причину отказа уже показывает примерка у мыши: вторую такую же фразу не пишем.
    if (app.hand.kind === 'empty') sayNo(REFUSALS[refusal])
  })
  app.on('paused', (on) => frozen.classList.toggle('on', on && !screens.open))
  tray.onChoice = paintBar

  // ───────── Клавиши ─────────
  const pick = (i: number) => { if (place === roads.el) roads.pick(i); else if (place === reward.el) reward.pick(i); else if (!place && here.has('offers') && !feast) void offers.pick(i) }
  const pause = () => openPause(app, screens, { codex, board: () => toggleBoard(), title: () => go2('title') })
  screens.onEscape = () => {
    if (closePop() || ledger.close() || tray.cancel()) return
    if (away === 'setup') go2(app.profile.runs ? 'city' : 'title')
    else if (away === 'city') go2('title')
    else if (!away && app.run && app.run.phase !== 'won' && app.run.phase !== 'lost') pause()
  }
  addEventListener('contextmenu', (e) => { if (tray.el.contains(e.target as Node)) { e.preventDefault(); tray.cancel() } })
  // За столом пробел всегда главное действие, даже если фокус стоит на другой кнопке: её нажимает Enter.
  const playing = () => !screens.open && !!app.run && !away
  const swallow = (e: KeyboardEvent) => { if (e.code === 'Space' && !typing(e) && playing()) e.preventDefault() }
  addEventListener('keyup', swallow)
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return
    if (e.code === 'Tab' && !e.shiftKey && app.run && !away && !place && (!screens.open || board.el.isConnected)) { e.preventDefault(); if (!e.repeat && here.has('board')) toggleBoard(); return }
    if (!playing()) return
    // Клавиши берём по месту на клавиатуре: раскладка у игрока русская.
    const keys: Record<string, () => void> = {
      Space: act, KeyR: reroll, KeyE: () => { if (!place) ledger.toggle() }, ...(here.has('undo') ? { KeyZ: () => app.undo() } : {}), ...(here.has('pace') ? { KeyF: () => tools.nextSpeed(), KeyP: () => tools.togglePause() } : {}),
      Digit1: () => pick(0), Digit2: () => pick(1), Digit3: () => pick(2), ArrowLeft: () => tray.focusBy(-1), ArrowRight: () => tray.focusBy(1),
    }
    const run = keys[e.code]
    if (!run || (e.shiftKey && e.code.startsWith('Arrow'))) return
    e.preventDefault()
    if (e.repeat) return
    hushTips()
    run()
  })

  warmUp()

  const rect = (el: Element | null | undefined) => { const r = el?.checkVisibility({ visibilityProperty: true }) ? el.getBoundingClientRect() : null; return r?.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null }
  /** Несколько вещей одним прямоугольником: подсказка встанет над всеми и ничего из них не закроет. */
  const around = (...list: (Element | null)[]): Place | null => {
    const all = list.map(rect).filter((r) => r !== null)
    if (!all.length) return null
    const x = Math.min(...all.map((r) => r.x)), y = Math.min(...all.map((r) => r.y))
    return { x, y, w: Math.max(...all.map((r) => r.x + r.w)) - x, h: Math.max(...all.map((r) => r.y + r.h)) - y }
  }
  // Над большой кнопкой лежат кубики, поэтому подсказка о ней стоит справа.
  const beside = (el: Element): Place | null => { const r = rect(el); return r && { ...r, side: 'right' } }
  /** Подсказка об улице встаёт с той стороны, где нет дома: он только что построен, и смотреть надо на него. */
  const street = (): Place | null => {
    const p = scene.place('street'), run = app.run
    if (!p || !run) return null
    const cells = run.board.streets[0]!.cells, [x, y] = cells[Math.floor(cells.length / 2)]!
    return run.board.buildings.some((b) => b.cell[0] === x && b.cell[1] === y + 1) ? p : { ...p, side: 'bottom' }
  }
  /**
   * За какую клетку тянуть. Пока сцена это считает, подсказка ждёт, а пока улица в руке, стоит где стояла. Выгодного изгиба нет: показываем улицу.
   * Тянут улицу к домам, поэтому подсказка встаёт с другой стороны от ближайшего: клетки, куда вести мышь, остаются видны.
   */
  let pull: Place | null = null, pullOf: RunState | null = null, asked = 0
  const bend = (): Place | null => {
    const p = scene.place('bend'), run = app.run, now = performance.now()
    if (p && run) {
      if (!pull || pullOf !== run || Math.hypot(p.x - pull.x, p.y - pull.y) > 2) {
        const mid = (r: Place) => [r.x + (r.w ?? 0) / 2, r.y + (r.h ?? 0) / 2] as const, [x, y] = mid(p)
        const near = run.board.buildings.map((b) => scene.place({ building: b.id })).filter((r) => r !== null).map(mid).sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0]
        pull = near && near[1] < y ? { ...p, side: 'bottom' } : p
        pullOf = run
      }
      return pull
    }
    if (app.hand.kind !== 'empty') return pull ?? street()
    if (pullOf !== run) { pullOf = run; pull = null; asked = now }
    return pull ?? (now - asked > 1500 ? street() : null)
  }
  // Подсказка о мастере встаёт на пустое место рядом с ним. Нет такого места, тогда поверх портрета: имя и цена остаются видны.
  // Портрет в это время ещё может выезжать, поэтому берём место, куда он встанет.
  const master = (id: ServiceId): Place | null => { const el = document.querySelector(`.smith[data-id=${id}]`), r = rect(el), face = el?.querySelector<HTMLElement>('.sp'); return r && { ...r, side: 'right', ...(face && { on: { x: r.x - r.w * 0.06, y: r.y + face.offsetTop, w: r.w * 1.12, h: face.offsetHeight - 8 } }) } }
  const places: Record<TutorialAnchor, () => Place | null> = {
    tray: () => around(tray.el, tray.el.querySelector('.tray-combo.on')), warm: () => { const cell = warmestCell(app); return cell && scene.place({ cell }) }, queue: () => { const move = bestMove(app); return move && rect(tray.seat(move.die)) }, rollButton: () => beside(go), launchButton: () => beside(go), street, bend, scales: () => ledger.place() ?? around(document.querySelector('.scales:not([data-mode=off]) .scales-board')) ?? scene.place('treasury'),
    spare: () => { const id = app.run?.phase === 'tray' ? spareDice(app.run).find((die) => !tray.chosen.has(die)) : undefined; return id === undefined ? null : rect(tray.seat(id)) },
    card: () => rect(offers.el.querySelector('.card')), bendTo: () => scene.place('bendTo'), queueTo: () => rect(tray.target), rerollButton: () => beside(again), shopItem: () => rect(document.querySelector('.shelf .ware')),
    comboTable: () => rect(dock.el.classList.contains('in') ? dock.el : tools.el), offers: () => (app.run?.offers ? around(offers.el, offers.el.querySelector('.box-tools')) : null), abacus: () => rect(abacus.el), rounds: () => rect(rounds.el), shop: () => rect(document.querySelector('.shelf')),
    hooks: () => rect(hooks.el), trial: () => { const r = rect(seal.el); return r && { ...r, side: 'left' } }, roads: () => around(...document.querySelectorAll('.sign')), pieceBox: () => (app.run?.pieceBox.length ? rect(pieces.el) : null), range: () => rect(purse.range), oldCity: () => rect(document.querySelector('.home.open:not(.poor)') ?? document.querySelector('.city-candles')),
    architect: () => master('architect'), engraver: () => master('engraver'), mason: () => master('mason'), joiner: () => master('joiner'), buyer: () => master('buyer'),
  }
  // Пока открыта доска поверх стола или развёрнут свиток, подсказки обучения ждут.
  return {
    place: (anchor) => (screens.open || ledger.unrolled || feast ? null : places[anchor]()),
    // Заглушка: карточку рисует вкладка «Стол».
    announce: () => Promise.resolve(),
    follow(who) { lesson = who; return () => { if (app.run) arrange(app.run) } },
  }
}

const typing = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement
