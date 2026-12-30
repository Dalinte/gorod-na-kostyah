import { BUILDINGS, DICE, GUILDS, LANDS, NEWS, OLD_CITY, PIECES, TRIALS } from '../content/index.ts'
import type { BuildingDef, DieKindDef, GuildDef, GuildId, LandDef, LandId, NewsDef, NewsId, NumKey, PieceDef, ProfileState, RunState, TrialId } from '../core/types.ts'
import { lessonRound } from '../core/lesson.ts'
import { isStar } from '../core/stars.ts'
import { num, plural } from '../ui/dom.ts'
import { numAt } from '../ui/num.ts'
import type { App, Ui } from './contract.ts'
import { settings } from './settings.ts'

/** Столько миллисекунд игрок смотрит на новый экран, прежде чем карточка его накроет. */
const LOOK_ROUND = 1000
/** Столько длится праздник пройденного раунда: карточка ждёт его конца, иначе победы не увидеть. */
const FEAST = 1900
/** Как часто смотреть, не вернулся ли игрок за стол. */
const AWAY = 300
/** Отметка в профиле: эту карточку игрок уже видел. */
export const newsMark = (id: NewsId) => `news:${id}`
/** А такую у каждой гильдии своя: подарок новой гильдии игрок ещё не получал. */
const giftMark = (id: GuildId) => `gift:${id}`
/** И у каждого испытания: правило у него своё, и первая карточка о втором ничего не сказала. */
const trialMark = (id: TrialId) => `trial:${id}`
/** Земля со своим правилом тоже представляется сама: в Столице о двух казнах, на Ярмарке о кольце. */
const landMark = (id: LandId) => `land:${id}`
const ruled = (id: LandId): LandDef | undefined => LANDS.find((l) => l.id === id && (l.ring || l.small))
/** Карточка новой гильдии у каждой своя: `guild:cheat`. */
const guildOf = (id: NewsId): GuildDef | undefined => GUILDS.find((g) => id === `guild:${g.id}`)
/** Гильдии, которые открыл старый город, а игрок ни одного их здания ещё не видел. Открытая последней идёт первой. */
export const newGuilds = (profile: ProfileState): GuildId[] => [...profile.lit].reverse()
  .flatMap((id) => OLD_CITY.find((n) => n.id === id)?.opens.guild ?? []).filter((g) => !BUILDINGS.some((b) => b.guild === g && profile.seen.includes(b.id)))
/** Испытание, которое идёт или ждёт впереди. */
const trialOf = (run: RunState | null) => run?.trials[0] ?? run?.nextTrials[0]

/** Дом, который меняет грани навсегда. */
const lasts = (def: string) => !!BUILDINGS.find((b) => b.id === def)?.effects.some((e) => (Array.isArray(e.do) ? e.do : [e.do]).some((a) => a.op === 'engrave'))

/**
 * Новые вещи обычного забега по порядку важности и миг, когда каждая понадобилась.
 * Карточка урока показывается перед ним, если игрок не видел её в конце прошлого.
 */
const FIRST: readonly { id: NewsId; now: (run: RunState, profile: App['profile']) => boolean }[] = [
  { id: 'town', now: (r, p) => !p.runs && r.stats.launches === 0 },
  // В самом раунде, а не в лавке перед ним: там правило ещё не действует, и карточка путает. Заранее о нём говорит печать на полосе пути.
  { id: 'trial', now: (r) => r.phase === 'build' && r.trials.length > 0 && r.launch === 1 },
  // До выбора, а не после: иначе игрок берёт такую карту вслепую.
  { id: 'star', now: (r) => r.phase === 'build' && r.board.pieces.some(isStar) },
  { id: 'forever', now: (r) => !!r.offers?.some((o) => o.kind === 'building' && lasts(o.def)) },
  { id: 'shop', now: (r) => r.phase === 'shop' },
  { id: 'die', now: (r) => !!r.offers?.some((o) => o.kind === 'die') },
  { id: 'piece', now: (r) => !!r.offers?.some((o) => o.kind === 'piece') },
]

/** Фраза предмета без разметки: числа на месте, от термина осталось слово. Пояснений под карточкой нет, поэтому «навсегда» сказано прямо. */
const say = (def: PieceDef | DieKindDef | BuildingDef) => (typeof def.text === 'string' ? def.text : def.text[0])
  .replace(/\{([abc])(?::([^|}]+)\|([^|}]+)\|([^}]+))?\}/g, (_, key: NumKey, one?: string, few?: string, many?: string) => { const n = numAt(def.num, key, 1); return one ? `${num(n)} ${plural(n, one, few!, many!)}` : num(n) })
  .replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, key: string, shown: string) => shown || key).replace('навсегда', 'до конца игры')
/** Какой именно кубик, какая деталь, какое испытание пришли: карточка показывает их, а не слова вообще. */
function detail(id: NewsId, run: RunState | null): Partial<NewsDef> {
  const guild = guildOf(id)
  if (guild) return { title: guild.name, text: guild.motto, guilds: [guild.id] }
  const land = id === 'land' && run ? ruled(run.land) : undefined
  if (land) return { title: land.name, demo: land.id, text: land.text }
  const cards = [...(run?.offers ?? []), ...(run?.shop?.items ?? [])]
  const def = id === 'piece' ? PIECES.find((p) => cards.some((c) => c.kind === 'piece' && c.def === p.id)) : id === 'die' ? DICE.find((d) => cards.some((c) => c.kind === 'die' && c.def === d.id)) : undefined
  if (def) return { title: def.name, demo: def.id, text: say(def) }
  // Здание, а не слово «Навсегда»: игрок видел карточку и не понимал, к чему она.
  const house = id === 'forever' ? BUILDINGS.find((b) => lasts(b.id) && cards.some((c) => c.kind === 'building' && c.def === b.id)) : undefined
  if (house) return { title: house.name, building: house.id, demo: house.id, text: say(house) }
  const trial = id === 'trial' ? TRIALS.find((t) => t.id === trialOf(run)) : undefined
  return trial ? { ribbon: 'Испытание', title: trial.name, text: trial.text } : {}
}

