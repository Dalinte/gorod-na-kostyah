/**
 * Контракт ядра «Города на костях».
 *
 * Ядро это чистые функции: `apply(state, command)` возвращает новое состояние и журнал событий.
 * Сцена, интерфейс и звук проигрывают журнал и сами ничего не считают.
 * Правила словами лежат в `docs/GDD.md`. Здесь записано, как те же правила выглядят в данных.
 *
 * В запуске нет случайности: случай живёт в броске, предложениях, лавке и на развилках.
 * Поэтому прогноз всегда точный.
 */

// ─────────────────────────────────────────────────────────────
// 1. Простые типы
// ─────────────────────────────────────────────────────────────

/** Клетка поля: столбец слева направо и строка сверху вниз, отсчёт с нуля. */
export type Cell = readonly [x: number, y: number]

export type Pips = 1 | 2 | 3 | 4 | 5 | 6
export type Level = 1 | 2 | 3
export type PerLevel = readonly [number, number, number]

/** Простое, знатное, легендарное. */
export type Rarity = 'common' | 'uncommon' | 'rare'

export type GuildId =
  | 'smith' | 'mirror' | 'cheat' | 'road'        // первая волна
  | 'painter' | 'monk' | 'glass' | 'grave'       // вторая волна

/** Краска на кубике. Держится до конца запуска, на кубике бывает несколько красок сразу. */
export type Paint = 'red' | 'blue' | 'yellow'

/** Метка здания, на которую смотрят чужие эффекты. */
export type BuildingTag = 'fire' | 'trade'
/** Опора, без которой от вещи мало толку, хотя сама она что-то делает: огонь, стекло и краска в городе или своя гильдия. */
export type Lean = 'fire' | 'glass' | 'paint' | 'road' | 'cheat'

export type Terrain = 'grass' | 'water' | 'grove' | 'rock'

export type BuildingId = string
export type DieKindId = string
export type PieceId = string
export type AmuletId = string
export type ComboId = string
export type TrialId = string
export type LandId = string
export type RoadId = string
export type NodeId = string
export type TermId = string

// ─────────────────────────────────────────────────────────────
// 2. Кирпичики эффектов: когда, при каком условии, на кого, что
// ─────────────────────────────────────────────────────────────

/**
 * Число в эффекте. Буква берёт значение из `num` этого же предмета, по уровню здания.
 * Тот же `num` подставляется в текст, поэтому описание не расходится с правилами.
 */
export type NumKey = 'a' | 'b' | 'c'
export type Num = number | NumKey
export type NumTable = Partial<Record<NumKey, number | PerLevel>>

/** Что можно посчитать. Считается в тот миг, когда эффект срабатывает. */
export type Counter =
  // про кубик
  | 'pips'            // точки на верхней грани
  | 'points'          // очки кубика
  | 'range'           // остаток хода
  | 'steps'           // сколько клеток проехал, считая эту
  | 'visits'          // какой по счёту проезд мимо этого здания, считая этот
  // про владельца эффекта
  | 'charge'          // накопленный заряд: у здания до конца запуска, у амулета до конца забега
  | 'emptySides'      // пустые клетки со стороны здания: без улицы, здания и преграды
  | 'paints'          // сколько красок на кубике
  // про город
  | 'buildings' | 'streetCells'
  | 'twins'           // сколько двойников появилось в этом запуске
  | 'broken'          // сколько кубиков разбилось в этом запуске, двойники тоже
  | 'graves'          // сколько могил в городе: кубики из запаса, которые за забег сгорели, разбились или остались на улице
  // про казну и запас
  | 'arrived'         // сколько кубиков доехало, двойники тоже
  | 'arrivedKinds'    // сколько разных видов кубиков доехало
  | 'coins' | 'rerollsLeft'

/** Величина: `min(max, base + floor(счётчик / each) * times)`, итог округляется вниз. */
export interface Scaled {
  base?: Num
  per: Counter
  each?: Num
  times?: Num
  max?: Num
}
export type Amount = Num | Scaled

/**
 * Когда. Имена общие, смысл зависит от владельца эффекта:
 * - здание слышит кубики, которые проезжают мимо него;
 * - вид кубика слышит только свой кубик, `pass` для него это проезд мимо любого здания;
 * - деталь улицы слышит кубики на своей клетке;
 * - амулет, испытание и гильдия слышат всех.
 */
export type Trigger =
  | 'always'     // действует постоянно: правила забега и помощь соседям
  | 'depart'     // кубик выезжает из ворот, до первой клетки
  | 'step'       // кубик въехал на клетку улицы
  | 'turn'       // улица повернула под кубиком
  | 'pass'       // здание: кубик въехал на клетку рядом; деталь: кубик въехал на неё
  | 'act'        // здание сработало на кубике. Для здания: сработал сосед
  | 'twin'       // появился двойник
  | 'stall'      // у кубика кончился ход. Для здания: он застрял рядом
  | 'lost'       // кубик из запаса сгорел или разбился, его больше нет
  | 'broken'     // кубик разбился где угодно в городе
  | 'grave'      // в городе стало на одну могилу больше
  | 'arrive'     // кубик въехал в казну. Здание слышит все кубики
  | 'score'      // казна считает итог, амулеты по порядку слева направо
  | 'launchEnd'  // итог посчитан
  | 'roundEnd'   // дань собрана

/** Условие. Все заполненные поля должны выполниться. `nth` проверяется последним. */
export interface Condition {
  /** Верхняя грань одна из перечисленных. */
  pips?: readonly Pips[]
  twin?: boolean
  kind?: DieKindId
  /** На кубике есть хоть одна краска. */
  painted?: boolean
  /** На кубике нет этой краски. */
  lacks?: Paint
  /** Кубик уже лежал в могиле. */
  buried?: true
  minPoints?: Num
  maxPoints?: Num
  /**
   * Порядок. Для здания `first` это первый кубик, который проехал мимо в этом запуске (все его проезды),
   * для остальных владельцев это первый кубик очереди. `last` всегда последний кубик очереди.
   * Двойник не бывает ни первым, ни последним.
   */
  order?: 'first' | 'last'
  /**
   * Сравнение с предыдущим кубиком. Это последний ДРУГОЙ кубик, который проехал мимо этого здания
   * в этом запуске; берётся грань, с которой он отсюда уехал.
   * same: грани равны; lower: эта меньше; next: эта больше ровно на 1; seven: в сумме 7; paint: есть общая краска.
   */
  prev?: 'same' | 'lower' | 'next' | 'seven' | 'paint'
  /** Такой грани у этого здания в этом запуске ещё не было. */
  newFace?: true
  /** Ровно этот по счёту проезд кубика мимо здания. */
  visit?: Num
  /** Клетка, на которую въехал кубик, это поворот улицы. */
  turning?: true
  /** У здания есть сосед с такой местностью. */
  terrain?: Terrain
  /** Для `act`: метка сработавшего здания. */
  tag?: BuildingTag
  /** Рядом со зданием нет других зданий. */
  alone?: true
  /** На кубике за этот запуск сработало не меньше или не больше стольких зданий. */
  /** Кубик ещё не горит: сгореть дважды за ход нельзя. */
  unburnt?: true
  minActs?: Num
  maxActs?: Num
  /** Для `score`: какая комбинация считается. */
  combo?: readonly ComboId[]
  /** Для `score`: доехало не больше стольких кубиков. */
  maxArrived?: number
  /** Всего клеток улицы не больше. */
  maxStreet?: number
  /** В этом запуске игрок ни разу не перебрасывал. */
  noReroll?: true
  /** Это последний запуск раунда. */
  lastLaunch?: true
  /** Каждый n-й раз. Счётчик у каждого эффекта свой, живёт весь забег и виден на здании. */
  nth?: Num
}

