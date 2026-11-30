import fs from 'node:fs'
import https from 'node:https'
import http from 'node:http'
import path from 'node:path'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'

import httpProxy from 'http-proxy'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')
const CERTS = path.join(ROOT, 'certs')
const PORT = Number(process.env.HTTPS_PORT || 8443)
const HTTP_PORT = Number(process.env.HTTP_PORT || 8081)
const API_TARGET = process.env.API_TARGET || 'http://127.0.0.1:8000'
const S3_TARGET = process.env.S3_TARGET || 'http://127.0.0.1:9000'

const keyFile = process.env.HTTPS_KEY || path.join(CERTS, 'laptop-key.pem')
const certFile = process.env.HTTPS_CERT || path.join(CERTS, 'laptop.pem')

if (!fs.existsSync(DIST)) {
  console.error('Нет папки dist. Сначала выполните: npm run build')
  process.exit(1)
}
if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) {
  console.error(`Нет сертификатов.\n  ${keyFile}\n  ${certFile}\nСначала выполните: npm run cert`)
  process.exit(1)
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

const proxy = httpProxy.createProxyServer({ changeOrigin: true, xfwd: true })
proxy.on('error', (error, _req, res) => {
  console.error('Proxy error:', error.message)
  if (!res.headersSent) {
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`Прокси не смог подключиться: ${error.message}`)
  }
})

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase()
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' }
  if (path.basename(filePath) === 'sw.js') {
    headers['Cache-Control'] = 'no-cache'
  } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
    headers['Cache-Control'] = 'public, max-age=31536000, immutable'
  }
  res.writeHead(200, headers)
  fs.createReadStream(filePath).pipe(res)
}

function serveStatic(req, res) {
  const url = new URL(req.url, 'https://localhost')
  let pathname
  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    res.writeHead(400).end('Bad request')
    return
  }

  let filePath = path.join(DIST, pathname)
  const relative = path.relative(DIST, filePath)
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    res.writeHead(403).end('Forbidden')
    return
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html')
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    sendFile(res, filePath)
    return
  }
  // SPA-маршруты без расширения отдают index.html.
  if (!path.extname(pathname)) {
    sendFile(res, path.join(DIST, 'index.html'))
    return
  }
  res.writeHead(404).end('Not found')
}

const server = https.createServer(
  { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) },
  (req, res) => {
    const url = new URL(req.url, 'https://localhost')
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return proxy.web(req, res, { target: API_TARGET })
    }
    if (url.pathname.startsWith('/static/uploads/')) {
      return proxy.web(req, res, { target: API_TARGET })
    }
    if (url.pathname.startsWith('/s3/')) {
      req.url = url.pathname.replace(/^\/s3/, '') + url.search
      return proxy.web(req, res, { target: S3_TARGET })
    }
    return serveStatic(req, res)
  },
)

// HTTP → HTTPS, чтобы телефон не открывал приложение по http.
http
  .createServer((req, res) => {
    const host = (req.headers.host || '').split(':')[0]
    res.writeHead(301, { Location: `https://${host}:${PORT}${req.url}` })
    res.end()
  })
  .listen(HTTP_PORT, '0.0.0.0')

server.listen(PORT, '0.0.0.0', () => {
  const addresses = []
  for (const list of Object.values(networkInterfaces())) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) addresses.push(iface.address)
    }
  }
  console.log(`HTTPS-сервер: https://localhost:${PORT}`)
  for (const address of addresses) console.log(`  для телефона: https://${address}:${PORT}`)
  console.log(`HTTP ${HTTP_PORT} → HTTPS ${PORT}`)
  console.log(`API: ${API_TARGET}, S3: ${S3_TARGET}`)
})
