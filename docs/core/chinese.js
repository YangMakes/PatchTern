import { advisory } from './program.js'
import { amountText } from './references.js'
import { classify } from './decision.js'

const offerNames = {
  listed: '项目标价',
  variable: '浮动金额',
  pool: '共享奖池',
  proposal: '未经确认的报价',
}
const actions = {
  'Check the funding pause': '项目方在单独公告中暂停了悬赏。请核对最新政策，确认恢复后再开始。',
  'Check the result': '请查看项目方提到你的结果公告，提及账号还不能证明获奖。',
  'Read the project reply': '项目方给了反馈，打开原文核对具体要求。',
  'Check a direct mention': '有其他贡献者提到你，需另行确认其是否有权承诺报酬。',
  'Check the payout steps': '你的补丁已合并。核对参赛条件，保留合并记录并另行确认付款。',
  'Leave this one closed': '原帖已关闭，动手前先确认有没有新的任务。',
  'Inspect the requested changes': '有人要求修改，请在当前版本核查具体意见。',
  'Check an inline review': '有针对代码行的评审意见，请打开原文确认是否已经处理。',
  'Read the review': '请查看与你的贡献有关的评审。',
  'Recheck the program': '奖励可能已暂停或撤销，先确认项目方是否恢复。',
  'Read the organizer update': '活动方更新了截止时间或评选结果，请核对原文。',
  'Evidence is incomplete': '部分来源读取不全。请重新扫描或打开原帖。',
  'Approval received': '已看到评审认可，补丁仍在等待合并。',
  'Waiting for review': '你的补丁仍未关闭，目前未发现新的明确要求。',
  'Entry located': '找到你发出的参赛记录，是否有效还需主办方确认。',
  'Your patch is linked': '已有你提交的关联补丁。',
  'Check the existing patch': '已有他人的关联补丁，先比较涉及范围并确认是否还需要开发。',
  'Another contributor is assigned': '任务已指派给他人，先确认是否重新开放。',
  'Confirm your assignment terms': '已指派给你，请核对范围、时限和报酬。',
  'Claim sent': '已看到你的认领请求，请核对维护者是否同意。',
  'Check for overlapping work': '有人表达兴趣或提出草稿，请确认分工。',
  'Confirm the quote': '报价尚未核实，请向项目方确认预算和验收要求。',
  'Check the claim rules': '项目有认领或审批流程，请先核对。',
  'Read the award terms': '请核对资格、适用期限、付款方式和验收标准。',
  'Find the funding terms': '暂未查到可靠金额，开工前先确认酬金和任务范围。',
}
const summaryOf = (row) => row.ref + ' · ' + (actions[classify(row).headline] || '请核实原始记录。')

export function chinese(tag, hits, stats, point) {
  const top = hits[0]
  const lines = hits.slice(0, 6)
  let result
  switch (tag) {
    case 'priority':
      result = top ? summaryOf(top) : '请先载入公开讨论。'
      break
    case 'attention':
      result = top
        ? '有 ' + stats.attention + ' 条需要查看。先看 ' + summaryOf(top)
        : '在已读记录中没有找到需要直接回复的内容。'
      break
    case 'money':
      result =
        '尚未核实任何到账记录。\n' +
        (hits.length
          ? lines
              .map(
                (row) =>
                  row.ref +
                  ' → ' +
                  (row.offer
                    ? offerNames[row.offer.type] +
                      ' ' +
                      amountText(row.offer) +
                      (advisory(row) ? '（有暂停公告，需复查）' : '')
                    : '无公开报价'),
              )
              .join('\n')
          : '这些记录没有明确报价。') +
        '\n共享奖池、项目标价和个人提议各自列出。'
      break
    case 'overlap':
      result = top
        ? '有 ' + hits.length + ' 条可能重复。\n' + lines.map(summaryOf).join('\n')
        : '暂未发现他人获指派、明确认领或同仓库的关联补丁。仍需向维护者核实。'
      break
    case 'noise':
      result =
        '读取 ' +
        stats.read +
        ' 条讨论评论，其中 ' +
        stats.quiet +
        ' 条未列入待办。保留了投稿和直接反馈。行内评审另计，订阅设置没有变化。'
      break
    case 'entry':
      result = top ? lines.map(summaryOf).join('\n') : '在所选记录里未找到该账号的投稿或补丁。'
      break
    case 'detail':
      result = point ? summaryOf(point) : '请先选择一条记录。'
      break
    default:
      return '可以问我哪些需要回复、哪些已经投稿、哪些补丁可能重复、过滤了多少评论，或各项目标价多少。'
  }
  if (stats.incomplete) result += '\n有 ' + stats.incomplete + ' 条记录未读完整。'
  return result
}
