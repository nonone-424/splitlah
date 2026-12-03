#!/usr/bin/env node
/** Room interactions: table progress, claim burst, count-up, paid stamp. */
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "https://splitlah.a215445.workers.dev";
const OUT = "/tmp/aa-shots";
const CODE = process.argv[2] || "ED6C2E3E";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const mk = () => browser.newContext({
  viewport: { width: 393, height: 852 }, deviceScaleFactor: 2,
  isMobile: true, hasTouch: true,
});

// Owner context: stored identity from previous run is in the invite hash we no longer have.
// Simpler: fresh join as two members via /b/CODE join page (needs invite token — try open join).
const page = await (await mk()).newPage();
await page.goto(`${BASE}/b/${CODE}`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/20-join.png` });
console.log("join page URL:", page.url());
console.log(await page.locator("body").innerText().then(t => t.slice(0, 400)));
await browser.close();
