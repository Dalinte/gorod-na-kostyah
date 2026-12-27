import { PIECES, TUTORIAL } from '../content/index.ts'
import type { DeskItem, RunState, TutorialMoment, TutorialStep } from '../core/types.ts'
import { cardsDone, mastersOf, onDesk } from '../ui/desk.ts'
import { Guide } from '../ui/guide.ts'
import { warmestCell } from '../ui/heatspot.ts'
import { building } from '../ui/look.ts'
import { bestMove, moveWords } from '../ui/order.ts'
import type { App, Ui } from './contract.ts'
import { onSettings, settings } from './settings.ts'

/** Столько миллисекунд подсказка должна пробыть на экране, чтобы считаться прочитанной. */
const READ = 1200
/** Пауза между двумя подсказками. */
const BREATH = 260

const isSign = (id: string) => !!PIECES.find((p) => p.id === id)?.sign

/**
 * Обучение. Шаг стоит в очереди, пока верно его условие `when`, а условие считается из забега: поэтому шаг нельзя
 * ни пропустить из-за соседа, ни потерять при перезагрузке. На экране одна подсказка, первая по списку из src/content/tutorial.ts.
 */
export function mountTutorial(app: App, ui: Ui): void {
  /** Что случилось в последнем запуске: из состояния этого не узнать. Живёт до следующего броска. */
  const lately = new Set<TutorialMoment>()
  const known = (id: string) => app.profile.hints.includes(id)
  const learn = (id: string) => { if (!known(id)) app.sendProfile({ type: 'hint', id }) }

  /** Верно ли условие шага прямо сейчас. */
  const holds = (s: TutorialStep, run: RunState | null): boolean => {
    if (s.when === 'runEnded') return !run && app.profile.runs > 0 && app.profile.candles > 0
    if (!run) return false
    const build = run.phase === 'build', tray = run.phase === 'tray', launches = run.stats.launches
    // Вне обучения счёт карт другой, там хватает числа домов.
    const cards = run.tutorial ? cardsDone(run) : run.board.buildings.length
    switch (s.when) {
      case 'runStart': return build && launches === 0
      case 'rolled': return tray && (!s.scripted || (launches === 0 && run.rerollsUsed === 0))
      case 'rerolled': return tray && run.rerollsUsed > 0
      case 'orderPays': return tray && !!bestMove(app)
      case 'scored': return build && launches > 0
      case 'offered': return !!run.offers && (!s.scripted || cards === 0)
      case 'warmHand': return build && !!warmestCell(app)
      case 'taken': return build && cards > 0
      // Новая клетка улицы берёт булыжник: пока запас пуст, учить изгибу рано.
      case 'takenAgain': return build && cards > 1 && run.stones > 0
      case 'shopOpened': return run.phase === 'shop' && !run.rewards.length
      case 'roadsShown': return run.phase === 'roads'
      // Порядок амулетов важен, когда их хотя бы два.
      case 'hung': return run.amulets.length > 1
      case 'trialShown': return onDesk(run).has('trial') && run.trials.length + run.nextTrials.length > 0 && (build || tray || run.phase === 'shop')
      case 'pieceTaken': return build && run.pieceBox.length > 0
      case 'signLaid': return build && run.board.pieces.some((p) => isSign(p.def) && !p.street)
      default: return lately.has(s.when) && build
    }
  }
  /** Карта, о которой говорит шаг: сейчас она лежит среди предложенных. */
  const card = (s: TutorialStep) => app.run?.offers?.find((o) => o.kind === 'building' && s.cards?.includes(o.def))
  /** Слова шага: имя карты и самый выгодный перенос подставляются из забега. */
  const words = (s: TutorialStep): string => {
    const offer = card(s), move = s.when === 'orderPays' ? bestMove(app) : null, m = move && moveWords(app, move)
    return s.text.replace('{карта}', offer?.kind === 'building' ? building(offer.def).name : '').replace('{кубик}', m?.die ?? '').replace('{место}', m?.place ?? '')
  }
  const stands = (s: TutorialStep): boolean => {
    const run = app.run
    return !known(s.id) && (s.run ?? 1) <= Math.min(3, app.profile.runs + 1) && (!s.scripted || !!run?.tutorial)
      && (!s.has || !!run?.board.buildings.some((b) => b.def === s.has)) && (!s.master || (!!run && mastersOf(run, app.profile, settings.hints).fresh.includes(s.master)))
      && (!s.cards || !!card(s))
      && holds(s, run)
  }
  /** Предмет такого шага приедет вместе с ним, поэтому ждать его на экране не надо: хватит свободного стола. */
  const ready = (s: TutorialStep) => !app.busy && (ui.place(s.at) !== null || (!!s.brings && ui.place('abacus') !== null))

  const guide = new Guide(() => { const id = guide.now?.id; if (id) learn(id); finish() })
  let timer = 0
  const finish = () => { guide.hide(); refresh(); clearTimeout(timer); timer = window.setTimeout(turn, BREATH) }

  /** Выбрать, что сказать сейчас. */
  const turn = () => {
    clearTimeout(timer)
    const now = guide.now && TUTORIAL.find((s) => s.id === guide.now!.id)
    if (now && !known(now.id) && stands(now) && settings.hints) {
      // Перебросил кубики, и лучший ход уже другой: подсказка говорит о новом.
      if (words(now) !== guide.now!.text) { guide.show({ ...guide.now!, text: words(now) }); refresh() }
      return
    }
    if (now) {
      // Условие кончилось. Прочитанный шаг больше не нужен, непрочитанный вернётся в следующий раз.
      if (settings.hints && guide.seenFor > READ && !now.insists) learn(now.id)
      finish()
      return
    }
    if (!settings.hints) return
    const waiting = TUTORIAL.filter(stands), next = waiting.find(ready)
    if (next) { guide.show({ id: next.id, text: words(next), at: () => (app.busy ? null : ui.place(next.at)), closes: next.until === 'closed' }); refresh() }
    // Место подсказки может освободиться без событий игры: закрылось меню, доехала анимация.
    else if (waiting.length) timer = window.setTimeout(turn, 300)
  }

  /** Игрок сделал то, о чём говорит шаг: он больше не нужен, даже если его не успели показать. */
  const did = (moment: TutorialMoment) => {
    for (const s of TUTORIAL) if (s.until === moment && (stands(s) || moment === 'bent' || moment === 'ordered' || moment === 'nodeLit')) learn(s.id)
  }

  const refresh = ui.follow({
    waits() {
      const run = app.run, items = new Set<DeskItem>()
      if (run?.tutorial && run.round === 1 && settings.hints) for (const s of TUTORIAL) if (s.brings && s.id !== guide.now?.id && stands(s)) for (const item of s.brings) items.add(item)
      return items
    },
    nod() { if (guide.now?.closes) { learn(guide.now.id); finish() } },
    explained() { learn('why'); lately.delete('worked'); turn() },
    about: () => guide.now?.id ?? null,
  })

  let worked = false
  app.on('beat', ({ event }) => {
    if (event.e === 'depart' && event.t === 0) { did('launched'); worked = false }
    if (event.e === 'act') worked = true
    if (event.e === 'stall') lately.add('firstStall')
    if (event.e === 'total' && worked) lately.add('worked')
  })
  app.on('city', (e) => {
    if (e.e === 'rolled') { did(e.rerolled.length ? 'rerolled' : 'rolled'); lately.clear() }
    if (e.e === 'built' || e.e === 'raised' || e.e === 'dieGained' || e.e === 'pieceGained') did('taken')
    // Игрок пошёл дальше и взял карту: рассказ о прошлом запуске уступает место следующему.
    if (e.e === 'built' || e.e === 'raised' || e.e === 'dieGained' || e.e === 'pieceGained' || e.e === 'money') lately.delete('worked')
    if (e.e === 'amuletHung') did('bought')
    if (e.e === 'roundStarted' && e.round > 1) did('roadChosen')
  })
  let last: RunState | null = app.run
  app.on('state', ({ run }) => {
    // Улица изменилась, а дома стоят где стояли: игрок потянул её сам.
    const street = (r: RunState) => JSON.stringify(r.board.streets.map((s) => s.cells)), houses = (r: RunState) => JSON.stringify(r.board.buildings.map((b) => b.cell))
    if (run && last?.phase === 'build' && run.phase === 'build' && houses(run) === houses(last) && street(run) !== street(last)) did('bent')
    if (run?.phase === 'tray' && last?.phase === 'tray' && run.tray.map((t) => t.die).join() !== last.tray.map((t) => t.die).join()) did('ordered')
    last = run
    turn()
  })
  let lit = app.profile.lit.length
  app.on('profile', (p) => { if (p.lit.length > lit) { lit = p.lit.length; did('nodeLit') } })
  app.on('busy', (on) => { if (!on) turn() })
  app.on('hand', () => turn())
  onSettings(() => turn())
}
