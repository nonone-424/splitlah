#!/usr/bin/env node
/** Deep flow: manual bill -> payer -> room -> claim -> settle, with shots. */
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "https://splitlah.a215445.workers.dev";
const OUT = "/tmp/aa-shots";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 393, height: 852 }, deviceScaleFactor: 2,
  isMobile: true, hasTouch: true,
});
const page = await context.newPage();
const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${n}.png` }); console.log("shot", n); };
const clickText = async (re) => {
  const el = page.getByText(re).first();
  if (await el.count()) { await el.click().catch(e => console.log("click fail", re, e.message)); return true; }
  console.log("not found:", re); return false;
};

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(1800);

// Enter manually
await clickText(/Enter manually/i);
await page.waitForTimeout(800);

// Fill item form if present
const fill = async (sel, v) => { const el = page.locator(sel).first(); if (await el.count()) { await el.fill(v); return true; } return false; };
const nameFld = page.locator("input").nth(0);
const priceFld = page.locator("input").nth(1);
console.log("inputs:", await page.locator("input").count());
await shot("10-manual-form");
await nameFld.fill("Nasi lemak");
const priceSel = 'input[type="number"], input[inputmode="decimal"], input[inputmode*="decimal"]';
if (await page.locator(priceSel).count()) await page.locator(priceSel).first().fill("8.50");
else await priceFld.fill("8.50");
if (!(await clickText(/Add item|Add dish|^Add$/i))) { await page.keyboard.press("Enter"); }
await page.waitForTimeout(500);
await fill('input:not([type="number"])', "Teh ais") || nameFld.fill("Teh ais");
const p2 = page.locator(priceSel).first();
if (await p2.count()) { await p2.fill("2.30"); }
if (!(await clickText(/Add item|Add dish|^Add$/i))) { await page.keyboard.press("Enter"); }
await page.waitForTimeout(500);
await shot("11-manual-items-added");

// Continue
if (!(await clickText(/Continue/i))) await clickText(/Next|Review/i);
await page.waitForTimeout(900);
await shot("12-review");

// Charges page / continue
await clickText(/Continue/i);
await page.waitForTimeout(900);
await shot("13-after-review");

// payer page
await fill("input", "Toto");
await shot("14-payer");
await clickText(/Create room|Create table|Open the table|Continue/i);
await page.waitForTimeout(1500);
await shot("15-after-create");

console.log("URL now:", page.url());
await browser.close();
