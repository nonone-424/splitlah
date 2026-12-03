#!/usr/bin/env node
/**
 * Payment QR end-to-end regression: two independent browser contexts model
 * the payer's phone and a member's phone, with an in-memory room backend
 * (the dev server has no /api/rooms; the same approach as flow.mjs — the
 * mock mirrors the worker's publish/join/settle snapshot contract).
 *
 *   node e2e/payment-qr-e2e.mjs
 *
 * Only synthetic QR images are used. No real payment data, tokens or
 * transfers; QR content is checked for presence/format/length only.
 */
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.E2E_BASE ?? "http://localhost:3813";
const PORT = new URL(BASE).port || "3000";

async function serverIsUp() {
  try { return (await fetch(BASE, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; }
}
async function ensureServer() {
  if (await serverIsUp()) return null;
  const child = spawn("npx", ["next", "dev", "--port", PORT], { cwd: ROOT, stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i += 1) {
    await new Promise(r => setTimeout(r, 1000));
    if (await serverIsUp()) return child;
  }
  throw new Error(`dev server did not start on ${BASE}`);
}

const server = await ensureServer();
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());

// Synthetic payment QR produced locally — no real payment data.
const { default: QRCode } = await import("qrcode");
const syntheticQr = await QRCode.toDataURL("AA-TEST-SYNTHETIC", { width: 600, margin: 2 });
const syntheticQrPath = path.join(os.tmpdir(), "aa-synthetic-qr.png");
fs.writeFileSync(syntheticQrPath, Buffer.from(syntheticQr.split(",")[1], "base64"));
// A "bad format" file: HTML bytes with a .png name.
const brokenPath = path.join(os.tmpdir(), "aa-broken.png");
fs.writeFileSync(brokenPath, Buffer.from("<html>not an image</html>"));

const failures = [];
const check = (ok, message) => { console.log(ok ? "✓" : "✗", message); if (!ok) failures.push(message); };

// In-memory room backend shared by both device contexts.
const roomState = new Map();
async function mockRoomApi(context) {
  await context.route("**/api/rooms/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const parts = url.pathname.split("/");
    const code = parts[3];
    const action = parts[4];
    const identity = (request.headers()["authorization"] || "").replace("Bearer ", "");
    if (request.method() === "POST" && action === "publish") {
      const { bill } = request.postDataJSON();
      if (!bill.members.some(entry => entry.id === bill.payer.memberId)) {
        bill.members.unshift({ id: "member-payer", name: bill.payer.name, colour: "#2948B8", paid: false, claims: [] });
        bill.payer.memberId = "member-payer";
      }
      const room = { bill, invite: "d".repeat(48), revision: 1, owner: identity };
      roomState.set(code, room);
      return route.fulfill({ json: { bill, invite: room.invite, revision: 1 } });
    }
    const room = roomState.get(code);
    if (!room) return route.fulfill({ status: 404, json: { error: "Room expired or unavailable" } });
    const data = request.method() === "POST" ? request.postDataJSON() : {};
    const bill = room.bill;
    if (request.method() === "GET") return route.fulfill({ json: { bill, revision: room.revision } });
    const who = identity === room.owner ? bill.payer.memberId : "member-" + identity.slice(0, 16);
    let me = bill.members.find(entry => entry.id === who);
    if (action === "join" && !me) {
      me = { id: who, name: data.name, colour: data.colour, paid: false, claims: [] };
      bill.members.push(me);
    }
    if (action === "claim" && me) me.claims = data.selected ? [...me.claims, data.itemId] : me.claims.filter(id => id !== data.itemId);
    if (action === "ready" && me) me.ready = data.ready;
    if (action === "paid" && me) me.paid = data.paid;
    if (action === "settle") bill.settled = true;
    room.revision += 1;
    return route.fulfill({ json: { bill, memberId: me?.id ?? who, revision: room.revision } });
  });
}

const mkContext = async () => {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await mockRoomApi(context);
  return context;
};

// ---------- Payer device ----------
const payerCtx = await mkContext();
const payer = await payerCtx.newPage();
await payer.goto(`${BASE}/new/review`, { waitUntil: "networkidle" });
await payer.evaluate(() => {
  Object.keys(localStorage).filter(k => k.startsWith("tablesplit.bill-")).forEach(k => localStorage.removeItem(k));
  sessionStorage.clear();
});
await payer.reload({ waitUntil: "networkidle" });
await payer.click('button:has-text("Continue")');
await payer.waitForURL("**/new/payer", { timeout: 15000 });
await payer.fill('input[type="text"]', "Wei Lin");
await payer.setInputFiles('input[type="file"]', syntheticQrPath);
await payer.waitForSelector('img[alt="Selected payment QR"]', { timeout: 8000 });
const previewVisible = true;
check(previewVisible, "payer preview shows the selected synthetic QR");
await payer.click('button:has-text("Create room")');
await payer.waitForURL("**/new/invite", { timeout: 15000 });
await payer.waitForSelector(".invitation-qr img", { timeout: 15000 });
const inviteNotice = await payer.locator(".notice").last().innerText().catch(() => "");
check(!/could not be shared/i.test(inviteNotice), "payer invite does not warn about a lost QR");

// Only presence/format/length of the stored QR is logged — never its content.
const payerQr = await payer.evaluate(() => {
  const key = Object.keys(localStorage).find(k => k.startsWith("tablesplit.bill-"));
  const bill = key ? JSON.parse(localStorage.getItem(key)) : null;
  const qr = bill?.payer?.qrDataUrl ?? "";
  return { code: bill?.roomCode, has: Boolean(qr), portable: /^data:image\/(?:png|jpeg);base64,/.test(qr), chars: qr.length };
});
check(/^[A-F0-9]{8}$/.test(payerQr.code ?? ""), `room created: ${payerQr.code}`);
check(payerQr.has && payerQr.portable, `stored QR survives localStorage as PNG/JPEG (${payerQr.chars} chars)`);
const roomCode = payerQr.code;

// Publish result held by the "server" must include the payer QR.
const serverBill = roomState.get(roomCode)?.bill;
check(Boolean(serverBill?.payer?.qrDataUrl), "published room snapshot carries the payment QR");

// ---------- Member device (fresh context = another phone) ----------
const memberCtx = await mkContext();
const member = await memberCtx.newPage();
const inviteToken = roomState.get(roomCode).invite;
await member.goto(`${BASE}/b/K7M4?room=${roomCode}#invite=${inviteToken}`, { waitUntil: "networkidle" });
await member.fill('input[type="text"]', "Aina");
await member.click('button:has-text("Join table")');
await member.waitForURL("**/dishes**", { timeout: 15000 });

// Member claims a dish so their share is above zero.
await member.locator(".claim-item").first().click();
await member.waitForTimeout(600);
// Payer settles.
await payer.goto(`${BASE}/new/table?room=${roomCode}`, { waitUntil: "networkidle" });
await payer.locator('button:has-text("Settle")').first().click();
await payer.waitForTimeout(600);
await payer.locator('button:has-text("Confirm")').first().click().catch(() => {});
await payer.waitForTimeout(800);

// Member sees the settled bill and opens Pay.
await member.goto(`${BASE}/b/K7M4/pay?room=${roomCode}`, { waitUntil: "networkidle" });
await member.waitForTimeout(1200);
const memberState = await member.evaluate(code => {
  const bill = JSON.parse(localStorage.getItem(`tablesplit.bill-${code}`) ?? "null");
  const me = localStorage.getItem(`tablesplit.me-${code}`);
  return { hasBill: Boolean(bill), settled: bill?.settled ?? null, me, members: bill?.members?.length ?? 0 };
}, roomCode);
console.log("· member state:", JSON.stringify(memberState));
const qrLoaded = await member.evaluate(() => {
  const img = document.querySelector(".pay-qr img");
  return img ? { complete: img.complete, naturalWidth: img.naturalWidth } : null;
});
check(Boolean(qrLoaded), "member Pay page renders a payment QR img");
check(Boolean(qrLoaded?.complete && qrLoaded.naturalWidth > 0), `QR actually decoded (naturalWidth=${qrLoaded?.naturalWidth ?? "none"})`);
const saveVisible = await member.locator('text=Save payment QR').first().isVisible().catch(() => false);
check(saveVisible, "Save payment QR action is available to the member");

// ---------- Failure scenarios (fresh payer device, separate room) ----------
const payerBadCtx = await mkContext();
const payerBad = await payerBadCtx.newPage();
// Bad format: HTML bytes pretending to be a PNG.
await payerBad.goto(`${BASE}/new/review`, { waitUntil: "networkidle" });
await payerBad.evaluate(() => {
  Object.keys(localStorage).filter(k => k.startsWith("tablesplit.bill-")).forEach(k => localStorage.removeItem(k));
  sessionStorage.clear();
});
await payerBad.reload({ waitUntil: "networkidle" });
await payerBad.click('button:has-text("Continue")');
await payerBad.waitForURL("**/new/payer", { timeout: 15000 });
// The name field is required — fill it or the HTML validation blocks submit
// before preparePaymentQr ever runs.
await payerBad.fill('input[type="text"]', "Bad QR Payer");
await payerBad.setInputFiles('input[type="file"]', brokenPath);
// The browser types the file by extension, so a decode error surfaces on
// submit — the room must refuse to publish an unreadable QR.
await payerBad.click('button:has-text("Create room")');
await payerBad.locator('.error-message').waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
const badMsg = await payerBad.locator(".error-message").innerText().catch(() => "");
const badState = await payerBad.evaluate(() => ({
  url: location.pathname,
  qrLen: (() => { const k = Object.keys(localStorage).find(k => k.startsWith("tablesplit.bill-")); const b = k ? JSON.parse(localStorage.getItem(k)) : null; return b?.payer?.qrDataUrl?.length ?? -1; })(),
}));
console.log("· bad-file submit state:", JSON.stringify(badState));
check(/could not be read/i.test(badMsg), `unreadable QR rejected with a message ("${badMsg.slice(0, 60)}")`);
const stillOnPayer = payerBad.url().includes("/new/payer");
check(stillOnPayer, "payer stays on the form — no silent publish without a QR");

// No-QR room still creates (guidance path on member Pay page).
const payer2Ctx = await mkContext();
const payer2 = await payer2Ctx.newPage();
await payer2.goto(`${BASE}/new/review`, { waitUntil: "networkidle" });
await payer2.evaluate(() => {
  Object.keys(localStorage).filter(k => k.startsWith("tablesplit.bill-")).forEach(k => localStorage.removeItem(k));
  sessionStorage.clear();
});
await payer2.reload({ waitUntil: "networkidle" });
await payer2.click('button:has-text("Continue")');
await payer2.waitForURL("**/new/payer", { timeout: 15000 });
await payer2.fill('input[type="text"]', "No Qr Payer");
await payer2.click('button:has-text("Create room")');
await payer2.waitForURL("**/new/invite", { timeout: 15000 });
const noQrCode = await payer2.evaluate(() => {
  const key = Object.keys(localStorage).find(k => k.startsWith("tablesplit.bill-"));
  return JSON.parse(localStorage.getItem(key))?.roomCode;
});
await payer2.waitForSelector(".invitation-qr img", { timeout: 15000 });
check(Boolean(noQrCode), `room without QR creates normally (${noQrCode})`);
const noQrServerBill = roomState.get(noQrCode)?.bill;
check(noQrServerBill?.payer?.qrDataUrl === "", "no-QR room publishes without a QR (no silent substitute)");

try {
  console.log(failures.length ? `\nFAILED: ${failures.length}` : "\nALL PASS");
} finally {
  await browser.close().catch(() => {});
  server?.kill();
}
process.exit(failures.length ? 1 : 0);