/** На кого. По умолчанию кубик, из-за которого всё случилось. */
export type Target =
  | 'die'
  | 'street'       // все кубики, которые сейчас в пути
  | 'neighbours'   // соседние здания (для `always`)
  | 'sides'        // здания, которые касаются этой клетки улицы (для деталей и `always`)
  | 'city'         // все здания города (для `always`)

export type Action =
  /** Очки кубика. `mul` умножает всё, что накоплено. */
  | { op: 'points'; add?: Amount; mul?: Num }
  /**
   * Верхняя грань от 1 до 6. Очки меняются на разницу граней. `flip` это 7 минус грань.
   * `prev` берёт грань предыдущего кубика у этого здания, `ahead` грань, с которой выехал сосед впереди по очереди.
   */
  | { op: 'face'; add?: Num; set?: 'prev' | 'ahead'; flip?: true }
  | { op: 'range'; add: Num }
  /**
   * Двойник: копия с той же гранью, видом, остатком хода и отметками «однажды», но с половиной очков
   * (не меньше грани). Появляется на той же клетке и трогается на такт позже.
   */
  | { op: 'twin'; flip?: true; evenTwins?: true; count?: Num }
  /** Ещё раз действует здание, которое сработало на этом кубике последним (кроме домов с `repeat`). */
  | { op: 'repeat' }
  /** Возвращает кубик по его следу. Невозможно, если потом не хватит хода до казны. */
  | { op: 'back'; cells: Num }
  /** В комбинации кубик заменяет любую грань. */
  | { op: 'wild' }
  /** Навсегда меняет выпавшую грань кубика из запаса: добавляет очки, задаёт точки. `prev`: точки предыдущего. */
  | { op: 'engrave'; add: Num; pips?: Pips | 'prev' }
  /** Красит кубик. `prev`: в краски предыдущего у этого здания. */
  | { op: 'paint'; color: Paint | 'all' | 'prev' }
  /** Кубик становится другим видом до конца запуска. Такой кубик, даже разбившись, возвращается в лоток прежним. */
  | { op: 'kind'; to: DieKindId }
  /** Кубик остаётся здесь: до казны не доедет, а она получает `give` от его очков. Из запаса он не пропадает. */
  | { op: 'leave'; give: Num }
  /** Для `grave`: сгоревший или разбитый кубик возвращается в лоток. */
  | { op: 'revive' }
  /** Меняет число в таблице вида кубика `of` на весь забег (для `always`). */
  | { op: 'tune'; of: DieKindId; key: NumKey; add: Num }
  /** Кубик сохранит набранные очки до следующего запуска. Две ночи подряд нельзя. */
  | { op: 'keep'; add: Num }
  /** Доедет, но после запуска исчезнет. */
  | { op: 'burn' }
  /** Исчезает сразу. */
  | { op: 'break' }
  /** Заряд владельца эффекта. */
  | { op: 'charge'; add: Num }
  | { op: 'discharge' }
  /** Казна: очки к сумме, множитель. До подсчёта копятся, при `score` применяются сразу. */
  | { op: 'sum'; add: Amount }
  | { op: 'mult'; add?: Amount; mul?: Num }
  | { op: 'coins'; add: Amount }
  /** Помощь зданиям: каждая их добавка очков кубику больше на столько. */
  | { op: 'boost'; add: Num; tag?: BuildingTag }
  /** Помощь зданиям: каждое n-е срабатывание повторяется ещё раз. */
  | { op: 'encore'; nth: Num }
  /** Меняет правило забега, а у вида кубика правило этого кубика. */
  | { op: 'rule'; rule: RuleId; add: Num }

export interface Effect {
  on: Trigger
  if?: Condition
  /** «Однажды»: не больше одного раза на кубик за запуск. Двойник наследует отметку. */
  once?: true
  /** Не больше стольких раз за запуск на всех. */
  perLaunch?: Num
  to?: Target
  /** Действия идут по порядку. Если ни одно невозможно, эффект не сработал и счётчики не тратятся. */
  do: Action | readonly Action[]
}

/** Правило забега это число. Итог равен основе из `src/content/rules.ts` плюс все прибавки. */
export type RuleId =
  | 'range'            // сколько клеток проедет каждый кубик
  | 'rerolls'          // перебросы на запуск
  | 'launches'         // запуски на раунд
  | 'departMax'        // сколько кубиков выезжает за запуск
  | 'trayMax'          // мест в лотке
  | 'hooks'            // крючков для амулетов
  | 'offerCards'       // карт в одном предложении
  | 'shopAmulets'      // амулетов на полке
  | 'shopPrice'        // прибавка к каждой цене
  | 'freeRefreshes'    // бесплатных обновлений лавки за посещение
  | 'roundCoins'       // монет за пройденный раунд
  | 'roundRange'       // на сколько клеток дальше едут кубики после каждого пройденного раунда
  | 'spareCoins'       // монет за неистраченный запуск
  | 'tributePct'       // прибавка к дани в процентах
  | 'onceLimit'        // сколько раз срабатывает «однажды»
  | 'visitLimit'       // сколько проездов здание замечает один и тот же кубик
  | 'worthlessPips'    // грань, которая не приносит очков (0: такой нет)
  // переключатели: больше нуля значит «да»
  | 'twinsCanTwin'     // двойника можно копировать
  | 'twinsInCombo'     // двойники входят в комбинацию
  | 'oneIsSix'         // в комбинации 1 и 6 это одна грань
  | 'firstActTwice'    // первое за запуск срабатывание каждого здания повторяется
  | 'rowGap'           // ряду можно пропустить одну грань
  | 'paintGain'        // набор краски приносит больше: множитель набора умножается на 1 + paintGain
  | 'noHelp'           // здания не помогают соседям и не отвечают им
  | 'paleTwins'        // двойники не приносят очков
  | 'rain'             // гравировка и краска ничего не дают
  | 'hideForecast'     // прогноз скрыт
  | 'comboOnce'        // комбинация, которая уже была в раунде, даёт множитель 1
  | 'strikeTop'        // здание, сработавшее чаще всех, закрыто на следующий запуск
  // только у вида кубика
  | 'immune'           // здания его не замечают
  | 'firm'             // грань не меняется по дороге
  | 'gain'             // добавки зданий умножаются на 1 + gain
  | 'comboWeight'      // лишний вес в комбинации
  | 'freeRerolls'      // бесплатные перебросы этого кубика, если перебрасывают его одного

