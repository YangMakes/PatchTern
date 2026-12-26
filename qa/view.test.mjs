import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launch, until } from './desk-fixture.mjs'
import sample from '../docs/sample.json' with { type: 'json' }
import { categories, provider } from '../docs/core/assistant.js'

const setup = async (t, ...args) => {
  const env = await launch(...args)
  t.after(env.close)
  return env
}
test('initial rendering loads a dated source list without third-party connections', async (t) => {
  const { w, get, calls } = await setup(t)
  assert.equal(get('letters').children.length, 7)
  assert.equal(get('n-attention').textContent, '1')
  assert.equal(get('n-filtered').textContent, '673')
  assert.match(get('proof').textContent, /Check an inline review/)
  assert.equal(w.document.querySelector('#proof a.solid').hash, '#discussion_r5061325466')
  assert(!w.document.querySelector('i[data-icon]'))
  assert.equal(calls.length, 0)
  const ids = [...w.document.querySelectorAll('[id]')].map((el) => el.id)
  assert.equal(ids.length, new Set(ids).size)
})
test('search, filtering, proof links and mobile navigation', async (t) => {
  const { get, value, w, click } = await setup(t, undefined, true)
  w.document.querySelector('button[data-scope=hold]').click()
  assert.equal(get('letters').children.length, 2)
  value('find', '#9086')
  assert.equal(get('letters').children.length, 1)
  get('letters').querySelector('button').click()
  assert.equal(get('proof').dataset.scrolled, 'true')
  assert.match(get('proof').textContent, /USD 500/)
  assert.match(get('proof').querySelector('a.solid').href, /\/pull\/10470$/)
  get('proof').querySelector('[aria-controls=evidence]').click()
  assert(!get('evidence').hidden)
  value('find', 'no matching text')
  assert.match(get('proof').textContent, /No matching thread/)
  get('letters').querySelector('button').click()
  assert.equal(get('letters').children.length, 7)
  click('taken')
  await until(() => !get('send').disabled)
  assert.match(get('chat').textContent, /2 possible overlap/)
  assert.equal(get('assistant').dataset.scrolled, 'true')
})
test('local multilingual queries, source selection, clear and credential guard', async (t) => {
  const { ask, get, calls, click } = await setup(t)
  assert.match(await ask('有多少钱到账'), /尚未核实任何到账记录/)
  assert.match(await ask('Where is my submission?'), /knolo-core#294/)
  const matches = [...get('chat').lastElementChild.querySelectorAll('button')]
  matches.find((b) => b.textContent.includes('knolo-core')).click()
  assert.equal(get('proof').querySelector('a.solid').hash, '#issuecomment-8090933672')
  click('clear')
  assert.equal(get('chat').childElementCount, 0)
  const synthetic = 'ghp_' + 'x'.repeat(25)
  await ask(synthetic)
  assert.equal(get('chat').childElementCount, 0)
  assert(!get('status').textContent.includes(synthetic))
  assert(!calls.length)
})
test('public scan uses only typed GETs; a hostile title remains literal text', async (t) => {
  const { get, value, click, calls } = await setup(t, (url) => {
    if (url.pathname === '/repos/lab/tool')
      return Response.json({ private: false, visibility: 'public', full_name: 'lab/tool' })
    if (url.pathname === '/repos/lab/tool/issues/23')
      return Response.json({
        number: 23,
        state: 'open',
        title: '<img src="no" onerror="fail">',
        comments: 0,
        user: { login: 'owner' },
        html_url: 'https://github.com/lab/tool/issues/23',
      })
    if (url.pathname.endsWith('/timeline')) return Response.json([])
    return new Response('error', { status: 404 })
  })
  click('new')
  value('ref', 'lab/tool#23')
  value('who', 'personal-name')
  click('begin')
  await until(() => !get('scan').open)
  assert.equal(calls.length, 3)
  assert(
    calls.every(
      ([url, init]) =>
        url.startsWith('https://api.github.com/repos/lab/tool') &&
        !url.includes('personal-name') &&
        init.method === 'GET',
    ),
  )
  assert.equal(get('letters').children.length, 1)
  assert.equal(get('letters').querySelector('img'), null)
  assert.match(get('letters').textContent, /<img/)
  assert.equal(get('edition').textContent, 'Live scan')
  click('new')
  value('ref', 'lab/tool#24')
  click('begin')
  await until(() => !get('begin').disabled)
  assert(get('scan').open)
  assert.match(get('scan-feedback').textContent, /unavailable/)
  assert.equal(get('letters').children.length, 1)
})
test('rate limit and user cancellation keep the current evidence', async (t) => {
  const { get, value, click } = await setup(t, (url) =>
    url.href.includes('slow')
      ? new Promise((resolve) => setTimeout(() => resolve(Response.json({})), 25))
      : new Response(null, { status: 429 }),
  )
  click('new')
  value('ref', 'lab/tool#24')
  value('who', 'mira')
  click('begin')
  await until(() => !get('begin').disabled)
  assert.match(get('scan-feedback').textContent, /rate limit/)
  value('ref', 'lab/slow#24')
  click('begin')
  get('scan').querySelector('[data-dismiss]').click()
  await until(() => !get('begin').disabled)
  assert.equal(get('letters').children.length, 7)
})
test('invalid imports are rejected and a valid import replaces the desk', async (t) => {
  const { get, value, click } = await setup(t)
  click('files')
  const load = async (data) => {
    const file = { size: 350, text: async () => JSON.stringify(data) }
    await get('packet').onchange({ target: { files: [file] } })
  }
  await load({ format: 'unknown' })
  assert.equal(get('letters').children.length, 7)
  assert(get('reports').open)
  await load({ ...sample, items: sample.items.slice(3, 4) })
  assert.equal(get('letters').children.length, 1)
  assert.equal(get('edition').textContent, 'Imported report')
  click('files')
  click('reset')
  await until(() => !get('reports').open)
  assert.equal(get('letters').children.length, 7)
})
test('two-byte input in progress does not submit the question', async (t) => {
  const { w, get, value } = await setup(t)
  value('query', '回复')
  get('query').dispatchEvent(
    new w.KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }),
  )
  assert.equal(get('chat').childElementCount, 0)
  get('query').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await until(() => !get('send').disabled)
  assert.match(get('chat').textContent, /1 条需要查看/)
})
test('explicit model opt-in keeps key in memory; declining partner sends zero peer requests', async (t) => {
  let count = 0
  const key = 'fixture-in-memory-value'
  const { get, value, click, calls, w } = await setup(t, (u, init) => {
    assert.equal(u.href, provider + '/chat/completions')
    assert.equal(init.headers.Authorization, 'Bearer ' + key)
    const delta =
      ++count === 1
        ? {
            tool_calls: [
              {
                index: 0,
                id: 't1',
                type: 'function',
                function: {
                  name: 'terms_check',
                  arguments: JSON.stringify({ request: JSON.stringify(categories(sample.items[0])) }),
                },
              },
            ],
          }
        : { content: 'Ask for the eligibility terms.' }
    const content = {
      model: 'fixture',
      choices: [{ index: 0, delta, finish_reason: count === 1 ? 'tool_calls' : 'stop' }],
    }
    return new Response('data: ' + JSON.stringify(content) + '\n\ndata: [DONE]\n\n', {
      headers: { 'Content-Type': 'text/event-stream' },
    })
  })
  click('settings')
  value('key', key)
  get('model-form').querySelector('[data-agent-check="key-save"]').click()
  await until(() => !get('config').open)
  assert.equal(get('mode').textContent, 'Model on')
  assert.equal(get('key').value, '')
  assert.equal(calls.length, 0)
  value('query', 'Get a second opinion')
  click('send')
  await until(() => get('consent').open)
  assert.equal(calls.length, 1)
  assert.equal(w.document.activeElement, get('deny'))
  click('deny')
  await until(() => !get('send').disabled)
  assert.equal(calls.length, 2)
  assert(calls.every(([url]) => url.startsWith(provider)))
  assert.match(get('chat').textContent, /Terms Check was declined/)
  assert(!get('chat').textContent.includes('Ask for the eligibility terms.'))
  assert(!w.document.body.textContent.includes(key))
  assert(!JSON.stringify(w.localStorage).includes(key))
  click('settings')
  click('offline')
  assert.equal(get('mode').textContent, 'Local')
})

test('a Chinese question gets a local response from the same fixed records', async (t) => {
  const { ask, calls } = await setup(t)
  assert.match(await ask('哪些有重复的 PR？'), /2 条可能重复/)
  assert.match(await ask('我的投稿在哪里？'), /找到你发出的参赛记录/)
  assert.match(await ask('过滤了多少条？'), /674 条讨论评论，其中 673 条/)
  assert.match(await ask('#9086 悬赏金额是多少？'), /项目标价 USD 500/)
  assert.match(await ask('查一下 #99999 的金额'), /没有找到这个编号/)
  assert.equal(calls.length, 0)
})
