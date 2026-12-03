#!/usr/bin/env node
/**
 * Walk the live site and screenshot the interaction upgrades so Toto can see
 * them without touching his phone. Phone-sized viewport, real online backend.
 */
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "https://splitlah.a215445.workers.dev";
const OUT = "/tmp/aa-shots";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();
const shots = [];
const name = async n => { await page.waitForTimeout(400); const p = `${OUT}/${n}.png`; await page.screenshot({ path: p }); shots.push(p); console.log("shot", n); };

// 1. Landing page (home hero + entry buttons)
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(1800); // splash
await name("01-home");

// 2. History empty state (floating receipt icon)
await page.goto(`${BASE}/history`, { waitUntil: "networkidle" });
await name("02-history-empty");

// 3. New table — members page (member rows, remove pills)
await page.goto(`${BASE}/new/table`, { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await name("03-table-members");

// add two members so we can claim / progress later
for (const n of ["Toto", "Amir"]) {
  const input = page.locator("input").first();
  if (await input.count()) {
    await input.fill(n);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    const add = page.getByText(/^Add$/).first();
    if (await add.count()) await add.click().catch(() => {});
    await page.waitForTimeout(300);
  }
}
await name("04-table-members-added");

// continue to receipt review with manual items
const cont = page.getByText(/Continue|Next/i).first();
if (await cont.count()) { await cont.click().catch(() => {}); await page.waitForTimeout(600); await name("05-after-continue"); }

// 4. Manual entry page (press-pop buttons, add items)
await page.goto(`${BASE}/new/manual`, { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await name("06-manual-entry");
// add a couple of items
for (const [n, p] of [["Nasi lemak", "8.50"], ["Teh ais", "2.30"]]) {
  const nm = page.locator("input[type=text], input:not([type])").first();
  const pr = page.locator("input[type=number], input[inputmode=decimal]").first();
  if (await nm.count() && await pr.count()) {
    await nm.fill(n); await pr.fill(p);
    const add = page.getByText(/Add item|Add dish|^Add$/i).first();
    if (await add.count()) { await add.click(); await page.waitForTimeout(400); }
  }
}
await name("07-manual-items");

console.log(JSON.stringify(shots, null, 2));
await browser.close();
