import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSplit, settleBill } from "../lib/bill.ts";
import { applyRoomAction } from "../worker/room-core.mjs";

// The demand scenario: A claims RM20, B claims RM30, RM50 stays unclaimed.
// Settling must never give everyone RM50; unclaimed dishes go to the payer
// only after explicit confirmation, other members keep exactly what they picked.
function bill(overrides = {}) {
  return {
    roomCode: "AAAA1111", mode: "dishes", title: "",
    items: [
      { id: "a1", name: "A food", cents: 2000 },
      { id: "b1", name: "B food", cents: 3000 },
      { id: "u1", name: "Nobody food", cents: 5000 },
    ],
    serviceCents: 1000, sstCents: 200, roundingCents: 0, receiptTotalCents: 11200,
    payer: { name: "Owner", memberId: "owner" },
    members: [
      { id: "owner", name: "Owner", colour: "#2948B8", paid: false, claims: [] },
      { id: "a", name: "A", colour: "#227353", paid: false, claims: ["a1"] },
      { id: "b", name: "B", colour: "#9B5130", paid: false, claims: ["b1"] },
    ],
    settled: false, createdAt: 1, ...overrides,
  };
}
const shareOf = (result, id) => result.shares.find(s => s.memberId === id).totalCents;

test("before settle nobody is charged for unclaimed dishes", () => {
  const result = computeSplit(bill());
  assert.deepEqual(result.unclaimedItemIds, ["u1"]);
  // service/SST follow only the claimed ratio (5000/10000 = 50%): A and B share
  // half of the fees by their claimed weights, the owner pays nothing.
  assert.equal(shareOf(result, "a"), 2000 + 200 + 40);
  assert.equal(shareOf(result, "b"), 3000 + 300 + 60);
  assert.equal(shareOf(result, "owner"), 0);
  assert.equal(result.allocatedTotalCents, 5600);
});

test("settling with confirmation: payer covers the RM50, others keep their picks", () => {
  const settled = settleBill(bill(), ["u1"]);
  assert.equal(settled.settled, true);
  const result = computeSplit(settled);
  assert.equal(shareOf(result, "a"), 2000 + 200 + 40);
  assert.equal(shareOf(result, "b"), 3000 + 300 + 60);
  // owner: 5000 unclaimed + service/tax remainder + whole rounding line
  const a = shareOf(result, "a"), b = shareOf(result, "b");
  assert.equal(shareOf(result, "owner"), 11200 - a - b);
  assert.equal(result.allocatedTotalCents, 11200);
  // A's claims stay untouched — dishes were never pushed into B's or the owner's claims
  assert.deepEqual(settled.members.find(m => m.id === "b").claims, ["b1"]);
  assert.deepEqual(settled.members.find(m => m.id === "owner").claims, []);
  assert.equal(settled.unclaimedPayer, true);
});

test("two members sharing one dish split only that dish", () => {
  const b = bill({ members: [
    { id: "owner", name: "Owner", colour: "#2948B8", paid: false, claims: [] },
    { id: "a", name: "A", colour: "#227353", paid: false, claims: ["a1", "b1"] },
    { id: "b", name: "B", colour: "#9B5130", paid: false, claims: ["b1"] },
  ]});
  const result = computeSplit(settleBill(b, ["u1"]));
  assert.equal(shareOf(result, "a"), 3500 + 350 + 70);
  assert.equal(shareOf(result, "b"), 1500 + 150 + 30);
  assert.equal(result.allocatedTotalCents, 11200);
});

test("every member selecting all dishes splits every dish evenly", () => {
  const b = bill({ members: [
    { id: "owner", name: "Owner", colour: "#2948B8", paid: false, claims: ["a1", "b1", "u1"] },
    { id: "a", name: "A", colour: "#227353", paid: false, claims: ["a1", "b1", "u1"] },
  ]});
  const result = computeSplit(settleBill(b, []));
  // 50/50 of every dish; service/tax by equal subtotals; rounding to payer
  assert.equal(shareOf(result, "owner"), 11200 - shareOf(result, "a"));
  assert.equal(result.allocatedTotalCents, 11200);
  assert.equal(shareOf(result, "a") + shareOf(result, "owner"), 11200);
});

test("no confirmation, no settlement — owner can go back and keep picking", () => {
  const b = bill();
  assert.equal(settleBill(b, []).settled, false, "confirming with the wrong ids must refuse");
  assert.equal(settleBill(b, ["u1", "a1"]).settled, false);
});

test("shared-room settle keeps claims and marks the payer, worker and frontend agree", () => {
  const room = { bill: bill(), owner: "tok", invite: "i".repeat(48), revision: 1, expires: 2 };
  const { room: after, response } = applyRoomAction(room, {
    code: "AAAA1111", action: "settle", token: "tok",
    data: { ids: ["u1"], members: ["owner", "a", "b"], unfinished: ["owner", "a", "b"] },
  });
  const settled = response.bill;
  assert.equal(after.revision, 2);
  assert.deepEqual(settled.members.find(m => m.id === "a").claims, ["a1"]);
  assert.deepEqual(settled.members.find(m => m.id === "owner").claims, []);
  assert.equal(settled.unclaimedPayer, true);
  const result = settled.settlement;
  assert.equal(result.allocatedTotalCents, 11200);
  // Worker's stored settlement equals what the frontend computeSplit derives.
  const mirror = computeSplit({ ...settled, settlement: undefined });
  assert.deepEqual(mirror.shares.map(s => s.totalCents), result.shares.map(s => s.totalCents));
});

test("worker fallback: payer not a member spreads unclaimed dishes so it balances", () => {
  const b = bill({ payer: { name: "Ghost", memberId: null } });
  const room = { bill: b, owner: "tok", invite: "i".repeat(48), revision: 1, expires: 2 };
  const { response } = applyRoomAction(room, {
    code: "AAAA1111", action: "settle", token: "tok",
    data: { ids: ["u1"], members: ["owner", "a", "b"], unfinished: ["owner", "a", "b"] },
  });
  const settled = response.bill;
  assert.deepEqual(settled.members.find(m => m.id === "a").claims, ["a1", "u1"]);
  assert.equal(settled.settlement.allocatedTotalCents, 11200);
});
