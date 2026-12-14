// End-to-end check of the frontend against an API loaded with made-up files (backend/data/fixtures.py).
// Never point it at real data: it takes screenshots when a folder is given.
// Usage: BASE_URL=http://localhost:4173 API_URL=http://127.0.0.1:8787 VX_PASSWORD=... node scripts/e2e.mjs [screenshots-folder]
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const API = process.env.API_URL ?? 'http://127.0.0.1:8787'
const PASSWORD = process.env.VX_PASSWORD
const OUT = process.argv[2]
if (OUT) mkdirSync(OUT, { recursive: true })
const results = []
const check = async (name, fn) => {
  try {
    await fn()
    results.push(`  ok    ${name}`)
  } catch (error) {
    results.push(`  FAIL  ${name}: ${error.message.split('\n')[0]}`)
  }
}
const expect = (ok, message) => {
  if (!ok) throw new Error(message)
}
const post = (path, body, headers = {}) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })

await check('no data without a session', async () => {
  for (const path of ['/api/session', '/api/reference', '/api/workflow']) expect((await fetch(BASE + path)).status === 401, `${path} answered`)
  expect((await post('/api/rpc', { service: 'overview', method: 'get', args: [] })).status === 401, 'rpc answered')
})
await check('a forged cookie is refused', async () => {
  const forged = `vortex_session=${Buffer.from('vortex').toString('base64url')}.${Date.now() + 100000}.abcdefabcdefabcdefabcdefabcdefabcdefabcdefa`
  expect((await fetch(BASE + '/api/session', { headers: { cookie: forged } })).status === 401, 'accepted')
})
await check('a post from another origin is refused', async () => {
  expect((await post('/api/login', { username: 'vortex', password: PASSWORD }, { origin: 'http://evil.example' })).status === 403, 'accepted')
})
await check('the API serves data only, no files', async () => {
  for (const path of ['/', '/index.html', '/..%2f..%2fauth.json', '/api/..%2f..%2fauth.json']) {
    const response = await fetch(API + path)
    expect(response.status !== 200 && !(await response.text()).includes('"hash"'), `${path} answered ${response.status}`)
  }
})
await check('only listed calls exist, and lists are capped', async () => {
  const login = await post('/api/login', { username: 'vortex', password: PASSWORD })
  expect(login.status === 200, `login ${login.status}`)
  const cookie = login.headers.get('set-cookie')
  expect(/HttpOnly/.test(cookie) && /SameSite=Strict/.test(cookie), 'weak cookie')
  const rpc = async (service, method, args) => post('/api/rpc', { service, method, args }, { cookie: cookie.split(';')[0] })
  expect((await rpc('customer', 'constructor', [])).status === 404, 'unlisted method')
  expect((await rpc('__proto__', 'toString', [])).status === 404, 'prototype method')
  const list = await rpc('customer', 'list', [null, null])
  expect(list.headers.get('cache-control') === 'no-store', 'answer may be cached')
  expect((await list.json()).length === 500, 'customer list not capped')
  expect((await (await rpc('typology', 'listContacts', [])).json()).length <= 500, 'contact list not capped')
})

const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' })
const page = await context.newPage()
page.setDefaultTimeout(10_000)
const errors = []
let expected401 = true
page.on('console', (m) => m.type() === 'error' && !(expected401 && m.text().includes('401')) && errors.push(m.text().slice(0, 220)))
page.on('pageerror', (e) => errors.push(e.message.slice(0, 220)))
const go = async (path) => {
  await page.goto(BASE + path)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(900)
}
const shot = async (name) => OUT && page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
const text = () => page.locator('body').innerText()

await check('the public pages hold no figures and no demo wording', async () => {
  for (const path of ['/', '/login']) {
    await go(path)
    const body = await text()
    expect(!/demo|synthetic|mock/i.test(body), `${path} shows "${body.match(/demo|synthetic|mock/i)?.[0]}"`)
  }
})
await check('a protected page asks to sign in, and a wrong password is refused', async () => {
  await go('/overview')
  expect(new URL(page.url()).pathname === '/login', 'not sent to sign in')
  expect((await page.locator('#email').inputValue()) === '', 'form is pre-filled')
  await page.locator('#email').fill('vortex')
  await page.locator('#password').fill('not-the-password')
  await page.locator('form button[type="submit"]').click()
  await page.getByText('Wrong user name or password.').waitFor()
})
await check('the right password opens the dashboard', async () => {
  await page.locator('#password').fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await page.waitForURL(/\/overview$/)
  await page.getByRole('heading', { name: 'Where it hurts, in 3D' }).waitFor()
  await page.waitForTimeout(2500)
  expected401 = false
  await shot('overview')
})
await check('the dashboard makes no invented claim', async () => {
  const body = await text()
  for (const word of ['Demo data', 'synthetic', 'Network weather', 'Try a repair', 'H+12', 'Download table']) expect(!body.includes(word), `shows "${word}"`)
  expect(body.includes('Hackathon data'), 'data badge missing')
})
for (const [name, path, heading] of [
  ['churn', '/churn', 'Churn Intelligence'], ['typology', '/typology', 'Customer Typology'], ['qoe', '/qoe', 'QoE & Segmentation'],
  ['customers', '/customers', 'Customers'], ['actions', '/actions', 'Action Center'], ['insights', '/insights', 'AI Insights'], ['settings', '/settings', 'Settings'],
]) {
  await check(`${name} page loads from the server`, async () => {
    await go(path)
    await page.getByRole('heading', { name: heading }).first().waitFor()
    await shot(name)
    const body = await text()
    const broken = body.match(/could not be displayed|NaN|undefined|Infinity|t3\.component|playbook\.|reason\.|typology\.code/)
    expect(!broken, `shows ${broken?.[0]}`)
  })
}
await check('customer search finds a token, and its 360 view opens', async () => {
  await go('/customers')
  await page.locator('input[type="search"], input[placeholder]').last().fill('005999')
  await page.getByText('MSI_FIXTURE005999').first().click()
  await page.getByRole('heading', { name: 'MSI_FIXTURE005999' }).waitFor()
  await page.getByText('Likely next contact reason').waitFor()
  await page.getByText(/^Rule tested on the latest contact of/).waitFor()
  await page.waitForTimeout(800)
  await shot('customer360')
  for (const tab of ['Churn', 'Contacts', 'Network', 'Insights', 'Experience']) await page.getByRole('tab', { name: tab }).click()
  await page.getByText(/^Score = /).first().waitFor()
  await shot('breakdown')
  expect(!/NaN|undefined|t3\.component/.test(await text()), 'broken value')
})
await check('the score page shows the components and the formula', async () => {
  await go('/qoe')
  await page.getByRole('heading', { name: 'The formula' }).waitFor()
  await page.getByRole('heading', { name: 'What the score is made of' }).waitFor()
  await page.getByText(/^Score = /).first().waitFor()
})
await check('every suggested question gets an answer', async () => {
  await go('/insights')
  const questions = page.locator('form').locator('xpath=preceding-sibling::div').getByRole('button')
  const count = await questions.count()
  expect(count === 5, `${count} questions`)
  for (let i = 0; i < count; i++) {
    await questions.nth(i).click()
    await page.waitForTimeout(1100)
    const body = await text()
    expect(!/could not be displayed|NaN|undefined|Infinity|t3\.component/.test(body), `question ${i + 1} shows a broken value`)
  }
})
await check('map: drill down to a governorate and a site, with no export', async () => {
  await go('/map/kasserine')
  await page.locator('.maplibregl-canvas').waitFor()
  await page.waitForTimeout(1500)
  await shot('map')
  expect((await page.getByRole('button', { name: /Export/ }).count()) === 0, 'export offered')
  await page.locator('aside[aria-label="Zone inspector"] button:has-text("Z")').first().click()
  await page.waitForURL(/\/map\/kasserine\/.+\/Z/)
  await page.waitForTimeout(800)
  await shot('site')
  expect(!/NaN|undefined/.test(await text()), 'broken value')
})
await check('an action status is kept on the server, not in the browser', async () => {
  await go('/actions')
  await page.getByRole('radiogroup', { name: /^Status of/ }).first().getByRole('radio', { name: 'In progress' }).click()
  await page.waitForTimeout(800)
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))
  expect(!stored.includes('MSI_'), 'a customer token is stored in the browser')
  await go('/actions')
  expect((await page.getByRole('radiogroup', { name: /^Status of/ }).first().getByRole('radio', { name: 'In progress' }).getAttribute('aria-checked')) === 'true', 'status lost on reload')
})
await check('Arabic and light mode load', async () => {
  await page.evaluate(() => localStorage.setItem('vortex-prefs', JSON.stringify({ state: { theme: 'light', language: 'ar' }, version: 0 })))
  await go('/overview')
  await page.waitForTimeout(1500)
  await shot('overview-ar-light')
  await page.evaluate(() => localStorage.setItem('vortex-prefs', JSON.stringify({ state: { theme: 'dark', language: 'en' }, version: 0 })))
})
await check('signing out closes the session on the server', async () => {
  await go('/overview')
  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await page.waitForTimeout(800)
  expected401 = true
  await go('/churn')
  expect(new URL(page.url()).pathname === '/login', 'still open')
})
await check('the service worker stored no data', async () => {
  const cached = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat())
  expect(!cached.some((p) => p.startsWith('/api/')), 'an answer was cached')
})
await check('repeated wrong passwords are locked out', async () => {
  let status = 0
  for (let i = 0; i < 10; i++) status = (await post('/api/login', { username: 'vortex', password: 'guess' })).status
  expect(status === 429, `still ${status}`)
})

await browser.close()
console.log(results.join('\n'))
const unique = [...new Set(errors)]
if (unique.length) console.log(`\nconsole errors:\n${unique.slice(0, 8).join('\n')}`)
const failed = results.filter((r) => r.includes('FAIL')).length
console.log(`\n${results.length - failed}/${results.length} passed, ${unique.length} console error(s)`)
process.exitCode = failed || unique.length ? 1 : 0
