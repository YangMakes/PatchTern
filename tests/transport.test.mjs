import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm, stat, open } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync, spawnSync } from 'node:child_process'
import { collect, reader, loadJson } from '../docs/core/collect.js'
import { packet } from '../docs/core/import.js'
import { classify, compare } from '../docs/core/decision.js'
import { spriteReader, connected } from '../sprite/channel.mjs'
import { atomic, commit, readJson } from '../sprite/ledger.mjs'
import dataset from '../docs/sample.json' with { type: 'json' }

const ref = 'sea/sand#8',
  who = 'mira',
  now = '2026-12-25T06:00:00Z'
const repo = { private: false, visibility: 'public', full_name: 'sea/sand' }
const issue = {
  number: 8,
  user: { login: 'lea' },
  author_association: 'OWNER',
  title: 'Open challenge $1,000 prize pool',
  comments: 605,
  state: 'open',
  html_url: 'https://github.com/sea/sand/issues/8',
}
const args = { ref, who, now }
const prefix = '/repos/sea/sand'
function comments(num) {
  return Array.from({ length: num }, (_, i) => ({
    id: i + 1,
    created_at: now,
    user: { login: i === 140 ? who : 'someone' },
    body: i === 140 ? 'Lane 3 · my entry' : 'My entry · secret fragment ' + (i + 1),
  }))
}
function fixture(rows, props = {}, custom = () => undefined) {
  return async (path) => {
    const override = custom(path)
    if (override !== undefined) return override
    if (path === prefix) return repo
    if (path === prefix + '/issues/8') return { ...issue, comments: rows.length, ...props }
    const m = path.match(/\/comments\?per_page=100&page=(\d+)$/)
    if (m) return rows.slice((m[1] - 1) * 100, m[1] * 100)
    throw Error('Unexpected route: ' + path)
  }
}
const scan = (rows, more = {}, custom) => collect({ ...args, read: fixture(rows, {}, custom), ...more })
const temp = async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'patchtern-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return join(dir, 'desk.json')
}
test('a personal entry survives seven pages and all other comments are withheld', async () => {
  const access = []
  const i = await scan(comments(605), { progress: (v) => access.push(v) })
  assert.equal(access.length, 9)
  assert.equal(i.quiet, 604)
  assert.equal(i.read, 605)
  assert.equal(i.signals[0].anchor, 'comment-141')
  assert(!JSON.stringify(packet([i])).includes('secret fragment'))
  assert.equal(classify(i).bucket, 'watch')
})
test('the next sponsor reply survives a scroll of entries', async () => {
  const rows = comments(605)
  const old = await scan(rows)
  rows.push({
    id: 999,
    created_at: now,
    user: { login: 'organizer' },
    author_association: 'MEMBER',
    body: '@mira please confirm.',
  })
  const after = await scan(rows)
  assert.equal(classify(after).bucket, 'reply')
  assert.equal(compare(old, after).added[0].anchor, 'comment-999')
  rows.push(...comments(14).map((r, i) => ({ ...r, id: 1000 + i })))
  assert.equal(compare(after, await scan(rows)).kind, 'quiet')
})
test('cap retains opening plus latest page, never silently claims full coverage', async () => {
  const rows = comments(830)
  rows.at(-1).body = '@mira please respond'
  const i = await scan(rows, { pages: 2 })
  assert.equal(i.read, 130)
  assert.deepEqual(i.partial, ['comment'])
  assert(!i.submitted)
  assert.equal(i.signals[0].anchor, 'comment-830')
  assert.equal((await scan(rows, { pages: 1 })).read, 30)
})
test('partial pages keep evidence seen before the outage', async () => {
  const i = await scan(comments(340), {}, (p) => {
    if (p.endsWith('page=3')) throw Error('unavailable')
  })
  assert(i.submitted)
  assert.deepEqual(i.partial, ['comment'])
  assert.equal(i.read, 200)
  assert.equal(classify(i).bucket, 'verify')
})
test('duplicate pages and unexpected reply shapes are not silently accepted', async () => {
  const rows = comments(160)
  rows[120] = rows[1]
  assert.deepEqual((await scan(rows)).partial, ['comment'])
  for (const v of [{}, null, [], [{ id: 0 }], comments(101)]) {
    const i = await scan(rows, {}, (p) => (p.includes('page=1') ? v : undefined))
    assert(i.partial.includes('comment'))
  }
})
test('both public visibility signals and repository identity must agree', async () => {
  for (const metadata of [
    { private: true },
    { visibility: 'private' },
    { private: undefined },
    { visibility: undefined },
    { full_name: 'other/repo' },
  ]) {
    const calls = []
    await assert.rejects(
      () =>
        collect({
          ...args,
          read: async (p) => {
            calls.push(p)
            return { ...repo, ...metadata }
          },
        }),
      /verified public/,
    )
    assert.deepEqual(calls, [prefix])
  }
})
test('reject an issue from a different project or with unusable counts', async () => {
  for (const change of [
    { html_url: 'https://github.com/other/sand/issues/8' },
    { number: 42 },
    { comments: -1 },
    { state: 'unknown' },
  ])
    await assert.rejects(
      () => collect({ ...args, read: fixture([], { ...change }) }),
      /Unexpected public issue/,
    )
})
test('timeline failure on an open issue is surfaced', async () => {
  const i = await collect({ ...args, read: fixture([], { title: 'Implement CLI' }) })
  assert.deepEqual(i.partial, ['timeline'])
})
test('pull request checks reviews and separate line comments even without discussion', async () => {
  const calls = []
  const get = fixture(
    [],
    { pull_request: {}, user: { login: who }, html_url: 'https://github.com/sea/sand/pull/8' },
    (p) => {
      calls.push(p)
      if (p.includes('reviews?')) return []
      if (p.includes('pulls/8/comments')) return [{ ...comments(1)[0], body: 'Open a test here' }]
    },
  )
  const i = await collect({ ...args, read: get })
  assert.equal(i.signals[0].kind, 'inline')
  assert.equal(calls.length, 4)
  assert(!calls.some((p) => p.includes('timeline')))
})
test('an interrupted scan is cancelled instead of returning a partial success', async () => {
  const c = new AbortController()
  await assert.rejects(
    () =>
      scan(comments(7), { signal: c.signal }, (p) => {
        if (p.includes('page=')) c.abort()
      }),
    { name: 'AbortError' },
  )
})
test('limit settings and reference are checked before network use', async () => {
  for (const patch of [
    { now: 'today' },
    { who: '' },
    { ref: '../private#2' },
    { pages: 0 },
    { pages: 13 },
    { pages: 1.5 },
  ])
    await assert.rejects(() => collect({ ...args, ...patch, read: () => assert.fail() }))
})
test('loadJson distinguishes rate limits and refuses malformed or oversize output', async () => {
  await assert.rejects(() => loadJson(new Response('oops', { status: 429 })), /rate limit/)
  await assert.rejects(
    () => loadJson(new Response('oops', { status: 403, headers: { 'x-ratelimit-remaining': '0' } })),
    /rate limit/,
  )
  await assert.rejects(() => loadJson(new Response('oops', { status: 404 })), /unavailable/)
  await assert.rejects(() => loadJson(new Response('oops')), /unreadable/)
  await assert.rejects(() => loadJson(new Response('123456'), 5), /Oversize/)
  await assert.rejects(
    () => loadJson(new Response('x', { headers: { 'content-length': '9' } }), 5),
    /too large/,
  )
  assert.deepEqual(await loadJson(Response.json({ message: '复核' })), { message: '复核' })
})
test('no ambient session authority, headers or redirects on public requests', async () => {
  let data
  const get = reader(undefined, async (url, opts) => {
    data = { url, opts }
    return Response.json({})
  })
  await get(prefix)
  assert.equal(data.url, 'https://api.github.com' + prefix)
  assert.equal(data.opts.method, 'GET')
  assert.equal(data.opts.redirect, 'error')
  assert.equal(data.opts.credentials, 'omit')
  assert.equal(data.opts.referrerPolicy, 'no-referrer')
  assert.deepEqual(Object.keys(data.opts.headers), ['Accept'])
})
test('GitHub connector discovery uses only its own gateway', async () => {
  const calls = []
  const get = await spriteReader(
    async (cmd, a) => {
      assert.equal(cmd, 'sprite-env')
      assert.deepEqual(a, ['connectors', 'find', 'github'])
      return {
        stdout: JSON.stringify({
          match: 'connected',
          connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/test/' },
        }),
      }
    },
    async (url, opts) => {
      calls.push(url)
      assert.equal(opts.method, 'GET')
      assert(!('Authorization' in opts.headers))
      return Response.json(url.endsWith('/8') ? { ...issue, comments: 0 } : repo)
    },
  )
  const i = await collect({ ...args, read: get })
  assert.equal(i.ref, ref)
  assert.deepEqual(calls, [
    'http://sprite.internal/v1/gateway/test' + prefix,
    'http://sprite.internal/v1/gateway/test' + prefix + '/issues/8',
  ])
})
for (const m of ['available', 'none', 'restricted', 'unknown'])
  test('no implicit fallback on connector ' + m, async () => {
    await assert.rejects(() => spriteReader(async () => ({ stdout: JSON.stringify({ match: m }) })))
  })
