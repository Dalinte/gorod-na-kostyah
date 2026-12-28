// Дом старого города загорелся и говорит, что открыл: одна короткая фраза, число сходится с тем, что в нём лежит.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { OLD_CITY } from '../src/content/index.ts'
import { openedSay } from '../src/ui/opened.ts'

const say = (id: string) => openedSay(OLD_CITY.find((n) => n.id === id)!)

test('гильдию называем по имени, вещи считаем, правило говорит само за себя', () => {
  assert.equal(say('cheatHouse'), 'Открыта гильдия Шулеры')
  assert.equal(say('painterHouse'), 'Открыта гильдия Красильщики и 2 амулета')
  assert.equal(say('glassHouse'), 'Открыта гильдия Стеклодувы и 1 амулет')
  assert.equal(say('smithLoft'), 'Открыты 3 здания')
  assert.equal(say('boneCarver'), 'Открыты 2 кубика')
  assert.equal(say('jeweller'), 'Открыто 5 амулетов')
  assert.equal(say('signWorkshop'), 'Открыты 2 детали дороги')
  assert.equal(say('treasurer'), 'Открыты 2 комбинации')
  assert.equal(say('snakePit'), 'Открыта комбинация Все единицы')
  assert.equal(say('changers'), 'Первый раз обновить лавку можно бесплатно.')
})

test('фраза не длиннее восьми слов у каждого дома, который зажигают за свечи', () => {
  for (const n of OLD_CITY.filter((n) => n.cost)) {
    const text = openedSay(n), words = text.split(/\s+/).length
    assert.ok(words <= 8 && /^[А-ЯЁ]/.test(text) && !/undefined|NaN/.test(text), `${n.name}: ${words}, «${text}»`)
    const [thing] = [n.opens.buildings, n.opens.dice, n.opens.pieces, n.opens.combos].filter(Boolean)
    if (thing && thing.length > 1) assert.ok(text.includes(String(thing.length)), `${n.name}: «${text}»`)
  }
})
