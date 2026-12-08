import { createServer, request } from 'node:http'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const functions = ['delete-account', 'assistant-intent']
const children = functions.map((name, index) => spawn('npm', [
  'exec', '--yes', '--package=deno@2.9.6', '--', 'deno', 'run', '--node-modules-dir=none',
  '--allow-read=supabase/functions', '--allow-env', '--allow-net=127.0.0.1',
  'scripts/cloud-edge.mjs', String(54328 + index), pathToFileURL(resolve('supabase/functions', name, 'index.ts')).href,
], { stdio: 'inherit', env: process.env }))

function stop(signal) {
  for (const child of children) child.kill(signal)
}
process.on('SIGINT', () => { stop('SIGINT'); process.exit(0) })
process.on('SIGTERM', () => { stop('SIGTERM'); process.exit(0) })
const routes = [
  ['/auth/v1', 54325, ''], ['/rest/v1', 54326, ''], ['/storage/v1', 54327, '/storage/v1'],
  ['/functions/v1/delete-account', 54328, ''], ['/functions/v1/assistant-intent', 54329, ''],
]
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type, prefer, x-upsert, range, range-unit, x-supabase-api-version, accept-profile, content-profile',
  'access-control-expose-headers': 'content-range, location, etag',
}
createServer((incoming, outgoing) => {
  if (incoming.method === 'OPTIONS') {
    outgoing.writeHead(204, cors).end()
    return
  }
  const route = routes.find(([path]) => incoming.url === path || incoming.url.startsWith(path + '/'))
  if (!route) { outgoing.writeHead(404, cors).end(); return }
  const [prefix, port, forwardedPrefix] = route
  const upstream = request({ host: '127.0.0.1', port, path: incoming.url.slice(prefix.length) || '/',
    method: incoming.method, headers: { ...incoming.headers,
      'x-forwarded-host': incoming.headers.host, 'x-forwarded-proto': 'http', 'x-forwarded-prefix': forwardedPrefix,
    } }, response => {
    outgoing.writeHead(response.statusCode, { ...response.headers, ...cors })
    response.pipe(outgoing)
  })
  upstream.on('error', () => outgoing.writeHead(502, cors).end())
  incoming.pipe(upstream)
}).listen(54321, '127.0.0.1', () => console.log('GigWorker local API listening on port 54321'))
