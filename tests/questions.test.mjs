import { test } from 'node:test'
import assert from 'node:assert/strict'
import questions from '../qa/queries.json' with { type: 'json' }
import { intent } from '../docs/core/intent.js'

test('the release includes the full bilingual regression set and its known routes', () => {
  const seen = new Set()
  for (const [label, lines] of Object.entries(questions)) {
    assert.equal(lines.length, 12)
    for (const question of lines) {
      assert.equal(intent(question), label, question)
      assert(!seen.has(question))
      seen.add(question)
    }
  }
  assert.equal(seen.size, 84)
})