export type Rules = Record<RuleId, number>

// ─────────────────────────────────────────────────────────────
// 3. Содержимое (таблицы в src/content)
// ─────────────────────────────────────────────────────────────

/**
 * Текст для игрока. Подстановки:
 * `{a}` число из `num` по уровню, `{a:очко|очка|очков}` число с правильным словом,
 * `[[twin|двойника]]` термин словаря с подсказкой (разметка из `src/ui/tip.ts`).
 * Три строки пишутся, когда уровни звучат по-разному.
 */
export type Text = string | readonly [string, string, string]

export interface BuildingDef {
  id: BuildingId
  name: string
  /** null: общее здание, выпадает при любых гильдиях. */
  guild: GuildId | null
  rarity: Rarity
  tags?: readonly BuildingTag[]
  /** Срабатывает бережно: стеклянный кубик от него не трескается. */
  gentle?: true
  /** Приносит очки с первого хода и сам: без соседей, чужих кубиков и ожидания. Два первых выбора забега только из таких. */
  opener?: true
  num: NumTable
  effects: readonly Effect[]
  text: Text
  /** Совет в справочнике: случай, когда это здание лучшее. */
  tip: string
}

export interface DieKindDef {
  id: DieKindId
  name: string
  rarity: Rarity
  /** В лотке бывает один: второго не предлагают. */
  unique?: true
  faces?: readonly [Pips, Pips, Pips, Pips, Pips, Pips]
  num: NumTable
  effects: readonly Effect[]
  leans?: Lean
  text: string
  tip: string
}

/** Правило указателя: кто сворачивает на боковую улицу. */
export type SignRule =
  | { pips: readonly Pips[] }
  | { every: number }      // каждый n-й кубик, счёт с начала запуска
  | { loop: true }        // если хватит хода проехать боковую улицу и потом доехать до казны
  | { laps: true }        // столько кругов, сколько положено на этой земле

export interface PieceDef {
  id: PieceId
  name: string
  rarity: Rarity
  /** Указатель создаёт боковую улицу. */
  sign?: SignRule
  /** Мост разрешает улице пройти по воде или пересечь другую улицу. */
  bridge?: true
  num: NumTable
  effects: readonly Effect[]
  leans?: Lean
  text: string
  tip: string
}

export interface AmuletDef {
  id: AmuletId
  name: string
  rarity: Rarity
  /** Числа обычного амулета и улучшенного. */
  num: NumTable
  effects: readonly Effect[]
  text: Text
  /** Земли, где условие амулета невыполнимо: там его не предлагают. */
  useless?: readonly LandId[]
  leans?: Lean
}

export interface ComboDef {
  id: ComboId
  name: string
  /** Короткое условие для таблицы. */
  needs: string
  /** Образец граней для картинки в таблице. */
  sample: readonly Pips[]
  mult: number
  /** Прибавка к множителю за каждое улучшение. Ноль: улучшить нельзя. */
  up: number
  shape:
    | { same: number }                 // столько одинаковых
    | { house: true }                  // тройка и пара
    | { pairs: true }                  // две разные пары
    | { run: number }                  // столько граней подряд
    | { all: Pips; min: number }       // все доехавшие с этой гранью, не меньше min
    | { kinds: number }                // столько разных видов кубиков
    | { any: true }
  /** Открывается домом на карте старого города. */
  hidden?: true
  leans?: Lean
  /** Приз за редкую комбинацию: монеты сразу, амулет на выбор из стольких. */
  prize?: { coins?: number; amulets?: number }
}

export interface TrialDef {
  id: TrialId
  name: string
  text: string
  effects: readonly Effect[]
  /** С какого круга встречается: 1 это раунды 1–3, 2 это 4–6, 3 это 7–9. */
  fromAct: 1 | 2 | 3
  /** Бьёт по копиям или по прибавкам навсегда и краске: приходит, только если ими живёт одна из гильдий игрока. */
  against?: 'twin' | 'lasting'
}

export interface GuildDef {
  id: GuildId
  name: string
  /** Чем занимается, одной фразой. */
  motto: string
  wave: 1 | 2
  color: string
  /** Подарок в начале забега. */
  gift: {
    text: string
    dice?: readonly DieKindId[]                 // заменяют костяные кубики
    pieces?: readonly PieceId[]
    /** На столько клеток дальше едут кубики. */
    range?: number
    engrave?: { pips: Pips; add: number }       // на всех стартовых кубиках
    engraveAll?: number                         // на каждой их грани
  }
  /** Во столько раз чаще третьей картой выпадает деталь улицы. */
  pieceWeight?: number
}

export interface LandDef {
  id: LandId
  name: string
  /** Где победить: «в Предместье», «на Холме». Для фраз «после победы …». */
  where: string
  text: string
  wave: 1 | 2
  size: readonly [width: number, height: number]
  /** Строки карты: `.` трава, `~` вода, `t` роща, `^` скала. */
  map: readonly string[]
  /** Высоты 0–2 той же формы. Нет поля: всё ровно. */
  heights?: readonly string[]
  gates: readonly Cell[]
  treasuries: readonly Cell[]
  /** Главная улица в начале: от клетки у ворот до клетки у казны включительно. */
  street: readonly Cell[]
  /** Земля с двумя воротами: улица от вторых ворот до клетки, где она вливается в главную. */
  second?: { cells: readonly Cell[]; into: Cell }
  /**
   * Земля с кольцом: главная улица идёт от `into` вокруг карусели до соседней клетки `from`. Там кубик снова сворачивает на `into`,
   * пока не проедет `laps` кругов. Клетки он тратит только на первом. Обе клетки улица не покидает, карусель всегда внутри кольца.
   */
  ring?: { from: Cell; into: Cell; around: Cell; laps: number }
  /**
   * Земля с двумя казнами: малая стоит на поле, и кубик, который проехал мимо, показал ей грань. Она считает одинаковые, большая в конце дороги считает стрит,
   * множители перемножаются. Именно в таком порядке: иначе грани, поднятые после малой казны, делали бы из одного и того же броска и стрит, и восемь шестёрок.
   */
  small?: Cell
  /** Сколько кубиков в начале и сколько лишних мест в лотке. Нет поля: как везде. */
  dice?: number
  tray?: number
  bridges?: readonly Cell[]
  /** Прибавка к базовому числу клеток, которые проедет кубик. */
  range: number
  /** С какого раунда на поле лежат звёзды. */
  stars: number
  tributes: readonly number[]
  /** Какие испытания здесь бывают. Нет поля: любые. */
  trials?: readonly TrialId[]
  /** Первым здесь всегда приходит это испытание, дальше решает жребий. */
  first?: TrialId
}

