import './theme.css'
import './hud.css'
import './screens.css'
import type { Lesson, MountUi } from '../app/contract.ts'
import type { DeskItem, GameEvent, RunState } from '../core/types.ts'
import { onSettings } from '../app/settings.ts'
import { REFUSALS } from '../content/index.ts'
import { mainAction, roundDone, type Action } from './action.ts'
import { Arrivals } from './arrive.ts'
import { BuildingCard } from './buildingcard.ts'
import { chooseDie } from './choose.ts'
import { openCodex } from './codex.ts'
import { ComboBoard } from './combos.ts'
import { reflow } from './count.ts'
import { familiar, onDesk } from './desk.ts'
import { h } from './dom.ts'
import { End } from './end.ts'
import type { Spots } from './fly.ts'
import { Hooks } from './hooks.ts'
import { Ledger } from './ledger.ts'
import { jackpot } from './jackpot.ts'
import { LessonEnd } from './lesson.ts'
import { newsMark } from '../app/news.ts'
import { lessonRound } from '../core/lesson.ts'
import { isStar } from '../core/stars.ts'
import { isTrialRound } from '../core/state.ts'
import { token } from './look.ts'
import { confirm, openPause, openSettings, reaps, skipLessons } from './menus.ts'
import { announce } from './news.ts'
import { Offers } from './offers.ts'
import { OldCity } from './oldcity.ts'
import { bestMove } from './order.ts'
import { Origins } from './origins.ts'
import { Path } from './path.ts'
import { placesOf } from './places.ts'
import { closePop, sayNo } from './pop.ts'
import { startPulse } from './pulse.ts'
import { PieceBox, Purse } from './purse.ts'
import { Reroll } from './reroll.ts'
import { RewardBox, Roads } from './roads.ts'
import { Score } from './score.ts'
import { Screens } from './screens.ts'
import { Setup } from './setup.ts'
import { Shop } from './shop.ts'
import { Signposts } from './signposts.ts'
import { setupTerms } from './terms.ts'
import { hushTips } from './tip.ts'
import { Title } from './title.ts'
import { Tools } from './tools.ts'
import { Tray } from './tray.ts'
import { TrialSeal } from './trialseal.ts'
import { replayed, Turns } from './turns.ts'
import { warmUp } from './warm.ts'

/** Сколько миллисекунд держится лента пройденного раунда: чуть дольше, если за ней экран сменится сам. И сколько игрок смотрит на проигранный. Первые `SEEN` из них щелчка не слушают: игрок мог ещё торопить кубики пробелом. */
const FEAST = 1500, LAST = 1900, LOSS = 1900, SEEN = 350
/** Из награды сразу в лавку: столько видно город между двумя экранами. */
const STEP = 420
/** Миг, который нельзя перебивать. `skip`: игрок торопит. `over`: кончить сразу, началось другое. `feast`: раунд кончился, миг обрывает и щелчок, а большой кнопки в это время нет. */
interface Moment { skip: () => void; over: () => void; feast?: boolean }

