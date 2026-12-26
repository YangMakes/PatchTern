// A small, auditable nearest-neighbor router. English and Chinese examples train in the tab.
// Financial observations flow from the rule engine, never from a probabilistic prediction.
const examples = {
  priority: [
    'what should I check first',
    'what needs my attention',
    'what should I do next',
    'which thread is most urgent',
    'show the most important item',
    'where do I start',
    'what is the next action',
    'triage my inbox',
    'give me the highest priority task',
    'how is my work going',
    'priorities today',
    'what do you recommend',
    '先看哪个',
    '先做什么',
    '最重要的事',
    '处理顺序',
    '应该做哪个',
    '下一步怎么办',
    '选一条最紧急的',
    '有何进展',
  ],
  money: [
    'amount funded',
    'is this money guaranteed',
    'how much did i earn',
    'what is paid',
    'which prizes are available',
    'what is a proposal',
    'compare offers',
    'is this a real bounty',
    'can I count this as income',
    'which payments are confirmed',
    'how much is the reward worth',
    'verify payment terms',
    'who promised the cash',
    'listed amounts vs prize pool',
    'what is the payout',
    'is it sponsored',
    'show money claims',
    '奖金是多少',
    '收入多少',
    '钱收到了吗',
    '能赚多少钱',
    '报价属实吗',
    '有悬赏金额吗',
    '奖金池',
    '什么项目付费',
    '谁承诺付款',
    '有多少钱到账',
    '酬金核实',
  ],
  attention: [
    'show me reviews',
    'did a maintainer respond',
    'who mentioned me',
    'what needs a reply',
    'any project feedback',
    'did i miss a comment',
    'any new replies',
    'what changes are requested',
    'where is the inline note',
    'what did the reviewer say',
    'did the organizer tag me',
    'what do I need to answer',
    'check pull request comments',
    'my mentions',
    '谁点名了我',
    '有评审意见吗',
    '有回复吗',
    '需要我答复什么',
    '行内反馈',
    '主办方消息',
    '有没有人找我',
    '有没有新评论',
    '有人要求修改吗',
  ],
  overlap: [
    'check duplicate work',
    'open pull requests by others',
    'what should i skip',
    'which issue already has a patch',
    'any prior claim',
    'who else applied',
    'is there competition',
    'another contributor working',
    'has someone started this',
    'can I claim it',
    'avoid doing the same work',
    'who is assigned',
    'find overlaps',
    'why is it on hold',
    'which tasks are taken',
    '哪些任务有人做了',
    '有重复提交吗',
    '有没有人认领',
    '避免撞车',
    '别人已提补丁吗',
    '搁置原因',
    '哪些不要做',
    '竞争情况',
  ],
  noise: [
    'which comments did you filter',
    'how much noise',
    'what is hidden',
    'other submissions filtered',
    'show the quiet threads',
    'how many routine messages',
    'what was muted',
    'show filtered comments',
    'were any comments missed',
    'is the scan complete',
    'coverage gaps',
    'how much did you read',
    'how many comments were checked',
    '静音了多少',
    '过滤了什么',
    '隐藏了几条',
    '哪些通知被折叠',
    '漏读了吗',
    '多少评论',
    '读取完整吗',
    '多少被屏蔽',
  ],
  entry: [
    'did I submit',
    'find my entry',
    'where is my submission',
    'which contests did i enter',
    'show my application',
    'did my work land',
    'my entries and status',
    'have we already entered',
    'is my patch merged',
    'what is pending review',
    'show everything I sent',
    'have I participated',
    'what is still waiting',
    'show my pending work',
    '已经参赛了吗',
    '我的投稿在哪里',
    '我的参赛记录',
    '提交过了吗',
    '哪些还在等待',
    '是否合并',
    '我投了哪些',
  ],
  detail: [
    'tell me more',
    'explain this decision',
    'where is the evidence',
    'show sources',
    'why this verdict',
    'status of this case',
    'why was this selected',
    'inspect this issue',
    'break it down',
    'show the details',
    'give me the source link',
    '查看详情',
    '为什么这样判断',
    '给出证据',
    '详细说明',
    '原始链接',
    '这条的情况',
    '理由是什么',
  ],
}
// In-domain synonyms add a high precision cue when a tiny example set has no lexical match.
const cues = {
  money:
    /[$€£¥￥]\s*\d|\b(?:money|sponsorship|payments?|pay|paid|payouts?|earned|earnings?|paid|pays?|cash|funding|funded|sponsored|prizes?|income|quot(?:e|ed)|amounts?|bount(?:ies|y)|rewards?|fees?|receivable)\b|how much .{0,12}made|收入|到账|付款|酬金|收到钱|奖金|收益|报酬|报价|标价|赏金|多少钱|赚了|奖池/i,
  attention:
    /\b(?:tag(?:s|ged)?|feedback|mentions?|mentioned|replies|reply|responded|reviewers?|inline|comments? from|changes? requested)\b|需要.*回复|回复|答复|点名|评审|审查|审阅|回信|改的地方|找我|联系|修改意见|反馈/i,
  overlap:
    /\b(?:duplicat\w*|overlap\w*|assigned|claim(?:ed|s)?|already (?:has|exists|open)|(?:other|another|competing|prior) (?:patch(?:es)?|pull|contributor(?:s)?)|existing (?:work|patch)|competition|conflict|on hold)\b|撞车|重复|认领|冲突|别人的|已有.*补丁|也在做|接单|分配给|搁置/i,
  noise:
    /\b(?:filtered|filter|hidden|hide|muted|quiet|noise|coverage|gaps|scan(?:ned)?|scans|incomplete|missed|silenced|suppressed)\b|过滤|静音|折叠|漏读|没读|屏蔽|完整|缺页|隐藏|读全/i,
  entry:
    /\b(?:my (?:work|application|patch|contributions?|own)|submit\w*|submission\w*|entries|entry|enter(?:ed)?|pending|merge[ds]?)\b|提交|参赛|投过|投稿|合入|合并|待审|等审核/i,
  priority:
    /\b(?:first|priorit\w*|urgent|next|start|begin|most important|right now|attention)\b|先看|紧急|最急|最重要|优先|先处理|下一步|先做|先去/i,
  detail:
    /\b(?:proof|reasoning|reasons?|sources?|details?|verdict|evidence|explain|link)\b|理由|证据|来源|原文|详细|详情|结论|链接/i,
}
const tokenize = (s) => {
  const map = new Map()
  const add = (k, w = 1) => map.set(k, (map.get(k) || 0) + w)
  for (const token of s.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]+/g) || []) {
    if (/^[a-z0-9]/.test(token)) {
      if (
        /^(a|an|the|i|is|it|to|my|of|do|me|and|for|on|are|was|have|that|what|this|show|tell|which|did|how|any|there|can|about|you|has|we|where|much|in)$/.test(
          token,
        )
      )
        continue
      add('=' + token, 2)
      const word = '^' + token
      for (let i = 0; i < word.length - 2; i++) add(word.slice(i, i + 3))
    } else {
      for (let i = 0; i < token.length; i++) {
        add(token[i], 0.6)
        if (i + 1 < token.length) add(token.slice(i, i + 2), 1.7)
      }
    }
  }
  return map
}
const docs = Object.entries(examples).flatMap(([tag, texts]) => texts.map((s) => [tag, tokenize(s)]))
const freq = new Map()
for (const [, features] of docs) for (const f of features.keys()) freq.set(f, (freq.get(f) || 0) + 1)
function normalize(features) {
  let norm = 0
  for (const [key, val] of features) {
    if (!freq.has(key)) {
      features.delete(key)
      continue
    }
    const v = val * Math.log(1 + docs.length / (freq.get(key) + 1))
    norm += v * v
    features.set(key, v)
  }
  if (norm > 0) for (const [key, val] of features) features.set(key, val / Math.sqrt(norm))
  return features
}
for (const [, features] of docs) normalize(features)

export function intent(query) {
  const raw = query.slice(0, 500)
  const found = Object.entries(cues)
    .filter(([, cue]) => cue.test(raw))
    .map(([tag]) => tag)
  if (found.includes('noise')) return 'noise'
  if (found.includes('overlap')) return 'overlap'
  if (found.includes('money')) return 'money'
  if (found.includes('attention')) return 'attention'
  if (found.includes('entry')) return 'entry'
  if (found.length === 1) return found[0]
  const v = normalize(tokenize(raw))
  const votes = docs
    .map(([tag, vec]) => {
      let score = 0
      for (const [key, val] of v) score += val * (vec.get(key) || 0)
      return { tag, score }
    })
    .sort((a, b) => b.score - a.score)
  const totals = new Map()
  for (const { tag, score } of votes.slice(0, 5)) totals.set(tag, (totals.get(tag) || 0) + score ** 3)
  const best = [...totals].sort((a, b) => b[1] - a[1])[0]
  if (!v.size || votes[0].score < 0.27) return 'unknown'
  return best[0]
}
