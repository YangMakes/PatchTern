import { advisory } from './program.js'
import { amountText, source } from './references.js'
import { SIGNAL, STREAM } from './import.js'

export const BUCKET = {
  reply: 'Check now',
  verify: 'Check terms',
  watch: 'Watching',
  hold: 'On hold',
  closed: 'Closed',
}
export const OFFER = {
  pool: 'Prize pool',
  listed: 'Listed amount',
  variable: 'Variable terms',
  proposal: 'Unverified quote',
}
const time = (s) => Date.parse(s.at)
const rank = (a, b) => time(b) - time(a)
export function facts(row) {
  const sorted = row.signals.slice().sort(rank)
  const find = (...names) => sorted.find((s) => names.includes(s.kind))
  const reply = find('reply')
  return {
    result: find('result'),
    direct: find('request', 'mention'),
    review: find('inline', 'changes', 'review'),
    news: find('news'),
    stopped: find('suspended'),
    approval: find('approved'),
    draft: find('draft'),
    work: sorted.find((s) => ['candidate', 'landed'].includes(s.kind) && s.by !== 'self'),
    existing: sorted.find((s) => ['candidate', 'landed'].includes(s.kind) && s.by === 'self'),
    interest: find('claim'),
    claim: find('applied'),
    entry: find('entry'),
    reply,
  }
}

export function classify(row) {
  const f = facts(row)
  const result = (bucket, priority, headline, next, why, proof) => ({
    bucket,
    priority,
    headline,
    next,
    why,
    anchor: proof?.anchor || 'body',
  })
  if (f.result)
    return result(
      'reply',
      100,
      'Check the result',
      'Read the project reply and verify the outcome at its source.',
      'A project member mentioned you alongside result language. A mention alone cannot establish a win.',
      f.result,
    )
  if (f.direct)
    return result(
      'reply',
      f.direct.by === 'team' ? 96 : 83,
      f.direct.by === 'team' ? 'Read the project reply' : 'Check a direct mention',
      'Open the exact comment before deciding whether to reply.',
      f.direct.by === 'team'
        ? 'A project member asked about your work or mentioned you directly.'
        : 'Another contributor tagged your handle. Verify sponsorship claims separately.',
      f.direct,
    )
  if (row.state === 'merged' && row.mine)
    return result(
      'verify',
      89,
      'Check the payout steps',
      'Match the merged commit to the program rules and retain the receipt.',
      'GitHub confirms a merge. Eligibility and payment are separate checks.',
    )
  if (row.state !== 'open')
    return result(
      'closed',
      2,
      'Leave this one closed',
      'Check for a new listing before starting work.',
      'The original thread is closed. Its old amount may still appear in directories.',
    )
  if (f.review)
    return result(
      'reply',
      f.review.by === 'bot' ? 90 : 93,
      f.review.kind === 'changes'
        ? 'Inspect the requested changes'
        : f.review.kind === 'inline'
          ? 'Check an inline review'
          : 'Read the review',
      'Open the feedback and check it against the current patch.',
      (f.review.by === 'bot'
        ? 'An automated reviewer left feedback on your patch.'
        : 'A review concerns your work.') +
        ' The public feed does not prove whether the thread is resolved.',
      f.review,
    )
  const policy = advisory(row)
  if (policy)
    return result(
      'hold',
      14,
      'Check the funding pause',
      'Check the current program page for an explicit reopening before starting work.',
      'A separate project notice reported a suspension when checked on ' +
        policy.observed +
        '. The issue can still display a price.',
      f.work || f.stopped,
    )
  if (row.cancelled)
    return result(
      'hold',
      14,
      'Recheck the program',
      'Find an explicit reopening before committing time.',
      'A project notice suggests that rewards may be paused or withdrawn.',
      f.stopped,
    )
  if (f.news)
    return result(
      'reply',
      81,
      'Read the organizer update',
      'Check the organizer’s announcement for next steps.',
      'The project posted about results or the submission window.',
      f.news,
    )
  if (row.partial.length)
    return result(
      'verify',
      76,
      'Evidence is incomplete',
      'Rescan or check the missing section directly.',
      'Incomplete coverage for ' +
        row.partial.map((k) => STREAM[k]).join(', ') +
        '. A missing comment can change this call.',
    )
  if (row.mine && row.kind === 'pr')
    return result(
      'watch',
      59,
      f.approval ? 'Approval received' : 'Waiting for review',
      'Keep your own review channel open. No new submission is needed.',
      f.approval
        ? 'An approval is visible. The pull request is still open.'
        : 'Your pull request is open. No newer direct request was detected.',
      f.approval,
    )
  if (row.submitted || f.existing)
    return result(
      'watch',
      57,
      row.submitted ? 'Entry located' : 'Your patch is linked',
      'Keep the source link and watch for project feedback.',
      row.submitted
        ? 'A message from your handle looks like an entry. Only the organizer can confirm acceptance.'
        : 'A related pull request already comes from your account.',
      f.entry || f.existing,
    )
  if (f.work)
    return result(
      'hold',
      25,
      'Check the existing patch',
      'Compare scope and check the maintainer’s decision before coding.',
      'A linked pull request already refers to this task. A reference can be partial or incidental.',
      f.work,
    )
  if (row.assignment === 'other')
    return result(
      'hold',
      24,
      'Another contributor is assigned',
      'Wait for a release or a separate task.',
      'GitHub lists an assignee other than your handle.',
    )
  if (row.assignment === 'mine')
    return result(
      'verify',
      75,
      'Confirm your assignment terms',
      'Check scope, timing and amount against the project notice.',
      'Your handle appears in the GitHub assignee list.',
    )
  if (f.claim)
    return result(
      'watch',
      52,
      'Claim sent',
      'Look for a maintainer response before beginning.',
      'Your request is visible. It may still need approval.',
      f.claim,
    )
  if (f.interest || f.draft)
    return result(
      'verify',
      65,
      'Check for overlapping work',
      'Compare the proposed scope and check who holds the task.',
      'Another contributor expressed interest or opened a draft. A draft alone does not reserve a task.',
      f.interest || f.draft,
    )
  if (row.offer?.type === 'proposal')
    return result(
      'hold',
      19,
      'Confirm the quote',
      'Look for project approval, funding and an acceptance test.',
      'The amount comes from a proposal or an unverified author.',
      row.offer,
    )
  if (row.requiresClaim)
    return result(
      'verify',
      69,
      'Check the claim rules',
      'Read the task’s assignment procedure before starting.',
      'The description mentions a claim or an approval requirement.',
    )
  if (row.offer)
    return result(
      'verify',
      64,
      'Read the award terms',
      'Verify the live deadline, eligibility, scope and payment channel.',
      'There is a published figure. A listing alone makes no promise of funding.',
      row.offer,
    )
  return result(
    'verify',
    40,
    'Find the funding terms',
    'Request written scope and funding before paid work.',
    'No sufficiently clear amount was found in the evidence checked.',
  )
}

