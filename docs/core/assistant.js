import { advisory } from './program.js'
import { answer } from './desk.js'
import { classify, facts } from './decision.js'
import { Engine } from '../runtime/engine.js'

export const provider = 'https://api.otari.ai/api/v1'
export const defaults = 'alibaba/qwen3.8-flash'
export const partner =
  'https://cdn.jsdelivr.net/gh/YangMakes/PatchTern@terms-v1/docs/clearing/terms_check'
const routing = {
  money: ['evidence_reader', 'website_compare_terms'],
  overlap: ['evidence_reader', 'website_check_overlap'],
  detail: ['website_inspect_thread'],
  attention: ['website_read_inbox'],
  priority: ['website_read_inbox'],
  entry: ['website_read_inbox'],
  noise: ['website_read_coverage'],
}

export function categories(row) {
  const f = facts(row)
  return {
    status: row.state,
    quote: row.offer?.type || 'unknown',
    coverage: row.partial.length ? 'partial' : 'complete',
    overlap: Boolean(f.work || f.interest || f.draft || row.assignment === 'other'),
    participation: row.submitted ? 'entry' : row.mine && row.kind === 'pr' ? 'own patch' : 'unknown',
    program: row.cancelled || advisory(row) ? 'check suspension' : 'no suspension detected',
  }
}

// A model may drop fields, repeat keys, add names or invent a different state.
// Require an exact match before offering the caller a consent dialog.
export function matchesHandoff(raw, expected) {
  if (typeof raw !== 'string' || !raw.length || raw.length > 512 || !expected) return false
  try {
    const v = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return false
    const stripped = raw.replace(/"[^"\\]*"|\s+/g, (t) => (t.startsWith('"') ? t : ''))
    return (
      JSON.stringify(v) === stripped &&
      Object.keys(v).length === Object.keys(expected).length &&
      Object.entries(expected).every(([k, val]) => Object.hasOwn(v, k) && v[k] === val)
    )
  } catch {
    return false
  }
}

export function settings(router, model, key) {
  if (![provider, 'https://openrouter.ai/api/v1'].includes(router))
    throw Error('Select a listed model provider.')
  if (!/^[\w.-]+(?:\/[\w.-]+)*(?::[\w.-]+)?$/.test(model) || model.length > 150)
    throw Error('Check the model identifier.')
  if (!key || key === 'demo' || key.length > 4096 || /\s/.test(key))
    throw Error('Enter your own model key.')
  return { routerOverride: router, modelOverride: model, byokKey: key }
}

// Tighten the data profile for the two networks in this app. Preserve the reference implementation.
export class DeskEngine extends Engine {
  constructor(options) {
    super(options)
    this.onConsent = async () => 'decline'
    this.onActionConfirm = async () => false
    this.onLinkRequired = async () => null
  }
  async _compile(base, manifest, entry, options) {
    const expected = new URL('./' + entry.name + '.network.json', base + '/').href
    const target = new URL(entry.hocon, base + '/').href
    const top = !!options?.isTop
    if (
      expected !== target ||
      manifest.coded_tools ||
      (top
        ? entry.name !== 'patchtern'
        : entry.name !== 'terms_check' || base + '/' + entry.name !== partner || manifest.actions)
    )
      throw Error('Network validation failed. Unsupported definition or peer.')
    const compiled = await super._compile(base, manifest, entry, options)
    const net = compiled.network,
      tools = net.config.tools
    const unique = new Set(tools.map((t) => t.name))
    if (
      unique.size !== tools.length ||
      tools.length > 12 ||
      net.findFrontMan() !== entry.front_man ||
      tools.some((t) => t.class || !/^[a-z][a-z0-9_]{0,63}$/.test(t.name))
    ) {
      throw Error('Network validation failed. Check the agent names, front agent and tool types.')
    }
    for (const t of tools) {
      const refs = t.tools || []
      if (
        !Array.isArray(refs) ||
        new Set(refs).size !== refs.length ||
        refs.some(
          (ref) => !unique.has(ref) && !(top && ref === 'terms_check' && net.getLink(ref) === partner),
        )
      )
        throw Error('Network validation failed. Refusing undeclared links or duplicate tools.')
    }
    return compiled
  }
}

