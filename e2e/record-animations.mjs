#!/usr/bin/env node
/**
 * Record the interaction animations as videos so Toto can actually see them.
 * Uses the same local API mock as flow.mjs — no live backend needed.
 * Output: /tmp/aa-shots/*.webm
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const OUT = "/tmp/aa-shots";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: 2,
  recordVideo: { dir: OUT, size: { width: 393, height: 852 } },
});
await context.addInitScript(() => { window.__skipSplash = true; });

// same mock as flow.mjs
const roomState = new Map();
const hex = (n, ch) => ch.repeat(n);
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
      const payerMember = { id: "member-payer", name: bill.payer.name, colour: "#2948B8", paid: false, claims: [] };
      bill.members = bill.members.filter(entry => entry.name !== bill.payer.name || entry.id === "member-payer");
      bill.members.unshift(payerMember);
      bill.payer.memberId = "member-payer";
    }
    const room = { bill, invite: hex(48, "d"), revision: 1, owner: identity };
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
  if (action === "claim" && me) me.claims = data.selected ? [...new Set([...me.claims, data.itemId])] : me.claims.filter(id => id !== data.itemId);
  if (action === "ready" && me) me.ready = data.ready;
  if (action === "paid" && me) me.paid = data.paid;
  if (action === "settle") bill.settled = true;
  room.revision += 1;
  return route.fulfill({ json: { bill, memberId: me?.id ?? who, revision: room.revision } });
});

const page = await context.newPage();
await page.goto("http://localhost:3813/");
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.reload({ waitUntil: "networkidle" });

// Build a bill with 4 items via review page sample data
await page.goto("http://localhost:3813/new/review", { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Continue" }).click();
await page.waitForTimeout(600);
await page.locator('input[autocomplete="name"]').fill("Toto");
await page.locator('input[autocomplete="tel"]').fill("0102230188");
await page.getByRole("button", { name: /Create room/i }).click();
await page.waitForTimeout(1200);

// --- record claim burst + progress landing on dishes page ---
await page.getByText(/My share of the bill/i).first().click();
await page.waitForTimeout(1200);
console.log("url:", page.url());
const rows = page.locator(".claim-item");
console.log("claim rows:", await rows.count());
for (let i = 0; i < await rows.count(); i++) {
  await rows.nth(i).click();
  await page.waitForTimeout(900); // burst + landing plays
}
// uncheck one, recheck — show toggle animation again
await rows.nth(0).click();
await page.waitForTimeout(700);
await rows.nth(0).click();
await page.waitForTimeout(900);

// filter chips animation
const chip = page.getByRole("button", { name: "Mine" }).first();
if (await chip.count()) { await chip.click(); await page.waitForTimeout(500); await chip.click(); await page.waitForTimeout(500); }

// --- settle: count-up + summary ---
await page.goto("http://localhost:3813/new/table", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
const settle = page.getByRole("button", { name: /Settle bill/i }).first();
if (await settle.count()) {
  await settle.click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: /Confirm and settle/i }).click();
  await page.waitForTimeout(1400); // count-up plays
}

await context.close(); // flush video
await browser.close();
console.log("videos saved:", fs.readdirSync(OUT).filter(f => f.endsWith(".webm")));