export function brief(row) {
  const action = classify(row)
  const offer = row.offer
  const program = advisory(row)
  const money = offer
    ? OFFER[offer.type] + ' · ' + amountText(offer) + (program ? ' · recheck suspension' : '')
    : 'No quoted amount'
  return {
    ref: row.ref,
    state: row.state,
    kind: row.kind,
    mine: row.mine,
    ...action,
    ...(program ? { program } : {}),
    money,
    quoteType: offer?.type || 'unknown',
    payment: 'unverified',
    source: source(row.ref, row.kind, action.anchor),
    checked: row.read,
    quiet: row.quiet,
    gaps: row.partial,
    observedAt: row.observedAt,
  }
}
export function sortDesk(items) {
  return [...items].sort(
    (a, b) => classify(b).priority - classify(a).priority || a.ref.localeCompare(b.ref, 'en'),
  )
}

export function compare(before, row) {
  if (!before) return { kind: 'first', added: [], summary: 'First observation' }
  if (before.ref.toLowerCase() !== row.ref.toLowerCase())
    throw Error('Cannot compare different threads.')
  const keys = new Set(before.signals.map((s) => s.anchor + ':' + s.kind))
  const added = row.signals.filter((s) => !keys.has(s.anchor + ':' + s.kind))
  const changes = []
  if (before.state !== row.state) changes.push('State changed to ' + row.state)
  if (before.assignment !== row.assignment) changes.push('Assignment changed')
  if (before.cancelled !== row.cancelled || JSON.stringify(before.offer) !== JSON.stringify(row.offer))
    changes.push('Terms changed')
  if (before.partial.join() !== row.partial.join()) changes.push('Coverage changed')
  if (added.length) changes.push(SIGNAL[added[0].kind])
  if (classify(before).bucket !== classify(row).bucket && !changes.length)
    changes.push('Priority changed')
  if (row.partial.length && !changes.length) changes.push('Still incomplete')
  const more = Math.max(0, row.quiet - before.quiet)
  return changes.length
    ? { kind: 'changed', added, summary: changes.join(' · ') }
    : {
        kind: more ? 'quiet' : 'same',
        added: [],
        summary: more ? more + ' routine comments filtered' : 'No new action detected',
      }
}
