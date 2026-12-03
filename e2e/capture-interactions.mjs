#!/usr/bin/env node
/** v2: navigate via in-app links only (static export 404s on deep direct nav). */
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "https://splitlah.a215445.workers.dev";
const OUT = "/tmp/aa-shots";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({
  viewport: { width: 393, height: 852 }, deviceScaleFactor: 2,
  isMobile: true, hasTouch: true,
});
const page = await ctx.newPage();
const shot = async (n, wait = 350) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${OUT}/${n}.png` }); console.log("shot", n); };
const clickButton = async re => {
  const el = page.getByRole("button", { name: re }).first();
  if (await el.count()) { await el.click().catch(() => {}); return; }
  const t = page.getByText(re).first();
  if (await t.count()) await t.click().catch(() => {});
};

await page.goto(`${BASE}/new/manual`, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.locator("input").nth(0).fill("Mamak supper");
await page.locator('input[inputmode="decimal"], input[type="number"]').first().fill("36.00");
await page.getByRole("button", { name: /Continue/i }).first().click();
await page.waitForTimeout(800);
await page.locator('input[autocomplete="name"]').fill("Toto");
await page.locator('input[autocomplete="tel"]').fill("0102230188");
await page.getByRole("button", { name: /Create room/i }).first().click();
await page.waitForTimeout(1500);
const code = await page.locator(".invitation-code").innerText();
console.log("code:", code);

// Into claim page: owner must join own table first — go through invite "View table progress"->table, or直接 memberUrl. Use invite page link "My share of the bill" lands on /share; dishes 需要从 share 页返回链接进入（未结算时 backHref=dishes）。
await page.getByText(/My share of the bill/i).first().click();
await page.waitForTimeout(1000);
console.log("url after share click:", page.url());
// share page back link goes to dishes when not settled
const back = page.locator("a.bill-back, .bill-navigation a, header a").first();
if (await back.count()) { await back.click().catch(e => console.log("back fail", e.message)); await page.waitForTimeout(900); }
console.log("url after back:", page.url());
await shot("30-dishes-initial", 600);

// Claim item: capture burst mid-animation (item rows may need a member id; click any label)
const claimRow = page.locator(".claim-item").first();
if (await claimRow.count()) {
  await claimRow.click();
  await page.screenshot({ path: `${OUT}/31-claim-burst.png` });
  console.log("shot 31-claim-burst");
  await page.waitForTimeout(800);
  await shot("32-claim-landed", 400);
} else {
  console.log("no claim rows on this page — dumping text:");
  console.log((await page.locator("body").innerText()).slice(0, 600));
}
await browser.close();
console.log("done");
