import type { LandId, NodeDef } from '../core/types.ts'

/**
 * Прокачка это карта старого города. Дом зажигается за свечи, если рядом горит хотя бы один дом из `needs`.
 * Пять улиц расходятся от Фонарной площади: гильдии, кости, амулеты, казна и мостовая.
 */
export const OLD_CITY: readonly NodeDef[] = [
  { id: 'lampSquare', name: 'Фонарная площадь', text: 'Отсюда начинается старый город.', cost: 0, needs: [], at: [500, 310], opens: {} },

  // ───────── Улица гильдий ─────────
  { id: 'cheatHouse', name: 'Дом шулеров', text: 'Открывает гильдию шулеров.', cost: 4, needs: ['lampSquare'], at: [430, 210], opens: { guild: 'cheat' } },
  { id: 'roadHouse', name: 'Дом дорожников', text: 'Открывает гильдию дорожников.', cost: 8, needs: ['cheatHouse', 'signWorkshop'], at: [520, 130], opens: { guild: 'road' } },
  { id: 'smithLoft', name: 'Кузнечный чердак', text: 'Кузнецы строят Монетный двор, Клеймильню и Домну.', cost: 5, needs: ['lampSquare'], at: [600, 215], opens: { buildings: ['mint', 'brander', 'blast'] } },
  { id: 'mirrorLoft', name: 'Зеркальный чердак', text: 'Зеркальщики строят Дом эха, Зеркальный зал и Фабрику двойников.', cost: 5, needs: ['lampSquare', 'smithLoft'], at: [690, 150], opens: { buildings: ['echo', 'hall', 'factory'] } },
  { id: 'cheatLoft', name: 'Тайная комната', text: 'Шулеры строят Краплёный цех, Змеиные глаза и Шутовской двор.', cost: 6, needs: ['cheatHouse'], at: [340, 130], opens: { buildings: ['filer', 'snakeeyes', 'jester'] } },
  { id: 'roadLoft', name: 'Старая застава', text: 'Дорожники строят Постоялый двор, Поворотный круг и Триумфальную арку.', cost: 6, needs: ['roadHouse'], at: [600, 60], opens: { buildings: ['inn', 'turntable', 'arch'] } },

  // ───────── Костяная улица ─────────
  { id: 'boneCarver', name: 'Костерезная', text: 'На картах появляются деревянный и подпиленный кубики.', cost: 3, needs: ['lampSquare'], at: [370, 330], opens: { dice: ['wood', 'loaded'] } },
  { id: 'iceHouse', name: 'Ледник', text: 'В предложениях появляются стеклянный и ледяной кубики.', cost: 4, needs: ['boneCarver'], at: [260, 280], opens: { dice: ['glass', 'ice'] } },
  { id: 'foundry', name: 'Литейная', text: 'В предложениях появляются железный и свинцовый кубики.', cost: 4, needs: ['boneCarver'], at: [270, 390], opens: { dice: ['iron', 'lead'] } },
  { id: 'cradle', name: 'Колыбельная', text: 'На картах появляются сросшийся и вёрткий кубики.', cost: 6, needs: ['iceHouse', 'foundry'], at: [160, 330], opens: { dice: ['double', 'nimble'] } },
  { id: 'diceChest', name: 'Комод с кубиками', text: 'В начале забега ты меняешь один костяной кубик на любой из трёх.', cost: 8, needs: ['cradle'], at: [70, 280], opens: { feature: 'startDie' } },

  // ───────── Улица ювелиров ─────────
  { id: 'jeweller', name: 'Ювелир', text: 'В лавке появляются Компас, Жёлудь, Колокольчик, Ослиное ухо и Свинья-копилка.', cost: 3, needs: ['lampSquare'], at: [630, 330], opens: { amulets: ['compass', 'acorn', 'handbell', 'donkeyEar', 'piggy'] } },
  { id: 'antiquary', name: 'Антиквар', text: 'В лавке появляются Огниво, Уголёк, Пробка, Клубок и Павлинье перо.', cost: 5, needs: ['jeweller'], at: [740, 280], opens: { amulets: ['flint', 'ember', 'cork', 'twine', 'peacock'] } },
  { id: 'hermit', name: 'Дом отшельника', text: 'В лавке появляются Стоптанный сапог, Волчий клык и Ладанка с пеплом.', cost: 5, needs: ['jeweller'], at: [740, 390], opens: { amulets: ['shortBoot', 'wolfTooth', 'ashes'] } },
  { id: 'jewelBox', name: 'Шкатулка', text: 'В начале забега ты выбираешь один амулет из трёх.', cost: 8, needs: ['antiquary', 'hermit'], at: [850, 330], opens: { feature: 'startAmulet' } },
  { id: 'cellar', name: 'Подземелье', text: 'В лавке появляются легендарные амулеты: Зеркальный ключ, Отмычка, Шутовской колпак и Кривая корона.', cost: 8, needs: ['antiquary', 'hermit'], at: [850, 230], opens: { amulets: ['mirrorKey', 'skeletonKey', 'jesterCap', 'crookedCrown'] } },
  { id: 'forgedRack', name: 'Кованая вешалка', text: 'Добавляет шестой крючок для амулетов.', cost: 10, needs: ['jewelBox', 'cellar'], at: [940, 280], opens: { rules: { hooks: 1 } } },

  // ───────── Казённая улица ─────────
  { id: 'treasurer', name: 'Дом казначея', text: 'Казна признаёт Королевский стрит и Радугу.', cost: 4, needs: ['lampSquare'], at: [450, 430], opens: { combos: ['stairs', 'rainbow'] } },
  { id: 'snakePit', name: 'Змеиная яма', text: 'Казна признаёт Все единицы и Королевский покер.', cost: 6, needs: ['treasurer'], at: [360, 500], opens: { combos: ['snakes', 'seven'] } },
  { id: 'bigShop', name: 'Большая лавка', text: 'В лавке лежат три амулета вместо двух.', cost: 6, needs: ['treasurer'], at: [470, 540], opens: { rules: { shopAmulets: 1 } } },
  { id: 'chaser', name: 'Чеканщик', text: 'Гравёр в лавке умеет золотить грань: она приносит монету.', cost: 5, needs: ['bigShop', 'snakePit'], at: [370, 580], opens: { feature: 'engraveGold' } },

  // ───────── Мостовая улица ─────────
  { id: 'signWorkshop', name: 'Мастерская дорог', text: 'На картах появляются Горка и Мост.', cost: 3, needs: ['lampSquare'], afterWin: 'suburb', at: [570, 430], opens: { pieces: ['ramp', 'bridge'] } },
  { id: 'roundabout', name: 'Дом на кольце', text: 'На картах появляются Ухаб и указатель «По очереди».', cost: 4, needs: ['signWorkshop'], at: [660, 500], opens: { pieces: ['bump', 'signTurns'] } },
  { id: 'marketplace', name: 'Дом у площади', text: 'На картах появляются Площадь и указатели «Чётные», «Мелочь», «По кругу».', cost: 6, needs: ['roundabout'], at: [760, 540], opens: { pieces: ['signEven', 'signSmall', 'signLoop', 'square'] } },
  { id: 'archive', name: 'Городской архив', text: 'В городе строят Школу, Дом Семи и Театр.', cost: 4, needs: ['signWorkshop', 'treasurer'], at: [560, 520], opens: { buildings: ['school', 'sevens', 'theatre'] } },
  { id: 'oldBelfry', name: 'Старая звонница', text: 'В городе строят Колокольню, Амбар и Весовую.', cost: 5, needs: ['archive'], at: [600, 585], opens: { buildings: ['belfry', 'barn', 'weighhouse'] } },
  { id: 'changers', name: 'Меняльный ряд', text: 'Ты можешь сменить предложение за монеты.', cost: 4, needs: ['roundabout', 'marketplace'], at: [850, 480], opens: { feature: 'refreshOffers' } },
  { id: 'threeRoads', name: 'Дом у трёх дорог', text: 'На развилке три дороги вместо двух.', cost: 6, needs: ['changers'], at: [930, 420], opens: { feature: 'thirdRoad' } },

  // ───────── Дальние кварталы: четыре молодые гильдии ─────────
  { id: 'painterHouse', name: 'Дом красильщиков', text: 'Открывает гильдию красильщиков, а в лавке Кисточку и Радужную ленту.', cost: 8, needs: ['cheatLoft', 'roadLoft', 'roadHouse'], at: [440, 45], opens: { guild: 'painter', amulets: ['brush', 'ribbon'] } },
  { id: 'painterLoft', name: 'Чердак с красками', text: 'Красильщики строят Вывесочника, Радужный дом и Гобеленовую.', cost: 6, needs: ['painterHouse'], at: [330, 40], opens: { buildings: ['signpainter', 'rainbowHouse', 'tapestry'] } },
  { id: 'monkHouse', name: 'Дом монахов', text: 'Открывает гильдию монахов, а в лавке Кадило и Чётки.', cost: 8, needs: ['cheatLoft', 'iceHouse'], at: [230, 170], opens: { guild: 'monk', amulets: ['censer', 'rosary'] } },
  { id: 'monkLoft', name: 'Келья под крышей', text: 'Монахи строят Дом обета, Собор и Реликварий.', cost: 6, needs: ['monkHouse'], at: [220, 70], opens: { buildings: ['vow', 'cathedral', 'reliquary'] } },
  { id: 'glassHouse', name: 'Дом стеклодувов', text: 'Открывает гильдию стеклодувов, а в лавке Стеклянный глаз.', cost: 8, needs: ['mirrorLoft', 'antiquary'], at: [780, 180], opens: { guild: 'glass', amulets: ['glassEye'] } },
  { id: 'glassLoft', name: 'Стеклянная мансарда', text: 'Стеклодувы строят Меха, Хрустальный дворец и Калейдоскоп.', cost: 6, needs: ['glassHouse'], at: [790, 80], opens: { buildings: ['bellows', 'crystalPalace', 'kaleidoscope'] } },
  { id: 'graveHouse', name: 'Дом могильщиков', text: 'Открывает гильдию могильщиков, а в лавке Лопатку, Черепок и Вороново перо.', cost: 8, needs: ['snakePit', 'foundry'], at: [270, 500], opens: { guild: 'grave', amulets: ['shovel', 'skull', 'raven'] } },
  { id: 'graveLoft', name: 'Склеп под домом', text: 'Могильщики строят Костяную мастерскую, Мавзолей и Катафалк.', cost: 6, needs: ['graveHouse'], at: [260, 580], opens: { buildings: ['bonecarver', 'mausoleum', 'hearse'] } },
  { id: 'snowYard', name: 'Снежный двор', text: 'В предложениях появляются снежный и мраморный кубики.', cost: 4, needs: ['cradle', 'iceHouse'], at: [150, 240], opens: { dice: ['snowball', 'marble'] } },
  { id: 'dyedChest', name: 'Крашеный сундук', text: 'В предложениях появляются звонкий и крашеный кубики.', cost: 5, needs: ['snowYard', 'cradle', 'diceChest'], at: [60, 390], opens: { dice: ['bellDie', 'painted'] } },
  { id: 'curio', name: 'Кунсткамера', text: 'В лавке появляются Игла, Счастливая монета, Бубен, Домино и Подзорная труба.', cost: 6, needs: ['jewelBox', 'cellar', 'glassHouse'], at: [930, 160], opens: { amulets: ['needle', 'luckyCoin', 'tambourine', 'dominoes', 'spyglass'] } },
  { id: 'deepCellar', name: 'Нижнее подземелье', text: 'В лавке появляются легендарные амулеты: Щербатый гребень и Песочные часы.', cost: 8, needs: ['curio', 'forgedRack'], at: [950, 60], opens: { amulets: ['comb', 'hourglass'] } },

  // ───────── Ворота в другие земли: зажигаются сами после победы ─────────
  { id: 'riverGate', name: 'Речные ворота', text: 'Открывает Речной город и развилки между раундами.', cost: 0, needs: [], afterWin: 'suburb', at: [180, 480], opens: { land: 'river' } },
  { id: 'harborGate', name: 'Ворота в гавань', text: 'Открывает Гавань с двумя воротами.', cost: 0, needs: [], afterWin: 'hill', at: [70, 540], opens: { land: 'harbor' } },
  { id: 'hillGate', name: 'Ворота на холм', text: 'Открывает Холм.', cost: 0, needs: [], afterWin: 'river', at: [150, 150], opens: { land: 'hill' } },
]

