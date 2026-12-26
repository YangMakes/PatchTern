// Optional loopback model exercise. Peer JSON is read from the pinned local copy.
// The only outbound connections allowed by this harness are to the local app and inference ports.
import { readFile } from 'node:fs/promises'
import { partner, respond } from '../docs/core/assistant.js'
import sample from '../docs/sample.json' with { type: 'json' }
import { mount } from './mount.mjs'
import { serve } from './serve.mjs'
const { server, base } = await serve()
const peerBase = partner.substring(0, partner.lastIndexOf('/') + 1)
const original = global.fetch
let resources = 0,
  requests = 0,
  approvals = 0
const router = 'http://127.0.0.1:18485/v1'
global.fetch = async (input, init = {}) => {
  const url = new URL(String(input)).href
  if (url.startsWith(base + '/')) return original(input, init)
  if (url === router + '/chat/completions') {
    requests++
    return original(input, { ...init, redirect: 'error' })
  }
  for (const name of ['agent-manifest.json', 'terms_check.network.json', 'links.json']) {
    if (url === peerBase + name) {
      resources++
      return Response.json(
        JSON.parse(await readFile(new URL('../docs/clearing/' + name, import.meta.url), 'utf8')),
      )
    }
  }
  throw Error('Unexpected route in loopback test. ' + new URL(url).pathname.slice(-90))
}
try {
  const e = await mount(base, { routerOverride: router, modelOverride: 'default_model' })
  if (process.env.QA_TRACE)
    e.trace.addEventListener('event', (event) => {
      const x = event.detail
      if (x.status === 'error') console.error(x.kind, x.error?.slice(0, 132))
    })
  for (const arg of process.argv.slice(2)) {
    const [id, action] = arg.split('/')
    const item = sample.items[Number(id)]
    if (!item || !['allow', 'decline'].includes(action))
      throw Error('Use an example index and allow or decline, such as 1/allow.')
    requests = 0
    resources = 0
    approvals = 0
    e.onConsent = async () => {
      approvals++
      return action
    }
    const result = await respond({
      query: 'Get a second opinion',
      peer: true,
      items: sample.items,
      selected: item.ref,
      engine: e,
    })
    console.log(
      JSON.stringify({
        example: id,
        action,
        requests,
        resources,
        approvals,
        advice: result.advice.note,
        steps: result.steps,
      }),
    )
  }
} finally {
  global.fetch = original
  server.close()
}
