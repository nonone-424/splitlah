#!/usr/bin/env node
/**
 * Acceptance test against the LIVE deployed page (no code changes).
 * Isolated temp browser context; synthetic bills injected into that context's
 * localStorage only. No real rooms, payments, or user data touched.
 */
import { chromium } from "playwright";

const BASE = "https://splitlah.a215445.workers.dev";
const failures = [];
const check = (ok, msg) => { console.log(ok ? "✓" : "✗", msg); if (!ok) failures.push(msg); };
const rows = [];

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });

const mk = (code, y, mo, d, payer, settled = true, mePaid = true, title = "", cents = 1000) => ({
  roomCode: code, mode: "equal", title,
  items: [{ id: "i1", name: "Nasi lemak", cents }],
  members: [
    { id: "me-" + code, name: "Test Toto", colour: "#2948B8", paid: mePaid, claims: ["i1"] },
    { id: "o-" + code, name: payer, colour: "#9B5130", paid: true, claims: [] },
  ],
  serviceCents: 0, sstCents: 0, roundingCents: 0, receiptTotalCents: cents,
  createdAt: new Date(y, mo, d).getTime(), settled,
  payer: { name: payer, phone: "", qrDataUrl: "", memberId: "me-" + code },
});

// 8 synthetic bills: 2025/2026, cross-year same month, 3 payers, all states,
// varied amounts and two custom titles.
const SEED = {
  HIST0001: mk("HIST0001", 2026, 11, 1, "Test Aina", true, true, "", 2450),
  HIST0002: mk("HIST0002", 2026, 11, 15, "Test Kai", true, true, "Christmas dinner", 8800),
  HIST0003: mk("HIST0003", 2026, 0, 5, "Test Aina", true, true, "", 1500),
  HIST0004: mk("HIST0004", 2025, 11, 20, "Test Toto", true, true, "", 4200),
  HIST0005: mk("HIST0005", 2025, 11, 25, "Test Kai", false, false, "", 3100),   // Active
  HIST0006: mk("HIST0006", 2025, 6, 10, "Test Toto", true, false, "", 2600),    // Pending (someone owes)
  HIST0007: mk("HIST0007", 2026, 5, 30, "Test Kai", true, true, "Team lunch", 1990),
  HIST0008: mk("HIST0008", 2025, 3, 2, "Test Aina", true, true, "", 5750),
};

const page = await ctx.newPage();
await page.goto(`${BASE}/history`, { waitUntil: "domcontentloaded", timeout: 30000 });
await page.evaluate(seed => {
  localStorage.clear(); sessionStorage.clear();
  for (const [code, bill] of Object.entries(seed)) {
    localStorage.setItem(`tablesplit.bill-${code}`, JSON.stringify(bill));
    localStorage.setItem(`tablesplit.owner-${code}`, "1");
    localStorage.setItem(`tablesplit.me-${code}`, "me-" + code);
    localStorage.setItem(`tablesplit.shared.${code}`, "d".repeat(48));
    localStorage.setItem(`tablesplit.shared.${code}.identity`, "1".repeat(48));
    localStorage.setItem(`tablesplit.shared.${code}.origin`, "https://splitlah.a215445.workers.dev");
  }
}, SEED);
await page.reload({ waitUntil: "networkidle", timeout: 45000 });
await page.waitForTimeout(1200);

// 1) grouping newest-first + all 8 records
const groupTitles = await page.locator(".history-group-title").allInnerTexts();
check(JSON.stringify(groupTitles) === JSON.stringify(["December 2026", "June 2026", "January 2026", "December 2025", "July 2025", "April 2025"]),
  `groups newest-first (${JSON.stringify(groupTitles)})`);
let count = await page.locator(".history-list li").count();
check(count === 8, `all 8 records render (got ${count})`);

// 2) Year filter: 2026 → HIST0001-3 + 0007 = 4
await page.click(".history-filters-toggle");
await page.selectOption(".history-filter-field:nth-child(1) select", "2026");
await page.waitForTimeout(500);
count = await page.locator(".history-list li").count();
check(count === 4, `Year=2026 → expected 4, got ${count}`);

// 3) Year 2026 + Month Dec → HIST0001+0002 = 2
await page.selectOption(".history-filter-field:nth-child(2) select", "11");
await page.waitForTimeout(500);
count = await page.locator(".history-list li").count();
check(count === 2, `2026+Dec → expected 2, got ${count}`);

// 4) + Paid by Test Aina → HIST0001 only = 1
await page.selectOption(".history-filter-field:nth-child(3) select", "Test Aina");
await page.waitForTimeout(500);
count = await page.locator(".history-list li").count();
check(count === 1, `2026+Dec+Test Aina → expected 1, got ${count}`);
check((await page.locator(".history-list li").first().innerText()).includes("Christmas dinner") === false, "the remaining record is HIST0001 (untitled)");

