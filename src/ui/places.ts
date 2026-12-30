import type { App, Scene } from '../app/contract.ts'
import type { RunState, ServiceId, TutorialAnchor, TutorialSpot } from '../core/types.ts'
import { bridgeSpot, idleBridge, pullOver } from '../scene/bridge.ts'
import type { Hooks } from './hooks.ts'
import { warmestCell } from './heatspot.ts'
import type { Offers } from './offers.ts'
import { bestMove, spareDice } from './order.ts'
import type { Path } from './path.ts'
import type { PieceBox, Purse } from './purse.ts'
import type { Place } from './tip.ts'
import type { Tools } from './tools.ts'
import type { Tray } from './tray.ts'
import type { TrialSeal } from './trialseal.ts'

const rect = (el: Element | null | undefined): Place | null => { const r = el?.checkVisibility({ visibilityProperty: true }) ? el.getBoundingClientRect() : null; return r?.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null }
/** Несколько вещей одним прямоугольником: подсказка встанет над всеми и ничего из них не закроет. */
const around = (...list: (Element | null)[]): Place | null => {
  const all = list.map(rect).filter((r) => r !== null)
  if (!all.length) return null
  const x = Math.min(...all.map((r) => r.x)), y = Math.min(...all.map((r) => r.y))
  return { x, y, w: Math.max(...all.map((r) => r.x + (r.w ?? 0))) - x, h: Math.max(...all.map((r) => r.y + (r.h ?? 0))) - y }
}
const on = (query: string) => document.querySelector(query)

export interface Things { app: App; scene: Scene; tray: Tray; offers: Offers; purse: Purse; pieces: PieceBox; path: Path; hooks: Hooks; seal: TrialSeal; tools: Tools; dock: HTMLElement; go: HTMLElement; again: HTMLElement }

