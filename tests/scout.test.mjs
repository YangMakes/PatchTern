import test from 'node:test'
import assert from 'node:assert/strict'
import { presets, searchPath, permittedSearch, shortlist, discover } from '../docs/core/scout.js'
import { ghReader } from '../sprite/channel.mjs'

const now = '2026-12-26T19:49:00Z'
const example = (n = 1, project = 'lib', extra = {}) => ({
  number: n,
  title: 'Bounty $100 · improve CSV reader',
  html_url: 'https://github.com/org/' + project + '/issues/' + n,
  user: { type: 'User', login: 'owner' },
  author_association: 'OWNER',
  body: 'How to claim this task',
  state: 'open',
  labels: [],
  comments: 1,
  assignees: [],
  ...extra,
})
const check = (...items) => shortlist({ items }, 'me', 8, now)
for (const name of Object.keys(presets))
  test('public search has a fixed surface for ' + name, () => {
    const path = searchPath(name, 5, now)
    assert(permittedSearch(path))
    const params = new URL(path, 'https://api.github.com').searchParams
    assert.equal(
      params.get('q'),
      'is:public is:open is:issue archived:false no:assignee created:>=2026-12-21 ' + presets[name],
    )
    assert.equal(params.get('per_page'), '100')
    for (const edit of [
      path + '&q=user',
      path.replace('public', 'private'),
      path.replace('100', '150'),
      path + '/..',
      '/notifications',
    ])
      assert(!permittedSearch(edit))
  })
test('input constraints cover arbitrary qualifiers and oversized result lists', () => {
  for (const val of ['__proto__', 'toString', 'labels is:private', ''])
    assert.throws(() => searchPath(val))
  for (const n of [0, -1, 1.4, 367, NaN]) assert.throws(() => searchPath('labels', n))
  for (const n of [0, 0.5, 13]) assert.throws(() => shortlist({ items: [] }, 'me', n, now))
  for (const bad of [null, { items: 1 }, { items: Array.from({ length: 101 }) }])
    assert.throws(() => shortlist(bad, 'me', 1, now))
})
test('fresh open project quotes in an invitation or a priced label can become candidates', () => {
  const a = check(
    example(),
    example(20, 'beta', { title: '翻译功能悬赏 300 元', body: '验收范围见文档' }),
    example(21, 'tasks', {
      title: 'Fix pagination',
      labels: [{ name: 'Bounty $200' }],
      author_association: 'NONE',
    }),
    example(6, 'challenge', {
      title: 'Open challenge · $600 prize pool',
      body: 'This challenge invites contributions.',
    }),
  )
  assert.equal(a.stats.withTerms, 4)
  assert.equal(a.refs.length, 4)
  assert.equal(a.refs.at(-1), 'org/challenge#6')
})
test('advice, historical records, directories and reports about other contests get no priority', () => {
  for (const title of [
    'Hackathon brief: Example prize pool $200',
    '[JOIN 3/99] Hackathon prize $900',
    'Competition history with $600 prizes',
    '[TERMS] Example contest $500',
    'Contest cut-off: $30 prize',
    'Hackathon · $50 API credits',
    'Eligibility tracker for a bounty $400',
    '[Event] Hackathon · $100 prize',
    'Fix parsing cash prize $150 in our tax engine',
    'Claim example Bounty proposal $20',
    'CVE-2025-222 bounty $300',
    'Bounty $10 for security vulnerability',
  ])
    assert.deepEqual(check(example(1, 'repo', { title, body: 'Example notes.' })).refs, [], title)
  for (const directory of [
    'bounty-bot',
    'BountyBoard',
    'payout-skip-index',
    'my-bounty-pipeline',
    'hackathonHub',
  ])
    assert.deepEqual(check(example(1, directory)).refs, [])
})
test('untrusted and stale matches do not displace genuine projects', () => {
  for (const extra of [
    { user: { login: 'me' } },
    { user: { login: 'm[bot]' } },
    { user: { type: 'Bot', login: 'app' } },
    { html_url: 'https://example.com/a/b/issues/1' },
    { number: 2 },
    { assignees: [{}] },
    { pull_request: {} },
    { repository: { private: true } },
    { state: 'closed' },
    { author_association: 'CONTRIBUTOR' },
    { body: 'Bounty cancelled.' },
    { title: 'Reward pending', body: 'No numbers quoted yet' },
  ])
    assert.deepEqual(check(example(1, 'lib', extra)).refs, [])
})
test('different projects, limited results and same-currency tie breaks', () => {
  const rows = [
    example(),
    example(2, 'LIB', { title: 'Bounty $200' }),
    example(3, 'beta', { comments: 9 }),
    example(4, 'next', { comments: 4 }),
  ]
  const r = shortlist({ items: rows, incomplete_results: true }, 'me', 2, now)
  assert.equal(r.stats.incomplete, true)
  assert.equal(r.stats.withTerms, 4)
  assert.deepEqual(r.refs, ['org/LIB#2', 'org/next#4'])
})
test('one search makes one GET request, without a private handle or extra flags', async () => {
  const called = []
  const read = ghReader(async (...args) => {
    called.push(args)
    return { stdout: JSON.stringify({ items: [example()] }) }
  })
  const result = await discover({ preset: 'chinese', now, who: 'account123', read })
  assert.deepEqual(result.refs, ['org/lib#1'])
  assert.equal(called.length, 1)
  assert(!JSON.stringify(called).includes('account123'))
  assert.deepEqual(called[0][1], [
    'api',
    '--hostname',
    'github.com',
    '--method',
    'GET',
    searchPath('chinese', 21, now),
  ])
  await assert.rejects(read(searchPath('rewards', 5, now) + '&q=another'))
  assert.equal(called.length, 1)
})
