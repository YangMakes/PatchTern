import { parseRef, login, clean, isDate, INTEGER } from './references.js'
const team = new Set(['OWNER', 'COLLABORATOR', 'MEMBER'])
export function role(record, who) {
  const by = String(record?.user?.login || '').toLowerCase()
  if (record?.user?.type === 'Bot' || by.endsWith('[bot]')) return 'bot'
  if (who && by === who) return 'self'
  return team.has(record?.author_association) ? 'team' : 'other'
}

// Ignore quoted terms, examples in code and HTML comments.
export function visible(text) {
  return String(text ?? '')
    .slice(0, 100000)
    .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
    .replace(/^ {0,3}(\x60{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1\s*$|(?![\s\S]))/gm, ' ')
    .replace(/^\s*>.*$/gm, ' ')
    .replace(/\x60[^\x60\n]*\x60/g, ' ')
    .replace(/\r/g, '')
    .replace(/\*\*/g, '')
}

const offerWord =
  /\b(?:bount(?:y|ies)|prizes?|rewards?|award(?:ed|s)?|sponsor(?:ed|ships?)?|pay(?:ment|s)?|cash|stipend|grant)\b|奖金|悬赏|奖励|赏金|元现金|报酬|有偿/i
const provisional =
  /\b(?:propos(?:e[ds]?|al)|requesting|would you|asking for|could you|unconfirmed|unfunded|estimate|no (?:sponsor|funding)|not (?:funded|guaranteed))\b|提议|拟申请|报价|待确认/i
const cancelled =
  /\b(?:bounty|reward|contest|prize).{0,42}\b(?:cancelled|canceled|withdrawn|suspended|paused|no longer available)\b|\b(?:no|without) (?:cash )?(?:prize|reward|bounty)\b|暂停悬赏|悬赏.{0,6}(?:撤销|取消|停止)|无奖金/i
const currency = {
  $: 'USD',
  USD: 'USD',
  EUR: 'EUR',
  '€': 'EUR',
  '£': 'GBP',
  GBP: 'GBP',
  '￥': 'CNY',
  CNY: 'CNY',
  RMB: 'CNY',
  元: 'CNY',
  人民币: 'CNY',
  美元: 'USD',
  AUD: 'AUD',
  CAD: 'CAD',
  '¥': 'JPY/CNY',
}
const pre =
  /(?:\b(USD|CNY|RMB|EUR|GBP|AUD|CAD)\s*\$?|([$￥¥€£]))\s*([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d{0,8})(?:\.(\d{1,2}))?(?!\d|[.,]\d|[a-zA-Z]|\s*(?:k\b|m\b|万|亿|%|\/|\+))\s*(AUD|CAD|USD)?/i
const post =
  /(?<![\d.,])([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d{0,8})(?:\.(\d{1,2}))?\s*(USD|CNY|RMB|EUR|GBP|AUD|CAD|元|人民币|美元)(?![a-z])/i
function money(line) {
  const p = line.match(pre),
    s = !p && line.match(post)
  if (!p && !s) return null
  const [unit, raw, cents] = p ? [p[1] || p[5] || p[2], p[3], p[4]] : [s[3], s[1], s[2]]
  const minor = Number(raw.replaceAll(',', '')) * 100 + Number((cents || '').padEnd(2, '0'))
  const code = currency[unit.toUpperCase()]
  return code && minor > 0 && minor <= 99999999999 ? { currency: code, cents: minor } : null
}

export function readOffer(text, by, anchor = 'body') {
  const lines = visible(text)
    .split('\n')
    .filter((l) => l.trim())
  const heading = lines.slice(0, 4).join(' ')
  const match =
    lines.find((line) => money(line) && offerWord.test(line)) ||
    (offerWord.test(heading) && lines.slice(0, 15).find((line) => money(line)))
  if (!match) return null
  const note = heading + ' ' + match
  if (cancelled.test(note)) return null
  const cash = money(match)
  const pool = /(?:pool|pot\b|shared|split among|total awards|奖金池|总奖金|瓜分)/i.test(note)
  const variable = /\b(?:up to|at most|max(?:imum)?|per)\b|最多|最高|每小时|[–—-]\s*[$￥€£]?\d/i.test(
    match,
  )
  const type =
    by !== 'team' || provisional.test(note)
      ? 'proposal'
      : pool
        ? 'pool'
        : variable
          ? 'variable'
          : 'listed'
  return { ...cash, type, anchor }
}

export function inspectIssue(data, opts) {
  const { ref } = parseRef(opts.ref)
  const who = login(opts.who)
  const by = role(data, who)
  const title = clean(data.title)
  const labels = (data.labels || []).map((l) => (typeof l === 'string' ? l : l.name || ''))
  const body = visible(data.body)
  const text = title + '\n' + body
  const joint = labels.filter((l) => offerWord.test(l))
  const offer = readOffer(joint.join('\n'), 'team') || readOffer(text, by)
  const contest = /challenge|hackathon|competition|game jam|contest|参赛|征集赛|挑战赛/i.test(
    title + ' ' + joint.join(' '),
  )
  const assignment = data.assignees || []
  const mine = assignment.some((p) => p.login?.toLowerCase() === who)
  return {
    ref,
    title,
    kind: data.pull_request ? 'pr' : 'issue',
    state:
      data.pull_request?.merged_at || data.merged_at
        ? 'merged'
        : data.state === 'closed'
          ? 'closed'
          : 'open',
    mine: by === 'self',
    assignment: mine ? 'mine' : assignment.length ? 'other' : 'none',
    contest,
    offer,
    cancelled: by === 'team' && cancelled.test(text),
    requiresClaim:
      /\/claim\b|(?:wait for|get|require)[^\n.]{0,42}(?:assign|approval|confirm)|must be assigned|确认后|先认领/i.test(
        body,
      ),
    submitted: false,
    comments: Number(data.comments) || 0,
    read: 0,
    quiet: 0,
    partial: [],
    signals: [],
    observedAt: opts.now,
  }
}

const weight = { listed: 3, variable: 3, pool: 3, proposal: 1 }
const asks =
  /[?？]|please|kindly|need|could you|would you|can you|action required|feedback|revise|confirm|请|补充|回复|确认|修正|更新/i
const award =
  /\b(?:winner|selected|you won|your (?:project|entry|submission) (?:won|has won|is selected|was selected)|congratulati(?:on|ons))\b|获奖|中奖|入选|领奖/i
const denial =
  /\b(?:not|wasn['’]t|weren['’]t|didn['’]t|never|haven['’]t|unsuccessful|unselected|nor|no)\b|未中|未获|没有|未被|落选/i
const completed =
  /winners? announced|results? (?:are|is) (?:in|out)|submission[s]? (?:are )?closed|获奖名单|结果公示|评审结束/i
const claim =
  /(?:^|\n)\s*\/(?:claim|assign)(?:\s|$)|\b(?:i(?:'m| am)? (?:claim(?:ing)?|working on|taking) (?:this|it)|i would like to (?:work on|claim))\b|(?:申请|我想|已|我要)认领/i
const submit =
  /(?:submission|submitted|my entry|here is my|\/attempt\b|lane\s*[123]|参赛|投稿|已提交|我的作品)/i

function rightUser(text, who) {
  const names = [...text.matchAll(/(?:^|[^\w.+-])@([a-z0-9-]{1,39})(?![\w-])/gi)]
  return names.some((x) => x[1].toLowerCase() === who)
}

function notice(item, event) {
  if (item.signals.some((s) => s.anchor === event.anchor)) return
  item.signals.push(event)
}

export function observe(item, stream, row, who) {
  const by = role(row, login(who))
  const id = String(row.id)
  const at = row.submitted_at || row.created_at
  if (!INTEGER.test(id) || !isDate(at)) {
    if (!item.partial.includes(stream)) item.partial.push(stream)
    return
  }
  const anchor = stream + '-' + id
  const signal = (kind) => notice(item, { kind, by, anchor, at })
  const text = visible(row.body)
  if (stream === 'comment') item.read++
  if (by === 'self') {
    if (item.contest && submit.test(text)) {
      item.submitted = true
      signal('entry')
    } else if (claim.test(text)) signal('applied')
    else if (item.mine && text.trim()) signal('reply')
    return
  }
  const isDirect = rightUser(text, login(who))
  if (stream === 'line' || stream === 'review') {
    if (!item.mine && !isDirect) return
    if (stream === 'line' && text.trim()) signal('inline')
    else if (row.state === 'CHANGES_REQUESTED') signal('changes')
    else if (row.state === 'APPROVED') signal('approved')
    else if (row.state !== 'DISMISSED' && text.trim() && by !== 'bot') signal('review')
    return
  }
  if (by === 'team') {
    const offer = readOffer(text, by, anchor)
    if (offer && (!item.offer || weight[offer.type] >= weight[item.offer.type])) item.offer = offer
    if (cancelled.test(text)) {
      item.cancelled = true
      signal('suspended')
      return
    }
    if (isDirect && award.test(text) && !denial.test(text)) {
      signal('result')
      return
    }
    if (isDirect || (item.mine && asks.test(text))) {
      signal('request')
      return
    }
    if (item.contest && completed.test(text)) {
      signal('news')
      return
    }
  }
  if (isDirect && by !== 'bot') {
    signal('mention')
    return
  }
  if (by === 'other' && !item.contest && !item.mine && claim.test(text)) {
    signal('claim')
    return
  }
  item.quiet++
}

export function candidate(item, event, who) {
  if (item.contest || item.kind !== 'issue' || event.event !== 'cross-referenced') return
  const linked = event.source?.issue
  if (!linked?.pull_request || !INTEGER.test(String(linked.number)) || !isDate(event.created_at)) return
  const { repo, n } = parseRef(item.ref)
  const link = linked.html_url || linked.pull_request.html_url
  if (link?.toLowerCase() !== ('https://github.com/' + repo + '/pull/' + linked.number).toLowerCase())
    return
  const refs = visible(linked.body) + ' ' + linked.title
  const explicit =
    new RegExp('(?:^|[\\s(])#' + n + '(?![0-9])').test(refs) ||
    refs
      .split('github.com/' + repo + '/issues/' + n)
      .slice(1)
      .some((t) => !/^\d/.test(t)) ||
    event.will_close_target === true
  if (!explicit) return
  const by = role(linked, login(who))
  const merged = Boolean(linked.pull_request.merged_at || linked.merged_at)
  if (!merged && linked.state !== 'open') return
  notice(item, {
    kind: merged ? 'landed' : linked.draft ? 'draft' : 'candidate',
    by,
    anchor: 'candidate-' + linked.number,
    at: event.created_at,
  })
}
