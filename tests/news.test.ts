import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountNews, newGuilds, newsMark } from '../src/app/news.ts'
import { Game } from '../src/app/app.ts'
import type { Scene, Ui } from '../src/app/contract.ts'
import { core } from '../src/core/index.ts'
import type { NewsDef } from '../src/core/types.ts'

const quiet: Scene = { show() {}, async play() {}, skip() {}, place: () => null }
/** Игра, в которой карточку закрывают сразу. `shown` это всё, что увидел игрок. */
function sit() {
  const game = new Game(core, false), shown: NewsDef[] = [], table = { free: true }
  mountNews(game, { free: () => table.free, announce: async (news: NewsDef) => { shown.push(news) } } as unknown as Ui, 0)
  game.start(quiet)
  return { game, shown, table }
}
const settle = () => new Promise((ok) => setTimeout(ok, 0))

test('перед уроком одна карточка, второй раз её не показывают', async () => {
  const { game, shown } = sit()
  game.startLesson('throw'); await settle()
  assert.equal(shown.length, 0, 'у первого урока карточки нет')
  game.startLesson('bend'); await settle()
  game.startLesson('bend'); await settle()
  assert.deepEqual(shown.map((n) => n.id), ['bend'])
  assert.ok(game.profile.hints.includes(newsMark('bend')))
})

test('в забеге не больше одной карточки между двумя ходами', async () => {
  const { game, shown } = sit()
  game.startRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'карточки' }); await settle()
  assert.deepEqual(shown.map((n) => n.id), ['town'])
  // Горка среди карт ждёт следующего хода.
  game.run = { ...game.run!, offers: [{ kind: 'piece', def: 'ramp' }, { kind: 'building', def: 'forge', level: 1 }] }
  game.lock(Promise.resolve()); await settle()
  assert.equal(shown.length, 1)
  game.run = { ...game.run, stats: { ...game.run.stats, launches: 1 } }
  game.lock(Promise.resolve()); await settle()
  assert.equal(shown.at(-1)!.id, 'piece')
  assert.equal(shown.at(-1)!.demo, 'ramp', 'карточка показывает именно пришедшую деталь')
  assert.doesNotMatch(shown.at(-1)!.text, /\[\[|\{/, 'разметки в словах не осталось')
})

test('земля со своим правилом представляется один раз, до первого хода, а подарки идут сразу за ней', async () => {
  const { game, shown } = sit(), start = async (land: string) => { game.startRun({ land, step: 0, guilds: ['smith', 'road'], seed: `земля ${land} ${shown.length}` }); game.run = { ...game.run!, rewards: [] }; game.lock(Promise.resolve()); await settle() }
  await start('fair')
  assert.deepEqual(shown.map((n) => n.id), ['land', 'gifts'])
  assert.deepEqual([shown[0]!.title, shown[0]!.demo, shown[0]!.text], ['Ярмарка', 'fair', 'Кубики проезжают кольцо три раза.'])
  await start('fair')
  assert.equal(shown.filter((n) => n.id === 'land').length, 1, 'второй раз не показываем')
  await start('capital')
  assert.deepEqual(shown.filter((n) => n.id === 'land').map((n) => n.demo), ['fair', 'capital'], 'у каждой земли карточка своя')
  await start('harbor')
  assert.equal(shown.filter((n) => n.id === 'land').length, 2, 'у Гавани своего правила в карточке нет')
})

test('карточка не обрывает жест: пока карта в руке, она ждёт', async () => {
  const { game, shown } = sit()
  game.startRun({ land: 'river', step: 0, guilds: ['smith', 'road'], seed: 'жест' }); await settle()
  const before = shown.length
  game.hold({ kind: 'offer', offer: 0 })
  game.run = { ...game.run!, trials: ['shortDay'], stats: { ...game.run!.stats, launches: 1 } }
  game.lock(Promise.resolve()); await settle()
  assert.equal(shown.length, before, 'карта в руке')
  game.hold({ kind: 'empty' }); await settle()
  assert.equal(shown.at(-1)!.id, 'trial')
})

test('на заставке и в меню карточка не появляется, она ждёт игрока за столом', async () => {
  const { game, shown, table } = sit()
  table.free = false
  game.startRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'заставка' }); await settle()
  assert.equal(shown.length, 0)
  table.free = true
  await new Promise((ok) => setTimeout(ok, 400))
  assert.deepEqual(shown.map((n) => n.id), ['town'])
})

