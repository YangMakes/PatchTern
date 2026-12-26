#!/usr/bin/env node
import { investigate } from './follow.mjs'
import { discover, presets } from '../docs/core/scout.js'
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { collect, reader } from '../docs/core/collect.js'
import { parseRef, login } from '../docs/core/references.js'
import { packet, decode } from '../docs/core/import.js'
import { brief, sortDesk, BUCKET } from '../docs/core/decision.js'
import { answer, totals } from '../docs/core/desk.js'
import { spriteReader, ghReader } from './channel.mjs'
import { atomic, readJson, commit } from './ledger.mjs'

const help = [
  'PatchTern · on-demand public contribution desk',
  '',
  'node sprite/desk.mjs --gh --as HANDLE --find labels --days 30 --limit 3',
  'node sprite/desk.mjs --demo --ask "Which amounts are real?"',
  'node sprite/desk.mjs --from scan.json --ask "Did I submit?"',
  'node sprite/desk.mjs --sprite --as HANDLE --state desk.local.json owner/repo#123',
  'node sprite/desk.mjs --public --as HANDLE --out scan.json owner/repo#123',
  '',
  'Choose exactly one source. --sprite discovers the GitHub connector.',
  '--public uses anonymous public reads. --gh uses the local GitHub CLI login for public reads.',
  '--find checks one public search page and then reads a few leads. Choose ' +
    Object.keys(presets).join(', ') +
    '.',
  '--follow 1..8 revisits the strongest same-repository patch links in a second pass.',
  '--state keeps the latest complete observation.',
  '--pages 1..12 limits pages per stream (default 8). --changes hides routine updates.',
  '--out refuses to replace an existing file. --json prints a structured brief.',
  'No daemon, payment integration, mail or subscription changes.',
].join('\n')
async function main() {
  const { values: args, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      demo: { type: 'boolean' },
      sprite: { type: 'boolean' },
      gh: { type: 'boolean' },
      public: { type: 'boolean' },
      from: { type: 'string' },
      as: { type: 'string' },
      pages: { type: 'string' },
      ask: { type: 'string' },
      state: { type: 'string' },
      follow: { type: 'string' },
      find: { type: 'string' },
      days: { type: 'string' },
      limit: { type: 'string' },
      changes: { type: 'boolean' },
      json: { type: 'boolean' },
      out: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (args.help || process.argv.length === 2) {
    console.log(help)
    return
  }
  if ([args.demo, args.sprite, args.public, args.gh, args.from].filter(Boolean).length !== 1)
    throw Error('Choose one source with --demo, --from, --sprite, --gh or --public.')
  if (args.changes && !args.state) throw Error('--changes requires a live scan with --state.')
  if (args.out && args.state && resolve(args.out) === resolve(args.state))
    throw Error('Keep the export separate from the personal desk.')
  let report,
    changes = [],
    failures = [],
    search,
    links = []
  const follow = Number(args.follow ?? 0)
  if (args.follow !== undefined && (!Number.isInteger(follow) || follow < 1 || follow > 8))
    throw Error('Set --follow from 1 to 8.')
  if ((args.limit || args.days) && !args.find) throw Error('Use --days and --limit only with --find.')
  if (args.demo || args.from) {
    if (follow || args.find || args.as || args.pages || args.state || positionals.length)
      throw Error('Use live options only with --sprite, --gh or --public.')
    report = decode(await readJson(args.from || new URL('../docs/sample.json', import.meta.url)))
  } else {
    const handle = login(args.as),
      pages = Number(args.pages ?? 8)
    if (!Number.isInteger(pages) || pages < 1 || pages > 12) throw Error('Set --pages from 1 to 12.')
    const refs = [
      ...new Map(
        positionals.map((p) => {
          const ref = parseRef(p).ref
          return [ref.toLowerCase(), ref]
        }),
      ).values(),
    ]
    if (refs.length && args.find) throw Error('Choose a discovery search or explicit references.')
    if ((!refs.length && !args.find) || refs.length > 16)
      throw Error('Provide 1 to 16 public issues or pull requests.')
    const read = args.sprite ? await spriteReader() : args.gh ? ghReader() : reader()
    if (args.find) {
      const result = await discover({
        preset: args.find,
        days: Number(args.days ?? 21),
        who: handle,
        limit: Number(args.limit ?? 4),
        read,
      })
      refs.push(...result.refs)
      search = result.stats
      if (!args.json)
        console.log(
          'Search · ' +
            search.examined +
            ' results · ' +
            search.withTerms +
            ' project quotes worth checking · ' +
            refs.length +
            ' selected' +
            (search.incomplete ? ' · incomplete page' : ''),
        )
      if (!refs.length) {
        console.log(
          args.json
            ? JSON.stringify({ search, list: [], failures: [] })
            : 'No candidates met the filter on this page.',
        )
        return
      }
    }
    const pass = await investigate(refs, (ref) => collect({ ref, who: handle, pages, read }), follow)
    const items = pass.items
    failures = pass.failures
    links = pass.links
    if (pass.stopped)
      console.error('GitHub rate limit reached. The scan stopped without switching accounts.')
    if (!items.length)
      throw Error(
        'No complete issue record. Check public access, rate limits and the connector path policy.',
      )
    report = packet(items)
    if (args.state) changes = await commit(args.state, handle, report.items)
  }
  if (args.out) await atomic(args.out, report)
  const included = new Set(
    changes.filter((c) => ['first', 'changed'].includes(c.kind)).map((c) => c.ref),
  )
  const shown = sortDesk(report.items.filter((i) => !args.changes || included.has(i.ref)))
  const stats = totals(report.items)
  const reply = shown.length
    ? answer(args.ask || 'what should I check first', shown)
    : { tag: 'none', text: 'No new action detected.', refs: [] }
  const list = shown.map((i) => ({
    ...brief(i),
    difference: changes.find((c) => c.ref === i.ref)?.summary,
  }))
  if (stats.incomplete || failures.length) process.exitCode = 2
  if (args.json) console.log(JSON.stringify({ reply, stats, failures, list, search, links }, null, 2))
  else {
    console.log(
      '\nPATCHTERN   ' +
        (args.demo
          ? 'PUBLIC EXAMPLE'
          : args.from
            ? 'SAVED SNAPSHOT'
            : args.sprite
              ? 'GITHUB CONNECTOR'
              : args.gh
                ? 'PUBLIC VIA GH CLI'
                : 'PUBLIC GITHUB'),
    )
    console.log(
      stats.threads +
        ' threads · ' +
        stats.quiet +
        '/' +
        stats.read +
        ' discussion comments filtered · ' +
        stats.incomplete +
        ' partial',
    )
    if (failures.length) console.error('Unavailable: ' + failures.join(', '))
    console.log('\n' + reply.text)
    for (const check of links) {
      if (!args.changes || included.has(check.ref) || included.has(check.origin))
        console.log(
          'Rechecked · ' +
            check.origin +
            ' → ' +
            check.ref +
            ' · ' +
            check.current +
            (check.gaps.length ? ' · partial' : ''),
        )
    }
    for (const b of list) {
      console.log('\n' + BUCKET[b.bucket].toUpperCase() + '   ' + b.ref + '   ' + b.money)
      console.log(b.headline + ' · ' + b.next)
      console.log(b.source)
      if (b.program) console.log('Recheck funding · ' + b.program.url)
      if (b.gaps.length) console.log('Incomplete: ' + b.gaps.join(', '))
      if (b.difference) console.log('Change: ' + b.difference)
    }
    console.log('\nFigures are public claims. No payment verified.\n')
  }
}
main().catch((error) => {
  const note =
    error.code === 'EEXIST'
      ? 'Output already exists. Choose another filename.'
      : error.code === 'ENOENT'
        ? 'Input or directory not found.'
        : error.code?.startsWith('ERR_PARSE_ARGS')
          ? 'Invalid options. Run with --help.'
          : error.message
  console.error('PatchTern · ' + note)
  process.exitCode = 1
})
