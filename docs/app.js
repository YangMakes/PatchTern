import { brief, BUCKET, sortDesk, OFFER, facts } from './core/decision.js'
import { answer, totals } from './core/desk.js'
import { SIGNAL, STREAM, decode, packet } from './core/import.js'
import { byId as $, btn, link, icon, el, shortDate } from './core/elements.js'
import { amountText, login, parseRef, source } from './core/references.js'
import { collect } from './core/collect.js'
import { respond, settings, connect, defaults } from './core/assistant.js'
import { setDesk } from './site-actions.js'

const state = {
  items: [],
  selected: '',
  scope: 'all',
  edition: 'example',
  engine: null,
  working: false,
  handle: '',
  request: null,
}
const scopes = {
  all: 'All',
  reply: 'Check now',
  verify: 'Check terms',
  watch: 'Watching',
  hold: 'On hold',
  closed: 'Closed',
}
const forms = ['scan', 'reports', 'config', 'consent', 'guide']
const inBand = (id, visible) => {
  $(id).hidden = !visible
}
const say = (id, text) => {
  $(id).textContent = text
}
const notify = (text) => {
  say('status', text)
  inBand('status', !!text)
}
const isSmall = () => window.matchMedia('(max-width:875px)').matches
const findRow = () => state.items.find((i) => i.ref === state.selected)
const starts = ['What needs me?', 'Check amounts', 'Other patches?']
const localQuestions = [
  'Which public review needs my attention?',
  'Which amounts are proposals or pools?',
  'Which threads have other patches?',
]

for (const i of document.querySelectorAll('[data-icon]')) i.replaceWith(icon(i.dataset.icon))
for (const id of forms) {
  const dialog = $(id)
  for (const b of dialog.querySelectorAll('[data-dismiss]')) b.onclick = () => dialog.close('cancel')
  dialog.addEventListener('click', (ev) => {
    if (ev.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)
      dialog.close('cancel')
  })
}
function open(id) {
  const box = $(id)
  box.returnValue = ''
  box.showModal()
}
function focusProof() {
  $('proof').focus({ preventScroll: true })
  if (isSmall()) $('proof').scrollIntoView({ block: 'start' })
}
function select(ref, go = false) {
  if (!state.items.some((i) => i.ref === ref) || state.working) return
  state.selected = ref
  setDesk(packet(state.items), ref)
  for (const b of $('letters').querySelectorAll('button'))
    b.setAttribute('aria-pressed', String(b.dataset.ref === ref))
  renderLetter()
  if (go) focusProof()
}
function showRef(ref) {
  if (state.working) return
  state.scope = 'all'
  $('find').value = ''
  draw()
  select(ref, true)
  const target = $('letters').querySelector('[aria-pressed="true"]')
  if (target)
    $('letters').scrollTop = Math.max(
      0,
      $('letters').scrollTop +
        target.getBoundingClientRect().top -
        $('letters').getBoundingClientRect().top -
        8,
    )
}

