import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CANDLES } from '../src/content/index.ts'
import { core, newProfile } from '../src/core/index.ts'
import type { ProfileState, RunState } from '../src/core/types.ts'
import { town } from './play.ts'

const end = (land: 'suburb' | 'river' | 'hill', phase: 'won' | 'lost', roundsWon: number): RunState => {
  const s = town({ land })
  return { ...s, phase, stats: { ...s.stats, roundsWon } }
}
const finish = (p: ProfileState, run: RunState) => core.applyProfile(p, { type: 'finishRun', run })

test('свечи: раунды, испытания, победа и первая победа в земле', () => {
  const p = newProfile()
  assert.deepEqual(p.lit, ['lampSquare'])
  assert.equal(finish(p, end('suburb', 'lost', 0)).candles, CANDLES.firstRunMin, 'первый забег приносит не меньше')
  const old = { ...p, runs: 3 }
  assert.equal(finish(old, end('suburb', 'lost', 0)).candles, 0)
  const won = finish(old, end('suburb', 'won', 3))
  assert.equal(won.candles, 3 + 1 + 3 + 5)
  assert.ok(won.profile.lit.includes('riverGate') && !won.profile.lit.includes('hillGate'))
  assert.equal(finish(won.profile, end('suburb', 'won', 3)).candles, 7)
  // У прежних игроков в победах лежит номер пройденной сложности: он ничего не значит и не пропадает.
  assert.equal(finish({ ...won.profile, wins: { suburb: 3 } }, end('suburb', 'won', 3)).profile.wins.suburb, 3)
})

test('новые ворота зажигаются у того, кто победил ещё до обновления', () => {
  const p: ProfileState = { ...newProfile(), lit: ['lampSquare', 'riverGate', 'hillGate', 'harborGate'], wins: { suburb: 0, river: 0, hill: 0, harbor: 2 } }
  const next = core.applyProfile(p, { type: 'gates' })
  assert.deepEqual([next.candles, next.profile.lit.slice(4)], [0, ['fairGate']])
  assert.equal(core.applyProfile(next.profile, { type: 'gates' }).profile, next.profile, 'второй раз менять нечего')
  const young: ProfileState = { ...newProfile(), lit: ['lampSquare', 'riverGate'], wins: { suburb: 0 } }
  assert.equal(core.applyProfile(young, { type: 'gates' }).profile, young, 'Гавань ещё впереди')
})

test('дом зажигается за свечи рядом с горящим', () => {
  const p = { ...newProfile(), candles: 7 }
  assert.equal(core.applyProfile(p, { type: 'lightNode', node: 'roadHouse' }).profile, p)
  assert.equal(core.applyProfile(p, { type: 'lightNode', node: 'signWorkshop' }).profile, p, 'нужна победа')
  const r = core.applyProfile(p, { type: 'lightNode', node: 'cheatHouse' })
  assert.equal(r.candles, -4)
  assert.equal(r.profile.candles, 3)
  assert.ok(r.profile.lit.includes('cheatHouse'))
  assert.equal(core.applyProfile(r.profile, { type: 'lightNode', node: 'cheatHouse' }).profile, r.profile)
})

test('встреченное и подсказки пишутся без повторов', () => {
  let p = core.applyProfile(newProfile(), { type: 'seen', ids: ['forge', 'bone', 'forge'] }).profile
  p = core.applyProfile(p, { type: 'seen', ids: ['bone', 'mill'] }).profile
  assert.deepEqual(p.seen, ['forge', 'bone', 'mill'])
  p = core.applyProfile(core.applyProfile(p, { type: 'hint', id: 'roll' }).profile, { type: 'hint', id: 'roll' }).profile
  assert.deepEqual(p.hints, ['roll'])
})
