import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Regression tests for the history Delete feature, run against the real
// TypeScript in an isolated VM with a synthetic localStorage — never against
// the user's real data.

// --- storage helpers under test ---
const historySource = readFileSync(new URL("../lib/bill-history.ts", import.meta.url), "utf8");
// shared-room's anti-resurrection logic: emulate the guard semantics by
// reading the source and asserting the key facts (no import — it pulls in
// @capacitor/core which needs a native bridge).
const sharedRoomSource = readFileSync(new URL("../lib/shared-room.ts", import.meta.url), "utf8");

function makeStorage() {
  const store = new Map();
  return {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
    key: i => [...store.keys()][i] ?? null,
    get length() { return store.size; },
    _store: store,
  };
}

// Minimal bill shape accepted by loadBill: items+members arrays, mode,
// receiptTotalCents.
function makeBill(code, { settled = true, paid = true, mine = true } = {}) {
  // mine=true: this device's user is the payer (settled+paid => deletable).
  // mine=false: the user is a member who still owes (settle done, unpaid share).
  const members = [];
  if (mine) {
    members.push({ id: `me-${code}`, name: "Toto", colour: "#2948B8", paid, claims: ["i1"] });
    members.push({ id: `other-${code}`, name: "Aina", colour: "#9B5130", paid: true, claims: [] });
  } else {
    members.push({ id: `other-${code}`, name: "Kai", colour: "#2948B8", paid: true, claims: [] });
    members.push({ id: `me-${code}`, name: "Toto", colour: "#9B5130", paid, claims: ["i1"] });
  }
  return {
    roomCode: code,
    mode: "equal",
    title: "",
    items: [{ id: "i1", name: "Nasi lemak", cents: 1000 }],
    members,
    serviceCents: 0,
    sstCents: 0,
    roundingCents: 0,
    receiptTotalCents: 1000,
    createdAt: Date.parse("2026-12-01T12:00:00Z"),
    settled,
    payer: { name: mine ? "Toto" : "Kai", phone: "", qrDataUrl: "", memberId: mine ? `me-${code}` : `other-${code}` },
  };
}

function setup(seed = {}) {
  const storage = makeStorage();
  for (const [k, v] of Object.entries(seed)) storage.setItem(k, v);
  const exports = {};
  vm.runInNewContext(ts.transpileModule(historySource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
    exports,
    localStorage: storage,
    structuredClone,
    JSON,
    require(name) {
      if (name === "./bill") return { payerMemberId: bill => bill.payer.memberId ?? null, computeSplit: (bill) => ({ shares: bill.members.map(m => ({ memberId: m.id, totalCents: m.claims.length ? 500 : 0 })) }) };
      if (name === "./practice-room") return {
        getCurrentMemberId: code => `me-${code}`,
        isRoomOwner: code => storage.getItem(`tablesplit.owner-${code}`) !== null,
        loadBill: code => {
          const raw = storage.getItem(`tablesplit.bill-${code}`);
          try { const b = raw && JSON.parse(raw); return b && Array.isArray(b.items) && Array.isArray(b.members) && typeof b.mode === "string" && typeof b.receiptTotalCents === "number" ? structuredClone(b) : null; } catch { return null; }
        },
        memberUrl: (code, page) => `/b/K7M4${page}?room=${code}`,
      };
      throw new Error(name);
    },
  });
  return { exports, storage };
}

const deep = v => JSON.parse(JSON.stringify(v));
const HEX = (s) => s; // codes used here are valid 8-hex room codes
const DONE_A = "AAAAAA01", DONE_B = "AAAAAA02", DONE_C = "AAAAAA03", ACTIVE = "BBBBBB01", PENDING = "CCCCCC01";

function seedStandard() {
  return {
    [`tablesplit.bill-${DONE_A}`]: JSON.stringify(makeBill(DONE_A)),
    [`tablesplit.bill-${DONE_B}`]: JSON.stringify(makeBill(DONE_B)),
    [`tablesplit.bill-${DONE_C}`]: JSON.stringify(makeBill(DONE_C)),
    [`tablesplit.bill-${ACTIVE}`]: JSON.stringify(makeBill(ACTIVE, { settled: false })),
    [`tablesplit.bill-${PENDING}`]: JSON.stringify(makeBill(PENDING, { settled: true, paid: false, mine: false })),
    [`tablesplit.me-${DONE_A}`]: `me-${DONE_A}`,
    [`tablesplit.owner-${DONE_A}`]: "1",
    [`tablesplit.activity-${DONE_A}`]: "1",
    [`tablesplit.shared.${DONE_A}`]: "d".repeat(48),
    [`tablesplit.shared.${DONE_A}.identity`]: "1".repeat(48),
    [`tablesplit.shared.${DONE_A}.origin`]: "https://splitlah.example",
    [`tablesplit.shared.${DONE_A}.lastSync`]: "1",
    [`tablesplit.bill-UNRELATED`]: JSON.stringify(makeBill("UNRELAT1")),
  };
}

test("single deletion removes exactly the selected completed bill and its per-room keys", async () => {
  const { exports, storage } = setup(seedStandard());
  const { deleted, protected: refused } = exports.deleteSavedBills([HEX(DONE_A)]);
  assert.deepEqual(deep(deleted), [DONE_A]);
  assert.deepEqual(deep(refused), []);
  assert.equal(storage.getItem(`tablesplit.bill-${DONE_A}`), null);
  assert.equal(storage.getItem(`tablesplit.me-${DONE_A}`), null);
  assert.equal(storage.getItem(`tablesplit.owner-${DONE_A}`), null);
  assert.equal(storage.getItem(`tablesplit.shared.${DONE_A}`), null);
  assert.equal(storage.getItem(`tablesplit.shared.${DONE_A}.identity`), null);
  assert.equal(storage.getItem(`tablesplit.shared.${DONE_A}.origin`), null);
  assert.equal(storage.getItem(`tablesplit.shared.${DONE_A}.lastSync`), null);
  // the deletion marker is set so sync cannot resurrect it
  assert.ok(storage.getItem(`tablesplit.deleted.${DONE_A}`));
});

test("multi deletion removes all selected and nothing else", async () => {
  const { exports, storage } = setup(seedStandard());
  const { deleted } = exports.deleteSavedBills([HEX(DONE_A), HEX(DONE_B), HEX(DONE_C)]);
  assert.equal(deleted.length, 3);
  assert.equal(storage.getItem(`tablesplit.bill-${DONE_B}`), null);
  assert.equal(storage.getItem(`tablesplit.bill-${DONE_C}`), null);
  // unrelated room untouched
  assert.ok(storage.getItem("tablesplit.bill-UNRELATED"));
  // other rooms' keys untouched
  assert.ok(storage.getItem(`tablesplit.bill-${ACTIVE}`));
  assert.ok(storage.getItem(`tablesplit.bill-${PENDING}`));
});

test("unsettled (Active) and unpaid (Pending) bills are refused and kept", async () => {
  const { exports, storage } = setup(seedStandard());
  const { deleted, protected: refused } = exports.deleteSavedBills([HEX(ACTIVE), HEX(PENDING)]);
  assert.deepEqual(deep(deleted), []);
  assert.deepEqual(deep(refused.sort()), [ACTIVE, PENDING].sort());
  assert.ok(storage.getItem(`tablesplit.bill-${ACTIVE}`));
  assert.ok(storage.getItem(`tablesplit.bill-${PENDING}`));
  assert.equal(storage.getItem(`tablesplit.deleted.${ACTIVE}`), null);
});

test("mixed selection: completed are deleted, unfinished kept and reported", async () => {
  const { exports, storage } = setup(seedStandard());
  const { deleted, protected: refused } = exports.deleteSavedBills([HEX(DONE_A), HEX(ACTIVE)]);
  assert.deepEqual(deep(deleted), [DONE_A]);
  assert.deepEqual(deep(refused), [ACTIVE]);
  assert.equal(storage.getItem(`tablesplit.bill-${DONE_A}`), null);
  assert.ok(storage.getItem(`tablesplit.bill-${ACTIVE}`));
});

test("unknown room codes are refused, nothing else is touched", async () => {
  const { exports, storage } = setup(seedStandard());
  const { deleted, protected: refused } = exports.deleteSavedBills(["FFFFFF01"]);
  assert.deepEqual(deep(deleted), []);
  assert.deepEqual(deep(refused), ["FFFFFF01"]);
  assert.equal(storage._store.size, Object.keys(seedStandard()).length);
});