function renderLetter() {
  const row = findRow(),
    proof = $('proof')
  if (!row) {
    proof.replaceChildren(el('h2', null, 'Select a thread'))
    return
  }
  const b = brief(row),
    f = facts(row)
  const top = el(
    'div',
    'proof-route',
    el('span', 'tag ' + b.bucket, BUCKET[b.bucket]),
    el('span', 'stamp-label', row.kind === 'pr' ? 'Pull request' : 'Issue'),
  )
  const badge = el('img', 'postage')
  badge.src = './postage.svg'
  badge.alt = ''
  const reference = link(source(row.ref, row.kind), row.ref, 'reference', true)
  const cover = el('div', 'cover', top, el('h2', null, b.headline), reference)
  const why = el('p', 'rationale', b.why + ' ' + b.next)
  const origin = row.offer
    ? link(source(row.ref, row.kind, row.offer.anchor), amountText(row.offer))
    : el('b', null, 'None found')
  const cue = b.anchor.startsWith('line-')
    ? 'Inline feedback'
    : b.anchor.startsWith('candidate-')
      ? 'Linked patch'
      : row.submitted
        ? 'Entry located'
        : row.mine
          ? 'Your contribution'
          : row.assignment === 'other'
            ? 'Assigned elsewhere'
            : row.state === 'closed'
              ? 'Closed'
              : row.contest
                ? 'Contest'
                : 'Discussion'
  const terms = el(
    'div',
    'terms',
    el(
      'div',
      null,
      el('span', 'mini-label', row.offer ? OFFER[row.offer.type] : 'Quoted amount'),
      origin,
    ),
    el('div', null, el('span', 'mini-label', 'Source signal'), el('b', null, cue)),
  )
  const cta =
    b.anchor.startsWith('line-') || b.anchor.startsWith('review-')
      ? 'Open review'
      : b.anchor.startsWith('candidate-')
        ? 'Open related PR'
        : b.anchor.startsWith('comment-')
          ? 'Open comment'
          : 'Open on GitHub'
  const details = el('div')
  details.id = 'evidence'
  details.hidden = true
  const list = el('ul', 'receipt')
  const add = (url, label, date) => {
    const time = el('time', null, shortDate(date))
    time.dateTime = date
    list.append(el('li', null, link(url, label), time))
  }
  const sorted = [...row.signals].sort(
    (a, c) => Number(c.anchor === b.anchor) - Number(a.anchor === b.anchor),
  )
  for (const ev of sorted.slice(0, 10))
    add(source(row.ref, row.kind, ev.anchor), SIGNAL[ev.kind], ev.at)
  details.append(
    list,
    el(
      'p',
      null,
      'Snapshot taken ' +
        new Date(row.observedAt).toUTCString() +
        '. ' +
        row.quiet +
        ' of ' +
        row.read +
        ' discussion comments filtered. Inline reviews are counted separately.',
    ),
  )
  if (row.signals.length > 10)
    details.append(
      el('p', null, 'Showing 10 of ' + row.signals.length + ' signals. See the export for more.'),
    )
  if (row.offer)
    details.append(
      el(
        'p',
        null,
        'Published wording can change. Verify the currency, eligibility, deadline and payer in the original terms.',
      ),
    )
  if (f.work)
    details.append(el('p', null, 'A link to an issue may describe only part of the proposed work.'))
  details.append(
    btn('Get a second opinion', () =>
      runQuestion('Ask Terms Check for a second opinion about this listing.', true),
    ),
  )
  const toggle = btn('See evidence', () => {
    details.hidden = !details.hidden
    toggle.textContent = details.hidden ? 'See evidence' : 'Hide evidence'
    toggle.setAttribute('aria-expanded', String(!details.hidden))
  })
  toggle.setAttribute('aria-controls', 'evidence')
  toggle.setAttribute('aria-expanded', 'false')
  const actions = el('div', 'actions', link(b.source, cta, 'solid', true), toggle)
  proof.replaceChildren(badge, cover, why, terms)
  if (b.program)
    proof.append(
      el(
        'p',
        'promo',
        'Funding alert · ',
        link(b.program.url, 'Check current program status'),
        ' · ',
        link(b.program.atReview, 'Dated notice'),
      ),
    )
  if (b.gaps.length)
    proof.append(el('p', 'promo', 'Missing coverage · ' + b.gaps.map((k) => STREAM[k]).join(', ')))
  proof.append(actions, details)
}

function shownRows() {
  const q = $('find').value.trim().toLowerCase()
  return state.items.filter(
    (i) =>
      (!q || (i.ref + ' ' + i.title).toLowerCase().includes(q)) &&
      (state.scope === 'all' || brief(i).bucket === state.scope),
  )
}