export const mountUi: MountUi = (app, root, scene) => {
  setupTerms(() => app.run)
  onSettings((s) => document.documentElement.classList.toggle('calm', s.calm))
  startPulse()
  const screens = new Screens(root)

  // ───────── Стол ─────────
  const turns = new Turns(app), origins = new Origins(), ledger = new Ledger(app), path = new Path(app, ledger), seal = new TrialSeal(), hooks = new Hooks(app), purse = new Purse(app)
  const pieces = new PieceBox(app), tray = new Tray(app, origins), score = new Score(app), dock = new ComboBoard('dock')
  new BuildingCard(app, scene)
  const tools = new Tools(app, { board: () => toggleBoard(), menu: () => screens.onEscape() })
  const spots: Spots = { tray: () => tray.el, pieces: () => pieces.el, range: () => purse.range, hooks: () => hooks.newest, board: () => tools.el }
  const offers = new Offers(app, tray, spots)

  const again = new Reroll(app, tray, () => reroll())
  const go = h('button', { class: 'plate go', type: 'button', onclick: () => act() })
  tray.bar.append(again.el)

  // ───────── Что стоит на столе ─────────
  const arrivals = new Arrivals(app)
  let lesson: Lesson | null = null
  /** Что на столе прямо сейчас. */
  let here: ReadonlySet<DeskItem> = new Set()
  /** Забег, для которого стол уже разложен: знакомые вещи стоят сразу, новые въезжают. */
  let laid = ''
  function lay(run: RunState) {
    const seed = run.seed + (run.lesson ?? ''), opening = laid !== seed || !!away, known = opening ? familiar(run, app.profile) : null
    laid = seed
    here = onDesk(run, app.profile)
    // Забег открыли с середины: стол уже был разложен, и ничего не едет.
    const fresh = run.stats.launches === 0
    const put = (el: HTMLElement, item: DeskItem, from: 'left' | 'right' | 'top', label?: string) => arrivals.set(el, here.has(item), from, !!known && (!fresh || known.has(item)), label)
    put(path.el, 'rounds', 'top'); put(hooks.el, 'hooks', 'top'); put(seal.el, 'trial', 'right')
    put(purse.coins, 'coins', 'left'); put(purse.range, 'range', 'left')
    put(tools.undo, 'undo', 'right', 'Вернёт прошлый шаг'); put(tools.speed, 'pace', 'right', 'Ускорит кубики'); put(tools.board, 'board', 'right')
  }

  /** Лента пройденного раунда, награды летят в запас, проигранный ход ещё на глазах. Пробел это обрывает. `then`: что делать, когда миг кончился сам, а не из-за новых событий. */
  let moment: Moment | null = null
  function hold(ms: number, end = () => {}, feast = false, then = () => {}) {
    const since = performance.now(), over = () => { if (moment !== own) return; clearTimeout(timer); moment = null; end() }, done = () => { if (moment === own) { over(); paint(); then() } }
    const timer = window.setTimeout(done, ms), own: Moment = { feast, over, skip: () => { if (!feast || performance.now() - since > SEEN) done() } }
    moment = own
  }
  // Щелчок по столу пропускает праздник и делает своё дело как обычно.
  addEventListener('pointerdown', () => { if (moment?.feast) moment.skip() }, true)
  /** Кубики падают в лоток: итог открывать рано. */
  let rolling = false
  /** Раунд пройден, и в городе делать больше нечего: лавка открывается сама. Остались карты за лишние ходы, открыто меню или свиток: тогда в неё ведёт кнопка. */
  const onward = () => { const { run } = app; if (run?.phase === 'build' && roundDone(run) && !run.offers && !run.rewards.length && !away && !moment && !app.busy && !screens.open && !ledger.unrolled) app.send({ type: 'openShop' }) }
  /** Игрок сдался сам, а не проиграл раунд. */
  let quit = false
  const action = (): Action | null => moment ? { label: 'Дальше', run: moment.skip }
    : place === end.el ? end.main
    : mainAction(app, scene)
  /** Игрок отметил кубики, и перебросить их есть чем: большим становится переброс. */
  const picking = () => { const run = app.run; return run?.phase === 'tray' && !app.busy && tray.chosen.size > 0 && tray.canReroll([...tray.chosen]) }

  // ───────── Большие экраны: в каждый миг открыт один или ни одного ─────────
  const codex = () => openCodex(app, screens), options = () => openSettings(app, screens, { lessons: () => { app.sendProfile({ type: 'lessons', set: 'reset' }); screens.closeAll(); chain(() => app.startLesson(app.nextLesson()!)) } })
  const shop = new Shop(app, screens, spots), roads = new Roads(app), reward = new RewardBox(app, spots)
  /** Пока едут кубики, забег на столе ещё прежний, и новый он бы затёр. Поэтому ход мгновенно доезжает, и только потом идёт дело. */
  const settled = (act: () => void) => {
    if (!app.busy) { act(); return }
    const off = app.on('busy', (on) => { if (!on) { off(); act() } })
    app.pause(false)
    scene.skip()
  }
  const isOver = () => app.run?.phase === 'won' || app.run?.phase === 'lost'
  /** Урок записан в профиль, и сразу начинается следующий: экранов между ними нет. */
  let hop = false
  const chain = (start: () => void) => settled(() => { hop = true; app.leaveRun(); hop = false; start() })
  const finish = new LessonEnd(app, turns, chain)
  /** Та же земля и те же гильдии с первого раунда: прошлая игра кончается, отдаёт свечи, и сразу начинается новая. Последний ход доехал до победы: тогда показываем её. */
  const restart = () => settled(() => {
    if (!app.run || app.run.phase === 'won') return
    const { land, guilds } = app.run
    chain(() => app.startRun({ land, guilds }))
  })
  const giveUp = () => settled(() => { if (!isOver()) app.send({ type: 'giveUp' }) })
  /** Нынешний раунд с первого хода. Последний ход доехал до победы: ядро откажет, и раунд идёт дальше сам. */
  const retry = () => settled(() => { if (app.run && app.run.phase !== 'won' && !roundDone(app.run)) app.send({ type: 'replayRound', from: 'first' }) })
  const end = new End(app, turns, () => { away = afterRun(); app.leaveRun() }, restart)
  /** Прошлый забег ещё идёт: спрашиваем, прежде чем его закончить. */
  const guard = (start: () => void) => {
    if (!app.run) { start(); return }
    if (app.run.lesson || isOver()) { chain(start); return }
    confirm(screens, 'Закончить прошлую игру?', reaps(app), 'Начать новую', () => chain(start))
  }
  /** Откуда игрок пришёл на сборы: туда вернёт и «Назад». */
  let from: 'title' | 'city' = 'title'
  const setup = new Setup(app, () => go2(from), guard)
  /** Большая кнопка вне забега: урок, сборы или сразу город, если выбирать не из чего. */
  function play() {
    const next = app.nextLesson()
    if (next) guard(() => app.startLesson(next))
    else if (setup.choice()) { from = away === 'city' ? 'city' : 'title'; go2('setup') }
    else setup.start()
  }
  const city = new OldCity(app, { play, resume: () => go2(null), codex, settings: options, title: () => go2('title') })
  const title = new Title(app, { resume: () => go2(null), play, skip: () => skipLessons(screens, () => settled(() => { app.sendProfile({ type: 'lessons', set: 'skip' }); if (app.run?.lesson) app.leaveRun(); play() })), city: () => go2('city'), codex, settings: options })
  /** Где игрок вне забега. null: он за столом, экран выбирает забег. */
  let away: 'title' | 'city' | 'setup' | null = ['state', 'fixture'].some((key) => new URLSearchParams(location.search).has(key)) ? null : 'title'
  let place: HTMLElement | null = null
  /** Куда ведёт конец забега. С пустыми руками в старом городе делать нечего: проиграл и зажечь ничего не можешь, тогда сразу к новой игре. */
  function afterRun(): typeof away {
    if (app.run?.phase === 'won' || city.can({ ...app.profile, candles: app.profile.candles + app.candles() })) return 'city'
    from = 'title'
    return setup.choice() ? 'setup' : 'title'
  }
  /** Вернулся за стол, а раунд уже пройден (сохранение прошлой версии ждало кнопки): посмотрел на город, и лавка открывается сама. */
  function go2(where: typeof away) { away = where; show(); if (!where) window.setTimeout(onward, FEAST) }

  /** Какой экран сейчас нужен. */
  function wanted(): HTMLElement | null {
    const run = app.run
    if (away === 'title') return title.el
    if (away === 'setup') return setup.el
    if (away === 'city' || !run) return city.el
    if (moment) return null
    if (run.phase === 'won' || run.phase === 'lost') return run.lesson ? finish.el : end.el
    // Награда ждёт выбора раньше лавки: она уже лежит на столе, когда лавка открылась.
    if (run.rewards.length) return reward.el
    return run.phase === 'shop' ? shop.el : run.phase === 'roads' ? roads.el : null
  }
  function show() {
    const run = app.run, next = wanted()
    if (next === title.el) title.update()
    if (next === setup.el) { if (place !== next) setup.open(); else setup.update() }
    if (next === city.el) { city.update(app.profile, place !== next); app.news('oldCity') }
    if (run) {
      if (next === end.el) end.update(run, quit)
      if (next === finish.el) finish.update(run)
      if (next === shop.el) shop.update(run)
      if (next === roads.el) roads.update(run)
      if (next === reward.el) reward.update(run)
    }
    if (next !== finish.el) finish.leave()
    if (next !== city.el) city.leave()
    const hidden = desk.classList.contains('hide')
    if (!desk.classList.toggle('hide', !run || !!away) && hidden) reflow()
    desk.dataset.over = next === shop.el ? 'shop' : next === reward.el ? 'reward' : next === finish.el ? (run?.phase === 'won' ? 'dim' : '') : next ? 'full' : ''
    if (next === place) return
    hushTips(); closePop()
    const old = place
    place = next
    if (old) { old.classList.remove('on'); old.setAttribute('inert', ''); window.setTimeout(() => { if (place !== old) old.remove() }, 320) }
    if (next) { next.removeAttribute('inert'); root.append(next); void next.offsetWidth; next.classList.add('on') }
  }

  const frozen = h('button', { class: 'frozen', type: 'button', onclick: () => app.pause(false) }, h('b', null, 'Пауза'), h('span', null, 'Продолжить'))
  const posts = new Signposts(app, scene)
  const desk = h('div', { class: 'desk' }, posts.el, path.el, hooks.el, seal.el, purse.el, pieces.el, tools.el, dock.el, score.el, offers.el, tray.el, ledger.el, offers.call, frozen)
  root.append(desk)

  function act() {
    if (picking()) { reroll(); return }
    const next = action()
    if (!next) return
    if (next.wait) { sayNo(next.wait); offers.nudge(); return }
    next.run()
  }
  function reroll() {
    const run = app.run
    if (!run || run.phase !== 'tray' || app.busy) return
    if (!tray.chosen.size) { sayNo(run.rerollsLeft ? 'Сначала выбери кубики.' : REFUSALS.noRerolls); return }
    app.send({ type: 'reroll', dice: [...tray.chosen] })
  }

  /** Большая кнопка одна: в лотке она стоит на доске, на стройке на самом лотке. Выбрал кубики, и большим становится переброс. */
  function paintBar() {
    const run = app.run
    if (!run) return
    // Кубики едут: перебрасывать уже нечего, внизу остаётся одна кнопка.
    const next = action(), inTray = run.phase === 'tray', throwing = inTray && (rolling || !app.busy), pick = picking(), home = inTray ? score.bar : tray.bar
    if (go.parentElement !== home) home.append(go)
    // Одно приглашение за раз: пока карты не разобраны, смотрят на них.
    go.classList.toggle('hide', !next || !!next.wait || rolling || !!moment?.feast)
    go.classList.toggle('glow', !!next?.glow && !pick)
    if (next) { go.dataset.look = next.look ?? ''; go.replaceChildren(...(next.look ? [token('tent')] : []), next.label) }
    score.update(run, { rolling, pale: pick, plain: !here.has('combos') })
    path.guess(run, rolling)
    // В ходе урока, где перебросов нет, нет и кнопки.
    again.update(run, { on: throwing && (!run.lesson || app.rules().rerolls > 0), pick })
  }

  const board = new ComboBoard('big', true)
  function toggleBoard() {
    if (board.el.isConnected) { screens.close(board.el.parentElement!); return }
    if (!app.run) return
    board.update(app)
    board.follow(app)
    screens.show(h('div', { class: 'veil', onclick: () => toggleBoard() }, board.el))
  }

  // ───────── События приложения ─────────
  /** `events`: что случилось с прошлого раза. Пусто: отмена, загрузка или сменился экран. */
  function paint(events: readonly GameEvent[] = []) {
    const run = app.run
    show()
    if (!run) return
    desk.dataset.phase = run.phase
    desk.classList.toggle('busy', app.busy)
    seal.update(run); hooks.update(run, slept(run)); purse.update(run, events.length > 0); pieces.update(run, app.hand); tools.update()
    arrange(run)
  }
  /** «Новые звёзды»: ждёт, пока стол освободится от карточек, и молчит, если кубики уже брошены. */
  const starry = (round: number) => {
    const { run } = app
    if (run?.phase !== 'build' || run.round !== round || run.launch > 1 || away) return
    if (screens.open || app.busy) window.setTimeout(() => starry(round), 300)
    else path.say('Новые звёзды')
  }
  /** Амулеты, которые промолчали в проигранном ходу урока. */
  function slept(run: RunState): ReadonlySet<string> {
    const last = run.lesson && run.phase === 'lost' ? turns.list.at(-1) : undefined, worked = new Set([...(last?.steps ?? []), ...(last?.shares ?? [])].flatMap((x) => (x.by === 'amulet' ? [x.id] : [])))
    return new Set(last ? run.amulets.map((a) => a.id).filter((id) => !worked.has(id)) : [])
  }
  /** То, что зависит и от нынешней подсказки: она может просить показать, куда переставить кубик. */
  function arrange(run: RunState) {
    lay(run)
    path.update(run, turns.list, { trials: here.has('trial') || (run.phase !== 'lost' && !run.lesson && isTrialRound(run.round + 1) && (run.phase === 'shop' || run.phase === 'roads')), coins: here.has('coins'), between: (run.phase === 'shop' || run.phase === 'roads') && !moment })
    offers.update(run, !here.has('offers') || !!moment, here.has('refuse') && !run.lesson)
    tray.lead(lesson?.about() === 'orderPays' ? bestMove(app) : null)
    posts.update(run)
    tray.el.classList.toggle('aimless', !here.has('gate'))
    // Множители зависят от выпавших кубиков, и вне лотка таблицу не видно.
    if (run.phase === 'tray') dock.update(app)
    dock.el.classList.toggle('in', here.has('board') && run.phase === 'tray')
    dock.follow(app)
    paintBar()
  }
  /** Забег с прошлого раза: по нему видно, что раунд переигрывают. */
  let shown: RunState | null = null
  app.on('state', ({ run, events }) => {
    if (hop) return
    closePop(); hushTips(); ledger.close()
    if (events.length) arrivals.moved()
    const launched = events.some((e) => e.e === 'total'), won = launched && !!run && run.gathered >= run.tribute, over = run?.phase === 'won' || run?.phase === 'lost'
    const back = !!run && replayed(shown, run), moves = !!run?.lesson && run.round > 1 && !!shown && shown.lesson === run.lesson && shown.round < run.round && !!lessonRound(run)?.town
    shown = run
    turns.follow(run, events); origins.follow(run, events)
    rolling = events.some((e) => e.e === 'rolled')
    if (events.length) quit = over && !launched
    if (events.length && run?.phase === 'lost') end.prepare(run)
    // Новый забег начался или старый закончился: уходим с заставки и сборов, после конца идём в старый город.
    if (run && events.length) away = null
    else if (!run && away === null) away = 'city'
    moment?.over()
    moment = null
    // За лишние ходы монеты приходят в миг победы, остальные награды раунда при выходе в лавку.
    const paid = events.some((e) => e.e === 'money' && (e.why === 'round' || e.why === 'spare' || e.why === 'combo')), last = run?.phase === 'won'
    if (paid && run) purse.income.note(run, events)
    /** Лента пройденного раунда и остальные награды. Проигран: миг, чтобы увидеть, сколько не хватило. */
    const reap = (events: readonly GameEvent[]) => {
      const cash = run && !away && paid ? purse.cash(events, { prize: path.prize, spare: path.spare, amulets: hooks.el }, won ? SEEN : 0) : null
      if (won) hold(last && run!.lesson ? 1150 : run!.offers ? FEAST : LAST, () => { cash?.skip(); path.rest() }, true, onward)
      // Проигран: у цели стоит, сколько не хватило, и экран поражения приходит сам.
      else if (launched && over) hold(run!.lesson ? 900 : LOSS, () => {}, true)
      // Лавка открывается, когда все награды раунда долетели до запаса.
      else if (cash) { const own: Moment = moment = { skip: cash.skip, over: cash.skip }; void cash.done.then(() => { if (moment === own) { moment = null; if (app.run) paint() } }) }
    }
    // Последний раунд урока ленты не просит: за ним сразу «Готово!».
    const ribbon = () => { if (won) path.feast(!last ? 'Раунд пройден!' : run!.lesson ? undefined : 'Город построен!', last) }
    // Редкую комбинацию празднуем первой: её монеты прилетают на самом празднике. Потом лента раунда, выбор амулета и лавка.
    const joy = run && !away ? jackpot(run, events, purse.coins) : null
    if (joy) {
      const since = performance.now(), own: Moment = moment = { feast: true, over: joy.skip, skip: () => { if (performance.now() - since > SEEN) joy.skip() } }
      void joy.done.then(() => { if (moment !== own) return; moment = null; reap(events.filter((e) => e.e !== 'money' || e.why !== 'combo')); paint(); ribbon() })
    } else reap(events)
    // Приз за последний ход забрали или от последней карты отказались: в городе делать нечего.
    if (!launched && run && !run.rewards.length && (place === reward.el || events.some((e) => e.e === 'money' && e.why === 'skip'))) window.setTimeout(onward, STEP)
    if (events.some((e) => e.e === 'shopOpened')) shop.open()
    tray.update(run, events)
    // Переигранный раунд возвращает прежние монеты: они не прилетают, а просто снова здесь.
    paint(back ? [] : events)
    if (!joy) ribbon()
    // В уроке город между раундами бывает другой. Без слов кажется, что здание у игрока забрали.
    if (moves) path.say('Новый город')
    // Звёзды каждый раунд ложатся заново, и дорога, проложенная к прошлым, огибает пустое место. В первых играх об этом говорит лента, когда карточки уже закрыты.
    if (run && !run.lesson && !back && app.profile.runs < 3 && run.round > 1 && events.some((e) => e.e === 'roundStarted') && run.board.pieces.some(isStar) && app.profile.hints.includes(newsMark('star'))) window.setTimeout(() => starry(run.round), 1600)
  })
  app.on('profile', () => { if (away === 'setup') setup.update(); else if (app.run && place === shop.el) shop.update(app.run) })
  app.on('busy', (on) => { if (hop) return; hushTips(); if (!on) rolling = false; tray.busy(on); paint() })
  app.on('hand', (hand) => { offers.hand(hand); if (hand.kind !== 'empty') ledger.close(); if (app.run) pieces.update(app.run, hand) })
  app.on('beat', ({ event, skipped }) => {
    path.beat(event); hooks.beat(event, skipped); purse.beat(event)
    if (event.e === 'depart') tray.depart(event.die)
    if (event.e === 'combo') dock.light(event.combo, event.small?.combo)
  })
  app.on('refused', async ({ refusal, command }) => {
    // Лоток полон: спрашиваем, какой кубик заменить, и повторяем ту же команду.
    if (refusal === 'needsSwap' && app.run && (command.type === 'buy' || command.type === 'takeReward')) {
      const swap = await chooseDie(app.run, screens, 'Какой кубик заменишь?', 'В лотке нет места.')
      if (swap !== null) app.send({ ...command, swap })
      return
    }
    // Пока вещь в руке, причину отказа уже показывает примерка у мыши: вторую такую же фразу не пишем.
    if (app.hand.kind === 'empty') sayNo(REFUSALS[refusal])
  })
  app.on('paused', (on) => frozen.classList.toggle('on', on && !screens.open))
  tray.onChoice = paintBar

  // ───────── Клавиши ─────────
  const pick = (i: number) => { if (place === roads.el) roads.pick(i); else if (place === reward.el) reward.pick(i); else if (!place && here.has('offers') && !moment) void offers.pick(i) }
  const pause = () => openPause(app, screens, { codex, board: () => toggleBoard(), title: () => go2('title'), settings: options, retry, restart, giveUp, skip: () => { app.sendProfile({ type: 'lessons', set: 'skip' }); chain(play) } })
  screens.onEscape = () => {
    if (closePop() || ledger.close() || tray.cancel()) return
    if (away === 'setup') go2(from)
    else if (away === 'city') go2('title')
    else if (place === finish.el && app.run?.phase === 'won') go2('title')
    else if (!away && app.run && (!isOver() || place === finish.el)) pause()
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

  warmUp(app)

  const places = placesOf({ app, scene, tray, offers, purse, pieces, path, hooks, seal, tools, dock: dock.el, go, again: again.el })
  return {
    // Пока открыта карточка поверх стола, развёрнут свиток или летят награды, подсказки ждут.
    place: (anchor) => (screens.open || ledger.unrolled || moment || place === finish.el ? null : places(anchor)),
    free: () => playing() && !moment,
    announce: (news) => announce(app, screens, news),
    follow(who) { lesson = who; return () => { if (app.run) arrange(app.run) } },
  }
}

const typing = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement
