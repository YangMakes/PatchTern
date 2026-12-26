import { advisory } from '../core/program.js'
import { categories, partner } from '../core/assistant.js'
import { classify } from '../core/decision.js'
import { decode } from '../core/import.js'
import { source } from '../core/references.js'

const $ = (id) => document.getElementById(id)
const terms = {
  unknown: [
    'No terms found',
    'Check the project’s current contribution policy. A merged change may carry no financial reward.',
  ],
  proposal: [
    'Unverified quote',
    'Look for a project reply approving the scope and amount before starting.',
  ],
  pool: [
    'Shared prize pool',
    'Find the award breakdown and selection process. The pool says little about one entrant’s share.',
  ],
  listed: [
    'Listed amount',
    'Confirm that the project can fund this task. Read who can claim it and exactly which tests qualify.',
  ],
  variable: [
    'Variable amount',
    'Check the formula, caps and exclusions. The headline figure may be a maximum.',
  ],
}
function present(item) {
  const c = categories(item)
  const [label, explain] = terms[c.quote]
  const list = []
  const verdict = classify(item)
  $('kind').textContent = label + ' · ' + c.status
  $('verdict').textContent = verdict.headline
  $('action').textContent = explain
  if (c.coverage === 'partial') list.push('Complete the missing evidence before taking action.')
  const policy = advisory(item)
  if (policy)
    list.push(
      'A project-wide notice reported a suspension on the date checked. Verify current funding first.',
    )
  if (item.cancelled) list.push('Check the latest project notice for a reopening.')
  if (c.status === 'merged') list.push('Keep the commit ID and check the program submission process.')
  if (c.status === 'closed') list.push('Look for a live replacement before undertaking work.')
  if (c.overlap) list.push('Compare the existing work with the outstanding scope.')
  if (c.participation === 'entry')
    list.push('Keep the submission link. Look for formal confirmation from the organizer.')
  if (c.participation === 'own patch')
    list.push('Check for outstanding review comments on the pull request.')
  if (!list.length) list.push(verdict.next)
  list.push('Verify the deadline, eligible locations and payment method.')
  $('reasons').replaceChildren(
    ...list.map((s) => {
      const li = document.createElement('li')
      li.textContent = s
      return li
    }),
  )
  $('snippet').textContent = JSON.stringify(c, null, 2)
  $('status-copy').textContent = ''
  $('evidence').href = policy?.url || source(item.ref, item.kind, item.offer?.anchor || verdict.anchor)
  $('evidence').hidden = false
}
async function load() {
  const r = await fetch(new URL('../sample.json', import.meta.url), {
    redirect: 'error',
    credentials: 'omit',
  })
  if (!r.ok) throw Error()
  const { items } = decode(await r.json())
  const choice = $('example')
  const sorted = [...items].sort(
    (a, b) => Number(b.offer?.type === 'pool') - Number(a.offer?.type === 'pool'),
  )
  const options = sorted.map(({ title }, idx) => {
    const opt = document.createElement('option')
    opt.value = String(idx)
    opt.textContent = title
    return opt
  })
  choice.replaceChildren(...options)
  choice.disabled = false
  choice.onchange = () => present(sorted[choice.selectedIndex])
  present(sorted[0])
  $('pinned').href = new URL('./agent-manifest.json', partner).href
  $('copy').disabled = false
  $('copy').onclick = async () => {
    const text = $('snippet').textContent
    try {
      await navigator.clipboard.writeText(text)
      if ($('snippet').textContent === text) $('status-copy').textContent = 'Categories copied'
    } catch {
      $('snippet').focus()
      $('status-copy').textContent = 'Select the text above to copy.'
    }
  }
}
try {
  await load()
} catch {
  $('verdict').textContent = 'Examples unavailable'
  $('action').textContent = 'Reload the page or inspect the published review rules.'
}
