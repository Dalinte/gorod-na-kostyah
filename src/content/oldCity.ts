import type { LandId, NodeDef } from '../core/types.ts'

/**
 * Прокачка это карта старого города. Дом зажигается за свечи, если рядом горит хотя бы один дом из `needs`.
 * Первым у площади загорается Меняльный ряд (`FIRST_NODE`), и только потом игрок выбирает сам из четырёх дорог: гильдии, кости, амулеты и мостовая.
 */
export const OLD_CITY: readonly NodeDef[] = [
  { id: 'lampSquare', name: 'Фонарная площадь', text: 'Отсюда начинается старый город.', cost: 0, needs: [], at: [500, 310], opens: {} },
  // Первая покупка у всех одна: менять карты нужно каждому, а заметить это самому трудно. Игрок прошёл все земли и не узнал, что так можно.
  { id: 'changers', name: 'Меняльный ряд', text: 'Обновляет все три карты за монету.', cost: 3, needs: ['lampSquare'], at: [503, 220], opens: { feature: 'refreshOffers' } },

  // ───────── Гильдии ─────────
  { id: 'cheatHouse', name: 'Дом шулеров', text: 'Открывает гильдию шулеров.', cost: 4, needs: ['lampSquare'], at: [430, 210], opens: { guild: 'cheat' } },
  { id: 'roadHouse', name: 'Дом дорожников', text: 'Открывает гильдию дорожников.', cost: 8, needs: ['cheatHouse', 'signWorkshop'], at: [520, 130], opens: { guild: 'road' } },
  { id: 'smithLoft', name: 'Кузнечный чердак', text: 'Добавляет кузнецам три здания.', cost: 5, needs: ['cheatHouse', 'jeweller'], at: [600, 215], opens: { buildings: ['mint', 'brander', 'blast'] } },
  { id: 'mirrorLoft', name: 'Зеркальный чердак', text: 'Добавляет зеркальщикам три здания.', cost: 5, needs: ['smithLoft', 'antiquary'], at: [690, 150], opens: { buildings: ['portraitist', 'hall', 'factory'] } },
  { id: 'cheatLoft', name: 'Тайная комната', text: 'Добавляет шулерам три здания.', cost: 6, needs: ['cheatHouse'], at: [340, 130], opens: { buildings: ['filer', 'snakeeyes', 'jester'] } },
  { id: 'roadLoft', name: 'Старая застава', text: 'Добавляет дорожникам три здания.', cost: 6, needs: ['roadHouse'], at: [600, 60], opens: { buildings: ['inn', 'turntable', 'arch'] } },

  // ───────── Кубики ─────────
  { id: 'boneCarver', name: 'Костерезная', text: 'Добавляет деревянный и подпиленный кубики.', cost: 3, needs: ['lampSquare'], at: [370, 330], opens: { dice: ['wood', 'loaded'] } },
  { id: 'iceHouse', name: 'Ледник', text: 'Добавляет стеклянный и ледяной кубики.', cost: 4, needs: ['boneCarver'], at: [260, 280], opens: { dice: ['glass', 'ice'] } },
  { id: 'foundry', name: 'Литейная', text: 'Добавляет железный и свинцовый кубики.', cost: 4, needs: ['boneCarver'], at: [270, 390], opens: { dice: ['iron', 'lead'] } },
  { id: 'cradle', name: 'Колыбельная', text: 'Добавляет сросшийся и вёрткий кубики.', cost: 6, needs: ['iceHouse', 'foundry'], at: [160, 330], opens: { dice: ['double', 'nimble'] } },
  { id: 'diceChest', name: 'Комод с кубиками', text: 'В начале игры заменишь один кубик особым.', cost: 8, needs: ['cradle'], at: [70, 280], opens: { feature: 'startDie' } },

  // ───────── Амулеты ─────────
  { id: 'jeweller', name: 'Ювелир', text: 'Добавляет в лавку пять амулетов.', cost: 3, needs: ['lampSquare'], at: [630, 330], opens: { amulets: ['compass', 'acorn', 'handbell', 'donkeyEar', 'piggy'] } },
  { id: 'antiquary', name: 'Антиквар', text: 'Добавляет в лавку пять амулетов.', cost: 5, needs: ['jeweller'], at: [740, 280], opens: { amulets: ['flint', 'ember', 'cork', 'twine', 'peacock'] } },
  { id: 'hermit', name: 'Дом отшельника', text: 'Добавляет в лавку три амулета.', cost: 5, needs: ['jeweller'], at: [740, 390], opens: { amulets: ['shortBoot', 'wolfTooth', 'ashes'] } },
  { id: 'jewelBox', name: 'Шкатулка', text: 'В начале игры выберешь амулет из трёх.', cost: 8, needs: ['antiquary', 'hermit'], at: [850, 330], opens: { feature: 'startAmulet' } },
  { id: 'cellar', name: 'Подземелье', text: 'Добавляет в лавку четыре легендарных амулета.', cost: 8, needs: ['antiquary', 'hermit'], at: [850, 230], opens: { amulets: ['mirrorKey', 'skeletonKey', 'jesterCap', 'crookedCrown'] } },
  { id: 'forgedRack', name: 'Кованая вешалка', text: 'Добавляет место для шестого амулета.', cost: 10, needs: ['jewelBox', 'cellar'], at: [940, 280], opens: { rules: { hooks: 1 } } },

  // ───────── Казна и лавка ─────────
  { id: 'treasurer', name: 'Дом казначея', text: 'Открывает Королевский стрит и Радугу.', cost: 4, needs: ['boneCarver', 'signWorkshop'], at: [450, 430], opens: { combos: ['stairs', 'rainbow'] } },
  { id: 'snakePit', name: 'Змеиная яма', text: 'Открывает комбинацию «Все единицы».', cost: 4, needs: ['treasurer'], at: [360, 500], opens: { combos: ['snakes'] } },
  { id: 'bigShop', name: 'Большая лавка', text: 'В лавке лежат три амулета вместо двух.', cost: 6, needs: ['treasurer'], at: [470, 540], opens: { rules: { shopAmulets: 1 } } },
  { id: 'chaser', name: 'Чеканщик', text: 'Гравёр научится золотить грани.', cost: 5, needs: ['bigShop', 'snakePit'], at: [370, 580], opens: { feature: 'engraveGold' } },

  // ───────── Дорога и город ─────────
  { id: 'signWorkshop', name: 'Мастерская дорог', text: 'Добавляет Горку и Мост. Дорожникам они выпадают чаще.', cost: 3, needs: ['lampSquare'], afterWin: 'suburb', at: [570, 430], opens: { pieces: ['ramp', 'bridge'] } },
  { id: 'roundabout', name: 'Дом на кольце', text: 'Добавляет Ухаб и указатель «По очереди». Дорожникам они выпадают чаще.', cost: 4, needs: ['signWorkshop'], at: [660, 500], opens: { pieces: ['bump', 'signTurns'] } },
  { id: 'marketplace', name: 'Дом у площади', text: 'Добавляет Площадь и три указателя. Дорожникам указатели выпадают чаще.', cost: 6, needs: ['roundabout'], at: [760, 540], opens: { pieces: ['signEven', 'signSmall', 'signLoop', 'square'] } },
  { id: 'archive', name: 'Городской архив', text: 'Добавляет в город три здания.', cost: 4, needs: ['signWorkshop', 'treasurer'], at: [560, 520], opens: { buildings: ['school', 'sevens', 'theatre'] } },
  { id: 'oldBelfry', name: 'Старая звонница', text: 'Добавляет в город три здания.', cost: 5, needs: ['archive'], at: [600, 585], opens: { buildings: ['belfry', 'barn', 'weighhouse'] } },
  { id: 'shopRow', name: 'Лавочный ряд', text: 'Первое обновление лавки бесплатное.', cost: 4, needs: ['roundabout', 'marketplace'], at: [850, 480], opens: { rules: { freeRefreshes: 1 } } },
  { id: 'threeRoads', name: 'Дом у трёх дорог', text: 'Каждый раунд приносит на 1 монету больше.', cost: 6, needs: ['shopRow'], at: [930, 420], opens: { rules: { roundCoins: 1 } } },

  // ───────── Дальние кварталы: четыре молодые гильдии ─────────
  { id: 'painterHouse', name: 'Дом красильщиков', text: 'Открывает гильдию красильщиков и два амулета.', cost: 8, needs: ['cheatLoft', 'roadLoft', 'roadHouse'], at: [440, 45], opens: { guild: 'painter', amulets: ['brush', 'ribbon'] } },
  { id: 'painterLoft', name: 'Чердак с красками', text: 'Добавляет красильщикам три здания.', cost: 6, needs: ['painterHouse'], at: [330, 40], opens: { buildings: ['signpainter', 'rainbowHouse', 'tapestry'] } },
  { id: 'monkHouse', name: 'Дом монахов', text: 'Открывает гильдию монахов и два амулета.', cost: 8, needs: ['cheatLoft', 'iceHouse'], at: [230, 170], opens: { guild: 'monk', amulets: ['censer', 'rosary'] } },
  { id: 'monkLoft', name: 'Келья под крышей', text: 'Добавляет монахам три здания.', cost: 6, needs: ['monkHouse'], at: [220, 70], opens: { buildings: ['vow', 'cathedral', 'reliquary'] } },
  { id: 'glassHouse', name: 'Дом стеклодувов', text: 'Открывает гильдию стеклодувов и один амулет.', cost: 8, needs: ['mirrorLoft', 'antiquary'], at: [780, 180], opens: { guild: 'glass', amulets: ['glassEye'] } },
  { id: 'glassLoft', name: 'Стеклянная мансарда', text: 'Добавляет стеклодувам три здания.', cost: 6, needs: ['glassHouse'], at: [790, 80], opens: { buildings: ['bellows', 'crystalPalace', 'kaleidoscope'] } },
  { id: 'graveHouse', name: 'Дом могильщиков', text: 'Открывает гильдию могильщиков и три амулета.', cost: 8, needs: ['snakePit', 'foundry'], at: [270, 500], opens: { guild: 'grave', amulets: ['shovel', 'skull', 'raven'] } },
  { id: 'graveLoft', name: 'Склеп под домом', text: 'Добавляет могильщикам три здания.', cost: 6, needs: ['graveHouse'], at: [260, 580], opens: { buildings: ['crypt', 'mausoleum', 'hearse'] } },
  { id: 'snowYard', name: 'Снежный двор', text: 'Добавляет снежный и мраморный кубики.', cost: 4, needs: ['cradle', 'iceHouse'], at: [150, 240], opens: { dice: ['snowball', 'marble'] } },
  { id: 'dyedChest', name: 'Крашеный сундук', text: 'Добавляет звонкий и крашеный кубики.', cost: 5, needs: ['snowYard', 'cradle', 'diceChest'], at: [60, 390], opens: { dice: ['bellDie', 'painted'] } },
  { id: 'curio', name: 'Кунсткамера', text: 'Добавляет в лавку пять амулетов.', cost: 6, needs: ['jewelBox', 'cellar', 'glassHouse'], at: [930, 160], opens: { amulets: ['needle', 'luckyCoin', 'tambourine', 'dominoes', 'spyglass'] } },
  { id: 'deepCellar', name: 'Нижнее подземелье', text: 'Добавляет в лавку два легендарных амулета.', cost: 8, needs: ['curio', 'forgedRack'], at: [950, 60], opens: { amulets: ['comb', 'hourglass'] } },

  // ───────── Ворота в другие земли: зажигаются сами после победы ─────────
  { id: 'riverGate', name: 'Речные ворота', text: 'Открывает Речной город и развилки.', cost: 0, needs: [], afterWin: 'suburb', at: [180, 480], opens: { land: 'river' } },
  { id: 'harborGate', name: 'Ворота в гавань', text: 'Открывает Гавань.', cost: 0, needs: [], afterWin: 'hill', at: [70, 540], opens: { land: 'harbor' } },
  { id: 'fairGate', name: 'Ярмарочные ворота', text: 'Открывает Ярмарку.', cost: 0, needs: [], afterWin: 'harbor', at: [60, 470], opens: { land: 'fair' } },
  { id: 'capitalGate', name: 'Столичные ворота', text: 'Открывает Столицу.', cost: 0, needs: [], afterWin: 'fair', at: [930, 540], opens: { land: 'capital' } },
  { id: 'hillGate', name: 'Ворота на холм', text: 'Открывает Холм.', cost: 0, needs: [], afterWin: 'river', at: [150, 150], opens: { land: 'hill' } },
]

