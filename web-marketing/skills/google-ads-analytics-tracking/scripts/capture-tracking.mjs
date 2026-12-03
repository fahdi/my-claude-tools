#!/usr/bin/env node
// Capture GA4 and Google Ads hits from a page without sending them.
//
// Usage:
//   node capture-tracking.mjs <url> [--consent "<css selector of accept button>"]
//        [--click "<css selector>"]... [--wait 4000] [--headed]
//
// Set PW_CHROMIUM_PATH to a Chrome or Chromium binary if Playwright's own
// browser download does not match the installed Playwright version.
//
// Every request to GA4 (/g/collect, /mp/collect) and Google Ads
// (googleadservices.com, google.com/ccm, doubleclick.net) is recorded and then
// aborted, so nothing reaches production data. Prints one JSON line per hit
// with the event name and decoded parameters, then a summary.
//
// Needs Playwright: `npm i -D playwright && npx playwright install chromium`
// (run it from a project that has it, or with NODE_PATH pointing at one).

import { chromium } from 'playwright';

const args = process.argv.slice(2);
const url = args.shift();
if (!url) {
  console.error('usage: capture-tracking.mjs <url> [--consent sel] [--click sel]... [--wait ms] [--headed]');
  process.exit(2);
}
const clicks = [];
let consent = null;
let wait = 4000;
let headed = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--consent') consent = args[++i];
  else if (args[i] === '--click') clicks.push(args[++i]);
  else if (args[i] === '--wait') wait = Number(args[++i]);
  else if (args[i] === '--headed') headed = true;
}

const TRACKING = /\/g\/collect|\/mp\/collect|googleadservices\.com|google\.com\/ccm\/|google\.com\/pagead|doubleclick\.net/;
const hits = [];

function decode(reqUrl, body) {
  const out = [];
  const base = Object.fromEntries(new URL(reqUrl).searchParams);
  // GA4 batches several events in one POST body, one per line.
  const lines = body ? body.split(/\r?\n/).filter(Boolean) : [''];
  for (const line of lines) {
    const p = { ...base, ...Object.fromEntries(new URLSearchParams(line)) };
    const params = {};
    for (const [k, v] of Object.entries(p)) {
      if (k.startsWith('ep.') || k.startsWith('epn.')) params[k.replace(/^epn?\./, '')] = v;
      else if (/^pr\d+$/.test(k)) params[k] = v; // items: id~nm~pr~qt~cp~pi~pn
      else if (['cu', 'gcs', 'gcd', 'tid', 'cid', 'sid', '_dbg', 'dl'].includes(k)) params[k] = v;
    }
    const u = new URL(reqUrl);
    out.push({ host: u.host, path: u.pathname, event: p.en || p.label || '(ads hit)', params });
  }
  return out;
}

const browser = await chromium.launch({
  headless: !headed,
  ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
});
const page = await browser.newPage();
await page.route('**/*', async route => {
  const req = route.request();
  if (TRACKING.test(req.url())) {
    for (const h of decode(req.url(), req.postData())) {
      hits.push(h);
      console.log(JSON.stringify(h));
    }
    return route.abort();
  }
  return route.continue();
});

try {
  await page.goto(url, { waitUntil: 'networkidle' });
  if (consent) await page.click(consent).catch(e => console.error('consent click failed:', e.message));
  await page.waitForTimeout(1500);
  for (const sel of clicks) {
    await page.click(sel).catch(e => console.error(`click ${sel} failed:`, e.message));
    await page.waitForTimeout(1500);
  }
  await page.waitForTimeout(wait);
} finally {
  await browser.close();
}

// The Google tag often sends a second copy of each GA4 hit to www.google.com
// (Ads-linked measurement), so count per host: compare GA4 counts on
// *google-analytics.com only.
const counts = {};
for (const h of hits) {
  const k = `${h.host} ${h.event}`;
  counts[k] = (counts[k] || 0) + 1;
}
console.error('\nsummary:\n' + Object.entries(counts).map(([k, n]) => `  ${n}  ${k}`).join('\n'));