/**
 * Карточки «Новое». Одна за раз и не больше одной между двумя ходами: остальные подождут следующего случая.
 * Экраны вне забега просят свою карточку сами: `app.news('oldCity')`.
 */
export function mountNews(app: App, ui: Ui, wait = LOOK_ROUND): void {
  const marksOf = (id: NewsId, guilds?: readonly GuildId[]) => { const trial = id === 'trial' ? trialOf(app.run) : undefined; const land = id === 'land' && app.run ? landMark(app.run.land) : undefined; return guilds?.map(giftMark) ?? (land ? [newsMark(id), land] : trial ? [newsMark(id), trialMark(trial)] : guildOf(id) ? [newsMark(id), newsMark('guilds')] : [newsMark(id)]) }
  const seen = (id: NewsId) => marksOf(id).every((mark) => app.profile.hints.includes(mark))
  /** Ход и экран, на котором карточку уже показали. Карточка земли открывает забег, и после неё в тот же ход могут прийти только подарки. */
  let shown = '', opened = ''
  let open = false
  /** Какой экран сейчас и с какого мига игрок его видит. */
  let screen = '', since = 0, timer: ReturnType<typeof setTimeout> | undefined
  const later = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => look(), ms) }
  /** Игрок за столом. Пока он на заставке или в меню, карточка ждёт, и время на осмотр ещё не пошло. */
  const seated = () => { if (ui.free()) return true; since = performance.now(); later(AWAY); return false }
  const rested = () => {
    const left = wait - (performance.now() - since)
    if (left > 0) later(left)
    return left <= 0
  }
  const queue: NewsId[] = []
  /** Игрок держит карту, тянет дорогу или кубик: карточка не обрывает жест, а ждёт его конца. */
  let pressed = false
  const held = () => pressed || app.hand.kind !== 'empty'

  const tell = async (id: NewsId, guilds?: readonly GuildId[]) => {
    const news = NEWS.find((n) => n.id === (guildOf(id) ? 'guild' : id))
    if (open || !news || (seen(id) && !guilds)) return
    open = true
    for (const mark of marksOf(id, guilds)) app.sendProfile({ type: 'hint', id: mark })
    try { await ui.announce({ ...news, ...detail(id, app.run), ...(guilds ? { guilds } : null) }) } finally { open = false }
    look()
  }
  const look = () => {
    // В уроке карточка обязательна, выключатель подсказок действует только в обычном забеге.
    if (!settings.hints && !app.run?.lesson) { queue.length = 0; return }
    if (open || app.busy || held()) return
    const asked = queue.shift()
    if (asked) { void tell(asked); return }
    const run = app.run
    if (!run || run.phase === 'won' || run.phase === 'lost' || run.rewards.length) return
    if (run.lesson) {
      // Карточка урока открывает его, новое здание приходит перед своим раундом, а лавка представляется, когда открылась.
      const news = run.phase === 'shop' ? 'shop' : run.phase === 'build' && run.launch === 1 && run.gathered < run.tribute ? lessonRound(run)?.news : undefined
      if (news && !seen(news) && seated() && (run.stats.launches === 0 || rested())) void tell(news)
      return
    }
    const here = `${run.seed} ${run.round} ${run.stats.launches} ${run.phase === 'shop' || run.phase === 'roads' ? run.phase : ''}`
    if (here === shown) return
    // Правило земли важнее всего: без него не понять, куда ставить здание и какие грани оставлять. Подарки идут сразу за ним.
    if (run.stats.launches === 0 && ruled(run.land) && !seen('land')) { if (seated() && rested()) { opened = here; void tell('land') } return }
    // Подарок лежит на столе с первой минуты: пока не скажешь, откуда «+12» на шестёрках, его не поймут.
    const gifts = run.stats.launches || run.land === LANDS[0]!.id ? [] : run.guilds.filter((g) => !app.profile.hints.includes(giftMark(g)))
    if (gifts.length) { if (seated() && rested()) { shown = here; void tell('gifts', gifts) } return }
    if (here === opened) return
    const next = FIRST.find((x) => !seen(x.id) && x.now(run, app.profile))
    if (next && seated() && rested()) { shown = here; void tell(next.id) }
  }
  app.on('state', ({ run, events }) => {
    const now = `${run?.seed} ${run?.phase} ${run?.round} ${run?.launch}`, feast = wait > 0 && events.some((e) => e.e === 'roundWon') ? FEAST : 0
    if (now !== screen || feast) { screen = now; since = performance.now() + feast }
    look()
  })
  app.on('busy', (on) => { if (!on) look() })
  app.on('hand', (hand) => { if (hand.kind === 'empty') look() })
  // Щелчок приходит сразу за отпущенной кнопкой, поэтому смотрим после него.
  globalThis.addEventListener?.('pointerdown', () => { pressed = true }, true)
  for (const end of ['pointerup', 'pointercancel']) globalThis.addEventListener?.(end, () => { pressed = false; setTimeout(look) }, true)
  app.on('news', (id) => { if (!seen(id) && !queue.includes(id)) queue.push(id); look() })
}