function drawList() {
  const hits = shownRows()
  say('n-threads', String(hits.length))
  const lines = hits.map((i) => {
    const b = brief(i)
    const main = el('span', 'desc', el('strong', null, i.title), el('span', 'sub', i.ref))
    const symbol = el('span', 'round', icon(b.bucket))
    const row = btn(symbol, () => select(i.ref, true), 'row ' + b.bucket)
    row.title = i.title
    row.dataset.ref = i.ref
    row.setAttribute('aria-pressed', String(i.ref === state.selected))
    row.append(main, el('span', 'tag ' + b.bucket, BUCKET[b.bucket]))
    return el('li', null, row)
  })
  if (!hits.length)
    lines.push(
      el(
        'li',
        'empty',
        'No matches. ',
        btn('Show all threads', () => resetFilters()),
      ),
    )
  $('letters').replaceChildren(...lines)
  if (!hits.some((i) => i.ref === state.selected) && hits.length) select(hits[0].ref)
  if (!hits.length)
    $('proof').replaceChildren(
      el('h2', null, 'No matching thread'),
      el('p', 'rationale', 'Check the filter or clear your search to see the selected evidence again.'),
    )
  else if (!$('proof').querySelector('.proof-route')) renderLetter()
}
function resetFilters() {
  state.scope = 'all'
  $('find').value = ''
  draw()
}
function draw() {
  const stats = totals(state.items)
  say('n-attention', String(stats.attention))
  say('n-filtered', String(stats.quiet))
  say('n-overlap', String(stats.overlap))
  const at = state.items
    .map((x) => x.observedAt)
    .sort()
    .at(-1)
  say('date', shortDate(at) + ' UTC')
  say(
    'edition',
    { example: 'Public example', live: 'Live scan', import: 'Imported report' }[state.edition],
  )
  const tabs = Object.entries(scopes)
    .filter(([k]) => k === 'all' || state.items.some((i) => brief(i).bucket === k))
    .map(([k, label]) => {
      const b = btn(
        label,
        () => {
          if (state.working) return
          state.scope = k
          for (const tab of $('filters').children) tab.setAttribute('aria-pressed', String(b === tab))
          drawList()
        },
        '',
      )
      b.dataset.scope = k
      b.setAttribute('aria-pressed', String(k === state.scope))
      return b
    })
  $('filters').replaceChildren(...tabs)
  drawList()
  if (shownRows().length) renderLetter()
}
function load(data, edition, focus) {
  const report = decode(data)
  state.items = sortDesk(report.items)
  state.edition = edition
  state.selected = state.items.find((i) => i.ref === focus)?.ref || state.items[0].ref
  setDesk(report, state.selected)
  if (edition !== 'live') {
    state.handle = ''
    $('who').value = ''
  }
  clearChat()
  notify(edition === 'import' ? 'Imported snapshot. Verify its links against the public source.' : '')
  resetFilters()
}

