// Every outgoing source link is reconstructed from typed data.
export const VERSION = 'patchtern/1'
export const OWNER = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i
export const REPO = /^(?!\.{1,2}$)[a-z0-9._-]{1,100}$/i
export const INTEGER = /^[1-9]\d{0,14}$/
export function parseRef(value) {
  if (typeof value !== 'string') throw Error('Enter a public GitHub issue or pull request.')
  const input = value.trim()
  const found =
    input.match(/^([^/#\s]+)\/([^/#\s]+)#(\d+)$/) ||
    input.match(
      /^https:\/\/github\.com\/([^/#\s]+)\/([^/#\s]+)\/(?:issues|pull)\/(\d+)\/?(?:#[-\w]+)?$/i,
    )
  if (!found || !OWNER.test(found[1]) || !REPO.test(found[2]) || !INTEGER.test(found[3]))
    throw Error('Use owner/repository#123 or its public GitHub URL.')
  const repo = found[1] + '/' + found[2]
  return { repo, n: Number(found[3]), ref: repo + '#' + found[3] }
}

export function login(value) {
  const name = String(value ?? '').replace(/^@/, '')
  if (!OWNER.test(name)) throw Error('Enter a valid public GitHub handle.')
  return name.toLowerCase()
}

export function source(ref, kind, anchor = 'body') {
  const { repo, n } = parseRef(ref)
  const base = 'https://github.com/' + repo + '/'
  const page = base + (kind === 'pr' ? 'pull/' : 'issues/') + n
  if (anchor === 'body') return page
  const found = /^(comment|line|review|candidate)-([1-9]\d{0,14})$/.exec(anchor)
  if (!found) throw Error('Invalid source reference.')
  if (found[1] === 'candidate') return base + 'pull/' + found[2]
  return (
    page +
    '#' +
    { comment: 'issuecomment-', line: 'discussion_r', review: 'pullrequestreview-' }[found[1]] +
    found[2]
  )
}

export function clean(value, length = 130) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, length)
}
export const amountText = (offer) =>
  offer
    ? offer.currency + ' ' + (offer.cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })
    : ''
export const isDate = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 19) === s.slice(0, 19)