// 5) status + search: Active only → HIST0005 = 1
await page.locator(".history-filters-panel .history-filters-clear").click();
await page.waitForTimeout(400);
await page.locator(".claim-filters button:has-text('Active')").click();
await page.waitForTimeout(400);
count = await page.locator(".history-list li").count();
check(count === 1, `status Active → expected 1, got ${count}`);
// search "Christmas" on top → 0 (that bill is Done)
await page.fill(".history-search", "Christmas");
await page.waitForTimeout(500);
count = await page.locator(".history-list li").count();
check(count === 0, `Active + search 'Christmas' → expected 0, got ${count}`);
check(await page.locator("text=No matching bills").count() === 1, "no-match state shown");
await page.locator(`.history-empty button:has-text('Reset search too')`).click();
await page.waitForTimeout(400);
await page.fill(".history-search", "");
await page.locator(".claim-filters button:has-text('All')").click();
await page.waitForTimeout(400);

// 6) search keyword: 'Christmas dinner' → HIST0002 = 1 (custom title searchable)
await page.fill(".history-search", "Christmas dinner");
await page.waitForTimeout(500);
count = await page.locator(".history-list li").count();
check(count === 1, `search 'Christmas dinner' → expected 1, got ${count}`);
await page.fill(".history-search", "");
await page.waitForTimeout(400);

// 7) selection never survives hiding: select HIST0001, filter Year=2025 → selection drops
await page.click(".history-edit-toggle");
await page.locator(".history-list li .history-select").first().click();
await page.waitForTimeout(300);
const before = await page.locator(".history-delete-bar button").innerText();
check(before.includes("Delete (1)"), `one row selected before hiding (${before.trim()})`);
if (!await page.locator(".history-filters-panel").isVisible()) await page.click(".history-filters-toggle");
await page.selectOption(".history-filter-field:nth-child(1) select", "2025");
await page.waitForTimeout(500);
const after = await page.locator(".history-delete-bar button").innerText();
check(after.includes("Delete (0)"), `selection dropped after the row was hidden (${after.trim()})`);

// 8) delete a visible Pending record: HIST0005 (Active, 2025) — warning + immediate update
const pendingRow = page.locator("li:has-text('Active')").first();
await pendingRow.locator(".history-select").click();
await page.waitForTimeout(300);
await page.locator(".history-delete-bar button").click();
await page.waitForTimeout(300);
check(await page.locator(".history-delete-warning").isVisible(), "unfinished warning shown for Active record");
await page.locator('.history-delete-confirm button:has-text("Delete")').click();
await page.waitForTimeout(500);
count = await page.locator(".history-list li").count();
check(count === 3, `after deleting the Active record (Year=2025 still filtering) → expected 3, got ${count}`);
// server-side snapshot untouched: the storage bill gone but shared metadata kept for unfinished room
const kept = await page.evaluate(() => ({
  billGone: localStorage.getItem("tablesplit.bill-HIST0005") === null,
  inviteKept: localStorage.getItem("tablesplit.shared.HIST0005") !== null,
  markerSet: localStorage.getItem("tablesplit.deleted.HIST0005") !== null,
  unrelatedKept: localStorage.getItem("tablesplit.bill-HIST0008") !== null,
}));
check(kept.billGone, "deleted record removed from storage");
check(kept.inviteKept, "unfinished room keeps invite metadata");
check(kept.markerSet, "deletion marker set (sync cannot restore)");
check(kept.unrelatedKept, "unrelated record untouched");

// ---------- screenshots ----------
// reset filters for the full-list shot
await page.locator(".history-filters-panel .history-filters-clear").click().catch(() => {});
await page.waitForTimeout(500);
rows.push(["all-records", await page.locator(".history-list li").count(), 7]);
await page.screenshot({ path: "e2e/screenshots/acceptance-all.png", fullPage: true });

// cross-year Dec + payer combination shot: Year=2026 + Month=Dec + Paid by Test Aina
if (!await page.locator(".history-filters-panel").isVisible()) await page.click(".history-filters-toggle");
await page.selectOption(".history-filter-field:nth-child(1) select", "2026");
await page.selectOption(".history-filter-field:nth-child(2) select", "11");
await page.selectOption(".history-filter-field:nth-child(3) select", "Test Aina");
await page.waitForTimeout(500);
const combo = await page.locator(".history-list li").count();
rows.push(["2026+Dec+Test Aina", combo, 1]);
check(combo === 1, `combo shot condition → expected 1, got ${combo}`);
await page.screenshot({ path: "e2e/screenshots/acceptance-combo.png" });

// no-match shot: Year=2026 + Month=Jan (HIST0003 is Jan 2026 → exists!) use Year=2026+Month=Feb
await page.locator(".history-filters-panel .history-filters-clear").click();
await page.waitForTimeout(400);
if (!await page.locator(".history-filters-panel").isVisible()) await page.click(".history-filters-toggle");
await page.selectOption(".history-filter-field:nth-child(1) select", "2026");
await page.selectOption(".history-filter-field:nth-child(3) select", "Test Toto");
await page.waitForTimeout(500);
const noMatch = await page.locator(".history-list li").count();
rows.push(["2026 + Paid by Test Toto (no records)", noMatch, 0]);
check(noMatch === 0, `no-match condition → expected 0, got ${noMatch}`);
await page.screenshot({ path: "e2e/screenshots/acceptance-nomatch.png" });

console.log("\n=== expectation vs actual ===");
console.log("condition | expected | actual");
for (const [name, actual, expected] of rows) console.log(`${name} | ${expected} | ${actual}`);

try { console.log(failures.length ? `\nFAILED: ${failures.length}` : "\nALL PASS"); } finally { await browser.close().catch(() => {}); }
process.exit(failures.length ? 1 : 0);
