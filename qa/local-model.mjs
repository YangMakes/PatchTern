// Run with your own local, OpenAI-compatible tool-calling model on the loopback interface.
import { respond } from '../docs/core/assistant.js'
import sample from '../docs/sample.json' with { type: 'json' }
import { mount } from './mount.mjs'
import { serve } from './serve.mjs'
const { server, base } = await serve()
try {
  const e = await mount(base, {
    routerOverride: 'http://127.0.0.1:18485/v1',
    modelOverride: 'default_model',
  })
  for (const prompt of process.argv.slice(2)) {
    e.resetHistory()
    const from = e.trace.events.length
    if (process.env.WITH_EVIDENCE) {
      console.log(
        JSON.stringify({
          prompt,
          ...(await respond({
            query: prompt,
            items: sample.items,
            selected: sample.items[0].ref,
            engine: e,
          })),
        }),
      )
      continue
    }
    const response = await e.runTurn(prompt)
    const events = e.trace.events.slice(from).filter((ev) => ev.phase === 'end')
    const steps = events
      .filter((ev) => ev.kind === 'model_call')
      .map((ev) => ev.toolCalls || ev.tools || ev.calledTools || [])
    const names = events.filter((ev) => ev.kind === 'agent').map((ev) => ev.agent)
    console.log(
      JSON.stringify({
        prompt,
        answer: response.text,
        steps,
        names,
        kinds: [...new Set(events.map((ev) => ev.kind))],
      }),
    )
  }
} finally {
  server.close()
}
