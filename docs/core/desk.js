import { chinese } from './chinese.js'
import { brief, sortDesk, facts, classify, BUCKET } from './decision.js'
import { parseRef, source, clean } from './references.js'
import { SIGNAL } from './import.js'
import { intent } from './intent.js'

export const labels = {
  priority: 'Next action',
  attention: 'Feedback',
  money: 'Amounts',
  overlap: 'Existing work',
  noise: 'Coverage',
  entry: 'My submissions',
  detail: 'Sources',
}
export const themes = Object.keys(labels)
export function subset(rows, tag) {
  return sortDesk(rows).filter((row) => {
    const f = facts(row)
    switch (tag) {
      case 'priority':
        return true
      case 'money':
        return Boolean(row.offer) || row.state === 'merged'
      case 'attention':
        return classify(row).bucket === 'reply'
      case 'overlap':
        return Boolean(f.work || f.interest || f.draft || row.assignment === 'other')
      case 'entry':
        return Boolean(row.submitted || f.existing || (row.mine && row.kind === 'pr'))
      case 'noise':
        return !!(row.read || row.partial.length)
      case 'detail':
        return true
      default:
        return false
    }
  })
}
export function totals(rows) {
  return {
    threads: rows.length,
    attention: subset(rows, 'attention').length,
    read: rows.reduce((sum, i) => sum + i.read, 0),
    quiet: rows.reduce((sum, i) => sum + i.quiet, 0),
    incomplete: rows.filter((i) => i.partial.length).length,
    overlap: subset(rows, 'overlap').length,
    submitted: subset(rows, 'entry').length,
  }
}
export function inspect(row) {
  const b = brief(row)
  return {
    ...b,
    issue: source(row.ref, row.kind),
    quotedAt: row.offer ? source(row.ref, row.kind, row.offer.anchor) : null,
    signals: row.signals
      .slice(0, 8)
      .map((s) => ({
        signal: SIGNAL[s.kind],
        type: s.by,
        when: s.at,
        url: source(row.ref, row.kind, s.anchor),
      })),
  }
}

function containsRef(raw, rows) {
  const query = raw.toLowerCase()
  const ids = new Set(query.match(/#\d+/g) || [])
  if (ids.size) return rows.filter((r) => ids.has('#' + parseRef(r.ref).n))
  return rows.filter((r) => {
    const { repo } = parseRef(r.ref)
    return repo
      .toLowerCase()
      .split('/')
      .some((part) => part.length >= 4 && query.split(/[^a-z0-9.-]/).includes(part.toLowerCase()))
  })
}

export function answer(question, items, selected) {
  const q = clean(question, 500)
  const zh = /[\u3400-\u9fff]/.test(q)
  const named = containsRef(q, items)
  const unknownRef = /#\d+/.test(q) && !named.length
  let tag = intent(q.replace(/#\d+/g, ' '))
  if (unknownRef)
    return {
      tag: 'unknown',
      text: zh
        ? '没有找到这个编号。请先添加对应的公开讨论。'
        : 'I could not find that number. Add the public thread first.',
      refs: [],
    }
  if (named.length && tag === 'unknown') tag = 'detail'
  const scoped = named.length ? named : items
  const point = named[0] || items.find((i) => i.ref === selected) || sortDesk(scoped)[0]
  const hits = subset(scoped, tag)
  const refs = hits.map((r) => r.ref)
  const first = hits[0] && brief(hits[0])
  const summary = totals(scoped)
  if (zh)
    return {
      tag,
      text: chinese(tag, hits, summary, point),
      refs: tag === 'detail' ? (point ? [point.ref] : []) : refs,
    }
  let text = ''
  switch (tag) {
    case 'priority':
      text = first
        ? first.headline + ' on ' + first.ref + '. ' + first.next + ' ' + first.why
        : 'Load a public thread to begin.'
      break
    case 'attention':
      text = first
        ? summary.attention + ' thread(s) need checking. Start with ' + first.ref + '. ' + first.why
        : 'No direct requests found in the evidence checked.'
      break
    case 'money':
      text =
        'No payment verified. ' +
        (hits.length
          ? hits
              .slice(0, 6)
              .map((r) => r.ref + ' → ' + brief(r).money)
              .join('\n')
          : 'No quoted figure in these records.') +
        '\nOffers, shared pools and unauthorised quotes are kept separate.'
      break
    case 'overlap':
      text = first
        ? refs.length + ' possible overlap(s). ' + first.ref + ' · ' + first.why
        : 'No assignment, explicit claim or matching same-repository patch was detected. Check with the maintainer.'
      break
    case 'noise':
      text =
        summary.quiet +
        ' of ' +
        summary.read +
        ' discussion comments stayed out of the action list. Entries and directed requests are retained. Inline reviews are checked separately. No subscriptions changed.'
      break
    case 'entry':
      text = hits.length
        ? hits
            .slice(0, 6)
            .map((r) => r.ref + ' → ' + classify(r).headline)
            .join('\n')
        : 'No entry located for this handle in the selected evidence.'
      break
    case 'detail': {
      if (!point) return { tag, text: 'Select a thread first.', refs: [] }
      const b = brief(point)
      return {
        tag,
        text: b.ref + ' · ' + BUCKET[b.bucket] + '. ' + b.why + ' ' + b.next,
        refs: [point.ref],
      }
    }
    default:
      return {
        tag: 'unknown',
        text: 'I can sort public evidence. Ask about reviews, submitted work, duplicate patches, filtered mail or quoted amounts.',
        refs: [],
      }
  }
  if (summary.incomplete) text += '\nIncomplete sources in ' + summary.incomplete + ' thread(s).'
  return { tag, text, refs }
}