function clearChat() {
  $('chat').replaceChildren()
  $('query').value = ''
  $('query').style.height = ''
  if (state.engine) state.engine.resetHistory()
}
function setBusy(working) {
  state.working = working
  for (const id of [
    'query',
    'send',
    'new',
    'settings',
    'files',
    'clear',
    'find',
    'urgent',
    'hushed',
    'taken',
    'about',
  ])
    $(id).disabled = working
  for (const b of document.querySelectorAll(
    '#starters button, #letters button, #filters button, #evidence button, #chat button',
  ))
    b.disabled = working
  $('chat').setAttribute('aria-busy', String(working))
}
function askConsent(info) {
  if ($('consent').open || document.querySelector('dialog[open]')) return false
  const raw = String(info.requestText || '')
  if (
    !raw ||
    raw.length > 1100 ||
    /https?:|@|[\w.-]+\/[\w.-]+#\d+|[\u0000-\u0008\u202a-\u202e]/i.test(raw)
  )
    return false
  say('handoff', raw)
  return new Promise((resolve) => {
    const box = $('consent')
    const expire = setTimeout(() => box.open && box.close('timeout'), 60000)
    box.addEventListener(
      'close',
      () => {
        clearTimeout(expire)
        resolve(box.returnValue === 'allow')
      },
      { once: true },
    )
    $('allow').onclick = () => box.close('allow')
    open('consent')
    $('deny').focus()
  })
}
function connectLabel(engine) {
  state.engine = engine
  say('mode', engine ? 'Model on' : 'Local')
  say('privacy', engine ? 'Model advice · Verify every claim' : 'Local answers · No API key needed')
  clearChat()
}
async function runQuestion(raw, peer = false) {
  const q = raw.trim()
  if (!q || state.working || !state.items.length) return
  if (/terms check|second opinion|请复核|交叉复核/i.test(q)) peer = true
  if (peer && !state.engine) {
    say(
      'config-feedback',
      'Terms Check uses your selected model. You can keep the local desk without connecting.',
    )
    open('config')
    return
  }
  if (/(?:gh[pousr]_[\w-]{20,}|github_pat_[\w-]+|sk-[\w-]{18,}|otk_[\w-]{10,})/.test(q)) {
    $('query').value = ''
    notify('That looks like a credential. It was not sent. Use the model settings for keys.')
    return
  }
  const log = $('chat')
  const card = el('div', 'message', el('p', 'prompt', q))
  const result = el(
    'p',
    'reply-text',
    state.engine ? 'Checking with the selected model…' : 'Checking the snapshot…',
  )
  card.append(result)
  log.append(card)
  while (log.children.length > 8) log.firstElementChild.remove()
  $('query').value = ''
  $('query').style.height = ''
  setBusy(true)
  log.scrollTop = log.scrollHeight
  if (isSmall()) $('assistant').scrollIntoView({ block: 'start' })
  try {
    let response
    try {
      response = await respond({
        query: q,
        items: state.items,
        selected: state.selected,
        engine: state.engine,
        peer,
      })
    } catch {
      response = peer
        ? { text: 'The second opinion could not run. The site evidence is unchanged.', refs: [] }
        : answer(q, state.items, state.selected)
      card.append(
        el(
          'p',
          'evidence-note',
          'Model unavailable. Showing local evidence only. Check your key, model, access and billing.',
        ),
      )
    }
    result.textContent = response.text
    if (response.refs?.length) {
      const links = el('ul')
      for (const r of response.refs.slice(0, 8))
        links.append(
          el(
            'li',
            null,
            btn(r, () => showRef(r)),
          ),
        )
      card.append(links)
    }
    if (response.advice) {
      const visible = response.advice.note === 'advice'
      const reasons = {
        declined: 'Terms Check was declined. The evidence above comes from this desk.',
        unavailable: 'Terms Check did not complete. Showing the local check only.',
        blocked:
          'No additional handoff was allowed. Requests must match the selected categories exactly.',
      }
      const explanation = visible
        ? 'Model suggestion · ' + response.advice.text
        : reasons[response.advice.note] ||
          'Model advice withheld. The response lacked a supporting action or contained details that require verification.'
      card.append(el('p', 'evidence-note', explanation))
    }
    if (response.steps?.length)
      card.append(
        el(
          'span',
          'step',
          'Steps attempted · ' +
            response.steps
              .filter((v, i, a) => v !== a[i - 1])
              .map((s) => s.replace(/^website_/, '').replaceAll('_', ' '))
              .join(' → '),
        ),
      )
  } finally {
    setBusy(false)
    log.scrollTop = log.scrollHeight
    if (!isSmall()) $('query').focus({ preventScroll: true })
  }
}
function init() {
  $('find').oninput = drawList
  $('about').onclick = () => open('guide')
  $('files').onclick = () => {
    say('file-feedback', '')
    open('reports')
  }
  $('new').onclick = () => {
    say('scan-feedback', '')
    open('scan')
  }
  $('settings').onclick = () => {
    say('config-feedback', '')
    open('config')
  }
  $('urgent').onclick = () => runQuestion(localQuestions[0])
  $('hushed').onclick = () => runQuestion('How many discussion comments were filtered?')
  $('taken').onclick = () => runQuestion(localQuestions[2])
  $('clear').onclick = clearChat
  $('starters').replaceChildren(
    ...starts.map((s, i) => btn(s, () => runQuestion(localQuestions[i]), '')),
  )
  $('ask').onsubmit = (ev) => {
    ev.preventDefault()
    runQuestion($('query').value)
  }
  $('query').oninput = () => {
    const t = $('query')
    t.style.height = 'auto'
    t.style.height = Math.min(118, Math.max(t.scrollHeight, 36)) + 'px'
  }
  $('query').onkeydown = (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) {
      ev.preventDefault()
      void runQuestion($('query').value)
    }
  }
  $('save').onclick = () => {
    const file = new Blob([JSON.stringify(packet(state.items), null, 2) + '\n'], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(file)
    const a = el('a')
    a.href = url
    a.download = 'patchtern-' + state.edition + '-' + Date.now() + '.json'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  $('open').onclick = () => $('packet').click()
  $('packet').onchange = async (ev) => {
    const file = ev.target.files?.[0]
    if (!file) return
    ev.target.value = ''
    try {
      if (file.size > 4 * 1024 * 1024) throw Error()
      const data = decode(JSON.parse(await file.text()))
      if (!$('reports').open) return
      connectLabel(null)
      load(data, 'import')
      $('reports').close()
    } catch {
      say(
        'file-feedback',
        'Choose a valid PatchTern JSON report up to 4 MiB. The current desk was kept.',
      )
    }
  }
  $('reset').onclick = async () => {
    try {
      const snapshot = await example()
      if (!$('reports').open) return
      connectLabel(null)
      load(snapshot, 'example')
      $('reports').close()
    } catch {
      say('file-feedback', 'The public example could not load. Please try again.')
    }
  }
  $('scan').addEventListener('close', () => state.request?.abort())
  $('scan-form').onsubmit = async (ev) => {
    ev.preventDefault()
    if (state.request) return
    const request = new AbortController()
    const timer = setTimeout(() => request.abort(), 75000)
    state.request = request
    $('begin').disabled = true
    try {
      const ref = parseRef($('ref').value).ref
      const handle = login($('who').value)
      const items =
        state.edition === 'live' && state.handle === handle
          ? state.items.filter((i) => i.ref.toLowerCase() !== ref.toLowerCase())
          : []
      if (items.length >= 40)
        throw Error('This desk has reached its 40-thread limit. Export before starting a new desk.')
      const row = await collect({
        ref,
        who: handle,
        signal: request.signal,
        progress: (n) => say('scan-feedback', 'Reading public source · request ' + n),
      })
      if (!$('scan').open || request.signal.aborted) return
      const report = packet([row, ...items])
      if (state.handle !== handle) connectLabel(null)
      state.handle = handle
      load(report, 'live', row.ref)
      $('ref').value = ''
      $('scan').close()
      focusProof()
    } catch (error) {
      const safe = /^(Only verified|GitHub rate|Use owner|Enter a|This desk|Public GitHub)/.test(
        error.message,
      )
      say(
        'scan-feedback',
        safe
          ? error.message
          : 'Public scan unavailable. Check the connection and thread link. The current desk was kept.',
      )
    } finally {
      clearTimeout(timer)
      $('begin').disabled = false
      state.request = null
    }
  }
  $('config').addEventListener('close', () => {
    $('key').value = ''
  })
  $('provider').onchange = () => {
    $('key').value = ''
    $('model').value = defaults
  }
  $('offline').onclick = () => {
    connectLabel(null)
    $('config').close()
  }
  $('model-form').onsubmit = async (ev) => {
    ev.preventDefault()
    const save = $('model-form').querySelector('[data-agent-check="key-save"]')
    save.disabled = true
    try {
      const opts = settings($('provider').value, $('model').value.trim(), $('key').value.trim())
      const engine = await connect(new URL('./', document.baseURI).href, opts, askConsent)
      if (!$('config').open) return
      connectLabel(engine)
      $('config').close()
      $('query').focus()
    } catch {
      say('config-feedback', 'Check the provider, model name and key format. No new setup was applied.')
    } finally {
      save.disabled = false
    }
  }
  window.addEventListener('pagehide', () => {
    state.request?.abort()
    state.engine = null
    $('key').value = ''
  })
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted) connectLabel(null)
  })
}
async function example() {
  const r = await fetch(new URL('./sample.json', document.baseURI), {
    credentials: 'omit',
    redirect: 'error',
  })
  if (!r.ok) throw Error()
  return decode(await r.json())
}

init()
try {
  load(await example(), 'example')
} catch {
  notify('The example could not load. Import a report or scan a public thread to begin.')
}
