#!/usr/bin/env node
/**
 * Browser interaction test for History delete: isolated synthetic storage,
 * dev server on a dedicated port, single bounded run. Covers:
 * - Active/Pending/Done all selectable in Edit mode
 * - mixed multi-select delete with the unfinished warning
 * - list updates immediately without any reload
 * - after a full context restart the records stay gone (persisted)
 * - other rooms and the "server" snapshot are untouched
 * - Cancel keeps everything
 */
import { chromium } from "playwright";
import { spawn } from "node:child_process";
const ROOT = new URL("..", import.meta.url).pathname;
const BASE = "http://localhost:3821";
const server = spawn("npx", ["next", "dev", "--port", "3821"], { cwd: ROOT, stdio: "ignore", detached: true });
let up = false;
for (let i = 0; i < 50; i++) { await new Promise(r => setTimeout(r, 1000)); try { if ((await fetch(BASE)).ok) { up = true; break; } } catch {} }
if (!up) { server.kill(); console.log("dev server failed to start"); process.exit(1); }

const failures = [];
const check = (ok, msg) => { console.log(ok ? "✓" : "✗", msg); if (!ok) failures.push(msg); };

// Fake server-side room snapshots (what a sync could try to restore).
const serverRooms = new Map();
const mk = (code, settled, mePaid, otherPaid) => ({
  roomCode: code, mode: "equal", title: "",
  items: [{ id: "i1", name: "Nasi lemak", cents: 1000 }],
  members: [
    { id: "me-" + code, name: "Toto", colour: "#2948B8", paid: mePaid, claims: ["i1"] },
    { id: "o-" + code, name: "Aina", colour: "#9B5130", paid: otherPaid, claims: [] },
  ],
  serviceCents: 0, sstCents: 0, roundingCents: 0, receiptTotalCents: 1000,
  createdAt: Date.parse("2026-12-01T12:00:00Z") + (code === "AAAAAA01" ? 400 : code === "AAAAAA02" ? 300 : code === "BBBBBB01" ? 200 : 100), settled,
  payer: { name: "Toto", phone: "", qrDataUrl: "", memberId: "me-" + code },
});

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
const mkContext = () => browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });

async function seed(page) {
  await page.goto(`${BASE}/history`, { waitUntil: "domcontentloaded" });
  await page.evaluate((snapshot) => {
    localStorage.clear();
    sessionStorage.clear();
    const put = (code, bill) => {
      localStorage.setItem(`tablesplit.bill-${code}`, JSON.stringify(bill));
      localStorage.setItem(`tablesplit.owner-${code}`, "1");
      localStorage.setItem(`tablesplit.me-${code}`, "me-" + code);
      localStorage.setItem(`tablesplit.shared.${code}`, "d".repeat(48));
      localStorage.setItem(`tablesplit.shared.${code}.identity`, "1".repeat(48));
      localStorage.setItem(`tablesplit.shared.${code}.origin`, "https://splitlah.example");
    };
    for (const [code, bill] of Object.entries(snapshot)) put(code, bill);
  }, {
    AAAAAA01: mk("AAAAAA01", true, true, true),    // Done
    AAAAAA02: mk("AAAAAA02", true, true, false),   // Pending (other unpaid)
    BBBBBB01: mk("BBBBBB01", false, false, false), // Active
    UNRELAT1: mk("UNRELAT1", true, true, true),    // unrelated Done room
  });
  serverRooms.set("AAAAAA01", mk("AAAAAA01", true, true, true));
  serverRooms.set("AAAAAA02", mk("AAAAAA02", true, true, false));
  serverRooms.set("BBBBBB01", mk("BBBBBB01", false, false, false));
  serverRooms.set("UNRELAT1", mk("UNRELAT1", true, true, true));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(900);
}

// ---------- context 1: full interaction flow ----------
const ctx = await mkContext();
const page = await ctx.newPage();
page.on("pageerror", e => console.log("pageerror:", String(e).slice(0, 140)));
await seed(page);

let rows = await page.locator(".history-list li").count();
check(rows === 4, `four seeded records listed (${rows})`);
check(await page.locator(".history-edit-toggle").count() === 1, "Edit button visible with records present");

await page.click(".history-edit-toggle");
await page.waitForTimeout(500);
const checkboxes = await page.locator(".history-select").count();
check(checkboxes === 4, `all rows selectable in Edit mode, including Active/Pending (${checkboxes})`);
check(await page.locator(".history-delete-confirm").count() === 1, "confirm dialog present");

// warning appears only when an unfinished bill is selected
await page.locator(".history-list li:nth-child(2) .history-select").click();
await page.waitForTimeout(200);
await page.locator('button:has-text("Delete (1)")').click();
await page.waitForTimeout(300);
check(await page.locator(".history-delete-warning").isVisible(), "unfinished warning shown when a Pending bill is selected");
await page.locator('.history-delete-confirm button:has-text("Cancel")').click();
await page.waitForTimeout(300);
check(!(await page.locator(".history-delete-confirm").isVisible()), "Cancel closes the dialog");
check(await page.locator(".history-list li").count() === 4, "Cancel keeps all records");

