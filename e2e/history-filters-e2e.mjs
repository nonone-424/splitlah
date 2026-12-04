#!/usr/bin/env node
/**
 * Browser interaction test for History filters + month grouping.
 * Isolated synthetic storage, dedicated dev server, single bounded run.
 */
import { chromium } from "playwright";
import { spawn } from "node:child_process";
const ROOT = new URL("..", import.meta.url).pathname;
const BASE = "http://localhost:3823";
const server = spawn("npx", ["next", "dev", "--port", "3823"], { cwd: ROOT, stdio: "ignore", detached: true });
let up = false;
for (let i = 0; i < 50; i++) { await new Promise(r => setTimeout(r, 1000)); try { if ((await fetch(BASE)).ok) { up = true; break; } } catch {} }
if (!up) { server.kill(); console.log("dev server failed"); process.exit(1); }

const failures = [];
const check = (ok, msg) => { console.log(ok ? "✓" : "✗", msg); if (!ok) failures.push(msg); };

const mk = (code, y, mo, d, payer, settled = true, mePaid = true) => ({
  roomCode: code, mode: "equal", title: "",
  items: [{ id: "i1", name: "Nasi lemak", cents: 1000 }],
  members: [
    { id: "me-" + code, name: "Toto", colour: "#2948B8", paid: mePaid, claims: ["i1"] },
    { id: "o-" + code, name: payer, colour: "#9B5130", paid: true, claims: [] },
  ],
  serviceCents: 0, sstCents: 0, roundingCents: 0, receiptTotalCents: 1000,
  createdAt: new Date(y, mo, d).getTime(), settled,
  payer: { name: payer, phone: "", qrDataUrl: "", memberId: "me-" + code },
});
const SEED = {
  AAAAAA01: mk("AAAAAA01", 2026, 11, 1, "Wei Lin"),                     // Dec 2026, Wei Lin, Done
  AAAAAA02: mk("AAAAAA02", 2026, 11, 15, "Aina"),                       // Dec 2026, Aina, Done
  AAAAAA03: mk("AAAAAA03", 2026, 0, 5, "Wei Lin"),                      // Jan 2026
  AAAAAA04: mk("AAAAAA04", 2025, 11, 20, "Wei Lin"),                    // Dec 2025
  BBBBBB01: mk("BBBBBB01", 2025, 11, 25, "Kai", false),                 // Dec 2025, Active
};

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on("pageerror", e => console.log("pageerror:", String(e).slice(0, 140)));
await page.goto(`${BASE}/history`, { waitUntil: "domcontentloaded" });
await page.evaluate(seed => {
  localStorage.clear(); sessionStorage.clear();
  for (const [code, bill] of Object.entries(seed)) {
    localStorage.setItem(`tablesplit.bill-${code}`, JSON.stringify(bill));
    localStorage.setItem(`tablesplit.owner-${code}`, "1");
    localStorage.setItem(`tablesplit.me-${code}`, "me-" + code);
  }
}, SEED);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

// grouping renders month sections newest-first
const groupTitles = await page.locator(".history-group-title").allInnerTexts();
check(JSON.stringify(groupTitles) === JSON.stringify(["December 2026", "January 2026", "December 2025"]), `month groups newest-first (${JSON.stringify(groupTitles)})`);
check(await page.locator(".history-list li").count() === 5, "all 5 records render");

// payer name visible on every record even without custom titles
const payerLines = await page.locator(".history-list li small:has-text('Paid by')").count();
check(payerLines === 5, `each record shows 'Paid by …' (${payerLines})`);

// Filters entry opens the panel with the three selects
check(await page.locator(".history-filters-toggle").count() === 1, "Filters entry visible near Edit");
await page.click(".history-filters-toggle");
await page.waitForTimeout(300);
check(await page.locator(".history-filter-field select").count() === 3, "Year/Month/Paid by selects in panel");

// filter Year=2026 → 3 records, groups become Dec 2026 + Jan 2026
await page.selectOption(".history-filter-field:nth-child(1) select", "2026");
await page.waitForTimeout(400);
check(await page.locator(".history-list li").count() === 3, "Year 2026 → 3 records");
const groups2026 = await page.locator(".history-group-title").allInnerTexts();
check(JSON.stringify(groups2026) === JSON.stringify(["December 2026", "January 2026"]), `year filter keeps months distinct (${JSON.stringify(groups2026)})`);
// collapse the panel — the active-filter summary chip then appears
await page.click(".history-filters-toggle");
await page.waitForTimeout(300);
check((await page.locator(".history-active-filters").innerText()).includes("Year 2026"), "active filter chip shown");
await page.click(".history-filters-toggle"); // reopen for the next steps
await page.waitForTimeout(300);

