// Node exercise of the same ES modules, not a browser test.
// Only the site's named action adapter is mapped. Never evaluate downloaded peer code.
import { registerHooks } from 'node:module'
import { setDesk } from '../docs/site-actions.js'
import { DeskEngine } from '../docs/core/assistant.js'
import demo from '../docs/sample.json' with { type: 'json' }
export async function mount(base, options = {}) {
  globalThis.location = new URL(base + '/')
  setDesk(demo, options.focus)
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === base + '/site-actions.js')
        return { url: new URL('../docs/site-actions.js', import.meta.url).href, shortCircuit: true }
      return next(specifier, context)
    },
  })
  try {
    const e = new DeskEngine({ originUrl: base, byokKey: 'local-example-no-billing', ...options })
    e.onConsent = async () => 'decline'
    await e.loadTop()
    return e
  } finally {
    hook.deregister()
  }
}
