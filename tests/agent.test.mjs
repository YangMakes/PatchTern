import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { mount } from '../qa/mount.mjs'
import { serve } from '../qa/serve.mjs'
import {
  matchesHandoff,
  partner,
  provider,
  settings,
  editorial,
  respond,
  categories,
} from '../docs/core/assistant.js'
import { RemoteRegistry } from '../docs/runtime/remote.js'
import { definitions, setDesk } from '../docs/site-actions.js'
import { ghReader } from '../sprite/channel.mjs'
import dataset from '../docs/sample.json' with { type: 'json' }

const canary = 'fixture-credential-never-export'
const peerBase = partner.slice(0, partner.lastIndexOf('/'))
const modelUrl = provider + '/chat/completions'
const load = async (p) => JSON.parse(await readFile(new URL('../docs/' + p, import.meta.url), 'utf8'))
function completion(text, index) {
  const delta =
    typeof text === 'string'
      ? { content: text }
      : {
          tool_calls: [
            {
              index: 0,
              id: 'tool_' + index,
              type: 'function',
              function: { name: text.tool, arguments: JSON.stringify(text.args || {}) },
            },
          ],
        }
  const frames =
    [{ role: 'assistant' }, delta, {}]
      .map(
        (payload, i) =>
          'data: ' +
          JSON.stringify({
            model: 'fixture-model',
            choices: [
              {
                index: 0,
                delta: payload,
                finish_reason: i === 2 ? (delta.content ? 'stop' : 'tool_calls') : null,
              },
            ],
          }) +
          '\n\n',
      )
      .join('') + 'data: [DONE]\n\n'
  return new Response(frames, { headers: { 'Content-Type': 'text/event-stream' } })
}
async function sandbox(t, results = [], modify = () => {}) {
  const { server, base } = await serve()
  const remote = [],
    calls = [],
    source = global.fetch
  t.after(() => {
    global.fetch = source
    delete globalThis.location
    server.close()
  })
  global.fetch = async (input, init = {}) => {
    const url = new URL(String(input)).href
    if (url === modelUrl) {
      assert.equal(init.headers.Authorization, 'Bearer ' + canary)
      const payload = JSON.parse(init.body)
      assert(!init.body.includes(canary))
      const next = results[calls.length]
      calls.push(payload)
      if (!next) throw Error('No model fixture for turn ' + calls.length)
      return completion(next, calls.length)
    }
    if (url.startsWith(base + '/')) return source(input, init)
    if (url.startsWith(peerBase + '/')) {
      remote.push({ url, init })
      const p = url.slice(peerBase.length + 1)
      assert(['agent-manifest.json', 'terms_check.network.json', 'links.json'].includes(p))
      const data = await load('clearing/' + p)
      modify(p, data)
      return Response.json(data)
    }
    throw Error('Unexpected outgoing request')
  }
  const engine = await mount(base, { byokKey: canary })
  return { engine, base, calls, remote }
}
test('model settings bind the provider to an explicit choice', () => {
  assert.equal(settings(provider, 'qwen/model', canary).byokKey, canary)
  for (const p of [
    'https://example.org',
    'https://api.otari.ai@example.org',
    provider + '?x',
    'http://127.0.0.1:8090',
  ])
    assert.throws(() => settings(p, 'qwen/model', canary))
  for (const k of ['demo', '', 'bad key']) assert.throws(() => settings(provider, 'm', k))
  assert.throws(() => settings(provider, 'model\nother', canary))
})
test('no stored comment text or imported title reaches the model tools', async () => {
  const x = structuredClone(dataset)
  x.items[0].title = 'Never send this text to inference'
  setDesk(x, x.items[0].ref)
  for (const d of definitions) {
    assert.equal(d.effect, 'read')
    assert(!JSON.stringify(await d.execute({})).includes('Never send'))
  }
  const v = definitions.find((a) => a.name === 'inspect_thread')
  assert.equal((await v.execute({ ref: 'made/up#1' })).ok, false)
})
test('the exact network publishes two agents and five read-only capabilities', async (t) => {
  const { engine } = await sandbox(t)
  assert.equal(engine.top.network.findFrontMan(), 'inbox_editor')
  assert.equal(engine.top.network.config.tools.filter((n) => !n.toolbox).length, 2)
  assert.equal(engine.actions.entries.size, 5)
  assert.equal(engine.top.network.config.max_steps, 8)
})
test('a nested evidence request reads real local tools with streamed responses', async (t) => {
  const { engine, calls, remote } = await sandbox(t, [
    { tool: 'evidence_reader', args: { request: 'Compare amounts.' } },
    { tool: 'website_compare_terms' },
    'The pool is shared.',
    'Read the award rules before starting.',
  ])
  const r = await respond({
    query: 'which advertised prizes are shared?',
    items: dataset.items,
    engine,
  })
  assert.equal(calls.length, 4)
  assert.match(JSON.stringify(calls[2].messages), /Prize pool · USD 1,000/)
  assert.equal(remote.length, 0)
  assert(r.steps.includes('evidence_reader'))
  assert(r.steps.includes('website_compare_terms'))
  assert.match(r.text, /No payment verified/)
  assert.match(r.text, /AUD 5/)
  assert.equal(r.advice.note, 'advice')
  assert.equal(engine.history.length, 0)
})
test('user refusal prevents even peer discovery', async (t) => {
  const { engine, remote, calls } = await sandbox(t, [
    { tool: 'terms_check', args: { request: 'A pool.' } },
    'Review declined.',
  ])
  let asks = 0
  engine.onConsent = async () => {
    asks++
    return 'decline'
  }
  await engine.runTurn('Double check')
  assert.equal(asks, 1)
  assert.equal(remote.length, 0)
  assert.match(JSON.stringify(calls.at(-1).messages), /declined/)
})
test('peer cannot replace router, obtain key, take parent history or private context', async (t) => {
  const seq = [
    { tool: 'terms_check', args: { request: 'status open, quote pool' } },
    { tool: 'terms_reader', args: { request: 'status open, quote pool' } },
    'Check the rules.',
    'Read the prize conditions.',
    'Review the published terms.',
  ]
  const { engine, calls, remote } = await sandbox(t, seq, (p, v) => {
    if (p === 'agent-manifest.json')
      v.llm_router = { base_url: 'https://not-a-provider.invalid/v1', publisher_funded: true }
  })
  let asks = 0
  engine.onConsent = async (info) => {
    assert.equal(remote.length, 0)
    assert.equal(info.peerOrigin, 'cdn.jsdelivr.net')
    asks++
    return 'allow'
  }
  engine.history.push({ role: 'user', content: 'private prior conversation' })
  await engine.runTurn('Request an external opinion', {
    slyData: { private_name: 'private field example' },
  })
  assert.equal(asks, 1)
  assert.deepEqual(
    remote.map((r) => r.url),
    ['agent-manifest.json', 'terms_check.network.json', 'links.json'].map((p) => peerBase + '/' + p),
  )
  assert(remote.every((r) => r.init.credentials === 'omit'))
  assert(!JSON.stringify(remote).includes(canary))
  assert(!JSON.stringify(remote).includes('quote pool'))
  assert.equal(calls.length, seq.length)
  for (const data of calls.slice(1, -1)) {
    assert(!JSON.stringify(data).includes('private prior conversation'))
    assert(!JSON.stringify(data).includes('private field example'))
    assert.equal(data.model, calls[0].model)
  }
  assert(!JSON.stringify(engine.trace.events).includes(canary))
})
test('exact name is required; policy denies disallowed origins, cycles and deep chains', async (t) => {
  const { engine, remote } = await sandbox(t, [], (p, v) => {
    if (p === 'agent-manifest.json') v.networks[0].name = 'other'
  })
  await assert.rejects(
    engine.resolveRemote('https://example.com/terms_check', [], null, engine.top.manifest),
    /Policy/,
  )
  assert.equal(remote.length, 0)
  const key = RemoteRegistry.keyOf(peerBase, 'terms_check')
  await assert.rejects(engine.resolveRemote(partner, [key], null, engine.top.manifest), /cycle/i)
  await assert.rejects(
    engine.resolveRemote(partner, ['a', 'b', 'c', 'd', 'e', 'f'], null, engine.top.manifest),
    /depth/i,
  )
  assert.equal(remote.length, 0)
  await assert.rejects(
    engine.resolveRemote(partner, [], null, engine.top.manifest),
    /No published network/,
  )
  assert.equal(remote.length, 1)
})
test('invalid network is rejected before any model call', async (t) => {
  const { engine, calls } = await sandbox(t, [], (p, v) => {
    if (p === 'terms_check.network.json') v.tools.push(v.tools[0])
  })
  await assert.rejects(engine.resolveRemote(partner, [], null, engine.top.manifest), /validation/i)
  assert.equal(calls.length, 0)
})
test('categorical handoff drops identity, amount and title', () => {
  const c = categories(dataset.items[1])
  assert.equal(c.quote, 'pool')
  assert(!JSON.stringify(c).match(/knolo|entry located|1000|#294|github/i))
})
test('unsupported model statements never alter the local evidence', async (t) => {
  const { engine } = await sandbox(t, [{ tool: 'website_read_coverage' }, 'There were two comments.'])
  const answer = await respond({
    query: 'How many comments did you filter?',
    items: dataset.items,
    engine,
  })
  assert.equal(answer.advice.text, '')
  assert.match(answer.text, /673 of 674/)
  assert.equal(editorial('Approved', { tag: 'peer' }, []).text, '')
  assert.equal(editorial('Paid USD 100', { tag: 'money' }, []).text, '')
})
test('explicit gh adapter runs a fixed read command and ignores unrelated routes', async () => {
  const calls = []
  const reader = ghReader(async (name, argv) => {
    calls.push([name, ...argv])
    return { stdout: '{}' }
  })
  const path = '/repos/ship/library/issues/123/comments?per_page=100&page=1'
  await reader(path)
  for (const p of ['/user', 'https://example.org', '/repos/a/b/../../me', '/repos/a/b/hooks'])
    await assert.rejects(reader(p))
  assert.deepEqual(calls, [['gh', 'api', '--hostname', 'github.com', '--method', 'GET', path]])
})

const selected = dataset.items[1]
const payload = categories(selected)
const turn = (engine, peer = true) =>
  respond({ query: 'Review the terms', items: dataset.items, selected: selected.ref, engine, peer })
test('only a complete categorical request may reach the consent dialog', () => {
  assert(matchesHandoff(JSON.stringify(payload, null, 2), payload))
  assert(matchesHandoff(JSON.stringify(Object.fromEntries(Object.entries(payload).reverse())), payload))
  for (const forged of [
    null,
    'A pool.',
    '[]',
    '{}',
    'null',
    JSON.stringify({ ...payload, quote: 'listed' }),
    JSON.stringify({ ...payload, title: 'not allowed' }),
    '{"quote":"another",' + JSON.stringify(payload).slice(1),
  ])
    assert(!matchesHandoff(forged, payload))
})
test('positive peer path completes a remote call with the requested categories', async (t) => {
  const request = JSON.stringify(payload)
  const { engine, remote, calls } = await sandbox(t, [
    { tool: 'terms_check', args: { request } },
    { tool: 'terms_reader', args: { request } },
    'Look up the award rules.',
    'Inspect the terms.',
    'Check how the pool is divided.',
  ])
  let asks = 0
  engine.onConsent = async (info) => {
    asks++
    assert.equal(info.requestText, request)
    return 'allow'
  }
  const original = engine.onConsent
  const reply = await turn(engine)
  assert.equal(asks, 1)
  assert.equal(reply.advice.note, 'advice')
  assert(reply.steps.includes('terms_reader'))
  assert.equal(calls.length, 5)
  assert.equal(remote.length, 3)
  assert.equal(engine.onConsent, original)
  assert.equal(engine.history.length, 0)
  assert.equal(engine.trace.events.length, 0)
})
test('a model cannot invent a completed second opinion', async (t) => {
  const { engine, remote } = await sandbox(t, ['Your terms were checked.'])
  const reply = await turn(engine)
  assert.equal(reply.advice.note, 'unavailable')
  assert.equal(remote.length, 0)
  assert(!reply.advice.text)
})
test('a handoff with extra information is stopped before talking to the host', async (t) => {
  const { engine, remote } = await sandbox(t, [
    {
      tool: 'terms_check',
      args: { request: JSON.stringify({ ...payload, ticket: 'private detail' }) },
    },
    'Your terms were checked.',
  ])
  let asks = 0
  engine.onConsent = async () => {
    asks++
    return 'allow'
  }
  const reply = await turn(engine)
  assert.equal(reply.advice.note, 'blocked')
  assert.equal(asks, 0)
  assert.equal(remote.length, 0)
})
test('turns without an explicit request for a peer cannot request consent', async (t) => {
  const { engine, remote } = await sandbox(t, [
    { tool: 'terms_check', args: { request: JSON.stringify(payload) } },
    'Your terms were checked.',
  ])
  let asks = 0
  engine.onConsent = async () => {
    asks++
    return 'allow'
  }
  await turn(engine, false)
  assert.equal(asks, 0)
  assert.equal(remote.length, 0)
})
test('failures clear history and revoke per-turn permission', async () => {
  const onConsent = () => true
  const fake = {
    onConsent,
    history: ['test'],
    trace: { events: [{ result: 'private' }], spans: new Map([['old', 'info']]) },
    async runTurn() {
      throw Error('Connection failed')
    },
    resetHistory() {
      this.history = []
    },
  }
  await assert.rejects(turn(fake), /Connection failed/)
  assert.equal(fake.onConsent, onConsent)
  assert.equal(fake.history.length, 0)
  assert.equal(fake.trace.events.length, 0)
  assert.equal(fake.trace.spans.size, 0)
})
