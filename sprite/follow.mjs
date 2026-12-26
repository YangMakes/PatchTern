import { parseRef } from '../docs/core/references.js'
import { sortDesk } from '../docs/core/decision.js'

// Bounded second pass. Never follow arbitrary URLs or links to a different repository.
// Keep at most one new candidate per issue per round so a busy thread does not starve the others.
export function selectFollowups(rows, limit) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 8) throw Error('Set --follow from 1 to 8.')
  const seen = new Set(rows.map((r) => r.ref.toLowerCase()))
  const queues = sortDesk(rows)
    .filter((r) => r.kind === 'issue' && r.state === 'open' && !r.contest)
    .map((row) => {
      const { repo } = parseRef(row.ref)
      return row.signals
        .filter(
          (s) =>
            ['candidate', 'draft', 'landed'].includes(s.kind) &&
            /^candidate-[1-9]\d{0,14}$/.test(s.anchor),
        )
        .sort(
          (a, b) =>
            Number(b.by === 'self') - Number(a.by === 'self') || Date.parse(b.at) - Date.parse(a.at),
        )
        .map((s) => ({
          origin: row.ref,
          ref: repo + '#' + s.anchor.slice('candidate-'.length),
          observed: s.kind,
        }))
    })
  const next = []
  while (next.length < limit && queues.some((q) => q.length)) {
    for (const q of queues) {
      while (q.length) {
        const target = q.shift()
        if (seen.has(target.ref.toLowerCase())) continue
        seen.add(target.ref.toLowerCase())
        next.push(target)
        break
      }
      if (next.length === limit) break
    }
  }
  return next
}

export async function investigate(refs, load, limit) {
  const items = [],
    failures = [],
    links = []
  let stopped = false
  async function visit(ref, origin) {
    if (stopped) {
      failures.push(ref)
      return
    }
    try {
      const row = await load(ref)
      if (row.ref.toLowerCase() !== ref.toLowerCase() || (origin && row.kind !== 'pr'))
        throw Error('Reference mismatch.')
      if (origin) links.push({ ...origin, current: row.state, gaps: row.partial })
      items.push(row)
    } catch (error) {
      failures.push(ref)
      if (error.message.includes('rate limit reached')) stopped = true
    }
  }
  for (const ref of refs) await visit(ref)
  if (limit && !stopped) {
    const plan = selectFollowups(items, limit)
    for (const target of plan) await visit(target.ref, target)
  }
  return { items, failures, links, stopped }
}
