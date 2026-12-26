import { inspectIssue, observe, candidate } from './evidence.js'
import { parseRef, login, isDate } from './references.js'

const accept = 'application/vnd.github+json'
export const PUBLIC_API = 'https://api.github.com'

export async function loadJson(response, bytes = 12 * 1024 * 1024) {
  if (!response.ok) {
    const limit = response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0'
    if (limit) throw Error('GitHub rate limit reached. Try later.')
    if (response.status === 404) throw Error('Public GitHub record unavailable.')
    throw Error('Source unavailable (HTTP ' + response.status + ').')
  }
  if (!response.body || Number(response.headers.get('content-length')) > bytes)
    throw Error('Response too large or empty.')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0,
    raw = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > bytes) throw Error('Oversize source response.')
      raw += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  try {
    return JSON.parse(raw + decoder.decode())
  } catch {
    throw Error('The source returned an unreadable response.')
  }
}

export function reader(base = PUBLIC_API, send = fetch, timeout = 15000) {
  return async (path, stop) => {
    const result = await send(base.replace(/\/$/, '') + path, {
      headers: { Accept: accept },
      method: 'GET',
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.any([AbortSignal.timeout(timeout), ...(stop ? [stop] : [])]),
    })
    return loadJson(result)
  }
}

// Build every page URL from a validated repository and integer. Ignore third-party redirects and links.
export async function collect({
  ref,
  who,
  read = reader(),
  pages = 8,
  now = new Date().toISOString(),
  signal = AbortSignal.timeout(75000),
  progress = () => {},
}) {
  const { repo, n } = parseRef(ref)
  const handle = login(who)
  if (!isDate(now) || !Number.isInteger(pages) || pages < 1 || pages > 12)
    throw Error('Invalid scan limits.')
  const base = '/repos/' + repo
  let requests = 0
  const get = async (path) => {
    signal.throwIfAborted()
    progress(++requests)
    return read(base + path, signal)
  }
  const metadata = await get('')
  if (
    metadata.private !== false ||
    metadata.visibility !== 'public' ||
    metadata.full_name?.toLowerCase() !== repo.toLowerCase()
  )
    throw Error('Only verified public repositories are supported.')
  const data = await get('/issues/' + n)
  if (
    data.number !== n ||
    !['open', 'closed'].includes(data.state) ||
    typeof data.title !== 'string' ||
    !Number.isSafeInteger(data.comments) ||
    data.comments < 0 ||
    !data.user?.login ||
    !['issues', 'pull'].some(
      (part) =>
        data.html_url?.toLowerCase() ===
        ('https://github.com/' + repo + '/' + part + '/' + n).toLowerCase(),
    )
  )
    throw Error('Unexpected public issue record.')
  const item = inspectIssue(data, { ref, who: handle, now })
  const mark = (name) => {
    if (!item.partial.includes(name)) item.partial.push(name)
  }
  async function visit(name, path, expected) {
    if (expected === 0) return
    const count = Math.ceil(expected / 100)
    const known = Number.isFinite(count)
    const seen = new Set()
    // Retain the opening page and prioritize recent pages when a thread exceeds the cap.
    for (let k = 0; k < pages; k++) {
      const page = known && count > pages && (k || pages === 1) ? count - pages + k + 1 : k + 1
      if (known && page > count) break
      try {
        const rows = await get(path + '?per_page=100&page=' + page)
        if (!Array.isArray(rows) || rows.length > 100) throw Error('Invalid event page.')
        for (const row of rows) {
          if (name === 'timeline') {
            candidate(item, row, handle)
            continue
          }
          if (seen.has(row.id)) {
            mark(name)
            continue
          }
          seen.add(row.id)
          observe(item, name, row, handle)
        }
        if (!known && rows.length < 100) break
        if (!known && k === pages - 1) mark(name)
        if (known && count > pages) mark(name)
      } catch {
        signal.throwIfAborted()
        mark(name)
        break
      }
    }
  }
  await visit('comment', '/issues/' + n + '/comments', item.comments)
  if (item.read !== item.comments) mark('comment')
  if (item.kind === 'pr') {
    await visit('review', '/pulls/' + n + '/reviews')
    await visit('line', '/pulls/' + n + '/comments')
  } else if (!item.contest && item.state === 'open') {
    await visit('timeline', '/issues/' + n + '/timeline')
  }
  signal.throwIfAborted()
  item.signals.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  if (item.signals.length > 120) {
    // Retain old work even when many later requests refer to it.
    const keep = item.signals.filter((s) => s.by === 'self' || s.by === 'team').slice(0, 60)
    item.signals = [...new Set([...keep, ...item.signals])].slice(0, 120)
    mark('signals')
  }
  return item
}
