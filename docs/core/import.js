import { VERSION, clean, parseRef, source, isDate } from './references.js'

export const SIGNAL = {
  result: 'Project member mentioned you in a result',
  news: 'Results or closing announcement',
  request: 'Project member needs your attention',
  mention: 'Another participant mentioned you',
  entry: 'Your entry in the thread',
  reply: 'Your reply',
  applied: 'Your request to take the task',
  approved: 'Approval recorded',
  changes: 'Changes requested',
  review: 'Review received',
  inline: 'Inline review comment',
  suspended: 'Offer may be suspended',
  claim: 'Another contributor expressed interest',
  candidate: 'Related pull request is open',
  draft: 'Related draft exists',
  landed: 'Related pull request was merged',
}
export const STREAM = {
  review: 'reviews',
  line: 'inline reviews',
  comment: 'discussion',
  timeline: 'linked work',
  signals: 'retained signals',
}
const fail = () => {
  throw Error('This is not a valid PatchTern report. Check the format, lengths and references.')
}
const allowed = (v, list) => (list.includes(v) ? v : fail())
const count = (v) => (Number.isSafeInteger(v) && v >= 0 && v <= 10000000 ? v : fail())
const flag = (v) => (typeof v === 'boolean' ? v : fail())
const timestamp = (v) => (isDate(v) ? v : fail())
const object = (x) => x && typeof x === 'object' && !Array.isArray(x)
const list = (x, cap) => (Array.isArray(x) && x.length <= cap ? x : fail())

// Allowlist all data, including nested fields. Imported links and free-form event bodies are ignored.
function record(raw) {
  if (!object(raw) || typeof raw.title !== 'string' || !raw.title.trim() || raw.title.length > 130)
    fail()
  const ref = parseRef(raw.ref).ref
  const kind = allowed(raw.kind, ['issue', 'pr'])
  function anchor(s) {
    if (typeof s !== 'string') fail()
    source(ref, kind, s)
    return s
  }
  let offer = null
  if (raw.offer !== null) {
    const v = raw.offer
    if (!object(v) || !Number.isSafeInteger(v.cents) || v.cents <= 0 || v.cents > 99999999999) fail()
    offer = {
      currency: allowed(v.currency, ['USD', 'EUR', 'GBP', 'CNY', 'JPY/CNY', 'CAD', 'AUD']),
      cents: v.cents,
      type: allowed(v.type, ['listed', 'variable', 'pool', 'proposal']),
      anchor: anchor(v.anchor),
    }
  }
  const comments = count(raw.comments),
    read = count(raw.read),
    quiet = count(raw.quiet)
  if (quiet > read) fail()
  const partial = [...new Set(list(raw.partial, 5).map((v) => allowed(v, Object.keys(STREAM))))]
  if (comments !== read && !partial.includes('comment')) partial.push('comment')
  const anchors = new Set()
  const signals = list(raw.signals, 120)
    .map((v) => {
      if (!object(v) || anchors.has(v.anchor)) fail()
      anchors.add(v.anchor)
      return {
        kind: allowed(v.kind, Object.keys(SIGNAL)),
        by: allowed(v.by, ['team', 'bot', 'self', 'other']),
        anchor: anchor(v.anchor),
        at: timestamp(v.at),
      }
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  return {
    ref,
    kind,
    title: clean(raw.title),
    state: allowed(raw.state, kind === 'pr' ? ['merged', 'open', 'closed'] : ['open', 'closed']),
    assignment: allowed(raw.assignment, ['mine', 'other', 'none']),
    mine: flag(raw.mine),
    contest: flag(raw.contest),
    offer,
    requiresClaim: flag(raw.requiresClaim),
    cancelled: flag(raw.cancelled),
    submitted: flag(raw.submitted),
    comments,
    read,
    quiet,
    partial,
    signals,
    observedAt: timestamp(raw.observedAt),
  }
}
export function decode(input) {
  if (!object(input) || input.format !== VERSION) fail()
  const items = list(input.items, 40).map(record)
  const refs = new Set(items.map((i) => i.ref.toLowerCase()))
  if (!items.length || refs.size !== items.length) fail()
  return { format: VERSION, items }
}
export function packet(items) {
  return decode({ format: VERSION, items })
}
