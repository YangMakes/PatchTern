import test from 'node:test'
import assert from 'node:assert/strict'
import { selectFollowups, investigate } from '../sprite/follow.mjs'
import sample from '../docs/sample.json' with { type: 'json' }
const [first, second] = sample.items.slice(3, 5)
const expected = [
  'firecrawl/firecrawl#6692',
  'parse-community/parse-server#10470',
  'firecrawl/firecrawl#6689',
]
const patch = (ref) => ({ kind: 'pr', ref, state: 'open', partial: [], signals: [] })
test('a second pass uses one candidate per issue per round and never follows indefinitely', () => {
  const plan = selectFollowups(sample.items, 3)
  assert.deepEqual(
    plan.map((v) => v.ref),
    expected,
  )
  assert.equal(selectFollowups(sample.items, 2).length, 2)
  for (const n of [-1, 0, 1.2, 9]) assert.throws(() => selectFollowups(sample.items, n))
})
test('excludes seen links and refuses arbitrary links, contest and closed issues', () => {
  const extra = {
    ...first,
    signals: [
      ...first.signals,
      { kind: 'candidate', anchor: 'candidate-1/../../user' },
      { kind: 'draft', anchor: 'line-1' },
    ],
  }
  assert.deepEqual(
    selectFollowups(
      [
        extra,
        { ...patch('parse-community/PARSE-server#10470'), mine: true },
        { ...second, state: 'closed' },
      ],
      4,
    ),
    [],
  )
  assert.deepEqual(selectFollowups([{ ...extra, contest: true }], 4), [])
})
test('the current status of a followed PR can differ from the timeline copy', async () => {
  const sources = [first, second]
  const plan = await investigate(
    sources.map((r) => r.ref),
    async (ref) => sources.find((v) => v.ref === ref) || { ...patch(ref), state: 'closed' },
    2,
  )
  assert.deepEqual(
    plan.links.map((x) => x.current),
    ['closed', 'closed'],
  )
  assert.equal(plan.items.length, 4)
  assert.equal(plan.stopped, false)
})
test('a rate limit stops downstream calls and a non-PR follow-up is ignored', async () => {
  const calls = []
  const res = await investigate(
    [first.ref, second.ref],
    async (ref) => {
      calls.push(ref)
      if (ref === first.ref) return first
      if (ref === second.ref) return second
      if (ref === expected[0]) return { ...first, ref }
      throw Error('GitHub rate limit reached.')
    },
    3,
  )
  assert.equal(res.items.length, 2)
  assert.deepEqual(res.failures, expected)
  assert.equal(res.stopped, true)
  assert.equal(calls.length, 4)
})
test('first pass never follows additional links without opt-in', async () => {
  const result = await investigate([first.ref], async () => first)
  assert.equal(result.items.length, 1)
  assert.deepEqual(result.links, [])
})
