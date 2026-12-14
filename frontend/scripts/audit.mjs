// Accessibility (axe-core), dead-control and extra-viewport audit of the production preview.
// Run it on made-up files only (backend/data/fixtures.py).
// Usage: npm run build && npm run preview, then: VX_PASSWORD=... node scripts/audit.mjs [a11y|controls|viewports]
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium } from 'playwright-core'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const only = process.argv[2]
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

// ROUTES=/map,/qoe narrows a run to the pages being looked at.
const ROUTES = process.env.ROUTES?.split(',') ?? ['/', '/login', '/overview', '/map', '/map/kasserine', '/churn', '/typology', '/qoe', '/customers', '/customers/MSI_FIXTURE005999', '/actions', '/insights', '/settings']

const PUBLIC = ['/', '/login']

const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const problems = []

const open = async ({ theme = 'dark', language = 'en', width = 1440, height = 900, signedIn = true, motion = 'reduce' } = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', acceptDownloads: true, reducedMotion: motion })
  await context.addInitScript(
    ([t, l]) => {
      if (!localStorage.getItem('vortex-prefs')) localStorage.setItem('vortex-prefs', JSON.stringify({ state: { theme: t, language: l }, version: 0 }))
    },
    [theme, language],
  )
  if (signedIn) {
    const login = await context.request.post(`${BASE}/api/login`, { data: { username: process.env.VX_USER ?? 'vortex', password: process.env.VX_PASSWORD } })
    if (!login.ok()) throw new Error(`sign-in failed: ${login.status()}`)
  }
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  return { context, page }
}
const go = async (page, path) => {
  await page.goto(BASE + path)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(900)
}

if (!only || only === 'a11y') {
  const found = new Map()
  for (const setup of [{ theme: 'dark' }, { theme: 'light' }, { theme: 'dark', language: 'ar' }]) {
    for (const route of ROUTES) {
      const { context, page } = await open({ ...setup, signedIn: !PUBLIC.includes(route) })
      await go(page, route)
      // Let pen marks and entrance animations finish before measuring contrast.
      await page.waitForTimeout(1200)
      await page.addScriptTag({ content: axeSource })
      const results = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => ({ target: n.target.join(' '), summary: (n.failureSummary ?? '').split('\n')[1] ?? '' })) })))
      for (const v of results) {
        const entry = found.get(v.id) ?? { impact: v.impact, count: 0, where: new Set(), samples: new Map() }
        entry.count += v.nodes.length
        entry.where.add(`${setup.theme}${setup.language ? '-ar' : ''} ${route}`)
        for (const n of v.nodes) if (entry.samples.size < 6) entry.samples.set(n.target.replace(/:nth-child\(\d+\)/g, '').slice(0, 90), n.summary.trim().slice(0, 130))
        found.set(v.id, entry)
      }
      await context.close()
    }
  }
  console.log(`accessibility: ${found.size} rule(s) violated`)
  for (const [id, e] of found) {
    console.log(`\n[${e.impact}] ${id}: ${e.count} node(s) on ${e.where.size} view(s), e.g. ${[...e.where].slice(0, 3).join(' | ')}`)
    for (const [target, summary] of e.samples) console.log(`    ${target}\n        ${summary}`)
  }
  if (found.size) problems.push('accessibility')
}

if (!only || only === 'controls') {
  // Click every visible button once from a fresh page and require an observable effect.
  const dead = []
  let total = 0
  for (const route of ROUTES) {
    const { context, page } = await open({ signedIn: !PUBLIC.includes(route) })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
    await go(page, route)
    const selector = 'main button:visible, header button:visible, aside button:visible, footer button:visible'
    // List the buttons once, then reload only for one representative of each family.
    const infos = await page.locator(selector).evaluateAll((elements) =>
      elements.map((el) => ({
        // A marker lying outside the visible map is reached by panning, not by clicking where it is.
        offMap: (() => {
          const map = el.closest('.maplibregl-map')
          if (!map) return false
          const frame = map.getBoundingClientRect()
          const box = el.getBoundingClientRect()
          const x = box.x + box.width / 2
          const y = box.y + box.height / 2
          return x < frame.left || x > frame.right || y < frame.top || y > frame.bottom
        })(),
        // Keyboard-only controls are checked by the interaction script.
        hidden: el.classList.contains('sr-only'),
        name: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
        disabled: el.disabled,
        // Already-selected options legitimately change nothing.
        selected: el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-selected') === 'true' || (el.getAttribute('aria-pressed') === 'true' && !!el.closest('nav')),
      })),
    )
    const seen = new Set()
    const picks = []
    infos.forEach((info, i) => {
      const family = info.name.replace(/\d+([.,]\d+)?/g, '#').replace(/^(Kasserine|Sidi Bouzid|Béja|Kairouan|Jendouba|Tunisia).*/, 'weather cell')
      if (info.offMap || info.hidden || info.disabled || info.selected || seen.has(family)) return
      seen.add(family)
      picks.push({ i, ...info })
    })
    for (const info of picks) {
      // Start every click from the same state: saved preferences would otherwise carry over.
      await page.evaluate(() => localStorage.clear())
      await go(page, route)
      const names = await page.locator(selector).evaluateAll((elements) => elements.map((el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50)))
      const index = names[info.i] === info.name ? info.i : names.indexOf(info.name)
      if (index < 0) {
        dead.push(`${route}: "${info.name}" was not on the page when revisited`)
        continue
      }
      const button = page.locator(selector).nth(index)
      total++
      const snapshot = () =>
        page.evaluate(() => `${location.href}|${document.documentElement.className}|${document.documentElement.lang}|${document.body.innerHTML.length}|${document.querySelectorAll('[aria-pressed=true],[aria-checked=true],[aria-selected=true],[aria-expanded=true],[data-state=open]').length}|${document.activeElement?.tagName}${document.activeElement?.id}|${Math.round(scrollY)}|${!!document.fullscreenElement}`)
      const before = await snapshot()
      let downloaded = false
      const onDownload = () => (downloaded = true)
      page.on('download', onDownload)
      try {
        await button.click({ timeout: 3000 })
      } catch (error) {
        const why = error.message.split('\n').find((l) => /intercepts|not stable|not visible|not enabled|outside of the viewport|detached/.test(l)) ?? error.message.split('\n')[0]
        dead.push(`${route}: "${info.name}" could not be clicked (${why.trim().slice(0, 200)})`)
        page.off('download', onDownload)
        continue
      }
      await page.waitForTimeout(550)
      page.off('download', onDownload)
      if (!downloaded && (await snapshot()) === before) dead.push(`${route}: "${info.name}" had no visible effect`)
    }
    await context.close()
  }
  console.log(`\ncontrols: ${total} distinct buttons clicked, ${dead.length} without effect`)
  for (const d of dead) console.log(`    ${d}`)
  if (dead.length) problems.push('controls')
}

if (!only || only === 'viewports') {
  const bad = []
  for (const [width, height] of [[320, 640], [844, 390], [1920, 1080]]) {
    for (const route of ROUTES) {
      const { context, page } = await open({ width, height, signedIn: !PUBLIC.includes(route) })
      await go(page, route)
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (extra > 1) bad.push(`${width}x${height} ${route}: ${extra}px horizontal overflow`)
      await context.close()
    }
  }
  console.log(`\nextra viewports (320, landscape phone, 1920): ${bad.length} overflow(s)`)
  for (const b of bad) console.log(`    ${b}`)
  if (bad.length) problems.push('viewports')
}

await browser.close()
process.exitCode = problems.length ? 1 : 0