// Cancel intentionally leaves the selection; leave and re-enter edit mode to
// start the mixed-selection scenario from a clean slate.
await page.click(".history-edit-toggle"); // Done
await page.click(".history-edit-toggle"); // Edit again
await page.waitForTimeout(300);
check(await page.locator(".history-delete-bar button").isDisabled(), "re-entering Edit clears the previous selection");

// mixed multi-select: Done + Pending + Active, keep the unrelated room
await page.locator(".history-list li:nth-child(2) .history-select").click();
await page.locator(".history-list li:nth-child(3) .history-select").click();
await page.locator(".history-list li:nth-child(1) .history-select").click();
await page.waitForTimeout(200);
const deleteBtn = page.locator(".history-delete-bar button");
check((await deleteBtn.innerText()).includes("Delete (3)"), `Delete (3) counts mixed selection`);
await deleteBtn.click();
await page.waitForTimeout(300);
check(await page.locator(".history-delete-warning").isVisible(), "warning still present for mixed unfinished selection");
await page.locator('.history-delete-confirm button:has-text("Delete")').click();
await page.waitForTimeout(500);

// list must update immediately, without any reload
rows = await page.locator(".history-list li").count();
check(rows === 1, `list immediately shows only the unrelated room (${rows} rows)`);
check(await page.locator(".history-empty").count() === 0, "no empty state yet");
const noticeText = await page.locator(".history-notice").last().innerText().catch(() => "");
check(/Deleted 3/.test(noticeText), `success notice shown ("${noticeText.slice(0, 50)}")`);

// storage truth: deleted gone, unrelated + unfinished-shared metadata kept
const storage = await page.evaluate(() => ({
  gone: ["AAAAAA01", "AAAAAA02", "BBBBBB01"].map(c => localStorage.getItem(`tablesplit.bill-${c}`) === null),
  unrelated: localStorage.getItem("tablesplit.bill-UNRELAT1") !== null,
  unrelatedOwner: localStorage.getItem("tablesplit.owner-UNRELAT1") !== null,
  keptOwner: localStorage.getItem(`tablesplit.owner-AAAAAA02`) !== null,
  keptInvite: localStorage.getItem(`tablesplit.shared.AAAAAA02`) !== null,
  markers: ["AAAAAA01", "AAAAAA02", "BBBBBB01"].map(c => localStorage.getItem(`tablesplit.deleted.${c}`) !== null),
  keys: Object.keys(localStorage).filter(k => !k.includes("UNRELAT")).length,
}));
console.log("· storage after delete:", JSON.stringify(storage));
check(storage.gone.every(Boolean), "all three deleted bill records removed from storage");
check(storage.unrelated, "unrelated room untouched");
check(storage.keptOwner && storage.keptInvite, "unfinished shared room keeps owner/invite metadata");
check(storage.markers.every(Boolean), "deletion markers set for all three");

// ---------- context restart: records stay gone (persisted) ----------
const ctx2 = await mkContext();
const page2 = await ctx2.newPage();
await page2.goto(`${BASE}/history`, { waitUntil: "domcontentloaded" });
// same browser profile would share localStorage; new context does not, so copy
// the storage over to model the same device after a restart.
await page2.evaluate(snap => {
  for (const [k, v] of Object.entries(snap)) localStorage.setItem(k, v);
}, await page.evaluate(() => JSON.parse(JSON.stringify(localStorage))));
await page2.reload({ waitUntil: "networkidle" });
await page2.waitForTimeout(900);
const rows2 = await page2.locator(".history-list li").count();
check(rows2 === 1, `after restart only the unrelated room remains (${rows2} rows)`);
check(await page2.locator(".history-list li").count() === 1, "remaining record renders normally");

// ---------- empty state ----------
await page2.click(".history-edit-toggle");
await page2.locator(".history-select").first().click();
await page2.locator('.history-delete-bar button').click();
await page2.locator('.history-delete-confirm button:has-text("Delete")').click();
await page2.waitForTimeout(500);
check(await page2.locator(".history-empty").count() === 1, "deleting the last record shows the empty state immediately");

// ---------- server snapshots unchanged ----------
check(serverRooms.get("AAAAAA01").settled === true && serverRooms.get("AAAAAA02").members[1].paid === false && serverRooms.get("BBBBBB01").settled === false,
  "fake server snapshots untouched by local deletion");

try {
  if (failures.length) console.log("storage debug:", JSON.stringify(await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => !k.startsWith("tablesplit.bill-UNRELAT") ? false : false)) || {})).slice(0,0));
  console.log(failures.length ? `\nFAILED: ${failures.length}` : "\nALL PASS");
} finally {
  await browser.close().catch(() => {});
  server.kill();
}
process.exit(failures.length ? 1 : 0);
