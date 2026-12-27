// Живые привычки: кто копит шестёрки, кто держит две пары, кто гонится за стритом, кто доволен первой же комбинацией.
// Все они сделали то, о чём просил урок, поэтому урок обязан пропустить каждого, и с первой попытки, и с повтора.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LESSONS } from '../src/content/index.ts'
import { HABITS, listener, tryLesson } from '../tools/bots/lesson.ts'

for (const l of LESSONS) test(`урок «${l.name}» проходит каждый, кто слушает подсказки, с любой попытки`, () => {
  assert.equal(new Set(l.seeds).size, 3, 'три разные попытки')
  l.seeds.forEach((seed, attempt) => {
    for (const habit of HABITS) for (const buy of l.shops ? [0, 1] : [0]) {
      const { won, turns, track } = listener(l.id, habit, attempt, undefined, undefined, buy), told = `${seed}, привычка ${habit}: ${JSON.stringify(track)}`
      assert.ok(won, told)
      assert.ok(turns.at(-1)! > 1, `новую вещь не успел заметить, ${told}`)
    }
  })
})

test('уроки не тянутся: почти каждая привычка берёт цель за два хода, третий остаётся про запас', () => {
  // Второй раунд «Лавки» рассчитан на амулет, и третий ход там нужен всем: без амулета его взяли бы и за два.
  for (const l of LESSONS) {
    const all = HABITS.map((habit) => listener(l.id, habit).turns)
    l.goals.forEach((_, round) => {
      if (l.shops && round === l.goals.length - 1) return
      const quick = all.filter((turns) => turns[round]! <= 2).length
      assert.ok(quick >= (l.id === 'order' ? 2 : 4), `${l.name}, раунд ${round + 1}: за два хода ${quick} из ${HABITS.length}, ${JSON.stringify(all)}`)
    })
  }
})

test('с повтора урок тоже нельзя пройти мимо его новой вещи', () => {
  for (const l of LESSONS) if (l.id !== 'cards') for (const attempt of [1, 2]) {
    const won = Array.from({ length: 12 }, (_, i) => tryLesson(l.id, 'without', i, undefined, attempt)).filter((x) => x.won).length
    assert.ok(won <= (l.id === 'copy' ? 4 : 2), `${l.seeds[attempt]}: ${won} из 12`)
  }
})
