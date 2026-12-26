import './theme.css'
import './hud.css'
import type { MountUi } from '../app/contract.ts'
import type { TutorialAnchor } from '../core/types.ts'
import { REFUSALS } from '../content/index.ts'
import { Abacus } from './abacus.ts'
import { mainAction } from './action.ts'
import { BuildingCard } from './buildingcard.ts'
import { ComboBoard } from './combos.ts'
import { h, plural } from './dom.ts'
import { Hooks } from './hooks.ts'
import { icon } from './look.ts'
import { Offers } from './offers.ts'
import { closePop, sayNo } from './pop.ts'
import { PieceBox, Purse } from './purse.ts'
import { Rounds, TrialSeal } from './rounds.ts'
import { Screens } from './screens.ts'
import { setupTerms } from './text.ts'
import { tip } from './tip.ts'
import { Tools } from './tools.ts'
import { Tray } from './tray.ts'

export const mountUi: MountUi = (app, root, scene) => {
  setupTerms()
  const screens = new Screens(root)

  // ───────── Стол ─────────
  const abacus = new Abacus(app), rounds = new Rounds(app), seal = new TrialSeal(), hooks = new Hooks(app), purse = new Purse(app)
  const pieces = new PieceBox(app), tray = new Tray(app), offers = new Offers(app, tray), dock = new ComboBoard('dock'), card = new BuildingCard(app, scene)
  const tools = new Tools(app, { board: () => toggleBoard(), menu: () => screens.onEscape() })

  const again = h('button', { class: 'patch again', type: 'button', onclick: () => reroll() })
  const left = h('div', { class: 'rerolls' })
  const go = h('button', { class: 'plate go', type: 'button', onclick: () => act() })
  tray.bar.append(left, again, go)
  tip(left, () => ({ title: 'Перебросы', text: 'Щёлкни кубики, которые хочешь бросить заново, и перебрось их вместе.' }))
  tip(go, () => { const wait = mainAction(app, scene)?.wait; return wait ? { text: wait } : null })

  const desk = h('div', { class: 'desk' }, abacus.el, rounds.el, hooks.el, seal.el, purse.el, pieces.el, tools.el, dock.el, offers.el, tray.el)
  root.append(desk)

  function act() {
    const next = mainAction(app, scene)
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
    const next = mainAction(app, scene), inTray = run.phase === 'tray' && !app.busy, many = tray.chosen.size
    go.classList.toggle('hide', !next)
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
    board.update(run ? run.unlocked : app.profile.lit, run?.comboLevels ?? {}, run?.usedCombos, !!run && app.rules().comboOnce > 0)
    board.follow(app)
    screens.show(h('div', { class: 'veil', onclick: () => toggleBoard() }, board.el))
  }

  // ───────── События приложения ─────────
  function paint() {
    const run = app.run
    desk.classList.toggle('hide', !run)
    if (!run) return
    desk.dataset.phase = run.phase
    desk.classList.toggle('busy', app.busy)
    abacus.update(run); rounds.update(run); seal.update(run); hooks.update(run); purse.update(run); pieces.update(run, app.hand); offers.update(run); tools.update()
    dock.update(run.unlocked, run.comboLevels, run.usedCombos, app.rules().comboOnce > 0)
    dock.el.classList.toggle('in', !run.offers && (run.phase === 'tray' || app.busy))
    dock.follow(app)
    paintBar()
  }
  app.on('state', ({ run, events }) => { closePop(); tray.update(run, events); paint() })
  app.on('busy', (on) => { tray.busy(on); paint() })
  app.on('hand', (hand) => { offers.hand(hand); if (app.run) pieces.update(app.run, hand) })
  app.on('beat', ({ event, skipped }) => {
    abacus.beat(event); hooks.beat(event, skipped); purse.beat(event)
    if (event.e === 'depart') tray.depart(event.die)
    if (event.e === 'combo') dock.light(event.combo)
  })
  app.on('refused', ({ refusal }) => sayNo(REFUSALS[refusal]))
  tray.onChoice = paintBar

  // ───────── Клавиши ─────────
  screens.onEscape = () => { if (closePop() || tray.cancel()) return }
  addEventListener('contextmenu', (e) => { if (tray.el.contains(e.target as Node)) { e.preventDefault(); tray.cancel() } })
  const swallow = (e: KeyboardEvent) => { if (e.code === 'Space' && !typing(e)) e.preventDefault() }
  addEventListener('keyup', swallow)
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return
    if (e.code === 'Tab' && !e.shiftKey && app.run && (!screens.open || board.el.isConnected)) { e.preventDefault(); if (!e.repeat) toggleBoard(); return }
    if (screens.open || !app.run) return
    // Клавиши берём по месту на клавиатуре: раскладка у игрока русская.
    const keys: Record<string, () => void> = {
      Space: act, KeyR: reroll, KeyZ: () => app.undo(), KeyF: () => tools.nextSpeed(), KeyP: () => tools.togglePause(),
      Digit1: () => void offers.pick(0), Digit2: () => void offers.pick(1), Digit3: () => void offers.pick(2), ArrowLeft: () => tray.focusBy(-1), ArrowRight: () => tray.focusBy(1),
    }
    const run = keys[e.code]
    if (!run || (e.shiftKey && e.code.startsWith('Arrow'))) return
    e.preventDefault()
    if (!e.repeat) run()
  })

  void card
  const rect = (el: Element | null | undefined) => { const r = el?.getBoundingClientRect(); return r && r.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null }
  const places: Record<TutorialAnchor, () => ReturnType<typeof rect>> = {
    tray: () => rect(tray.el), rollButton: () => rect(go), launchButton: () => rect(go), street: () => scene.place('street') as ReturnType<typeof rect>, scales: () => scene.place('treasury') as ReturnType<typeof rect>,
    comboTable: () => rect(dock.el.classList.contains('in') ? dock.el : tools.el), offers: () => (app.run?.offers ? rect(offers.el) : null), abacus: () => rect(abacus.el), shop: () => rect(document.querySelector('.shop')),
    hooks: () => rect(hooks.el), trial: () => rect(seal.el), roads: () => rect(document.querySelector('.roads')), pieceBox: () => (app.run?.pieceBox.length ? rect(pieces.el) : null), range: () => rect(purse.range), oldCity: () => rect(document.querySelector('.oldcity')),
  }
  return { place: (anchor) => places[anchor]() }
}

const typing = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement
