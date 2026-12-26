import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const types = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
}
const root = fileURLToPath(new URL('../docs/', import.meta.url))
export function serve(port = 0) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1')
      const raw = decodeURIComponent(url.pathname)
      let path = raw.replace(/^\/PatchTern\//, '/').slice(1)
      if (!path || path.endsWith('/')) path += 'index.html'
      const file = resolve(root, path),
        type = types[extname(file)]
      if (!['GET', 'HEAD'].includes(req.method) || !type || !file.startsWith(resolve(root) + sep))
        throw Error()
      const body = await readFile(file)
      res.writeHead(200, {
        'Content-Type': type,
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(req.method === 'HEAD' ? null : body)
    } catch {
      res.writeHead(404)
      res.end('Not found')
    }
  })
  return new Promise((done, fail) => {
    server.once('error', fail)
    server.listen(port, '127.0.0.1', () =>
      done({ server, base: 'http://127.0.0.1:' + server.address().port + '/PatchTern' }),
    )
  })
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { base } = await serve(Number(process.argv[2] || 8484))
  console.log(base + '/')
}