/** Что открыто с самого начала, без единого дома. */
export const OPEN_FROM_START = {
  lands: ['suburb'] as readonly LandId[],
  guilds: ['smith', 'mirror'],
  buildings: [
    'market', 'mill', 'bakery', 'junkshop', 'gatehouse', 'garden', 'chapel', 'townhall',
    'forge', 'furnace', 'hammer', 'coalyard', 'engraver', 'quench',
    'mirrorshop', 'twinhouse', 'gallery', 'portraitist', 'crooked', 'optician',
    'den', 'tumbler', 'grinder', 'cardtable', 'gambling', 'pawnshop',
    'stable', 'milestone', 'tavern', 'pavers', 'fountain', 'post',
    'redDye', 'blueDye', 'yellowDye', 'dryer', 'palette', 'pattern',
    'candleshop', 'oratory', 'hermitage', 'cloister', 'altar', 'vespers',
    'glassworks', 'annealer', 'shardshop', 'bottlery', 'chandelier', 'stainedglass',
    'graveyard', 'gravedigger', 'coffinmaker', 'wake', 'crypt', 'chapelOfRest',
  ],
  dice: ['gold', 'jade', 'mirror'],
  /** Деталей улицы новичок не видит, пока не зажжёт Мастерскую дорог. */
  pieces: [] as readonly string[],
  amulets: [
    'horseshoe', 'whistle', 'feather', 'rabbitFoot', 'cherries', 'ropeLadder', 'merchantSeal', 'purse',
    'handMirror', 'candleEnd', 'sleighBells',
  ],
} as const