/** Развилка: какой раунд играть дальше. */
/** Трудность цели на развилке. */
export type RoadLevel = 'easy' | 'normal' | 'hard'
export interface RoadDef {
  id: RoadId
  level: RoadLevel
  text: string
  reward: { coins?: number; range?: number; amulets?: number; dice?: number; upgrade?: number }
  weight: number
}

/** Дом на карте старого города. */
export interface NodeDef {
  id: NodeId
  name: string
  text: string
  cost: number
  /** Нужен хотя бы один горящий дом из списка. Пусто: доступен сразу. */
  needs: readonly NodeId[]
  /** Сначала нужна победа в этой земле. Дом с ценой 0 после неё зажигается сам. */
  afterWin?: LandId
  /** Место на карте, 0–1000 по ширине и 0–600 по высоте. */
  at: readonly [number, number]
  opens: {
    land?: LandId
    guild?: GuildId
    buildings?: readonly BuildingId[]
    dice?: readonly DieKindId[]
    pieces?: readonly PieceId[]
    amulets?: readonly AmuletId[]
    combos?: readonly ComboId[]
    rules?: Partial<Record<RuleId, number>>
    /** Новые возможности, которые проверяет код. */
    feature?: Feature
  }
}

export type Feature =
  | 'startAmulet'     // в начале забега выбрать амулет из трёх
  | 'startDie'        // в начале забега заменить костяной кубик одним из трёх
  | 'refreshOffers'   // менять предложения за монеты
  | 'engraveGold'     // гравёр делает золотую грань

export interface TermDef {
  id: TermId
  name: string
  text: string
  /** Значок, который стоит рядом со словом. */
  glyph?: GlyphId
}

/** Шаг обучения: его показывают, пока верно `when`. Кончается, когда игрок сделал `until` или прочитал и пошёл дальше. */
export interface TutorialStep {
  id: string
  when: TutorialMoment
  /** Говорит об этой карте: показать, только если она лежит на выбор. */
  card?: string
  /** Говорит о ходе урока с этим номером, с единицы. Нет поля: о любом. */
  turn?: number
  /** Прочесть мало: подсказка возвращается, пока игрок не сделает сам. */
  insists?: true
  /** Предмет, рядом с которым стоит подсказка. */
  at: TutorialSpot
  /** Движение, которое показывает рука. */
  hand?: HandMove
  text: string
  until: TutorialMoment
}
/**
 * Значок понятия. Один и тот же везде: на карте, над домом в городе, у едущего кубика, в подсказке.
 * Рисует их `src/ui/glyph.ts`.
 */
export type GlyphId =
  // что получаешь
  | 'points' | 'mult' | 'coin' | 'cells' | 'reroll' | 'turn'
  // про кубик
  | 'die' | 'first' | 'last' | 'prev' | 'copy' | 'faceUp' | 'faceDown' | 'flip' | 'forever' | 'wild' | 'stall'
  // про город
  | 'house' | 'near' | 'pass' | 'corner' | 'road' | 'water' | 'empty' | 'level' | 'unique' | 'repeat'
  // как часто
  | 'once' | 'nth'
  // стихии
  | 'fire' | 'glass' | 'paint' | 'grave' | 'heat'
  // забег
  | 'goal' | 'shop' | 'trial' | 'crown' | 'amulet' | 'candle' | 'fresh'

/** Уроки по порядку. Каждый это короткий забег в Предместье, где всё известно заранее. */
export type LessonId = 'throw' | 'house' | 'bend' | 'cards' | 'order' | 'copy' | 'shop'
export type NewsId = string

/** Город, с которого начинается раунд урока. */
export interface LessonTown {
  /** Дорога, если она не прямая. */
  street?: readonly Cell[]
  houses?: readonly { def: BuildingId; cell: Cell; level?: Level }[]
}
/** Ход урока. Случая в нём нет: одни и те же решения всегда дают одно и то же, и новая попытка тоже. */
export interface LessonTurn {
  /**
   * Что выпадет: первая строка бросок, дальше перебросы. Место в строке это кубик, по порядку.
   * Перебросов в ходу столько, сколько строк после первой.
   */
  rolls: readonly [readonly Pips[], ...(readonly Pips[])[]]
  /** Карты перед ходом. Нет поля: карт нет. */
  cards?: readonly string[]
  /** Сколько из них взять. Нет поля: одну. */
  picks?: number
  /** Какие грани оставляет верное решение: по ним рука находит лишние кубики. Нет поля: самые частые. */
  keep?: readonly Pips[]
  /** Что в этом ходу въезжает на стол. */
  desk?: readonly DeskItem[]
}
export interface LessonRound {
  goal: number
  turns: readonly [LessonTurn, ...LessonTurn[]]
  /** Новое здание раунда: его карточка приходит перед первым ходом. */
  news?: NewsId
  /** Город раунда. Нет поля: остаётся прежний. */
  town?: LessonTown
  /** Дорогу можно тянуть. */
  bend?: true
  /** Задача: решение игрок находит сам. Клетки светятся ровно, без чисел, совета нет. */
  puzzle?: true
  steps?: readonly TutorialStep[]
  /** Рука ведёт к решению. Приходит, только если игрок сам попросил подсказку. */
  help?: readonly TutorialStep[]
  /** Полка лавки после этого раунда. Нет поля: лавки нет, следующий раунд начинается сразу. */
  shop?: readonly AmuletId[]
}
export interface LessonDef {
  id: LessonId
  /** Одно слово: «Дорога». */
  name: string
  /** Раунды: в первом рука показывает новое, дальше задача, которую без него не решить. Собрал последнюю цель: урок пройден. */
  rounds: readonly [LessonRound, ...LessonRound[]]
  /** Что стоит на столе с начала урока. Остального нет, пока его не привезёт ход. */
  desk: readonly DeskItem[]
}

/** Карточка «Новое»: имя, живая сценка и одна фраза. Показывается один раз. */
export interface NewsDef {
  /** Карточка знакомит со зданием: его рисунок стоит рядом с именем. */
  building?: BuildingId
  id: NewsId
  title: string
  text: string
  glyph: GlyphId
  /** Какую сценку проиграть: код предмета или сценки из `src/content/demos.ts`. Нет поля: крупный значок. */
  demo?: string
  /** Без сравнения «плохо» и «хорошо»: `works` вещь просто работает, `turns` город меняется на глазах. Так говорят карточки уроков: приём игрок находит сам. */
  film?: 'works' | 'turns'
  /** Карточка «Подарки»: чьи подарки игрок получил впервые. */
  guilds?: readonly GuildId[]
  /** Слово на ленте. Без него там «Новое». */
  ribbon?: string
}

