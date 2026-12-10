/**
 * Captures the app screens the marketing site shows, from the full interactive demo (no sign-in).
 * Each one is the whole 1440 × 900 screen at 2x, saved as WebP in public/marketing/app.
 * After capturing, change APP_SHOT_VERSION in utils/marketing-shots.ts so browsers fetch the new ones.
 *
 * Usage:
 *   npm run build && npm run marketing:screenshots
 * Or against a server that is already running:
 *   MARKETING_SCREENSHOT_BASE_URL=http://localhost:3002 npm run marketing:screenshots
 * Just some screens:
 *   npm run marketing:screenshots -- tradeins
 */
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')
const outDir = path.join(root, 'public/marketing/app')

const VIEWPORT = { width: 1440, height: 900 }
const SCALE = 2
const WEBP_QUALITY = 0.82
const STAFF_PATH = '/demo/dashboard/stores/demo_store_lagos/departments'

/** The screens, each with what must be on screen before it is captured */
const CAPTURES = [
  { file: 'overview', path: '/demo/dashboard', ready: /Good (morning|afternoon|evening)/ },
  { file: 'inventory', path: '/demo/dashboard/inventory', ready: /Categories/ },
  { file: 'sales', path: '/demo/dashboard/receipts', ready: /Sales/ },
  { file: 'customers', path: '/demo/dashboard/customers', ready: /Customers/ },
  {
    file: 'branches',
    path: '/demo/dashboard/multi-store-sync',
    ready: /Move stock between branches/,
    tab: /History/,
  },
  { file: 'team', path: STAFF_PATH, ready: /Departments|Staff/ },
  { file: 'tradeins', path: '/demo/dashboard/buybacks', ready: /Total paid/ },
]

/* Demo chrome that does not belong in a product shot */
const HIDE_CSS = `
  .s-demo-banner, .s-tour, [role="status"], .s-toast, .s-toaster { display: none !important; }
  *, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }
`

async function skipTour(page) {
  const skip = page.locator('.s-tour button', { hasText: /^Skip$/ }).first()
  if (await skip.isVisible().catch(() => false)) await skip.click()
}

async function captureScreen(page, capture) {
  await page.goto(capture.path, { waitUntil: 'load', timeout: 90_000 })
  await skipTour(page)
  const main = page.locator('#main-content').first()
  await main.getByText(capture.ready).filter({ visible: true }).first().waitFor({ timeout: 60_000 })
  if (capture.tab) {
    await main.getByRole('tab', { name: capture.tab }).first().click()
  }
  await page.addStyleTag({ content: HIDE_CSS })
  await page.evaluate(() => window.scrollTo(0, 0))
  // Park the pointer in an empty corner so no row shows a hover state
  await page.mouse.move(VIEWPORT.width - 4, VIEWPORT.height - 4)
  await page.waitForTimeout(1200)
  return page.screenshot({ type: 'png' })
}

/** Chromium encodes WebP from a canvas, so no image tools are needed */
async function toWebp(page, png) {
  const dataUrl = await page.evaluate(
    async ({ src, quality }) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      canvas.getContext('2d').drawImage(img, 0, 0)
      return canvas.toDataURL('image/webp', quality)
    },
    { src: `data:image/png;base64,${png.toString('base64')}`, quality: WEBP_QUALITY }
  )
  return Buffer.from(dataUrl.split(',')[1], 'base64')
}

async function waitForServer(baseUrl, maxMs = 120_000) {
  const started = Date.now()
  while (Date.now() - started < maxMs) {
    try {
      const res = await fetch(baseUrl, { redirect: 'follow' })
      if (res.ok || res.status === 404) return
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`Server not ready at ${baseUrl}`)
}

async function main() {
  const port = Number(process.env.MARKETING_SCREENSHOT_PORT || 3002)
  const baseUrl = (process.env.MARKETING_SCREENSHOT_BASE_URL || `http://127.0.0.1:${port}`).replace(
    /\/$/,
    ''
  )

  let previewProc = null
  if (!process.env.MARKETING_SCREENSHOT_BASE_URL) {
    console.log(`Starting preview on ${baseUrl}…`)
    previewProc = spawn('npx', ['nuxt', 'preview', '--port', String(port)], {
      cwd: root,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: process.env,
    })
  }

  try {
    await waitForServer(baseUrl)
    await mkdir(outDir, { recursive: true })

    const browser = await chromium.launch()
    const context = await browser.newContext({
      baseURL: baseUrl,
      viewport: VIEWPORT,
      deviceScaleFactor: SCALE,
      colorScheme: 'light',
    })
    await context.addInitScript(() => {
      localStorage.setItem('sidebarCollapsed', 'false')
    })
    // Shoot at 3pm today, whatever the real time is: the demo's sample sales are dated relative to
    // now, so an early-morning run would show an empty Today card on the overview.
    const afternoon = new Date()
    afternoon.setHours(15, 0, 0, 0)
    await context.clock.setFixedTime(afternoon)
    const page = await context.newPage()

    // Enter the full demo once; the session lives in this browser context after that
    await page.goto('/demo?start=full', { waitUntil: 'load', timeout: 90_000 })
    await page.waitForURL(/\/demo\/dashboard/, { timeout: 60_000 })

    // `npm run marketing:screenshots -- tradeins sales` captures just those screens
    const only = process.argv.slice(2)
    const wanted = only.length ? CAPTURES.filter((c) => only.includes(c.file)) : CAPTURES

    for (const capture of wanted) {
      const png = await captureScreen(page, capture)
      const webp = await toWebp(page, png)
      const out = path.join(outDir, `${capture.file}.webp`)
      await writeFile(out, webp)
      console.log(
        `  ✓ public/marketing/app/${capture.file}.webp (${Math.round(webp.length / 1024)} KB)`
      )
    }

    await browser.close()
  } finally {
    previewProc?.kill('SIGTERM')
  }
  console.log('Done.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
