import { open, readFile, rename, unlink, stat, link } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { login } from '../docs/core/references.js'
import { decode, packet } from '../docs/core/import.js'
import { compare } from '../docs/core/decision.js'

export async function readJson(file) {
  if ((await stat(file)).size > 4 * 1024 * 1024) throw Error('Input exceeds four MiB.')
  let value
  try {
    value = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    throw Error('Cannot decode the JSON file.')
  }
  return value
}

export async function atomic(file, data, { replace = false } = {}) {
  const tmp = join(dirname(file), '.patchtern-' + randomUUID() + '.tmp')
  const fd = await open(tmp, 'wx', 0o600)
  try {
    try {
      await fd.writeFile(JSON.stringify(data, null, 2) + '\n', 'utf8')
      await fd.sync()
    } finally {
      await fd.close()
    }
    if (replace) await rename(tmp, file)
    else await link(tmp, file)
  } finally {
    await unlink(tmp).catch(() => {})
  }
}

export async function commit(file, who, rows) {
  let lock
  try {
    lock = await open(file + '.lock', 'wx', 0o600)
  } catch {
    throw Error('Cannot lock this desk. Check the path and any running scan.')
  }
  try {
    const key = login(who)
    let prior = []
    try {
      const saved = await readJson(file)
      if (saved.format !== 'patchtern-ledger/1' || saved.handle !== key)
        throw Error('The existing file belongs to another desk.')
      prior = decode(saved.report).items
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    const index = new Map(prior.map((r) => [r.ref.toLowerCase(), r]))
    const delta = rows.map((row) => {
      const old = index.get(row.ref.toLowerCase())
      if (old && Date.parse(row.observedAt) < Date.parse(old.observedAt))
        throw Error('An older observation cannot replace newer evidence.')
      const change = compare(old, row)
      // Keep the last full observation as a baseline if a rescan lost a page.
      if (!old || !row.partial.length || old.partial.length) index.set(row.ref.toLowerCase(), row)
      return { ref: row.ref, ...change }
    })
    if (index.size > 40) throw Error('Desk limit is 40 threads. Use a new state file.')
    await atomic(
      file,
      { format: 'patchtern-ledger/1', handle: key, report: packet([...index.values()]) },
      { replace: true },
    )
    return delta
  } finally {
    await lock.close()
    await unlink(file + '.lock')
  }
}