/** Где на экране предмет, о котором говорит подсказка. null: сейчас его не видно. */
export function placesOf(o: Things): (at: TutorialSpot) => Place | null {
  const { app, scene, tray, offers } = o
  /** Подсказка о дороге встаёт с той стороны, где нет дома: он только что построен, и смотреть надо на него. */
  const street = (): Place | null => {
    const p = scene.place('street'), run = app.run
    if (!p || !run) return null
    const cells = run.board.streets[0]!.cells, [x, y] = cells[Math.floor(cells.length / 2)]!
    return run.board.buildings.some((b) => b.cell[0] === x && b.cell[1] === y + 1) ? p : { ...p, side: 'bottom' }
  }
  /**
   * За какую клетку тянуть. Пока сцена это считает, подсказка ждёт, а пока дорога в руке, стоит где стояла. Выгодного изгиба нет: показываем дорогу.
   * Подсказка встаёт с другой стороны от цели: и она, и пунктир к ней остаются видны.
   */
  let pull: Place | null = null, pullOf: RunState | null = null, asked = 0
  const bend = (): Place | null => {
    const p = scene.place('bend'), run = app.run, now = performance.now()
    if (p && run) {
      if (!pull || pullOf !== run || Math.hypot(p.x - pull.x, p.y - pull.y) > 2) {
        const goal = scene.place('bendTo')
        pull = goal && goal.y < p.y ? { ...p, side: 'bottom' } : p
        pullOf = run
      }
      return pull
    }
    if (app.hand.kind !== 'empty') return pull ?? street()
    if (pullOf !== run) { pullOf = run; pull = null; asked = now }
    // В уроке дорогу показываем и так: гнуть её учат именно здесь. А «выйдет больше» без выгодного изгиба было бы неправдой.
    return pull ?? (run?.lesson && now - asked > 1500 ? street() : null)
  }
  // Подсказка о мастере встаёт на пустое место рядом с ним. Нет такого места, тогда поверх портрета: имя и цена остаются видны.
  // Портрет в это время ещё может выезжать, поэтому берём место, куда он встанет.
  const master = (id: ServiceId): Place | null => { const el = on(`.smith[data-id=${id}]`), r = rect(el), face = el?.querySelector<HTMLElement>('.sp'); return r && { ...r, side: 'right', ...(face && { on: { x: r.x - r.w! * 0.06, y: r.y + face.offsetTop, w: r.w! * 1.12, h: face.offsetHeight - 8 } }) } }
  const side = (el: Element | null | undefined, where: 'left' | 'right' | 'bottom'): Place | null => { const r = rect(el); return r && { ...r, side: where } }
  /** Вещь берут за рисунок: имя, значки и фраза под ним остаются видны. */
  const grab = (el: Element | null | undefined): Place | null => { const r = rect(el); return r && { ...r, grip: true } }
  const path = () => side(o.path.el, 'bottom')
  /** Карта, которая улучшит здание, и здание, на которое её нести. */
  const twin = () => {
    const run = app.run, i = run?.offers?.findIndex((x) => x.kind === 'building' && run.board.buildings.some((b) => b.def === x.def && b.level < 3)) ?? -1, card = i < 0 ? undefined : run!.offers![i]
    return card?.kind === 'building' ? { i, building: run!.board.buildings.find((b) => b.def === card.def && b.level < 3)!.id } : null
  }
  const places: Record<TutorialAnchor, () => Place | null> = {
    tray: () => rect(tray.el), warm: () => { const cell = warmestCell(app); return cell && scene.place({ cell }) },
    queue: () => { const move = bestMove(app); return move && rect(tray.seat(move.die)) }, queueTo: () => { const move = bestMove(app); return move && tray.slot(move.to) },
    spares: () => (app.run?.phase === 'tray' ? around(...spareDice(app.run).map((die) => tray.seat(die))) : null),
    spare: () => { const id = app.run?.phase === 'tray' ? spareDice(app.run).find((die) => !tray.chosen.has(die)) : undefined; return id === undefined ? null : rect(tray.seat(id)) },
    // Кубики над кнопкой закрывать нельзя, поэтому подсказка о броске стоит справа от неё.
    rollButton: () => side(o.go, 'right'), launchButton: () => rect(o.go), rerollButton: () => side(o.again, 'right'),
    bridgeTo: () => { const cell = app.run && bridgeSpot(app.run); return cell && scene.place({ cell }) }, bridge: () => { const cell = app.run && idleBridge(app.run); return cell && scene.place({ cell }) },
    // Подсказка встаёт с другой стороны от моста: пунктир к нему остаётся виден.
    bridgePull: () => { const pull = app.run && app.hand.kind === 'empty' ? pullOver(app.run) : null, p = pull && scene.place({ cell: pull.grab }); return p && (pull.to[1] < pull.grab[1] ? { ...p, side: 'bottom' } : p) },
    // Карту уже взяли: рука показывает только место, куда её нести.
    card: () => (app.hand.kind === 'empty' ? grab(offers.el.querySelector('.card .card-fig')) : null),
    sameCard: () => { const t = twin(); return t && app.hand.kind === 'empty' ? grab(offers.el.querySelectorAll('.card')[t.i]) : null }, sameHouse: () => { const t = twin(); return t && scene.place({ building: t.building }) }, offers: () => (app.run?.offers ? around(offers.el, offers.el.querySelector('.box-tools')) : null),
    street, bend, bendTo: () => scene.place('bendTo'), scales: () => around(on('.scales:not([data-mode=off]) .scales-board')) ?? scene.place('treasury'),
    combo: () => rect(on('.score.in .score-page')), comboTable: () => rect(o.dock.classList.contains('in') ? o.dock : o.tools.el), rounds: path, abacus: path, range: () => rect(o.purse.range),
    hooks: () => rect(o.hooks.el), trial: () => side(o.seal.el, 'left'), pieceBox: () => (app.run?.pieceBox.length ? rect(o.pieces.el) : null),
    shop: () => rect(on('.shelf')), shopItem: () => grab(on('.shelf .ware:not(.sold) .ware-art')), roads: () => around(...document.querySelectorAll('.sign')),
    oldCity: () => rect(on('.home.open:not(.poor)') ?? on('.city-candles')),
    architect: () => master('architect'), engraver: () => master('engraver'), mason: () => master('mason'), joiner: () => master('joiner'), buyer: () => master('buyer'),
  }
  /** Вещь по имени: которая она среди карт или на полке. */
  const nth = (query: string, list: readonly object[] | null | undefined, def: string) => { const i = list?.findIndex((x) => 'def' in x && x.def === def) ?? -1; return i < 0 ? null : offers.el.ownerDocument.querySelectorAll(query)[i] }
  return (at) => typeof at === 'string' ? places[at]()
    : 'cell' in at ? scene.place(at)
    : 'card' in at ? (app.hand.kind === 'empty' ? grab(nth('.cards .card', app.run?.offers, at.card)?.querySelector('.card-fig')) : null)
    : grab(nth('.shelf .ware', app.run?.shop?.items, at.ware)?.querySelector('.ware-art'))
}
