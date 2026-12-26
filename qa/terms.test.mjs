import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { readFile } from 'node:fs/promises'
import { serve } from './serve.mjs'
import sample from '../docs/sample.json' with { type: 'json' }
import { categories, matchesHandoff, partner } from '../docs/core/assistant.js'

test('the example explorer exposes exactly six categorical facts and only reads its local sample', async (t) => {
  const { base, server } = await serve()
  const html = await readFile(new URL('../docs/clearing/index.html', import.meta.url), 'utf8')
  const dom = new JSDOM(html, { url: base + '/clearing/' })
  const w = dom.window
  globalThis.document = w.document
  const original = global.fetch
  const calls = []
  global.fetch = async (url, init) => {
    calls.push(String(url))
    assert.equal(init.credentials, 'omit')
    assert.equal(String(url), new URL('../docs/sample.json', import.meta.url).href)
    return original(base + '/sample.json')
  }
  t.after(() => {
    global.fetch = original
    server.close()
    dom.window.close()
    delete globalThis.document
  })
  await import('../docs/clearing/terms.js')
  const get = (id) => w.document.getElementById(id)
  const sel = get('example')
  assert.equal(sel.options.length, 7)
  assert.match(get('kind').textContent, /Shared prize pool/)
  assert.equal(get('pinned').href, new URL('./agent-manifest.json', partner).href)
  for (const opt of sel.options) {
    sel.selectedIndex = opt.index
    sel.dispatchEvent(new w.Event('change'))
    const row = sample.items.find((i) => i.title === opt.textContent)
    const value = get('snippet').textContent
    assert.equal(Object.keys(JSON.parse(value)).length, 6)
    assert(matchesHandoff(value, categories(row)))
    assert(!value.includes(row.title))
    assert(!value.includes(row.ref))
    assert.match(get('evidence').href, /^https:\/\/github\.com\//)
    assert(get('reasons').children.length >= 2)
  }
  assert.deepEqual(calls, [new URL('../docs/sample.json', import.meta.url).href])
})
