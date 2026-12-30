import { HINTS, LANDS, PIECES, WEAK_COMBOS } from '../content/index.ts'
import { lessonOf } from '../core/lesson.ts'
import type { LessonRound, RunState, TutorialMoment, TutorialSpot, TutorialStep } from '../core/types.ts'
import { Guide } from '../ui/guide.ts'
import { BRIDGE, bridgeSpot, idleBridge, through } from '../scene/bridge.ts'
import { bestMove, spareDice } from '../ui/order.ts'
import type { App, Ui } from './contract.ts'
import { newsMark } from './news.ts'
import { onSettings, settings } from './settings.ts'

/** Столько миллисекунд подсказка должна пробыть на экране, чтобы считаться прочитанной. */
const READ = 1200
/** Пауза между двумя подсказками. */
const BREATH = 260
/** Как часто урок смотрит на то, о чём игра событиями не говорит: выбранные кубики, открытое меню, доехавшую анимацию. */
const LOOK = 180
/** Столько первых игр игра намекает на порядок кубиков. */
const NOVICE = 3

const isSign = (id: string) => !!PIECES.find((p) => p.id === id)?.sign

/** Амулеты считаются слева направо. Совет нужен, только если перестановка двух соседних заметно поднимет ход. */
let weighed: { of: RunState; pays: boolean } | null = null
function swapPays(app: App, run: RunState): boolean {
  if (run.amulets.length < 2) return false
  if (weighed?.of !== run) {
    const order = run.amulets.map((_, i) => i), now = app.tryAmulets(order)
    weighed = { of: run, pays: order.slice(1).some((_, i) => app.tryAmulets(order.map((x) => (x === i ? i + 1 : x === i + 1 ? i : x))) > now * 1.1) }
  }
  return weighed.pays
}

/**
 * Подсказки. Шаг стоит в очереди, пока верно его условие `when`, а условие считается из забега: поэтому шаг нельзя
 * ни пропустить из-за соседа, ни потерять при перезагрузке. На экране одна подсказка, первая по списку.
 * В уроке список свой у каждого раунда. Рука показывает новое, а в задаче молчит, пока игрок сам не попросит подсказку. В обычном забеге подсказку видят один раз в жизни.
 */
