/**
 * Договор между приложением, интерфейсом, сценой и звуком.
 *
 * Приложение хранит забег и профиль, передаёт команды ядру и рассказывает всем, что изменилось.
 * Интерфейс рисует всё, что лежит на столе и на экранах. Сцена рисует город и проигрывает запуск.
 * Между собой они не знакомы: общаются только через `App`.
 */
import type {
  AmuletId, BuildPreview, Cell, CityEvent, ComboId, Command, GameEvent, LaunchEvent, LaunchForecast, LessonId, NewRun, NewsDef, NewsId, PieceId, ProfileCommand,
  ProfileState, Refusal, Rules, RunState, ServiceId, StreetId, TutorialMoment, TutorialSpot, RoadId,
} from '../core/types.ts'
import type { Worth } from '../scene/worth.ts'
import type { Place } from '../ui/tip.ts'

/**
 * Что у игрока в руке. Берёт интерфейс (карта предложения, ящик деталей, кнопка «Перенести»),
 * а сцена показывает призрак под мышью, прогноз и отправляет команду. Правая кнопка и Esc опустошают руку.
 */
export type Hand =
  | { kind: 'empty' }                          // можно тянуть улицу и наводиться на здания
  | { kind: 'offer'; offer: number }           // здание из предложения
  | { kind: 'building'; building: number }     // переносим здание
  | { kind: 'piece'; piece: PieceId }          // деталь из ящика; у указателя сцена потом ведёт боковую улицу

export interface AppEvents {
  /** Состояние сменилось. После запуска приходит, когда анимация закончилась. */
  state: { run: RunState | null; events: readonly GameEvent[] }
  /** Событие запуска показано прямо сейчас. По нему живут счёты, звук и надписи. */
  beat: { event: LaunchEvent; skipped: boolean }
  /** События вне запуска, сразу после команды: стройка, покупки, бросок. */
  city: CityEvent
  /** Идёт анимация: команды не принимаются, кнопки неактивны. */
  busy: boolean
  /** Пауза: запуск замирает, пока её не снимут. */
  paused: boolean
  hand: Hand
  profile: ProfileState
  /** Команда не принята. Текст отказа лежит в REFUSALS. */
  refused: { refusal: Refusal; command: Command }
  /** Игрок навёлся на здание, амулет или карту дома: сцена подсвечивает, интерфейс показывает подсказку. */
  hover: Hover
  /** Сцена примерила карту под мышью ко всем местам. `best`: что прибавит новый дом на лучшей клетке, `raise`: что прибавит подъём дома, который уже стоит. null: прибавки нет. */
  weighed: { offer: number; best: Worth | null; raise: Worth | null }
  /** Игрок щёлкнул по зданию в городе: интерфейс предлагает перенести его или снести. */
  pick: { building: number }
  /** Интерфейс просит звук к своей анимации. Зовётся в её начале. */
  cue: Cue
  /** Экран просит показать карточку «Новое», если игрок её ещё не видел. */
  news: NewsId
  /** Игрок не справился с задачей урока и попросил подсказку: в новой попытке рука поведёт к решению. */
  help: RunState
}
/**
 * `slide`: предмет въехал на стол по сукну и встал, касание через 0,26 с.
 * `scroll`: свиток развернулся, шорох длится полсекунды.
 */
export type Cue = 'slide' | 'scroll'
/** `offer`: мышь на карте дома, и город показывает её числа на клетках, будто она уже в руке. */
export type Hover = { building: number } | { cell: Cell } | { offer: number } | null

export interface App {
  /** Забег, который видит игрок. Пока идёт анимация запуска, это состояние ДО него. */
  readonly run: RunState | null
  readonly profile: ProfileState
  readonly hand: Hand
  readonly busy: boolean
  readonly paused: boolean
  readonly canUndo: boolean

  /** Передать команду ядру. false: команда не принята, причина ушла в `refused`. */
  send(command: Command): boolean
  /** Вернуть прошлый шаг стройки или лавки. */
  undo(): boolean
  hold(hand: Hand): void
  hover(what: Hover): void
  /** Сцена досчитала карту, на которую навёлся игрок. */
  weighed(offer: number, best: Worth | null, raise: Worth | null): void
  pick(building: number): void
  pause(on: boolean): void
  /** Подать звук движению, о котором правила не знают: предмет въехал на стол, развернулся свиток. */
  cue(name: Cue): void
  /** Впервые открылось что-то вне забега: старый город, выбор гильдий. Карточка появится один раз. */
  news(id: NewsId): void
  /** Игрок попросил подсказку к задаче урока. */
  help(): void
  /** Занять игру на время своей анимации, например броска в лотке. */
  lock(until: Promise<unknown>): void

