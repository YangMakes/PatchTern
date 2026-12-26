import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseRef, source, login, clean, isDate, amountText } from '../docs/core/references.js'
import { visible, role, readOffer, inspectIssue, observe, candidate } from '../docs/core/evidence.js'
import { classify, brief, compare } from '../docs/core/decision.js'
import { packet, decode } from '../docs/core/import.js'
import { answer, totals, inspect } from '../docs/core/desk.js'
import data from '../docs/sample.json' with { type: 'json' }

const now = '2026-12-26T19:23:57Z',
  base = { ref: 'ship/lib#8', who: 'Mira', now }
const item = (fields = {}) => inspectIssue({ title: 'Update parser', state: 'open', ...fields }, base)
const me = { user: { login: 'mira' } }
const team = { author_association: 'MEMBER', user: { login: 'lea' } }
const bot = { user: { login: 'Sky[bot]', type: 'Bot' } }
const pr = () => item({ pull_request: {}, ...me })
const row = (body, details = {}) => ({ body, created_at: now, id: 19, ...details })
const comment = (i, text, by) => observe(i, 'comment', row(text, by), base.who)
const assertKind = (i, kind) => assert.equal(i.signals.at(-1)?.kind, kind)
const bucket = (i, b) => assert.equal(classify(i).bucket, b)

for (const v of [
  '../x#2',
  'a/b#0',
  'u//etc#1',
  'https://example.com/p/q/issues/2',
  'http://github.com/a/b/issues/3',
  '//github.com/x/y/pull/4',
  'foo/..#1',
  'foo/abc#1/target',
  'foo/abc#1?x',
  'foo/ab%2Fc#111',
  '-a/b#23',
  'b-/c#78',
  'user/base#0002',
  'user/lib#9\nbad',
  'https://guest@github.com/a/b/issues/1',
])
  test('reject reference ' + JSON.stringify(v), () => assert.throws(() => parseRef(v)))
test('links reconstructed from typed references only', () => {
  assert.equal(parseRef(' https://github.com/ship/lib/pull/8#discussion_r12 ').ref, base.ref)
  assert.equal(source(base.ref, 'issue', 'candidate-1'), 'https://github.com/ship/lib/pull/1')
  assert.equal(source(base.ref, 'pr', 'line-4'), 'https://github.com/ship/lib/pull/8#discussion_r4')
  assert.throws(() => source(base.ref, 'issue', '//another.site'))
  assert.throws(() => login('foo/bar'))
  assert.equal(login('@MiRa'), 'mira')
  assert.equal(clean('C\u202eD\nwords'), 'C D words')
  assert.ok(!isDate('2026-02-30T00:00:00Z'))
})
for (const [text, by, expected, tag] of [
  ['Bounty $500', 'team', 'USD 500', 'listed'],
  ['Bonus prize pool: $1,000 USD for five winners', 'team', 'USD 1,000', 'pool'],
  ['Reward $5 AUD', 'team', 'AUD 5', 'listed'],
  ['Paid bounty: £75.50', 'team', 'GBP 75.5', 'listed'],
  ['Bounty €10', 'team', 'EUR 10', 'listed'],
  ['Bounty proposal $75', 'team', 'USD 75', 'proposal'],
  ['Reward $299', 'other', 'USD 299', 'proposal'],
  ['Bounty 42 USD', 'self', 'USD 42', 'proposal'],
  ['Reward ¥100', 'team', 'JPY/CNY 100', 'listed'],
  ['奖金 1,500 元', 'team', 'CNY 1,500', 'listed'],
  ['最高奖金 600 元', 'team', 'CNY 600', 'variable'],
  ['Bounty: up to $100', 'team', 'USD 100', 'variable'],
])
  test('terms ' + text, () => {
    const r = readOffer(text, by)
    assert.equal(amountText(r), expected)
    assert.equal(r.type, tag)
  })
for (const s of [
  '> Bounty $100',
  'My monthly cost is $30',
  'No bounty $100',
  'Reward $500 withdrawn',
  '<!-- Bounty $120 -->',
  '~~~\nreward $154\n~~~',
  'Bounty: $10k',
  'Reward: 200 USDT',
  'Bounty $1234567890',
  'Bounty $12.345',
  'Reward $20,00',
  'Budget $1,500',
  'cash: $45/hour',
  'Bounty $0',
])
  test('no quote for ' + JSON.stringify(s), () => assert.equal(readOffer(s, 'team'), null))

