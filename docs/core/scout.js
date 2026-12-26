import { advisory } from './program.js'
import { parseRef, login, isDate } from './references.js'
import { inspectIssue, role, visible, readOffer } from './evidence.js'

export const presets = Object.freeze({
  labels: 'label:bounty',
  rewards: 'bounty in:title',
  prizes: '"prize pool" in:body',
  sponsored: '"sponsored bounty" in:body',
  chinese: '悬赏 in:title',
  applications: '"cash prize" in:body',
  contributions: '"paid on merge" in:body',
})
const excluded =
  /\b(?:CVE-\d+(?:-\d+)?|exploit|security bounty|penetration test|leaked credentials|malware|credential theft|phishing|scam|captcha|bug bounty program|use-after-free|vulnerabilit(?:y|ies))\b|漏洞|破解|刷量|绕过|渗透测试/i
const outsider =
  /\b(?:bounty (?:proposal|request|claim)|proposed bounty|looking for (?:a|an) bounty|seeking funding|unfunded|trial run|test issue|sample (?:bounty|issue)|dummy|smoke test)\b|提出报价|悬赏申请|申请悬赏|悬赏提案/i
// Exclude watchlists, third-party summaries, expired contests and non-cash rewards.
const secondary =
  /\b(?:hackathon (?:spec|brief)|competition (?:history|strategy)|eligibility tracker|reward pipeline|opportunity (?:tracker|index)|contest cut-off|apply for|winners? announced|recap|api credits?|gift cards?|free credits?|equity only|prize discrepancies|bounty found|payment evidence)\b|^\s*\[(?:join\b|event\]|payout\]|terms\]|audit\])|参赛笔记|参赛计划|比赛汇总|获奖名单|活动复盘|代金券/i
const directory =
  /(?:bounty[-_]?(?:board|bot|plaza|radar|hunter|tracker|pipeline|scanner|finder|aggregator)|payout[-_]?(?:skip|index)|hackathon[-_]?(?:hub|index|tracker)|(?:^|[-/])e2e(?:-|$))/i
const call =
  /\b(?:submit (?:a |your |an )?(?:patch|pr|pull request|entry|project)|how to (?:enter|participate|submit|claim)|eligibility rules|invites? contributions|contributions welcome|accepted (?:pr|patch|pull request)|open (?:to contributors|for submissions)|pull request (?:is )?merged|pay(?:able|s)? (?:up)?on merge)\b|\/(?:attempt|claim)\b|认领|投稿方式|提交作品|通过验收|合入后|提交\s*PR/i
const targetWord =
  /\b(?:bounty|reward|sponsored (?:issue|task)|prize(?:s| pool)?|contest|challenge|hackathon|stipend)\b|奖金|悬赏|奖励|赏金|有偿|征集赛|挑战赛/i

export function recruitment(row, by) {
  const title = visible(row.title)
  const body = visible(row.body).slice(0, 6000)
  const labels = (row.labels || []).map((l) => String(l?.name || l))
  const direct = labels.some((l) => targetWord.test(l) && readOffer(l, 'team'))
  if (
    secondary.test(title) ||
    /\b(?:official url of the service|bounty encontrado|evidence kind|hackathon_meta_start)\b/i.test(
      String(row.body || '').slice(0, 700),
    )
  )
    return false
  if (direct) return true
  if (by !== 'team') return false
  const task =
    /\bbounty\b|悬赏|有偿|赏金/i.test(title) || labels.some((l) => /\bbounty\b|悬赏|赏金/i.test(l))
  if (task && (readOffer(title, by) || call.test(body))) return true
  return targetWord.test(title + ' ' + labels.join(' ')) && call.test(body)
}
const searchPrefix = 'is:public is:open is:issue archived:false no:assignee '
export function searchPath(preset, days = 21, now = new Date().toISOString()) {
  if (
    !Object.hasOwn(presets, preset) ||
    !Number.isSafeInteger(days) ||
    days < 1 ||
    days > 365 ||
    !isDate(now)
  )
    throw Error('Choose a supported search and a window of one to 365 days.')
  const after = new Date(Date.parse(now) - days * 86400000).toISOString().slice(0, 10)
  const q = searchPrefix + 'created:>=' + after + ' ' + presets[preset]
  return '/search/issues?' + new URLSearchParams({ q, sort: 'created', order: 'desc', per_page: '100' })
}
export function permittedSearch(path) {
  if (!path.startsWith('/search/issues?')) return false
  const u = new URL(path, 'https://api.github.com')
  const q = u.searchParams.get('q') || ''
  return (
    q.startsWith(searchPrefix) &&
    /^created:>=\d{4}-\d\d-\d\d /.test(q.slice(searchPrefix.length)) &&
    Object.values(presets).includes(
      q.slice(searchPrefix.length).replace(/^created:>=\d{4}-\d\d-\d\d /, ''),
    ) &&
    path ===
      '/search/issues?' + new URLSearchParams({ q, sort: 'created', order: 'desc', per_page: '100' })
  )
}

// Search is an untrusted lead source. Re-read repository visibility and the live issue before surfacing it.
export function shortlist(response, who, limit, now) {
  if (!Array.isArray(response?.items) || response.items.length > 100)
    throw Error('Unexpected search result.')
  if (!Number.isInteger(limit) || limit < 1 || limit > 12) throw Error('Choose 1 to 12 candidates.')
  const candidates = [],
    stats = {
      examined: response.items.length,
      incomplete: !!response.incomplete_results,
      excluded: 0,
      unverified: 0,
      notPriced: 0,
      withTerms: 0,
    }
  for (const row of response.items) {
    let target
    try {
      target = parseRef(row.html_url)
    } catch {
      stats.excluded++
      continue
    }
    const { repo, n, ref } = target,
      by = role(row, login(who))
    if (
      row.pull_request ||
      row.number !== n ||
      row.state !== 'open' ||
      row.assignees?.length ||
      by === 'bot' ||
      by === 'self' ||
      excluded.test(row.title) ||
      outsider.test(row.title) ||
      row.repository?.private === true ||
      directory.test(repo)
    ) {
      stats.excluded++
      continue
    }
    const snapshot = inspectIssue(row, { ref, who, now })
    if (snapshot.cancelled || advisory(snapshot)) {
      stats.excluded++
      continue
    }
    if (!snapshot.offer) {
      stats.notPriced++
      continue
    }
    if (snapshot.offer.type === 'proposal' || !recruitment(row, by)) {
      stats.unverified++
      continue
    }
    // Count active discussions conservatively. Never add amounts across currencies.
    const certainty = { listed: 3, variable: 2, pool: 1 }[snapshot.offer.type]
    const chatter = snapshot.contest ? 0 : Math.min(24, Number(row.comments) || 0)
    candidates.push({ ref, repo, score: certainty * 30 - chatter, offer: snapshot.offer })
  }
  stats.withTerms = candidates.length
  const repos = new Set(),
    refs = []
  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      a.offer.currency.localeCompare(b.offer.currency) ||
      b.offer.cents - a.offer.cents ||
      a.ref.localeCompare(b.ref),
  )
  for (const c of candidates) {
    if (repos.has(c.repo.toLowerCase())) continue
    refs.push(c.ref)
    repos.add(c.repo.toLowerCase())
    if (refs.length === limit) break
  }
  return { refs, stats }
}

export async function discover({ preset, days, who, limit = 4, read, now = new Date().toISOString() }) {
  const raw = await read(searchPath(preset, days, now), AbortSignal.timeout(20000))
  return shortlist(raw, who, limit, now)
}
