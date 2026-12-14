/**
 * The VORTEX API: sign-in and the calculations over the team's data. It serves no web page; the
 * frontend runs elsewhere and calls it through an SSH tunnel. It listens on this machine only, and
 * no request without a session gets any data.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { gzipSync } from 'node:zlib'
import { services as s } from '../calc'
import { setWorld } from '../calc/world'
import { createAccount, openAuth } from './auth'
import { loadWorld } from './load'

const HOME = process.env.VORTEX_HOME ?? join(homedir(), 'vortex')
const DATA = process.env.VORTEX_DATA ?? join(HOME, 'data')
const PORT = Number(process.env.PORT ?? 8787)
const HOST = process.env.HOST ?? '127.0.0.1'
const MAX_BODY = 64 * 1024
/** The browser only ever receives what a screen shows, never the customer base. */
const LIST_LIMIT = 500

if (process.argv.includes('--set-password')) {
  const ask = createInterface({ input: process.stdin, output: process.stdout })
  const username = (await ask.question('User name: ')).trim()
  const password = await ask.question('Password (at least 8 characters; it will be visible): ')
  ask.close()
  if (!username || password.length < 8) {
    console.error('Not changed: a name and at least 8 characters are needed.')
    process.exit(1)
  }
  createAccount(HOME, username, password)
  console.log('Saved. Restart the server.')
  process.exit(0)
}

const started = Date.now()
const { world, reference } = loadWorld(DATA)
setWorld(world)
const auth = openAuth(HOME)
console.log(`data loaded in ${Date.now() - started} ms: ${world.customers.length} customers, ${world.sites.length} sites, ${world.contacts.length} contacts`)
if (reference.placeholders.length) console.log(`TEST RUN: no result files for ${reference.placeholders.join(', ')}`)

type Args = unknown[]
/** Everything a client may call, with the limits applied here rather than trusted to the browser. */
const methods: Record<string, (args: Args) => Promise<unknown>> = {
  'network.getSites': ([filters]) => s.network.getSites((filters ?? {}) as never),
  'network.getRegions': ([level, parent, filters]) => s.network.getRegions(level as never, (parent ?? null) as never, (filters ?? {}) as never),
  'network.getScope': ([scope, filters]) => s.network.getScope(scope as never, (filters ?? {}) as never),
  'network.getIncidents': async () => (await s.network.getIncidents()).filter((i, index) => i.status === 'open' || index < 300),
  'customer.list': async ([scope, filters]) =>
    (await s.customer.list((scope ?? undefined) as never, (filters ?? {}) as never)).slice().sort((a, b) => b.churnProbability - a.churnProbability).slice(0, LIST_LIMIT),
  'customer.getProfile': ([id]) => s.customer.getProfile(String(id)),
  'customer.search': ([query, limit]) => s.customer.search(String(query).slice(0, 80), Math.min(20, Number(limit ?? 8))),
  'churn.getOverview': () => s.churn.getOverview(),
  'typology.getOverview': () => s.typology.getOverview(),
  'typology.listContacts': async () => (await s.typology.listContacts()).slice(-LIST_LIMIT),
  'qoe.getOverview': () => s.qoe.getOverview(),
  'overview.get': () => s.overview.get(),
  'actions.getRecommendations': () => s.actions.getRecommendations(),
  'insights.answer': ([id]) => s.insights.answer(id as never),
  'notifications.list': () => s.notifications.list(),
}

// The data does not change while the server runs, so each answer is computed (and compressed) once.
const cache = new Map<string, string>()
const packed = new Map<string, Buffer>()

const HEADERS = {
  'content-type': 'application/json',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
}
const send = (res: ServerResponse, status: number, body: string, headers: Record<string, string> = {}) => {
  res.writeHead(status, { ...HEADERS, ...headers })
  res.end(body)
}
const fail = (res: ServerResponse, status: number, error: string) => send(res, status, JSON.stringify({ error }))

const bodyOf = async (req: IncomingMessage): Promise<Record<string, unknown>> => {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > MAX_BODY) throw new RangeError('body too large')
  }
  return JSON.parse(text || '{}') as Record<string, unknown>
}

const workflowFile = join(HOME, 'workflow.json')

const handle = async (req: IncomingMessage, res: ServerResponse, path: string) => {
  if (path === '/api/health') return send(res, 200, JSON.stringify({ ok: true }))
  // A page on another site must not be able to post here with the visitor's cookie.
  if (req.method !== 'GET') {
    const origin = req.headers.origin
    if (!String(req.headers['content-type']).startsWith('application/json') || (origin && new URL(origin).host !== req.headers.host)) return fail(res, 403, 'forbidden')
  }
  if (path === '/api/login' && req.method === 'POST') {
    if (auth.locked()) return fail(res, 429, 'too many attempts')
    const { username, password } = await bodyOf(req)
    if (!auth.check(String(username ?? ''), String(password ?? ''))) return fail(res, 401, 'wrong user name or password')
    return send(res, 200, JSON.stringify({ username }), { 'set-cookie': auth.cookie(req.headers['x-forwarded-proto'] === 'https') })
  }
  if (path === '/api/logout' && req.method === 'POST') return send(res, 200, '{}', { 'set-cookie': auth.clear })

  const user = auth.who(req.headers.cookie)
  if (!user) return fail(res, 401, 'sign in first')

  if (path === '/api/session') return send(res, 200, JSON.stringify({ username: user }))
  if (path === '/api/reference') return send(res, 200, JSON.stringify(reference))
  if (path === '/api/workflow') {
    if (req.method === 'GET') return send(res, 200, existsSync(workflowFile) ? readFileSync(workflowFile, 'utf8') : 'null')
    writeFileSync(workflowFile, JSON.stringify(await bodyOf(req)), { mode: 0o600 })
    return send(res, 200, '{}')
  }
  if (path === '/api/rpc' && req.method === 'POST') {
    const { service, method, args } = await bodyOf(req)
    const name = `${String(service)}.${String(method)}`
    if (!Object.hasOwn(methods, name) || !Array.isArray(args)) return fail(res, 404, 'unknown call')
    const key = `${name}${JSON.stringify(args)}`
    let answer = cache.get(key)
    if (answer === undefined) {
      const at = Date.now()
      answer = JSON.stringify((await methods[name](args)) ?? null)
      if (cache.size > 400) {
        cache.clear()
        packed.clear()
      }
      cache.set(key, answer)
      console.log(`${name} ${Date.now() - at} ms ${answer.length} bytes`)
    }
    // An SSH tunnel is slow and these answers compress to a fraction of their size.
    if (!/\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')) || answer.length < 1400) return send(res, 200, answer)
    let zipped = packed.get(key)
    if (!zipped) packed.set(key, (zipped = gzipSync(answer)))
    res.writeHead(200, { ...HEADERS, 'content-encoding': 'gzip' })
    return res.end(zipped)
  }
  return fail(res, 404, 'not found')
}

createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://local').pathname
  Promise.resolve()
    .then(() => (path.startsWith('/api/') ? handle(req, res, path) : fail(res, 404, 'this server is an API; run the frontend separately')))
    .catch((error: unknown) => {
      // Error messages can quote data, so only the kind of error is logged.
      console.error(`${req.method} ${path} failed: ${error instanceof Error ? error.name : 'unknown'}`)
      if (!res.headersSent) fail(res, error instanceof SyntaxError || error instanceof RangeError ? 400 : 500, 'request failed')
    })
}).listen(PORT, HOST, () => console.log(`VORTEX API on http://${HOST}:${PORT}`))
