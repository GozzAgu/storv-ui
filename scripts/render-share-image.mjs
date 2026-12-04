/**
 * Renders the 1200 × 630 link-preview image (WhatsApp, LinkedIn, X, Facebook) to
 * public/og/storvv-share.png, in Albert Sans and the logo's blues.
 *
 * Usage: node scripts/render-share-image.mjs
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'public/og/storvv-share.png')

const font = await readFile(
  path.join(
    root,
    'node_modules/@fontsource-variable/albert-sans/files/albert-sans-latin-wght-normal.woff2'
  )
)
const logo = await readFile(path.join(root, 'public/brand/storvv-logo.svg'))

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Albert Sans'; font-weight: 100 900;
  src: url(data:font/woff2;base64,${font.toString('base64')}) format('woff2'); }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; font-family: 'Albert Sans', sans-serif; background: #ffffff;
  color: #0b1220; display: grid; grid-template-columns: 1.15fr 1fr; padding: 64px 72px; gap: 48px; }
.brand { display: flex; align-items: center; gap: 14px; font-size: 40px; font-weight: 700;
  letter-spacing: -0.02em; }
.brand img { width: auto; height: 56px; }
h1 { margin-top: 56px; font-size: 76px; line-height: 1.02; font-weight: 800; letter-spacing: -0.04em; }
h1 span { color: #3d63f2; }
p.line { margin-top: 22px; font-size: 27px; line-height: 1.35; color: #475069; }
.pills { display: flex; gap: 12px; margin-top: 40px; }
.pill { padding: 12px 22px; border-radius: 999px; font-size: 22px; font-weight: 600; }
.pill.blue { background: #3d63f2; color: #fff; }
.pill.line { box-shadow: inset 0 0 0 2px #e3e7ef; color: #0b1220; }
.side { display: grid; align-content: center; gap: 16px; }
.chip { display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 20px 24px; border-radius: 18px; background: #fff; font-size: 22px; font-weight: 600;
  box-shadow: 0 0 0 2px #e3e7ef, 0 10px 24px -18px rgba(11,18,32,.35); }
.chip small { font-size: 18px; font-weight: 600; padding: 6px 12px; border-radius: 999px; }
.ok { background: #dcfce7; color: #15803d; }
.trade { background: #ede9fe; color: #6d28d9; }
.part { background: #ffedd5; color: #c2410c; }
.wa { background: #dcf8c6; color: #1f6b35; }
.chip:nth-child(even) { margin-left: 36px; }
</style></head><body>
<div>
  <div class="brand"><img src="data:image/svg+xml;base64,${logo.toString(
    'base64'
  )}" alt="Storvv"></div>
  <h1>Never lose track<br>of a <span>phone.</span></h1>
  <p class="line">Stock control for phone, laptop and gadget dealers in Nigeria.</p>
  <div class="pills"><span class="pill blue">Free for one store</span><span class="pill line">www.storvv.com</span></div>
</div>
<div class="side">
  <div class="chip">iPhone 13 · 128GB <small class="ok">IMEI saved</small></div>
  <div class="chip">Trade-in: iPhone 11 <small class="trade">−₦180,000</small></div>
  <div class="chip">Part payment <small class="part">₦300,000 of ₦420,000</small></div>
  <div class="chip">Receipt on WhatsApp <small class="wa">Sent ✓✓</small></div>
</div>
</body></html>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html, { waitUntil: 'load' })
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: out, type: 'png' })
await browser.close()
console.log(`✓ ${path.relative(root, out)}`)