export function mountTutorial(app: App, ui: Ui): void {
  /** Что случилось в последнем ходу: из состояния этого не узнать. Живёт до следующего броска. */
  const lately = new Set<TutorialMoment>()
  /** Шаги урока, которые игрок уже сделал в этой попытке. */
  const done = new Set<string>()
  /** Раунд урока, к которому готовится игрок: в лавке это следующий. */
  const roundOf = (run: RunState): LessonRound | undefined => lessonOf(run)?.rounds[run.round - (run.phase === 'shop' ? 0 : 1)]
  /** Задача, к которой игрок попросил подсказку. */
  let asked: LessonRound | undefined
  /** Дорога урока лежит как в начале. Смотрим на город, а не на память: она не переживает перезагрузку. */
  const untouched = (run: RunState) => JSON.stringify(run.board.streets[0]!.cells) === JSON.stringify(roundOf(run)?.town?.street ?? LANDS.find((l) => l.id === run.land)!.street)
  const steps = (): readonly TutorialStep[] => {
    const { run } = app, round = run && roundOf(run)
    return !run ? [] : !round ? HINTS : [...(round.steps ?? []), ...(asked === round ? round.help ?? [] : [])]
  }
  const known = (id: string) => done.has(id) || app.profile.hints.includes(id)
  const learn = (id: string) => { if (known(id)) return; if (app.run?.lesson || steps().find((s) => s.id === id)?.insists) done.add(id); else app.sendProfile({ type: 'hint', id }) }

  /** Верно ли условие шага прямо сейчас. */
  const holds = (s: TutorialStep, run: RunState): boolean => {
    if (s.turn && s.turn !== run.launch) return false
    const build = run.phase === 'build', tray = run.phase === 'tray', launches = run.stats.launches
    switch (s.when) {
      case 'runStart': return build && launches === 0 && !run.offers
      case 'rolled': return tray && run.rerollsUsed === 0
      // Все лишние кубики выбраны: следующего, который стоит щёлкнуть, уже нет.
      case 'spare': case 'chosen': return tray && run.rerollsLeft > 0 && spareDice(run).length > 0 && (ui.place('spare') === null) === (s.when === 'chosen')
      case 'rerolled': return tray && run.rerollsUsed > 0
      // В уроке сначала решают, что перебросить: рука ждёт готовой комбинации или последнего переброса.
      case 'orderPays': return tray && !!bestMove(app) && (!run.lesson || !run.rerollsLeft || !WEAK_COMBOS.has(app.forecast()?.combo ?? 'scatter'))
      case 'orderDoubles': return tray && app.profile.runs < NOVICE && (bestMove(app)?.total ?? 0) >= 2 * (app.forecast()?.total ?? Infinity)
      case 'scored': return build && launches > 0
      case 'offered': return build && !!run.offers && (!s.card || run.offers.some((o) => 'def' in o && o.def === s.card))
      // Усилил дом сам: второй раз говорить не о чем.
      case 'sameCard': return build && run.board.buildings.every((b) => b.level < 2) && !!run.offers?.some((o) => o.kind === 'building' && run.board.buildings.some((b) => b.def === o.def && b.level < 3))
      case 'taken': return build && run.board.buildings.length > 0
      // Совет о гранях приходит к свежему броску: до него в лотке лежат старые кубики, и щёлкать по ним незачем.
      case 'takenAgain': return tray && run.rerollsUsed === 0 && run.board.buildings.length > 1
      // Есть ли выгодный изгиб, считает сцена. Место появится, когда она его найдёт. В уроке просим один раз: дальше дорога уже не та.
      case 'bendPays': return build && !run.offers && (!run.lesson || untouched(run))
      case 'tooLong': return build && !run.offers && run.board.streets[0]!.cells.length > app.rules().range
      case 'nextRound': return build && run.round > 1 && run.launch === 1
      // Сначала лавку представляет карточка, она приходит через секунду. Подсказка раньше неё мелькнула бы и пропала.
      case 'shopOpened': return run.phase === 'shop' && !run.rewards.length && app.profile.hints.includes(newsMark('shop'))
      case 'roadsShown': return run.phase === 'roads'
      case 'hung': return !!run.sample.length && swapPays(app, run)
      case 'bridgeTaken': return build && !run.offers && run.pieceBox.includes(BRIDGE) && !!bridgeSpot(run)
      case 'bridgeIdle': { const at = build && !run.offers ? idleBridge(run) : null; return !!at && !!through(run, at) }
      case 'pieceTaken': return build && !run.offers && run.pieceBox.some((id) => id !== BRIDGE)
      case 'signLaid': return build && run.board.pieces.some((p) => isSign(p.def) && !p.street)
      default: return lately.has(s.when) && build
    }
  }
  /** О выборе кубиков игра событий не шлёт: кончился ли такой шаг, видно по самому столу. */
  const over = (s: TutorialStep, run: RunState) => s.until === 'chosen' && holds({ ...s, when: 'chosen' }, run)
  const stands = (s: TutorialStep) => !!app.run && !known(s.id) && holds(s, app.run) && !over(s, app.run)
  const spot = (at: TutorialSpot) => () => (app.busy ? null : ui.place(at))

  const guide = new Guide(() => { const id = guide.now?.id; if (id) learn(id); finish() })
  const current = () => (guide.now ? steps().find((s) => s.id === guide.now!.id) : undefined)
  /** Урок без единой подсказки непонятен, поэтому выключатель действует только в обычном забеге. */
  const speaks = () => settings.hints || !!app.run?.lesson
  let timer = 0
  const finish = () => { guide.hide(); refresh(); clearTimeout(timer); timer = window.setTimeout(turn, BREATH) }

  /** Выбрать, что сказать сейчас. */
  const turn = () => {
    clearTimeout(timer)
    const wake = () => { if (app.run?.lesson) timer = window.setTimeout(turn, LOOK) }
    const now = current()
    if (guide.now && now && speaks() && stands(now)) return wake()
    if (guide.now) {
      // Условие кончилось. Прочитанный шаг больше не нужен, непрочитанный вернётся в следующий раз.
      if (now && speaks() && guide.seenFor > READ && !now.insists) learn(now.id)
      return finish()
    }
    if (!speaks()) return
    const waiting = steps().filter(stands), next = app.busy ? undefined : waiting.find((s) => ui.place(s.at) !== null)
    if (next) {
      const { hand } = next
      guide.show({
        id: next.id, text: next.text, at: spot(next.at), closes: next.until === 'closed',
        hand: hand && ('click' in hand ? { from: spot(hand.click) } : { from: spot(hand.drag), to: spot(hand.to) }),
      })
      refresh()
    }
    // Место подсказки может освободиться без событий игры: закрылось меню, доехала анимация.
    if (app.run?.lesson) wake()
    else if (waiting.length && !next) timer = window.setTimeout(turn, 300)
  }

  /** Игрок сделал то, о чём говорит шаг: он больше не нужен, даже если его не успели показать. */
  const did = (moment: TutorialMoment) => {
    // Настойчивый шаг ведёт дальше, пока ещё есть что сделать: переставил кубик, а рядом лежит следующий.
    for (const s of steps()) if (s.until === moment && (s.insists ? !stands(s) : stands(s) || moment === 'bent' || moment === 'ordered')) learn(s.id)
  }

  const refresh = ui.follow({ about: () => current()?.when ?? null })

  app.on('beat', ({ event }) => {
    if (event.e === 'depart' && event.t === 0) did('launched')
    if (event.e === 'stall') lately.add('firstStall')
  })
  app.on('city', (e) => {
    if (e.e === 'rolled') { did(e.rerolled.length ? 'rerolled' : 'rolled'); lately.clear() }
    // Чему посвящён урок, то показываем на каждом броске, пока это выгодно: одного раза мало, чтобы привыкнуть.
    if (e.e === 'rolled') for (const s of steps()) if (s.insists) done.delete(s.id)
    if (e.e === 'built' || e.e === 'raised' || e.e === 'dieGained' || e.e === 'pieceGained') did('taken')
    if (e.e === 'pieceLaid') did('pieceLaid')
    if (e.e === 'amuletHung') did('bought')
  })
  let last: RunState | null = app.run
  app.on('state', ({ run }) => {
    // Новая попытка: показ идёт сначала. В задаче повторяется только подсказка, о которой игрок просил.
    if (run?.lesson !== last?.lesson) { done.clear(); asked = undefined }
    else if (run?.lesson && run.stats.launches < last!.stats.launches) for (const s of (roundOf(run)?.puzzle ? roundOf(run)?.help : roundOf(run)?.steps) ?? []) done.delete(s.id)
    // Дорога изменилась, а дома стоят где стояли: игрок потянул её сам.
    const street = (r: RunState) => JSON.stringify(r.board.streets.map((s) => s.cells)), houses = (r: RunState) => JSON.stringify(r.board.buildings.map((b) => b.cell))
    if (run && last?.phase === 'build' && run.phase === 'build' && houses(run) === houses(last) && street(run) !== street(last)) { did('bent'); lately.add('bent') }
    if (run?.phase === 'tray' && last?.phase === 'tray' && run.tray.map((t) => t.die).join() !== last.tray.map((t) => t.die).join()) did('ordered')
    last = run
    turn()
  })
  app.on('busy', (on) => { if (!on) turn() })
  app.on('hand', () => turn())
  app.on('help', (run) => { asked = roundOf(run) })
  onSettings(() => turn())
}
