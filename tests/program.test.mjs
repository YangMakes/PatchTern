import { test } from 'node:test'
import assert from 'node:assert/strict'
import sample from '../docs/sample.json' with { type: 'json' }
import { advisory } from '../docs/core/program.js'
import { categories } from '../docs/core/assistant.js'
import { brief } from '../docs/core/decision.js'
import { answer } from '../docs/core/desk.js'
import { shortlist } from '../docs/core/scout.js'

const record = sample.items[3]
test('a priced issue can coexist with a separate project-wide suspension', () => {
  const b = brief(record)
  assert.equal(b.bucket, 'hold')
  assert.match(b.money, /USD 500 · recheck suspension/)
  assert.match(b.source, /pull\/10470$/)
  assert.equal(b.program.url, 'https://github.com/parse-community/Governance/blob/main/BOUNTY.md')
  assert.equal(categories(record).program, 'check suspension')
  assert.match(answer('金额多少？', [record]).text, /暂停公告/)
})
test('a report cannot supply a policy or redirect its source', () => {
  assert.equal(advisory({ ref: 'org/proj#1', program: { url: 'https://bad.invalid' } }), null)
  assert.equal(advisory({ ref: 'parse-community/parse-server2#1' }), null)
  assert.equal(advisory({ ref: 'Parse-Community/PARSE-server#2' }).status, 'suspension reported')
})
test('suspension blocks discovery even with an old price label', () => {
  const item = {
    html_url: 'https://github.com/parse-community/parse-server/issues/9086',
    number: 9086,
    state: 'open',
    labels: ['Bounty $500'],
    user: { login: 'author' },
    title: 'Support new query',
  }
  const r = shortlist({ items: [item] }, 'me', 3, '2026-12-26T20:00:00Z')
  assert.equal(r.stats.excluded, 1)
  assert.equal(r.refs.length, 0)
})