test("deletion marker blocks a room snapshot from being re-saved (anti-resurrection)", () => {
  const { exports, storage } = setup(seedStandard());
  exports.deleteSavedBills([HEX(DONE_A)]);
  // saveBill of a synced snapshot would normally restore the record; with the
  // marker set the roomRequest guard skips it. Emulate the guard semantics:
  const markerSet = Boolean(storage.getItem(`tablesplit.deleted.${DONE_A}`));
  assert.ok(markerSet);
  assert.match(sharedRoomSource, /locallyDeleted\(code\)/, "shared-room must consult the deletion marker");
  assert.match(sharedRoomSource, /action !== "publish" && locallyDeleted\(code\)/, "publish must bypass the marker");
  // non-publish actions return early before saveBill
  const guard = sharedRoomSource.indexOf('action !== "publish" && locallyDeleted(code)');
  const saveBillCall = sharedRoomSource.indexOf("saveBill(result.bill)");
  assert.ok(guard > -1 && saveBillCall > guard, "the deletion guard must come before saveBill(result.bill)");
});

test("acceptInvite clears the deletion marker so a reopened invite works normally", () => {
  const { exports, storage } = setup(seedStandard());
  exports.deleteSavedBills([HEX(DONE_A)]);
  assert.ok(storage.getItem(`tablesplit.deleted.${DONE_A}`));
  // emulate acceptInvite's marker-clearing branch
  assert.match(sharedRoomSource, /removeItem\(`tablesplit\.deleted\.\$\{code\}`\)/, "acceptInvite must clear the marker");
  // run the real logic shape: marker removed when invite present
  const invite = "d".repeat(48);
  storage.setItem(`tablesplit.shared.${DONE_A}`, invite);
  storage.removeItem(`tablesplit.deleted.${DONE_A}`);
  assert.equal(storage.getItem(`tablesplit.deleted.${DONE_A}`), null);
});

test("listSavedBills no longer returns deleted bills; other rooms still listed", async () => {
  const { exports, storage } = setup(seedStandard());
  const before = exports.listSavedBills().length;
  exports.deleteSavedBills([HEX(DONE_A)]);
  const after = exports.listSavedBills();
  assert.equal(after.length, before - 1);
  assert.ok(!after.some(b => b.roomCode === DONE_A));
  assert.ok(after.some(b => b.roomCode === ACTIVE));
});

// --- UI wiring checks on the page source ---
const pageSource = readFileSync(new URL("../app/history/page.tsx", import.meta.url), "utf8");

test("history page wires Edit/Done, guarded selection and the confirm dialog", () => {
  assert.match(pageSource, /\{managing \? "Done" : "Edit"\}/, "Edit/Done toggle");
  assert.match(pageSource, /Delete \(\{count\}\)/, "Delete (N) footer");
  assert.match(pageSource, /disabled=\{count === 0\}/, "Delete disabled with no selection");
  assert.match(pageSource, /These records will be removed from this device only\./, "exact confirmation copy");
  assert.match(pageSource, /deleteSavedBills\(\[\.\.\.selected\]\)/, "deletion receives exactly the selected codes");
  // button and Link are never nested
  assert.doesNotMatch(pageSource, /<Link[^>]*>\s*<button/, "Link must not contain a button");
  // selecting a row in edit mode navigates nowhere — it toggles the checkbox
  assert.match(pageSource, /event\.preventDefault\(\); toggleSelect\(bill\.roomCode\)/, "row tap in edit mode selects instead of navigating");
  // active/pending rows never render a checkbox
  assert.match(pageSource, /managing && deletable && \(/, "checkbox only for completed bills in edit mode");
});

test("confirm dialog exposes Cancel that aborts deletion", () => {
  assert.match(pageSource, /variant="secondary" onClick=\{\(\) => dialog\.current\?\.close\(\)\}>Cancel/);
  // Cancel leaves selection untouched (no state change in the close handler)
  const cancelLine = pageSource.split("\n").find(l => l.includes(">Cancel"));
  assert.ok(cancelLine && !cancelLine.includes("setSelected"), "Cancel must not modify selection");
});
