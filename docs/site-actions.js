import { inspect, subset, totals } from './core/desk.js'
import { brief, sortDesk, facts } from './core/decision.js'
import { decode } from './core/import.js'
import { source } from './core/references.js'

let desk, focus
export function setDesk(report, selected) {
  desk = decode(report).items
  focus = desk.find((i) => i.ref === selected)?.ref || sortDesk(desk)[0].ref
}
const noInput = { type: 'object', properties: {}, additionalProperties: false }
const refInput = {
  type: 'object',
  properties: {
    ref: {
      type: 'string',
      maxLength: 160,
      description: 'Exact owner/repository#number from the inbox. Omit for the selected record.',
    },
  },
  additionalProperties: false,
}
const summary = (row) => {
  const b = brief(row)
  return {
    ref: b.ref,
    status: b.state,
    action: b.headline,
    stage: b.bucket,
    quote: b.money,
    programNotice: b.program?.url,
    url: b.source,
    partial: !!row.partial.length,
  }
}
function thread({ ref } = {}) {
  const row = desk.find((i) => i.ref.toLowerCase() === (ref || focus).toLowerCase())
  if (!row) return { ok: false, reason: 'Record not loaded. Read the inbox for available references.' }
  const f = facts(row)
  return { ...inspect(row), overlap: !!(f.work || f.interest || f.draft || row.assignment === 'other') }
}

export const definitions = [
  [
    'read_inbox',
    'Read the selected reference, ranked public threads, coverage, status and evidence links for this snapshot. No changes.',
    noInput,
    () => ({ selected: focus, ...totals(desk), ordered: sortDesk(desk).map(summary) }),
  ],
  [
    'inspect_thread',
    'Read the next action, quote type, amounts, evidence links and scan limitations for one loaded contribution. No changes.',
    refInput,
    thread,
  ],
  [
    'compare_terms',
    'Read the quoted amounts and their type for all loaded public listings. An offer, a merge and a pool are not payment evidence.',
    noInput,
    () => ({
      payment: 'unverified',
      amounts: subset(desk, 'money').map((row) => ({
        ref: row.ref,
        quote: brief(row).money,
        programNotice: brief(row).program?.url,
        state: row.state,
        origin: source(row.ref, row.kind, row.offer?.anchor),
      })),
    }),
  ],
  [
    'read_coverage',
    'Read how many GitHub discussion comments have been seen and filtered, with any gaps. Inline feedback is separate.',
    noInput,
    () => ({
      ...totals(desk),
      coverage: desk.map((i) => ({
        ref: i.ref,
        read: i.read,
        filtered: i.quiet,
        missing: i.partial,
        observedAt: i.observedAt,
      })),
    }),
  ],
  [
    'check_overlap',
    'List possible duplicate patches, assignments or claims and their public links. No changes.',
    noInput,
    () => ({
      matches: subset(desk, 'overlap').map((row) => {
        const f = facts(row)
        return {
          ...summary(row),
          linked: row.signals
            .filter((s) => ['candidate', 'landed', 'draft', 'claim'].includes(s.kind))
            .slice(0, 6)
            .map((s) => ({ type: s.kind, link: source(row.ref, row.kind, s.anchor) })),
          assignment: row.assignment,
          existingPatch: !!f.work,
        }
      }),
    }),
  ],
].map(([name, description, inputSchema, handler]) => ({
  name,
  description,
  inputSchema,
  effect: 'read',
  execute: async (args) => {
    if (!desk) {
      const r = await fetch(new URL('./sample.json', import.meta.url), {
        credentials: 'omit',
        redirect: 'error',
      })
      if (!r.ok) throw Error('No inbox snapshot available.')
      setDesk(await r.json())
    }
    return handler(args)
  },
}))
export function registerActions(actions) {
  for (const d of definitions) actions.register(d)
}