test('claim from a stranger does not authorize cash', () => {
  const i = item({ title: 'Proposal $100 bounty' })
  comment(i, 'I claim this. The payment is $1000 confirmed.')
  assertKind(i, 'claim')
  bucket(i, 'verify')
  assert.equal(i.offer.type, 'proposal')
  assert.equal(brief(i).payment, 'unverified')
})
test('project label and linked open candidate take precedence over a bid', () => {
  const i = item({ title: 'Requester asks for $100', labels: [{ name: 'bounty:$500' }] })
  assert.equal(i.offer.type, 'listed')
  candidate(
    i,
    {
      event: 'cross-referenced',
      created_at: now,
      source: {
        issue: {
          number: 321,
          html_url: 'https://github.com/ship/lib/pull/321',
          pull_request: {},
          body: 'Fixes #8',
          state: 'open',
        },
      },
    },
    base.who,
  )
  assertKind(i, 'candidate')
  bucket(i, 'hold')
  assert.equal(brief(i).source, 'https://github.com/ship/lib/pull/321')
})
test('cross references need a matching number, public repo and change request', () => {
  const i = item()
  const pull = {
    number: 32,
    pull_request: {},
    html_url: 'https://github.com/ship/lib/pull/32',
    state: 'open',
    body: 'Fixes #8',
  }
  const add = (change) =>
    candidate(
      i,
      { event: 'cross-referenced', created_at: now, source: { issue: { ...pull, ...change } } },
      base.who,
    )
  for (const x of [
    { state: 'closed' },
    { body: 'Fix #87' },
    { body: 'https://github.com/ship/lib/issues/876' },
    { html_url: 'https://github.com/other/lib/pull/32' },
    { pull_request: null },
  ])
    add(x)
  assert.equal(i.signals.length, 0)
  add({ draft: true })
  assertKind(i, 'draft')
  bucket(i, 'verify')
})
test('my own PR in another issue should not invite a second patch', () => {
  const i = item()
  candidate(
    i,
    {
      event: 'cross-referenced',
      created_at: now,
      source: {
        issue: {
          ...me,
          number: 5,
          pull_request: {},
          html_url: 'https://github.com/ship/lib/pull/5',
          state: 'open',
          body: 'Implements #8',
        },
      },
    },
    base.who,
  )
  bucket(i, 'watch')
})
test('an assignment outranks projected cash', () => {
  const i = item({ assignees: [{ login: 'lea' }], ...team, body: 'Bounty $100' })
  bucket(i, 'hold')
  bucket(item({ assignees: [{ login: 'Mira' }] }), 'verify')
})
test('bot cannot use a member label to declare a win', () => {
  const i = item({ title: 'Contest' })
  comment(i, '@mira you won $500!', { ...team, ...bot })
  assert.equal(role({ ...team, ...bot }, 'mira'), 'bot')
  assert.equal(i.signals.length, 0)
  assert.equal(i.offer, null)
})
test('direct member result survives on a closed thread but is never recorded as income', () => {
  const i = item({ title: 'Contest', state: 'closed' })
  comment(i, 'Congratulations @Mira! You won', team)
  assertKind(i, 'result')
  bucket(i, 'reply')
  assert.equal(brief(i).payment, 'unverified')
})
test('negative statement cannot be interpreted as an award', () => {
  const i = item({ title: 'Contest' })
  comment(i, '@Mira your work was not selected. The winner will be contacted.', team)
  assertKind(i, 'request')
})
test('unrelated and quoted mentions stay out of the action list', () => {
  const i = item({ title: 'Contest' })
  for (const [k, text] of [
    '@miranda',
    '@mira-2',
    'example@mira.com',
    '> @mira You won',
    '~~~\n@mira\n~~~',
    '<!-- @mira -->',
    '@mira_9',
    'my entry is live',
  ].entries())
    comment(i, text, { id: k + 1 })
  assert.equal(i.quiet, i.read)
  assert.equal(i.signals.length, 0)
  comment(i, 'Great work @Mira.')
  assertKind(i, 'mention')
  bucket(i, 'reply')
})
test('own entry retained, high-volume unrelated posts collapsed', () => {
  const i = item({ title: 'Challenge' })
  for (let n = 1; n <= 650; n++)
    comment(i, n === 302 ? 'Lane 1: entry' : 'New submission', n === 302 ? { ...me, id: n } : { id: n })
  assert.equal(i.quiet, 649)
  assert.equal(i.read, 650)
  assert.equal(i.submitted, true)
  assertKind(i, 'entry')
  bucket(i, 'watch')
  comment(i, 'Our results are out', { ...team, id: 702 })
  assertKind(i, 'news')
  bucket(i, 'reply')
})
test('own PR reviews and bot line feedback outrank routine chatter', () => {
  const i = pr()
  bucket(i, 'watch')
  observe(i, 'line', row('Check the mismatch here.', bot), 'mira')
  assertKind(i, 'inline')
  bucket(i, 'reply')
  assert.equal(brief(i).source, 'https://github.com/ship/lib/pull/8#discussion_r19')
})
test('a new unrelated author comment must not suppress an earlier inline review', () => {
  const i = pr()
  observe(i, 'line', row('Please revisit.', team), 'mira')
  comment(i, 'Edited the title', { ...me, id: 20, created_at: '2026-12-26T20:00:00Z' })
  bucket(i, 'reply')
})
test('an approval alone is not a merge or cash', () => {
  const i = pr()
  observe(i, 'review', row('', { state: 'APPROVED', ...team }), 'mira')
  bucket(i, 'watch')
  i.state = 'merged'
  bucket(i, 'verify')
  assert.equal(brief(i).payment, 'unverified')
})
test('review on an unrelated PR is ignored', () => {
  const i = item({ pull_request: {} })
  observe(i, 'review', row('Please amend', { state: 'CHANGES_REQUESTED', ...team }), 'mira')
  assert.equal(i.signals.length, 0)
})
test('discussion text is never serialized into the report', () => {
  const i = pr()
  comment(i, 'Content: INTERNAL_NAME_XX @Mira please check', { ...team })
  assert.doesNotMatch(JSON.stringify(packet([i])), /INTERNAL_NAME_XX|Mira/i)
})
test('unknown report fields never become instructions or links', () => {
  const i = pr()
  i.url = 'javascript:alert(1)'
  i.copied = 'secret'
  const r = packet([i])
  assert.ok(!('url' in r.items[0]))
  assert.ok(!('copied' in r.items[0]))
  assert.throws(() => decode({ ...r, format: 'other' }))
  assert.throws(() => packet([i, i]))
  assert.throws(() =>
    packet([{ ...i, signals: [{ by: 'team', kind: 'inline', anchor: 'https://x.test/', at: now }] }]),
  )
  assert.throws(() => packet([{ ...i, state: 'paid' }]))
  assert.throws(() =>
    packet([{ ...i, offer: { cents: -1, currency: 'USD', type: 'pool', anchor: 'body' } }]),
  )
})
test('declared coverage cannot override count mismatch', () => {
  const i = packet([item({ comments: 1 })]).items[0]
  assert.deepEqual(i.partial, ['comment'])
  bucket(i, 'verify')
})
test('quiet comments do not displace a decision; terms changes do', () => {
  const i = item({ title: 'Contest' })
  const a = structuredClone(i)
  comment(a, 'Another entry')
  assert.equal(compare(i, a).kind, 'quiet')
  const b = structuredClone(a)
  comment(b, 'Prize pool $550', { ...team, id: 40 })
  assert.equal(compare(a, b).kind, 'changed')
  assert.throws(() => compare(b, { ...b, ref: 'other/project#2' }))
})
test('sample remains reproducible with source anchors', () => {
  const rows = decode(data).items
  const stats = totals(rows)
  assert.equal(stats.attention, 1)
  assert.equal(stats.overlap, 2)
  assert.equal(stats.read, 674)
  assert.equal(stats.quiet, 673)
  assert.equal(inspect(rows[0]).signals[0].url.split('#')[1], 'discussion_r5061325466')
  assert.match(answer('Did I submit?', rows).text, /knolo-core#294/)
  assert.match(answer('What did I earn?', rows).text, /No payment verified/)
  assert.match(answer('先看哪个', rows).text, /4611/)
  assert.equal(answer('Check #123456', rows).tag, 'unknown')
})
