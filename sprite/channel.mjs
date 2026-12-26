import { permittedSearch } from '../docs/core/scout.js'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { reader } from '../docs/core/collect.js'

// This command receives only the provider name. The GitHub credential stays at the gateway.
export function connected(output) {
  let record
  try {
    record = JSON.parse(output)
  } catch {
    throw Error('Cannot read connector status.')
  }
  if (record?.match !== 'connected') {
    if (record?.match === 'restricted')
      throw Error('The Sprite cannot use this connector. Check its access policy.')
    throw Error('Connect GitHub to this Sprite with read-only access first.')
  }
  let u
  try {
    u = new URL(record.connector.gateway_base_url)
  } catch {
    throw Error('Missing connector gateway.')
  }
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !(u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === 'sprite.internal'))
  ) {
    throw Error('Expected a connector gateway without embedded credentials.')
  }
  return u.href.replace(/\/$/, '')
}

export async function spriteReader(invoke = promisify(execFile), send = fetch) {
  let result
  try {
    result = await invoke('sprite-env', ['connectors', 'find', 'github'], {
      timeout: 10000,
      maxBuffer: 128 * 1024,
    })
  } catch {
    throw Error('Connector discovery failed. Run in a Sprite with a GitHub connector.')
  }
  return reader(connected(result.stdout), send)
}

// This is a separate local opt-in, never a fallback for a restricted Sprite.
export function ghReader(invoke = promisify(execFile)) {
  return async (path, signal) => {
    if (
      !permittedSearch(path) &&
      (!/^\/repos\/[a-z0-9-]+\/[a-z0-9_.-]+(?:\/(?:issues|pulls)\/[1-9]\d*(?:\/(?:comments|timeline|reviews)\?per_page=100&page=\d+)?)?$/i.test(
        path,
      ) ||
        path.split('/').some((p) => p === '.' || p === '..'))
    )
      throw Error('Unsupported GitHub route.')
    try {
      const { stdout } = await invoke(
        'gh',
        ['api', '--hostname', 'github.com', '--method', 'GET', path],
        {
          signal,
          timeout: 20000,
          maxBuffer: 12 * 1024 * 1024,
        },
      )
      return JSON.parse(stdout)
    } catch {
      throw Error('The GitHub CLI could not read this public source.')
    }
  }
}
