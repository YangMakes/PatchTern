import { parseRef } from './references.js'

// Historical context can live away from the issue. Use only reviewed repository-wide notices.
// Never accept a policy URL or a claim of reopening from a downloaded report.
const advisories = new Map([
  [
    'parse-community/parse-server',
    Object.freeze({
      observed: '2026-12-26',
      status: 'suspension reported',
      url: 'https://github.com/parse-community/Governance/blob/main/BOUNTY.md',
      atReview:
        'https://github.com/parse-community/Governance/blob/4966eb37e56ca4ba19278e0a94e38a568330a673/BOUNTY.md',
    }),
  ],
])
export function advisory(row) {
  const key = parseRef(row.ref).repo.toLowerCase()
  return advisories.get(key) || null
}