export async function connect(base, options, consent) {
  const engine = new DeskEngine({ originUrl: base, ...options })
  engine.onConsent = async (info) => {
    if (info.kind !== 'network' || info.peerOrigin !== new URL(partner).host) return 'decline'
    return (await consent(info)) === true ? 'allow' : 'decline'
  }
  engine.onActionConfirm = async () => false
  engine.onLinkRequired = async () => null
  await engine.loadTop()
  return engine
}

function workOrder(query, local, item, peer) {
  if (peer)
    return (
      'Ask the terms_check network for a second opinion. Set the request argument to exactly this JSON string with all fields, no prose or markdown: ' +
      JSON.stringify(categories(item)) +
      ' . No other text should be included in the handoff. Explain the first missing verification step.'
    )
  const route = routing[local.tag]
  if (!route) return query
  const tool = route[0]
  const handoff =
    route.length > 1
      ? ' In the request tell it to use ' + route[1] + ' for a snapshot of all matched records.'
      : ''
  return (
    query +
    '\n\nDesk hint for this turn: call ' +
    tool +
    ' first.' +
    handoff +
    ' A separate, fixed evidence table shows exact facts. Give one brief, practical next step grounded in those results. Avoid printing numbers, currency, URLs or names again. Do not promise a payout.'
  )
}

// Keep raw model output separate from evidence. The renderer uses textContent only.
export function editorial(reply, local, trace) {
  const s = String(reply || '').trim()
  if (local.tag === 'peer') {
    if (trace.some((e) => e.kind === 'consent' && e.decision === 'declined'))
      return { note: 'declined', text: '' }
    if (
      !trace.some(
        (e) =>
          e.kind === 'remote_call' &&
          e.phase === 'end' &&
          e.status === 'ok' &&
          e.peerOrigin === new URL(partner).host &&
          e.network === 'terms_check' &&
          e.responsePreview?.trim(),
      )
    )
      return { note: 'unavailable', text: '' }
  }
  const tools = trace
    .filter(
      (e) =>
        e.phase === 'end' &&
        e.kind === 'tool' &&
        e.status === 'ok' &&
        !/^Error|^The user declined|^Skipped|^Unknown|^Tool error|"ok":false/i.test(
          e.resultPreview || '',
        ),
    )
    .map((e) => e.tool)
  const route = routing[local.tag]
  const observed = route ? route.at(-1) : null
  if (observed && !tools.includes(observed)) return { note: 'missing', text: '' }
  if (!s || s.length > 2200) return { note: 'empty', text: '' }
  if (
    /(?:\b(?:paid|guaranteed|won|income|winner|earned|transferred|settled|approved|accepted|funded)\b|已获|到账|已付|确定收入|已录取|已通过|获奖了)/i.test(
      s,
    )
  )
    return { note: 'payment', text: '' }
  if (
    /(?:https?:|www\.|@|\b(?:currency|USD|CNY|AUD|EUR|JPY|GBP)\b|[$€£￥¥]|[\d]|[零一二三四五六七八九十百千万元]|(?:^|\s)(?:two|three|four|five|six|seven|eight|nine|ten|hundred|thousand)\b)/i.test(
      s,
    )
  )
    return { note: 'specific', text: '' }
  return { note: 'advice', text: s }
}

export async function respond({ query, items, selected, engine, peer = false }) {
  const current = items.find((i) => i.ref === selected) || items[0]
  const local = peer
    ? { tag: 'peer', text: classify(current).next, refs: [current.ref] }
    : answer(query, items, current.ref)
  if (!engine) return { ...local, advice: null, steps: [] }
  const start = engine.trace.events.length
  const original = engine.onConsent
  let attempted = false,
    invalid = false
  engine.onConsent = async (info) => {
    if (!peer || attempted || !matchesHandoff(info.requestText, categories(current))) {
      invalid = true
      return 'decline'
    }
    attempted = true
    return original(info)
  }
  try {
    const draft = await engine.runTurn(workOrder(query, local, current, peer))
    const trace = engine.trace.events.slice(start)
    const steps = trace
      .filter((e) => e.phase === 'start' && (e.kind === 'tool' || e.kind === 'agent'))
      .map((e) => e.tool || e.agent)
    const advice = invalid ? { note: 'blocked', text: '' } : editorial(draft.text, local, trace)
    return { ...local, steps, advice }
  } finally {
    engine.onConsent = original
    engine.resetHistory()
    engine.trace.events.length = 0
    engine.trace.spans.clear()
  }
}