/** Что открыто с самого начала, без единого дома. */
export const OPEN_FROM_START = {
  lands: ['suburb'] as readonly LandId[],
  guilds: ['smith', 'mirror'],
  buildings: [
    'market', 'mill', 'bakery', 'junkshop', 'gatehouse', 'garden', 'chapel', 'townhall',
    'forge', 'furnace', 'hammer', 'coalyard', 'engraver', 'quench',
    'mirrorshop', 'twinhouse', 'gallery', 'echo', 'crooked', 'optician',
    'den', 'tumbler', 'grinder', 'cardtable', 'gambling', 'pawnshop',
    'stable', 'milestone', 'tavern', 'pavers', 'fountain', 'post',
    'redDye', 'blueDye', 'yellowDye', 'dryer', 'palette', 'pattern',
    'candleshop', 'oratory', 'hermitage', 'cloister', 'altar', 'vespers',
    'glassworks', 'annealer', 'shardshop', 'bottlery', 'chandelier', 'stainedglass',
    'graveyard', 'gravedigger', 'coffinmaker', 'wake', 'bonecarver', 'chapelOfRest',
  ],
  dice: ['gold', 'jade', 'mirror'],
  /** Деталей дороги новичок не видит, пока не зажжёт Мастерскую дорог. */
  pieces: [] as readonly string[],
  amulets: [
    'horseshoe', 'whistle', 'feather', 'rabbitFoot', 'cherries', 'ropeLadder', 'merchantSeal', 'purse',
    'handMirror', 'candleEnd', 'sleighBells',
  ],
} as const