test('испытание рассказывает своё правило', async () => {
  const { game, shown } = sit()
  game.startRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'испытание' }); await settle()
  game.run = { ...game.run!, round: 3, trials: ['shortDay'], stats: { ...game.run!.stats, launches: 5 } }
  game.lock(Promise.resolve()); await settle()
  assert.deepEqual([shown.at(-1)!.id, shown.at(-1)!.ribbon, shown.at(-1)!.title], ['trial', 'Испытание', 'Короткий день'])
  // Прежнее испытание второй раз не представляем, а у нового правило своё.
  const turn = async (trial: string, launches: number) => { const n = shown.length; game.run = { ...game.run!, round: 6, trials: [trial], stats: { ...game.run!.stats, launches } }; game.lock(Promise.resolve()); await settle(); return shown.slice(n).map((x) => x.title) }
  assert.deepEqual(await turn('shortDay', 6), [])
  assert.deepEqual(await turn('collector', 7), ['Сборщик'])
})

test('экран вне забега просит карточку сам, и она тоже одна на всю жизнь', async () => {
  const { game, shown } = sit()
  game.news('oldCity'); await settle(); game.news('oldCity'); await settle()
  assert.deepEqual(shown.map((n) => n.id), ['oldCity'])
})

test('лавка урока представляется, когда открылась, а карта «навсегда» до выбора', async () => {
  const { game, shown } = sit()
  game.startLesson('shop'); await settle()
  assert.deepEqual(shown.map((n) => n.id), ['coins'])
  game.run = { ...game.run!, phase: 'shop', stats: { ...game.run!.stats, launches: 2 } }
  game.lock(Promise.resolve()); await settle()
  assert.equal(shown.at(-1)!.id, 'shop')
  game.startRun({ land: 'river', step: 0, guilds: ['cheat', 'road'], seed: 'навсегда' }); await settle()
  // Сначала подарки гильдий, за следующий ход звёзды на поле, потом карта, которая меняет грань навсегда.
  game.run = { ...game.run!, stats: { ...game.run!.stats, launches: 1 } }
  game.lock(Promise.resolve()); await settle()
  assert.equal(shown.at(-1)!.id, 'star')
  game.run = { ...game.run!, offers: [{ kind: 'building', def: 'engraver', level: 1 }], stats: { ...game.run!.stats, launches: 2 } }
  game.lock(Promise.resolve()); await settle()
  assert.equal(shown.at(-1)!.id, 'forever')
})

test('подарок каждой гильдии представлен один раз: чьи они и что дают', async () => {
  const { game, shown } = sit(), gifts = () => shown.filter((n) => n.id === 'gifts').map((n) => n.guilds)
  game.startRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'подарки' }); await settle()
  assert.deepEqual(gifts(), [], 'в Предместье подарков нет')
  for (const [i, guilds] of ([['smith', 'cheat'], ['smith', 'cheat'], ['smith', 'road']] as const).entries()) { game.startRun({ land: 'river', step: 0, guilds, seed: `подарки-${i}` }); await settle() }
  assert.deepEqual(gifts(), [['smith', 'cheat'], ['road']])
})

test('новая гильдия представляется один раз: чем занята и чья она', async () => {
  const { game, shown } = sit()
  assert.deepEqual(newGuilds(game.profile), [], 'с кем игрок начинал, те не новые')
  game.profile = { ...game.profile, lit: ['lampSquare', 'cheatHouse', 'jeweller', 'roadHouse'] }
  assert.deepEqual(newGuilds(game.profile), ['road', 'cheat'], 'открытая последней идёт первой')
  game.news('guild:road'); await settle(); game.news('guild:road'); await settle()
  assert.deepEqual(shown.map((n) => [n.id, n.ribbon, n.title, n.text, n.guilds]), [['guild', 'Новая гильдия', 'Дорожники', 'Добавляют очки за длинную дорогу и повороты.', ['road']]])
  // Что такое гильдия, эта карточка уже показала: общую после неё не ждём.
  game.news('guilds'); await settle()
  assert.equal(shown.length, 1)
  game.sendProfile({ type: 'seen', ids: ['den'] })
  assert.deepEqual(newGuilds(game.profile), ['road'], 'здание Шулеров игрок уже видел')
})