/** Место подсказки: предмет стола, а в уроке ещё и клетка поля, карта этого здания или амулет на полке. */
export type TutorialSpot = TutorialAnchor | { cell: Cell } | { card: string } | { ware: string }
/** Рука показывает движение: щёлкает по месту или ведёт от одного места к другому. */
export type HandMove = { click: TutorialSpot } | { drag: TutorialSpot; to: TutorialSpot }

/** Что в обучающем забеге въезжает на стол по одному. Остальное стоит на нём сразу. */
export type DeskItem = 'board' | 'rounds' | 'offers' | 'undo' | 'pace' | 'range' | 'coins' | 'hooks' | 'trial'
  /** Комбинация и множитель на доске счёта и у казны. До них казна просто складывает очки. */
  | 'combos'
  /** Значок ворот в лотке: левый кубик едет первым. */
  | 'gate'
  /** Кнопка «Пропустить»: монета вместо карты. */
  | 'refuse'
export type TutorialMoment =
  /** Есть лишние кубики и чем их перебросить. Они выбраны. */
  | 'spare' | 'chosen'
  /** Есть изгиб, который прибавит очков. Дорога длиннее, чем проедет кубик. Среди карт лежит дом, который уже стоит. Раунд пройден, начался следующий. */
  | 'bendPays' | 'tooLong' | 'sameCard' | 'nextRound'
  /** Мост лежит в ящике. Мост стоит, а дорога через него не идёт. Дорога прошла через мост. */
  | 'bridgeTaken' | 'bridgeIdle' | 'bridged'
  /** Другой порядок кубиков даёт вдвое больше, а игрок ещё новичок. */
  | 'orderDoubles'
  | 'runStart' | 'rolled' | 'rerolled' | 'orderPays' | 'launched' | 'scored' | 'worked' | 'offered' | 'warmHand' | 'taken' | 'takenAgain' | 'bent'
  | 'ordered' | 'firstStall' | 'tributeDone' | 'shopOpened' | 'bought' | 'hung' | 'trialShown' | 'explained'
  | 'roadsShown' | 'roadChosen' | 'signLaid' | 'pieceTaken' | 'pieceLaid' | 'runEnded' | 'nodeLit' | 'closed'
export type TutorialAnchor =
  | 'tray' | 'rollButton' | 'launchButton' | 'combo' | 'street' | 'bend' | 'scales' | 'comboTable' | 'offers' | 'abacus'
  /** Все лишние кубики одной рамкой: перебросить можно несколько сразу. */
  | 'spares'
  /** Кубик, который стоит перебросить. Первая карта. Лучшая клетка для карты в руке. Куда тянуть дорогу. Куда поставить кубик в очереди. */
  | 'spare' | 'card' | 'bendTo' | 'queueTo' | 'rerollButton' | 'shopItem'
  /** Карта, которая улучшит здание, и само это здание. */
  | 'sameCard' | 'sameHouse'
  /** Лучшая вода для моста. Мост, через который дорога не идёт, и клетка дороги, за которую её к нему тянуть. */
  | 'bridgeTo' | 'bridge' | 'bridgePull'
  | 'queue' | 'warm' | 'rounds' | 'shop' | 'hooks' | 'trial' | 'roads' | 'pieceBox' | 'range' | 'oldCity' | ServiceId

// ─────────────────────────────────────────────────────────────
// 4. Состояние забега
// ─────────────────────────────────────────────────────────────

/** Грань кубика из запаса. Её очки равны `pips + engraved`. */
export interface Face {
  pips: Pips
  engraved: number
  /** Золотая грань: кубик, выпавший ею и доехавший, приносит монету. */
  gold?: true
}

export interface Die {
  id: number
  kind: DieKindId
  faces: readonly Face[]     // всегда шесть
  /** Очки, сохранённые на постоялом дворе. Прибавляются при следующем выезде. */
  kept: number
  /** Кубик хоть раз остался на улице, сгорел или разбился и вернулся. */
  buried?: true
}

/** Кубик в лотке. Порядок массива `tray` это порядок выезда. */
export interface TrayDie {
  die: number
  face: number               // номер выпавшей грани, 0–5
  freeRerollsLeft: number
}

export interface Building {
  id: number
  def: BuildingId
  cell: Cell
  level: Level
  /** Счётчики `nth` по номеру эффекта. */
  counters: readonly number[]
}

export type StreetId = string   // 'main', 'second' от вторых ворот, дальше 's1', 's2'

/**
 * Улица это клетки по порядку движения.
 * Главная идёт от клетки у ворот до клетки у казны включительно.
 * Боковая начинается после клетки указателя `from` и кончается перед клеткой `into`; может быть пустой.
 * У улицы от вторых ворот есть только `into`.
 */
export interface Street {
  id: StreetId
  cells: readonly Cell[]
  from?: Cell
  into?: Cell
}

export interface PlacedPiece {
  def: PieceId
  cell: Cell
  /** Боковая улица этого указателя. */
  street?: StreetId
  /** Мост, который был в земле с начала, и звезда: их нельзя снять. */
  fixed?: true
  /** Сколько очков звезда даёт каждому кубику. */
  worth?: number
}

export interface Board {
  streets: readonly Street[]
  buildings: readonly Building[]
  pieces: readonly PlacedPiece[]
}

export interface Amulet {
  id: AmuletId
  /** Улучшенный. Улучшают один раз, у обычного поля нет. */
  level?: 2
  charge: number
  /** Счётчики `nth` по номеру эффекта. Есть только у амулетов, которые считают. */
  counters?: readonly number[]
}

export type Phase =
  | 'build'    // стройка: взять предложение, гнуть улицу, ставить детали. Кончается броском
  | 'tray'     // лоток: перебросы и очередь. Кончается запуском
  | 'shop'     // лавка после раунда
  | 'roads'    // развилка: каким будет следующий раунд
  | 'won'
  | 'lost'

/** `fresh`: до этой карты игрок такой вещи не видел. */
export type Offer =
  | { kind: 'building'; def: BuildingId; level: Level; fresh?: true }
  | { kind: 'die'; def: DieKindId; fresh?: true }
  | { kind: 'piece'; def: PieceId; fresh?: true }

/** Награда на выбор. Кубик в начале забега ложится вместо костяного. `upgrade` поднимает одно здание. */
/** За что награда: за испытание или за цель, которую игрок выбрал на развилке. */
type Why = { why?: 'trial' | 'road' }
export type Reward = Why & (
  /** `combo`: это приз за редкую комбинацию. */
  | { kind: 'amulet'; options: readonly AmuletId[]; combo?: ComboId }
  | { kind: 'die'; options: readonly DieKindId[] }
  | { kind: 'upgrade' })

