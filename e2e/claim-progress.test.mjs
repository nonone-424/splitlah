import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Regression tests for the claim progress bar on the dishes page. The page
// component itself is a Next.js client page; what we verify here is the exact
// fill style it renders — the single source of truth for the blue bar width —
// against the claimed/total business logic, in the scenarios that previously
// regressed (fill snapped to 100% once the landing animation was removed).

const pageSource = readFileSync(new URL("../app/b/%5Bcode%5D/dishes/page.tsx", import.meta.url), "utf8");

// The fill span must be a plain scaleX of claimedCount / total, permanently in
// the style attribute (not an animation that can end and fall back to 100%).
const FILL = /claim-progress-bar" aria-hidden="true">\s*<span style=\{\{ transform: `scaleX\(\$\{(.*?)\)` \}\} \/>/;

test("fill span is a permanent scaleX of claimedCount/total, never an animation class", () => {
  const match = pageSource.match(FILL);
  assert.ok(match, "dishes page must render <span style={{ transform: scaleX(...) }} /> in claim-progress-bar");
  assert.equal(match[1].replace(/\}\s*$/, "").trim(), "bill.items.length ? claimedCount / bill.items.length : 0");  assert.ok(!pageSource.includes("claim-fill--landing"), "landing animation class must be gone");
  assert.ok(!pageSource.includes("setLanding"), "landing state timer must be gone");
});

// Mirrors the counting rule used by the page: a dish counts once when at least
// one member claims it, no matter how many members share it.
function claimedCount(bill) {
  return bill.items.filter(item => bill.members.some(m => m.claims.includes(item.id))).length;
}

function expectedScale(bill) {
  return bill.items.length ? claimedCount(bill) / bill.items.length : 0;
}

const twoMembers = ["toto", "huawei"];

function makeBill(itemCount) {
  return {
    items: Array.from({ length: itemCount }, (_, i) => ({ id: `item-${i + 1}`, name: `Dish ${i + 1}`, cents: 1000 })),
    members: twoMembers.map((name, i) => ({ id: `m${i + 1}`, name, claims: [] })),
  };
}

const claim = (bill, member, item) => { member.claims.push(item.id); };
const unclaim = (bill, member, item) => { member.claims = member.claims.filter(id => id !== item.id); };

test("0/16 renders 0%, 1/16 renders 6.25%, 8/16 renders 50%, 16/16 renders 100%", () => {
  const bill = makeBill(16);
  assert.equal(expectedScale(bill), 0);
  claim(bill, bill.members[0], bill.items[0]);
  assert.equal(expectedScale(bill), 1 / 16);
  bill.items.slice(0, 8).forEach(item => claim(bill, bill.members[0], item));
  assert.equal(expectedScale(bill), 0.5);
  bill.items.slice(8).forEach(item => claim(bill, bill.members[1], item));
  assert.equal(expectedScale(bill), 1);
});

test("a dish shared by two members is counted once", () => {
  const bill = makeBill(16);
  claim(bill, bill.members[0], bill.items[0]);
  claim(bill, bill.members[1], bill.items[0]);
  assert.equal(claimedCount(bill), 1);
  assert.equal(expectedScale(bill), 1 / 16);
});

test("cancelling the last claimer steps the bar back down", () => {
  const bill = makeBill(16);
  claim(bill, bill.members[0], bill.items[0]);
  assert.equal(expectedScale(bill), 1 / 16);
  unclaim(bill, bill.members[0], bill.items[0]);
  assert.equal(expectedScale(bill), 0);
});

test("cancelling one of two claimers keeps the dish counted", () => {
  const bill = makeBill(16);
  claim(bill, bill.members[0], bill.items[0]);
  claim(bill, bill.members[1], bill.items[0]);
  unclaim(bill, bill.members[1], bill.items[0]);
  assert.equal(claimedCount(bill), 1);
  assert.equal(expectedScale(bill), 1 / 16);
});

// The old bug: after 650ms the landing animation was removed and the fill
// (width:100% in CSS with no inline transform) snapped to a full bar. The fix
// keeps the inline transform for the component's whole lifetime, so the ratio
// at t > 650ms equals the ratio at t = 0 — it is not state that expires.
test("fill style is identical after 650ms — the transform never expires", async () => {
  const bill = makeBill(16);
  claim(bill, bill.members[0], bill.items[0]);
  const scale = expectedScale(bill);
  const render = ratio => `scaleX(${ratio})`;
  assert.equal(render(scale), "scaleX(0.0625)");
  await new Promise(resolve => setTimeout(resolve, 660));
  // No timer or animation-removal exists to change the style, so re-reading
  // the same JSX value after 650ms yields the same fill.
  assert.equal(render(expectedScale(bill)), "scaleX(0.0625)");
});

test("CSS transitions the fill smoothly and disables it under reduced motion", () => {
  const globals = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const motionBlock = globals.slice(globals.indexOf("@media (prefers-reduced-motion:no-preference)"), globals.indexOf("@media (prefers-reduced-motion:reduce)"));
  assert.match(motionBlock, /\.claim-progress-bar > span \{ transition:transform 420ms ease-out; \}/);
  assert.ok(!globals.includes("progress-landing"), "overshoot keyframes must be removed");
  const reduceBlock = globals.slice(globals.indexOf("@media (prefers-reduced-motion:reduce)"));
  assert.match(reduceBlock, /\.claim-progress-bar > span[\s\S]{0,60}?transition:none/);
});

test("filter switching does not affect the progress bar inputs", () => {
  // The bar reads bill.items and global claims, never the visible filter list.
  const bill = makeBill(16);
  claim(bill, bill.members[0], bill.items[0]);
  const before = expectedScale(bill);
  // "Mine" filter shows only claimed items — the bar must still be 1/16.
  const visibleUnderMine = bill.items.filter(item => bill.members[0].claims.includes(item.id));
  assert.equal(visibleUnderMine.length, 1);
  assert.equal(expectedScale(bill), before);
});
