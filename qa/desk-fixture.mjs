import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import { JSDOM } from 'jsdom'
import { serve } from './serve.mjs'

export const until = async (fn) => {
  const end = Date.now() + 4000
  while (!fn()) {
    if (Date.now() > end) throw Error('Test condition timed out.')
    await new Promise((ok) => setTimeout(ok, 8))
  }
}
let nonce = 0
export async function launch(
  external = () => {
    throw Error('External request unexpected')
  },
  narrow = false,
) {
  const { base, server } = await serve()
  const html = await readFile(new URL('../docs/index.html', import.meta.url), 'utf8')
  const dom = new JSDOM(html, { url: base + '/' })
  const w = dom.window
  const original = global.fetch
  const calls = []
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === base + '/site-actions.js')
        return { url: new URL('../docs/site-actions.js', import.meta.url).href, shortCircuit: true }
      return next(specifier, context)
    },
  })
  Object.assign(globalThis, { document: w.document, location: w.location, window: w })
  w.matchMedia = () => ({ matches: narrow })
  w.HTMLElement.prototype.scrollIntoView = function () {
    this.dataset.scrolled = 'true'
  }
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  w.HTMLDialogElement.prototype.close = function (value = '') {
    this.open = false
    this.returnValue = value
    this.dispatchEvent(new w.Event('close'))
  }
  const get = (id) => w.document.getElementById(id)
  const click = (id) => get(id).click()
  const value = (id, v) => {
    get(id).value = v
    get(id).dispatchEvent(new w.Event('input', { bubbles: true }))
  }
  const ask = async (q) => {
    value('query', q)
    click('send')
    await until(() => !get('send').disabled)
    return get('chat').lastElementChild?.textContent
  }
  const close = () => {
    hook.deregister()
    global.fetch = original
    server.close()
    dom.window.close()
    delete globalThis.window
    delete globalThis.location
    delete globalThis.document
  }
  global.fetch = async (url, init = {}) => {
    const u = new URL(String(url))
    if (u.href.startsWith(base + '/')) return original(url, init)
    calls.push([u.href, init])
    return external(u, init)
  }
  try {
    await import('../docs/app.js?qa=' + nonce++)
  } catch (e) {
    close()
    throw e
  }
  return { dom, w, base, server, get, click, value, ask, calls, close }
}