export type ShopItem =
  | { kind: 'amulet'; def: AmuletId; price: number; sold: boolean; fresh?: true }
  | { kind: 'die'; def: DieKindId; price: number; sold: boolean; fresh?: true }
  | { kind: 'decree'; combo: ComboId; price: number; sold: boolean }

/** Мастера: у каждого одна работа за посещение. */
export type ServiceId = 'architect' | 'engraver' | 'mason' | 'joiner' | 'buyer'

export interface Shop {
  items: readonly ShopItem[]
  servicesUsed: readonly ServiceId[]
  /** Кто сейчас за прилавком. У сохранений старее этого поля нет: там все. */
  services?: readonly ServiceId[]
  refreshPrice: number
  /** Сколько раз полки обновили за это посещение. */
  refreshes?: number
  /** Что уже ушло с полок за монеты, от первого к последнему: пока есть другое, оно не возвращается. */
  swapped?: readonly string[]
  /** Амулет за это посещение уже куплен: второго лавка не продаст. */
  hung?: true
}

/** Отдельный поток случайности на каждую цель. Состояние как в `src/core/rng.ts`. */
export type RngStream = 'roll' | 'offers' | 'shop' | 'roads'
export type RngState = [number, number, number, number]

export interface RunState {
  version: 2
  /** Зерно забега. Лишний переброс не меняет лавку: потоки независимы. */
  seed: string
  rng: Record<RngStream, RngState>

  land: LandId
  guilds: readonly [GuildId, GuildId]
  /** Что открыто на карте старого города на миг начала забега. */
  unlocked: readonly NodeId[]
  /** Урок, если это урок. */
  lesson?: LessonId
  /** За сбережённые ходы этого раунда уже заплатили. */
  spared?: true
  /** Куда вернёт «Переиграть раунд»: лавка перед раундом, а если её не было, его начало. */
  start?: Omit<RunState, 'start' | 'first'>
  /** Куда вернёт «Начать с первого хода»: лавка и выбор цели позади, ходов ещё не было. У первого раунда это `start`. */
  first?: Omit<RunState, 'start' | 'first'>
  /** Сколько раз этот раунд уже переиграли: у каждого раза свой поток бросков. В уроке по нему видно, пора ли предложить подсказку. */
  again?: number
  /** Всё, что игрок уже видел: среди всех карт раунда и на полке не больше одной вещи не из этого списка. Нет поля: известно всё. */
  known?: readonly string[]
  /** Ходы, в которых пришло что-то незнакомое: раунд и сколько запусков уже было. По ним видно, можно ли показать ещё одно, см. `FRESH`. */
  news?: readonly string[]

  phase: Phase
  round: number                      // с 1
  road: RoadId | null
  trials: readonly TrialId[]         // испытания текущего раунда
  nextTrials: readonly TrialId[]     // ближайшее испытание, видно заранее
  tribute: number
  gathered: number
  launch: number                     // какой по счёту запуск раунда, с 1
  launchesLeft: number

  coins: number
  /** Могилы за забег: см. счётчик `graves`. */
  graves?: number
  extraRules: Partial<Rules>         // куплено и подарено навсегда: клетки, места в лотке
  /** Сколько работ мастер сделал за забег: от этого растёт цена клеток и мест в лотке. */
  servicesDone?: Partial<Record<ServiceId, number>>

  dice: readonly Die[]
  tray: readonly TrayDie[]
  rerollsLeft: number
  rerollsUsed: number

  board: Board
  pieceBox: readonly PieceId[]       // детали, которые ждут места
  amulets: readonly Amulet[]         // порядок на крючках слева направо
  /** Амулеты, которые игрок снял ради других. Сами они больше не приходят: он уже решил, что они слабее. */
  dropped?: readonly AmuletId[]
  comboLevels: Partial<Record<ComboId, number>>

  /** Текущее предложение и сколько их ещё впереди в этой стройке. */
  offers: readonly Offer[] | null
  picksLeft: number
  offerRefreshes: number
  /** Карты, которые игрок сменил за монеты в этом выборе, от первых к последним: пока есть другие, они не возвращаются. */
  swapped?: readonly string[]

  shop: Shop | null
  roads: readonly RoadId[] | null
  /** Награды, которые ждут выбора: за испытание, за дорогу, в начале забега. Первая показана сейчас. */
  rewards: readonly Reward[]

  usedCombos: readonly ComboId[]     // в этом раунде
  lastActs: Readonly<Record<number, number>>      // сколько раз сработало каждое здание в прошлом запуске
  closedBuilding: number | null      // испытание «Забастовка»
  /** Прошлый бросок в порядке очереди: он хранит порядок, в котором игрок выпускает кубики. */
  sample: readonly TrayDie[]
  nextId: number
  stats: RunStats
}

export interface RunStats {
  bestLaunch: number
  totalScore: number
  launches: number
  arrived: number
  bestDie: number
  mostArrived: number
  roundsWon: number
  /** Сколько очков и срабатываний принесло здание по его `id`. Для итогов забега. */
  byBuilding: Readonly<Record<number, { acts: number; points: number }>>
}

// ─────────────────────────────────────────────────────────────
// 5. Профиль: то, что остаётся между забегами. Настройки звука и скорости живут в src/app/settings.ts
// ─────────────────────────────────────────────────────────────

export interface ProfileState {
  version: 2
  candles: number
  lit: readonly NodeId[]
  /** Земли, где игрок победил. Число осталось от прежней общей сложности и ничего не значит. Нет записи: победы не было. */
  wins: Partial<Record<LandId, number>>
  runs: number
  /** Коды предметов, которые игрок встречал: в справочнике они открыты. */
  seen: readonly string[]
  /** Показанные подсказки обучения. */
  hints: readonly string[]
  /** Пройденные уроки. Пропустил обучение: здесь все. */
  lessons: readonly LessonId[]
  best: { launch: number; die: number; arrived: number }
}

// ─────────────────────────────────────────────────────────────
// 6. Команды
// ─────────────────────────────────────────────────────────────