test('bad gateway data cannot leak credentials through errors', async () => {
  const value = 'synthetic-canary'
  for (const url of [
    undefined,
    'http://elsewhere.local',
    'file:///tmp/abc',
    'https://site/?token=' + value,
    'https://' + value + '@example.org/',
  ])
    assert.throws(
      () => connected(JSON.stringify({ match: 'connected', connector: { gateway_base_url: url } })),
      (err) => !err.message.includes(value),
    )
  await assert.rejects(
    () =>
      spriteReader(() => {
        throw Error(value)
      }),
    /discovery failed/,
  )
})
test('exclusive reports and private state are written atomically', async (t) => {
  const file = await temp(t)
  await atomic(file, { a: 1 })
  await assert.rejects(() => atomic(file, { a: 2 }), { code: 'EEXIST' })
  assert.deepEqual(await readJson(file), { a: 1 })
  assert.equal((await stat(file)).mode & 0o777, 0o600)
  const cyclic = {}
  cyclic.me = cyclic
  await assert.rejects(() => atomic(file, cyclic, { replace: true }))
  assert.deepEqual(await readJson(file), { a: 1 })
})
test('temporary coverage loss cannot replace the last complete baseline', async (t) => {
  const file = await temp(t),
    i = await scan(comments(4))
  assert.equal((await commit(file, who, [i]))[0].kind, 'first')
  const saved = await readFile(file, 'utf8')
  const gap = { ...i, partial: ['line'] }
  assert.equal((await commit(file, who, [gap]))[0].kind, 'changed')
  assert.equal(await readFile(file, 'utf8'), saved)
  assert.equal((await commit(file, who, [i]))[0].kind, 'same')
  await assert.rejects(() => commit(file, 'other', [i]), /another desk/)
  await assert.rejects(() => commit(file, who, [{ ...i, observedAt: '2026-01-01T00:00:00Z' }]), /older/)
  await writeFile(file + '.lock', 'locked')
  await assert.rejects(() => commit(file, who, [i]), /Cannot lock/)
  assert.equal(await readFile(file, 'utf8'), saved)
})
test('unrecognized files are preserved', async (t) => {
  const file = await temp(t)
  await writeFile(file, 'notes')
  await assert.rejects(() => commit(file, who, dataset.items))
  assert.equal(await readFile(file, 'utf8'), 'notes')
})
const cli = ['sprite/desk.mjs', '--demo']
test('demo can run without credentials and output can be loaded again', async (t) => {
  const path = await temp(t)
  const args = ['--json', '--ask', '我赚了多少钱']
  const run = (cmd) =>
    JSON.parse(execFileSync(process.execPath, [...cmd, ...args], { encoding: 'utf8', env: {} }))
  const a = run([...cli, '--out', path])
  const b = run([cli[0], '--from', path])
  assert.deepEqual(a, b)
  assert.equal(a.reply.tag, 'money')
  assert.equal(a.stats.threads, 7)
  const e = spawnSync(process.execPath, [...cli, '--out', path])
  assert.equal(e.status, 1)
})
test('CLI rejects inconsistent options and invalid input', () => {
  for (const opts of [
    ['--sprite', '--demo'],
    ['--demo', '--changes'],
    ['--demo', '--state', 'ignored'],
    ['--public', '--as', 'mira', '../path'],
    ['--demo', 'extra'],
  ]) {
    const r = spawnSync(process.execPath, [cli[0], ...opts])
    assert.equal(r.status, 1)
  }
})