// combine Month=Dec → 2 records
await page.selectOption(".history-filter-field:nth-child(2) select", "11");
await page.waitForTimeout(400);
check(await page.locator(".history-list li").count() === 2, "Year+Month Dec 2026 → 2 records");

// combine Paid by=Aina → 1 record
await page.selectOption(".history-filter-field:nth-child(3) select", "Aina");
await page.waitForTimeout(400);
check(await page.locator(".history-list li").count() === 1, "Year+Month+Payer → 1 record");
check((await page.locator(".history-list li").first().innerText()).includes("Aina"), "remaining record is Aina's");

// Clear filters → all 5 back (panel is open here)
await page.locator(".history-filters-panel .history-filters-clear").click();
await page.waitForTimeout(400);
check(await page.locator(".history-list li").count() === 5, "Clear filters restores all records");
await page.waitForTimeout(200);
check(await page.locator(".history-active-filters").count() === 0, "active chip cleared");

// no-match state: Year=2025 + Paid by=Aina (no such record). The panel is
// still open from the Clear step.
await page.waitForSelector(".history-filter-field select", { state: "visible", timeout: 5000 });
await page.selectOption(".history-filter-field:nth-child(1) select", "2025");
await page.selectOption(".history-filter-field:nth-child(3) select", "Aina");
await page.waitForTimeout(400);
check(await page.locator("text=No matching bills").count() === 1, "No matching bills for impossible combination");
check(await page.locator("text=No bills yet").count() === 0, "true-empty state not confused with no-match");
await page.click(".history-empty .history-filters-clear");
await page.waitForTimeout(400);
check(await page.locator(".history-list li").count() === 5, "Clear filters from no-match restores list");

// deletion safety: select a row, then change filters so it hides — selection must drop it
await page.click(".history-edit-toggle");
await page.locator(".history-list li .history-select").first().click();
await page.waitForTimeout(200);
check((await page.locator(".history-delete-bar button").innerText()).includes("Delete (1)"), "one row selected");
if (!await page.locator(".history-filters-panel").isVisible()) await page.click(".history-filters-toggle");
await page.waitForSelector(".history-filter-field select", { state: "visible", timeout: 5000 });
await page.selectOption(".history-filter-field:nth-child(1) select", "2025");
await page.waitForTimeout(400);
check((await page.locator(".history-delete-bar button").innerText()).includes("Delete (0)"), "hiding the selected row drops it from selection");
// delete an actually visible row, list updates immediately
await page.locator(".history-list li .history-select").first().click();
await page.locator(".history-delete-bar button").click();
await page.waitForTimeout(300);
await page.locator('.history-delete-confirm button:has-text("Delete")').click();
await page.waitForTimeout(500);
await page.locator(".history-filters-panel .history-filters-clear").click();
await page.waitForTimeout(400);
check(await page.locator(".history-list li").count() === 4, "deleting a filtered record updates the list immediately");
// the deleted one must not be a hidden room: verify which code went
const remainingCodes = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("tablesplit.bill-")).map(k => k.replace("tablesplit.bill-", "")).sort());
check(!remainingCodes.includes("BBBBBB01") && remainingCodes.includes("AAAAAA04") && remainingCodes.includes("AAAAAA01"), `only the visible selected row was deleted (${JSON.stringify(remainingCodes)})`);

// search composes with filters (panel state after Clear is closed)
if (!await page.locator(".history-filters-panel").isVisible()) await page.click(".history-filters-toggle");
await page.waitForSelector(".history-filter-field select", { state: "visible", timeout: 5000 });
await page.selectOption(".history-filter-field:nth-child(1) select", "all");
await page.waitForTimeout(200);
await page.waitForTimeout(300);
await page.fill(".history-search", "Aina");
await page.waitForTimeout(300);
check(await page.locator(".history-list li").count() === 1, "search + no filters → Aina's record only");

// screenshots for review
await page.fill(".history-search", "");
await page.waitForTimeout(400);
await page.screenshot({ path: "e2e/screenshots/history-groups.png", fullPage: true });
if (!await page.locator(".history-filters-panel").isVisible()) await page.click(".history-filters-toggle");
await page.waitForSelector(".history-filter-field select", { state: "visible", timeout: 5000 });
await page.selectOption(".history-filter-field:nth-child(1) select", "2026");
await page.waitForTimeout(400);
await page.screenshot({ path: "e2e/screenshots/history-filters-open.png", fullPage: true });

try {
  console.log(failures.length ? `\nFAILED: ${failures.length}` : "\nALL PASS");
} finally {
  await browser.close().catch(() => {});
  server.kill();
}
process.exit(failures.length ? 1 : 0);