export type Command =
  // стройка
  /**
   * Взять карту. Зданию нужна клетка: пустая, клетка улицы (улица сама обойдёт здание, `side` выбирает сторону
   * по ходу движения) или такое же здание, чтобы надстроить его. Кубику при полном лотке нужен `swap`.
   */
  | { type: 'take'; offer: number; at?: Cell; side?: 'left' | 'right'; swap?: number }
  | { type: 'skipOffer' }
  | { type: 'refreshOffers' }
  /** Проложить улицу заново. У боковой можно сменить и клетку, куда она вливается. */
  | { type: 'pave'; street: StreetId; cells: readonly Cell[]; into?: Cell }
  | { type: 'layPiece'; piece: PieceId; at: Cell; branch?: { cells: readonly Cell[]; into: Cell } }
  | { type: 'liftPiece'; at: Cell }
  | { type: 'moveBuilding'; building: number; to: Cell; side?: 'left' | 'right' }
  | { type: 'razeBuilding'; building: number }
  | { type: 'roll' }
  // лоток
  | { type: 'reroll'; dice: readonly number[] }
  | { type: 'order'; dice: readonly number[] }
  | { type: 'launch' }
  // лавка
  | { type: 'openShop' }
  /** Свободных мест нет: `swap` это кубик, вместо которого ляжет новый, `amulet` место своего амулета, вместо которого повиснет новый. */
  | { type: 'buy'; item: number; swap?: number; amulet?: number }
  | { type: 'service'; service: ServiceId; building?: number; die?: number; face?: number; engrave?: EngraveChoice }
  | { type: 'refreshShop' }
  | { type: 'leaveShop' }
  // амулеты: в любой фазе, кроме самого запуска
  | { type: 'orderAmulets'; order: readonly number[] }
  // развилка и награды
  | { type: 'chooseRoad'; index: number }
  /** Забрать первую награду из очереди. Без `option`, `building` и `amulet` это отказ. `amulet`: какой из своих улучшить, когда новому места нет. */
  | { type: 'takeReward'; option?: number; building?: number; amulet?: number; swap?: number }
  | { type: 'giveUp' }
  /** Раунд заново: кубики и следующие карты будут другими. Без `from` это проигранный раунд с лавки перед ним, `first` это нынешний с первого хода. */
  | { type: 'replayRound'; from?: 'first' }

export type EngraveChoice = { pips: Pips } | { points: true } | { gold: true }

export type ProfileCommand =
  | { type: 'lightNode'; node: NodeId }
  | { type: 'finishRun'; run: RunState }
  | { type: 'hint'; id: string }
  /** Игрок встретил предметы: справочник их открывает. */
  | { type: 'seen'; ids: readonly string[] }
  /** Пропустить все уроки или пройти их заново. */
  | { type: 'lessons'; set: 'skip' | 'reset' }
  /** Зажечь ворота, которые игрок уже заслужил: новая земля пришла с обновлением позже его победы. */
  | { type: 'gates' }

export interface NewRun {
  land: LandId
  guilds: readonly [GuildId, GuildId]
  seed: string
  unlocked: readonly NodeId[]
  /** Урок берёт из своей записи и землю, и гильдии, и всё остальное: прочие поля для него не важны. */
  lesson?: LessonId
  /** Всё, что игрок уже видел. Нет поля: известно всё. */
  known?: readonly string[]
}

/** Почему команда не принята. Состояние при этом не меняется. */
export type Refusal =
  | 'wrongPhase' | 'noSuchThing' | 'notEnoughCoins' | 'noRerolls'
  | 'cellTaken' | 'streetEnd' | 'streetBroken' | 'streetCrosses' | 'needsBridge' | 'needsCell' | 'needsSwap'
  | 'offerWaiting' | 'maxLevel' | 'onlyOne' | 'noHooks' | 'oneAmulet' | 'alreadyUsed' | 'signNeedsStreet' | 'roadFixed'

/**
 * Отмену ведёт интерфейс: он хранит прошлые состояния стройки и лавки. `undo: 'clear'` значит, что команда
 * открыла новую случайность (бросок, обновление, запуск) и вернуться за неё нельзя.
 */
export type ApplyResult =
  | { ok: true; state: RunState; events: readonly GameEvent[]; undo: 'keep' | 'clear' }
  | { ok: false; refusal: Refusal }

// ─────────────────────────────────────────────────────────────
// 7. Журнал событий
// ─────────────────────────────────────────────────────────────

/** Кто это сделал. */
export type Source =
  | { by: 'building'; id: number }
  | { by: 'piece'; cell: Cell }
  | { by: 'amulet'; index: number }
  | { by: 'die'; runner: number }        // свойство вида кубика
  | { by: 'trial'; id: TrialId }
  | { by: 'terrain' }
  | { by: 'rule' }

/**
 * События запуска. `t` это такт: за такт каждый кубик проезжает одну клетку.
 * Внутри такта события идут в том порядке, в каком стоят в журнале.
 * Такты в секунды переводит сцена: например 160 мс и ещё 60 мс на каждое срабатывание в такте.
 * `runner` это номер едущего кубика в этом запуске; у двойника он свой.
 */
export type LaunchEvent = { t: number } & (
  | { e: 'depart'; runner: number; die: number; kind: DieKindId; pips: Pips; points: number; range: number }
  | { e: 'move'; runner: number; from: Cell | null; to: Cell; street: StreetId; range: number; turning: boolean; slope: -1 | 0 | 1 }
  /** Кубик выбрал поворот на указателе. */
  | { e: 'sign'; runner: number; cell: Cell; turned: boolean }
  /** Здание сработало. Последствия идут следом. `again`: это повтор и из-за кого. */
  | { e: 'act'; building: number; runner: number; cell: Cell; again?: 'encore' | 'repeat' | 'answer' }
  | { e: 'points'; runner: number; from: number; to: number; source: Source }
  | { e: 'face'; runner: number; from: Pips; to: Pips; points: number; source: Source }
  | { e: 'range'; runner: number; from: number; to: number; source: Source }
  | { e: 'twin'; runner: number; of: number; kind: DieKindId; pips: Pips; points: number; range: number; cell: Cell; source: Source }
  /** На улице больше нет места двойнику, его очки достались оригиналу. */
  | { e: 'twinMerged'; runner: number; points: number; source: Source }
  | { e: 'jump'; runner: number; from: Cell; to: Cell; source: Source }
  | { e: 'wild'; runner: number; source: Source }
  | { e: 'engrave'; runner: number; die: number; face: number; engraved: number; pips: Pips; source: Source }
  | { e: 'charge'; owner: Source; to: number }
  | { e: 'counter'; building: number; effect: number; to: number; of: number }
  | { e: 'burn'; runner: number; source: Source }
  | { e: 'break'; runner: number; die: number | null; source: Source }
  | { e: 'stall'; runner: number; cell: Cell; kept: number | null }
  | { e: 'paint'; runner: number; paints: readonly Paint[]; source: Source }
  | { e: 'kind'; runner: number; to: DieKindId; source: Source }
  /** Кубик остался у здания: жертва или похороны. `given`: сколько очков получила казна. */
  | { e: 'leave'; runner: number; cell: Cell; given: number; source: Source }
  /** `pays` это сколько из очков казна зачтёт: испытание может обесценить грань или двойников. Здание может доплатить и после приезда. */
  | { e: 'arrive'; runner: number; pips: Pips; points: number; pays: number }
  /** Кубик проехал мимо малой казны и показал ей грань. */
  | { e: 'shown'; runner: number; pips: Pips; cell: Cell }
  /** Казна во время запуска: копятся очки и множитель. */
  | { e: 'treasury'; sum: number; mult: number; source: Source }
  | { e: 'coins'; add: number; to: number; source: Source }
  // подсчёт
  /** `small`: что собрала малая казна, её множитель и множитель большой (`other`). Сам `mult` тогда уже произведение. */
  | { e: 'combo'; combo: ComboId; runners: readonly number[]; sum: number; mult: number; small?: { combo: ComboId; runners: readonly number[]; mult: number; other: number } }
  | { e: 'scoreStep'; source: Source; sum: number; mult: number }
  /** Набор одной краски среди доехавших: идёт после комбинации, до амулетов. */
  | { e: 'paintSet'; color: Paint; runners: readonly number[]; add: number; mult: number }
  | { e: 'total'; sum: number; mult: number; total: number; gathered: number; tribute: number }
  /** Кубик из запаса пропал насовсем. */
  | { e: 'dieLost'; die: number; why: 'burn' | 'break' }
  /** Погибший кубик вернулся в лоток. */
  | { e: 'revive'; die: number; source: Source }
)

