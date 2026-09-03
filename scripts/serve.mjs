// Serve a production build (dist/) with the headers the FSRS optimizer (E1)
// needs — Cross-Origin-Opener-Policy + Cross-Origin-Embedder-Policy, which make
// the page cross-origin isolated so a shared WebAssembly.Memory is allowed.
//
// This is the "deploy it locally" path: `npm run build && npm run serve`, then
// open it on this machine (http://localhost:4173) or a phone on the same wifi.
//
// Phones: http://<laptop-ip> is not a secure context, so isolation won't kick
// in. Either add certs/cert.pem + certs/key.pem (see vite.config.ts) and this
// server switches to HTTPS, or whitelist the origin under
// chrome://flags/#unsafely-treat-insecure-origin-as-secure on the phone.
//
// Run: npm run serve  [-- --port 5000]

import { createServer as createHttpServer } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { existsSync, readFileSync } from 'node:fs'
import { stat, readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { networkInterfaces } from 'node:os'

const ROOT = fileURLToPath(new URL('../dist', import.meta.url))
const portArg = process.argv.indexOf('--port')
const PORT = Number(
  portArg !== -1 ? process.argv[portArg + 1] : process.env.PORT || 4173,
)

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error('dist/ not found — run `npm run build` first.')
  process.exit(1)
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

async function resolveFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(
    /^(\.\.[/\\])+/,
    '',
  )
  let file = join(ROOT, clean)
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html')
    return (await stat(file)).isFile() ? file : null
  } catch {
    return null
  }
}

async function handler(req, res) {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')

  // Serve the file if it exists, else fall back to index.html (hash routing —
  // deep links still land on /).
  const file =
    (await resolveFile(req.url)) ?? (await resolveFile('/index.html'))
  if (!file) {
    res.writeHead(404)
    res.end('Not found')
    return
  }
  res.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream')
  res.writeHead(200)
  res.end(await readFile(file))
}

const certs =
  existsSync('certs/cert.pem') && existsSync('certs/key.pem')
    ? { cert: readFileSync('certs/cert.pem'), key: readFileSync('certs/key.pem') }
    : null

const server = certs
  ? createHttpsServer(certs, handler)
  : createHttpServer(handler)

server.listen(PORT, '0.0.0.0', () => {
  const scheme = certs ? 'https' : 'http'
  const lan = Object.values(networkInterfaces())
    .flat()
    .find((i) => i && i.family === 'IPv4' && !i.internal)?.address
  console.log(`\n  cross-origin isolated static server\n`)
  console.log(`  local:   ${scheme}://localhost:${PORT}`)
  if (lan) console.log(`  network: ${scheme}://${lan}:${PORT}`)
  if (!certs) {
    console.log(
      `\n  (phones need HTTPS or the insecure-origin flag — see this file's header)`,
    )
  }
  console.log()
})