  /** Прогнозы. Считает ядро, результат запоминается до смены состояния. */
  forecast(): LaunchForecast | null
  /** Сколько принёс бы запуск, если кубики поедут в таком порядке. Только в лотке. */
  tryOrder(dice: readonly number[]): number
  /** Сколько принёс бы ход, если повесить амулеты в таком порядке: номера нынешних мест слева направо. */
  tryAmulets(order: readonly number[]): number
  /** Сколько прошлый бросок принёс бы в нынешнем городе. До первого запуска берётся пробный бросок. */
  worth(): number
  /** Насколько меньше принёс бы запуск `before` без этого здания или амулета. Так виден вклад двойников и помощников. */
  loss(before: RunState, without: { building: number } | { amulet: AmuletId }): number
  /** Доли домов в итоге хода `before`: вместе с тем, что привезли бы кубики без домов, они дают ровно итог. Ключ это номер дома. */
  shares(before: RunState): ReadonlyMap<number, number>
  /** Настоящий множитель каждой комбинации, которую можно собрать сейчас: улучшения и амулеты внутри. */
  mults(): Partial<Record<ComboId, number>>
  /** Дань раунда: следующего на выбранной дороге или любого будущего. */
  tribute(round: number, road?: RoadId): number
  /** Что изменит команда. `as`: примерить её к другому состоянию, например будто монет хватает. */
  preview(command: Command, as?: RunState): BuildPreview
  bend(street: StreetId, grab: Cell, to: Cell): readonly Cell[] | null
  sideStreet(from: Cell, into: Cell): readonly Cell[] | null
  rules(): Rules
  price(what: { item: number } | { service: ServiceId; building?: number } | 'refreshShop' | 'refreshOffers'): number

  /** Забег и профиль. */
  startRun(setup: Omit<NewRun, 'unlocked' | 'known' | 'seed'> & { seed?: string }): void
  /** Начать урок с начала. Прошлый забег или урок при этом заканчивается. */
  startLesson(id: LessonId): void
  /** Первый непройденный урок. null: все пройдены или пропущены. */
  nextLesson(): LessonId | null
  /** Сколько свечей даст забег, если закончить его сейчас. */
  candles(): number
  /** Закончить забег: отдать свечи и вернуться к карте города. */
  leaveRun(): void
  sendProfile(command: ProfileCommand): void

  on<K extends keyof AppEvents>(event: K, listen: (value: AppEvents[K]) => void): () => void
}

/** Сцена: `src/scene/index.ts` отдаёт `createScene: CreateScene`. */
export interface Scene {
  /** Показать забег сразу, без анимации: загрузка, отмена, новая земля. null: пустой стол под меню. */
  show(run: RunState | null): void
  /**
   * Проиграть команду. Для запуска зовёт `onBeat` в миг каждого события и заканчивается, когда казна всё посчитала.
   * Для стройки достаточно короткого движения. Скорость берётся из настроек.
   */
  play(before: RunState, events: readonly GameEvent[], after: RunState, onBeat: (event: LaunchEvent, skipped: boolean) => void): Promise<void>
  /** Мгновенно доиграть текущий запуск. */
  skip(): void
  /**
   * Прямоугольник в пикселях окна: рядом с ним стоят подсказки. null: сейчас не видно.
   * `bend` это клетка улицы, за которую выгоднее всего потянуть, `bendTo` клетка, до которой её вести. null: выгодного изгиба нет, он ещё считается или рука занята.
   * Пока подсказка спрашивает это место каждый кадр, сцена сама светит, куда тянуть.
   */
  place(what: 'gate' | 'treasury' | 'street' | 'bend' | 'bendTo' | { building: number } | { cell: Cell }): Place | null
}
export type CreateScene = (app: App, canvas: HTMLCanvasElement, overlay: HTMLElement) => Promise<Scene>

/** Подсказки глазами стола. */
export interface Lesson {
  /** О чём подсказка на экране: `orderPays` просит показать, куда переставить кубик. */
  about(): TutorialMoment | null
}

/** Интерфейс: `src/ui/index.ts` отдаёт `mountUi: MountUi`. */
export interface Ui {
  /** Где на экране предмет, о котором говорит обучение. */
  place(anchor: TutorialSpot): Place | null
  /** Обучение подключается к столу. Возвращает просьбу перерисовать стол: сменилась подсказка, и за ней приезжает предмет. */
  follow(lesson: Lesson): () => void
  /** Игрок за столом, и стол ничем не накрыт: ни заставкой, ни меню, ни летящими наградами. */
  free(): boolean
  /** Показать карточку «Новое» поверх стола. Обещание исполняется, когда игрок её закрыл. */
  announce(news: NewsDef): Promise<void>
}
export type MountUi = (app: App, root: HTMLElement, scene: Scene) => Ui

/** Звук: `src/audio/index.ts` отдаёт `mountSound: MountSound`. */
export type MountSound = (app: App) => void