/** События вне запуска: у них нет такта, сцена проигрывает их подряд. */
export type CityEvent =
  /** `rerolled` это номера переброшенных кубиков. Пусто: первый бросок, падают все. */
  | { e: 'rolled'; dice: readonly TrayDie[]; rerolled: readonly number[] }
  | { e: 'offered'; offers: readonly Offer[]; picksLeft: number }
  | { e: 'built'; building: Building }
  | { e: 'raised'; building: number; level: Level }
  | { e: 'moved'; building: number; from: Cell; to: Cell }
  | { e: 'razed'; building: number; coins: number }
  | { e: 'paved'; street: Street }
  | { e: 'streetGone'; street: StreetId }
  | { e: 'pieceLaid'; piece: PlacedPiece }
  | { e: 'pieceBack'; piece: PieceId; cell: Cell }
  | { e: 'pieceGained'; piece: PieceId }
  | { e: 'dieGained'; die: Die; instead: number | null }
  | { e: 'dieSold'; die: number; coins: number }
  | { e: 'faceChanged'; die: number; face: number; to: Face }
  /** `instead`: чьё место он занял. */
  | { e: 'amuletHung'; index: number; amulet: Amulet; instead?: AmuletId }
  | { e: 'amuletRaised'; index: number; amulet: AmuletId }
  | { e: 'decree'; combo: ComboId; level: number }
  | { e: 'ruleGained'; rule: RuleId; to: number }
  /** Прибавка со знаком: сколько монет пришло или ушло. */
  | { e: 'money'; coins: number; why: 'round' | 'spare' | 'road' | 'trial' | 'skip' | 'buy' | 'amulet' | 'combo' }
  | { e: 'roundWon'; round: number; launchesSpared: number }
  | { e: 'shopOpened'; shop: Shop }
  | { e: 'roadsShown'; roads: readonly RoadId[] }
  | { e: 'rewardWaiting'; reward: Reward }
  | { e: 'roundStarted'; round: number; tribute: number; trials: readonly TrialId[] }
  /** Звёзды упали посреди раунда: в первом своём городе они ждут, пока до них дойдёт очередь. */
  | { e: 'starsFell' }
  | { e: 'buildingClosed'; building: number }
  | { e: 'runWon' }
  | { e: 'runLost'; missing: number }

export type GameEvent = LaunchEvent | CityEvent

// ─────────────────────────────────────────────────────────────
// 8. Прогнозы: их считает то же ядро
// ─────────────────────────────────────────────────────────────

export interface LaunchForecast {
  runners: readonly {
    runner: number
    die: number | null                      // null у двойника
    fate: 'arrived' | 'stalled' | 'broken' | 'left'
    burns: boolean
    paints: readonly Paint[]
    pips: Pips
    points: number
    /** Сколько из этих очков зачтёт казна: у доехавшего кубика обычно всё, у остальных ноль. */
    pays: number
    acts: number
  }[]
  combo: ComboId
  /** Комбинация малой казны, если на этой земле она есть и что-то собрала. */
  small?: ComboId
  sum: number
  mult: number
  total: number
  /** Хватит ли вместе с уже собранным. */
  enough: boolean
  coins: number
  events: readonly LaunchEvent[]
}

/** Что изменит стройка. `before` и `after` это средний итог обычного броска в старом и новом городе. */
export interface BuildPreview {
  ok: boolean
  refusal?: Refusal
  /** Клетки улицы, которые касаются здания, или здания, которых касается новая улица. */
  touches: readonly { cell: Cell; building: number }[]
  streetCells: number
  /** Сколько кубиков обычного броска застрянет. */
  stalled: number
  before: number
  after: number
  /** На сколько больше монет и очков навсегда принесёт обычный ход, в среднем. Монеты до десятых. Нет поля: столько же. */
  coins?: number
  forever?: number
  /** Город после команды: по нему сцена рисует призрак новой улицы и здания. Нет поля: команда невозможна. */
  board?: Board
}

// ─────────────────────────────────────────────────────────────
// 9. Что ядро отдаёт остальным
// ─────────────────────────────────────────────────────────────

export interface CoreApi {
  newRun(setup: NewRun): { state: RunState; events: readonly GameEvent[] }
  apply(state: RunState, command: Command): ApplyResult
  forecast(state: RunState): LaunchForecast
  previewBuild(state: RunState, command: Command): BuildPreview
  /** Потянуть улицу: клетка `grab` едет к клетке `to`. Возвращает новую линию или null. */
  bendStreet(state: RunState, street: StreetId, grab: Cell, to: Cell): readonly Cell[] | null
  /**
   * Подобрать боковую улицу от клетки указателя `from` до клетки улицы `into` через свободные клетки.
   * Самая короткая, без концов; пустая, если клетки соседние. null: дороги нет.
   */
  sideStreet(state: RunState, from: Cell, into: Cell): readonly Cell[] | null
  /** Все правила забега с прибавками амулетов, испытаний и зданий. */
  rulesOf(state: RunState): Rules
  /** Итог без журнала: в лотке нынешнего броска, на стройке, в лавке и на развилке средний итог обычного. */
  totalOf(state: RunState): number
  /** Настоящий множитель каждой комбинации, которую можно собрать: улучшения и амулеты внутри. */
  multsOf(state: RunState): Partial<Record<ComboId, number>>
  /** Дань раунда, если пойти этой дорогой. Амулеты учтены. */
  tributeOf(state: RunState, round: number, road: RoadId | null): number
  /** Во что сейчас обходится любая покупка. */
  priceOf(state: RunState, what: { item: number } | { service: ServiceId; building?: number } | 'refreshShop' | 'refreshOffers'): number
  applyProfile(profile: ProfileState, command: ProfileCommand): { profile: ProfileState; candles: number }
}
