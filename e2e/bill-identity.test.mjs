import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Regression tests for bill identity (no duplicate History records) and
// source-aware back navigation. Run against the real TypeScript in an
// isolated VM with synthetic localStorage/sessionStorage — never the user's
// real data.

const practiceSource = readFileSync(new URL("../lib/practice-room.ts", import.meta.url), "utf8");
const historySource = readFileSync(new URL("../lib/bill-history.ts", import.meta.url), "utf8");
const backNavSource = readFileSync(new URL("../lib/back-nav.ts", import.meta.url), "utf8");
const billSource = readFileSync(new URL("../lib/bill.ts", import.meta.url), "utf8");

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

function compile(source) {
  return ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
}

function setup(extraGlobals = {}) {
  const storage = makeStorage();
  const session = makeStorage();
  const context = {
    exports: {},
    module: { exports: {} },
    localStorage: storage,
    sessionStorage: session,
    structuredClone,
    JSON,
    Date,
    Math,
    crypto,
    window: { dispatchEvent() {}, location: { search: "", origin: "https://x" } },
    location: { search: "", origin: "https://x" },
    require(name) {
      if (name === "./bill") return loadModule(billSource, { exports: {} });
      if (name === "./practice-room") {
        return loadModule(practiceSource, {
          exports: {}, module: { exports: {} },
          localStorage: storage, sessionStorage: session,
          structuredClone, JSON, Date, Math, crypto, URL,
          window: { dispatchEvent() {}, location: { search: "", origin: "https://x" } },
          location: { search: "", origin: "https://x" },
          require(sub) {
            if (sub === "./bill") return loadModule(billSource, { exports: {} });
            throw new Error(sub);
          },
        });
      }
      throw new Error(name);
    },
    ...extraGlobals,
  };
  return { storage, session, context };
}

function loadModule(source, context) {
  vm.runInNewContext(compile(source), context);
  return context.exports;
}

function sampleBill(code, { total = 4176, payer = "Toto", settled = false, paid = true, createdAt = Date.now(), billId } = {}) {
  const members = [
    { id: `m-payer-${code}`, name: payer, colour: "#2948B8", claims: ["i1"], paid: true },
    { id: `m-guest-${code}`, name: "Aina", colour: "#9B5130", claims: [], paid },
  ];
  return {
    roomCode: code, billId, mode: "equal", title: "",
    items: [{ id: "i1", name: "Nasi lemak", cents: total }],
    members, serviceCents: 0, sstCents: 0, roundingCents: 0,
    receiptTotalCents: total, createdAt, settled,
    payer: { name: payer, phone: "", qrDataUrl: "", memberId: `m-payer-${code}` },
  };
}

test("same draft resubmitted reuses its room instead of minting a duplicate", () => {
  const { context, storage } = setup();
  const room = loadModule(practiceSource, context);
  // First submit of the manual flow for one meal.
  const firstId = room.newBillId();
  const code1 = room.roomForBill(firstId);
  room.saveBill({ ...room.createWholeBill(5000, "Dinner", code1), billId: firstId });
  // User goes back, edits nothing, submits the same draft again.
  const code2 = room.roomForBill(firstId);
  assert.equal(code2, code1, "roomForBill must return the same untouched draft room");
  room.saveBill({ ...room.createWholeBill(5000, "Dinner", code2), billId: firstId });
  // Still exactly one saved bill.
  assert.equal([...storage._store.keys()].filter(k => k.startsWith("tablesplit.bill-")).length, 1);
});

test("a live room with the same billId is never reused or overwritten", () => {
  const { context, storage } = setup();
  const room = loadModule(practiceSource, context);
  const id = room.newBillId();
  const code = room.roomForBill(id);
  // A bill that already has a payer and members: a real, joined table.
  const live = sampleBill(code, { billId: id });
  room.saveBill(live);
  const minted = room.roomForBill(id);
  assert.notEqual(minted, code, "roomForBill must not hand out a joined room for reuse");
  const reloaded = room.loadBill(code);
  assert.equal(reloaded.payer.name, "Toto", "live bill untouched");
  assert.equal(reloaded.members.length, 2, "live members untouched");
});

test("two bills with identical amounts but different ids both survive", () => {
  const { context } = setup();
  const history = loadModule(historySource, context);
  context.exports = {};
  const storage = context.localStorage;
  const a = sampleBill("AAA11111", { total: 13825, billId: "bill-one", createdAt: 1700000000000 });
  const b = sampleBill("BBB22222", { total: 13825, payer: "Aina", billId: "bill-two", createdAt: 1700000000000 + 1 });
  storage.setItem("tablesplit.bill-AAA11111", JSON.stringify(a));
  storage.setItem("tablesplit.bill-BBB22222", JSON.stringify(b));
  const listed = history.listSavedBills();
  assert.equal(listed.length, 2, "different billIds must never be merged");
  assert.equal(JSON.stringify(listed.map(b => b.roomCode).sort()), JSON.stringify(["AAA11111","BBB22222"]));
});

test("legacy bills without a billId are never merged", () => {
  const { context } = setup();
  const history = loadModule(historySource, context);
  const storage = context.localStorage;
  const a = sampleBill("AAA11111", { total: 13825, createdAt: 1700000000000 });
  const b = sampleBill("BBB22222", { total: 13825, payer: "Toto", createdAt: 1700000000000 + 1 });
  storage.setItem("tablesplit.bill-AAA11111", JSON.stringify(a));
  storage.setItem("tablesplit.bill-BBB22222", JSON.stringify(b));
  assert.equal(history.listSavedBills().length, 2, "similar name/amount/date alone must not merge old records");
});

test("re-entering, saving, settling and refreshing keeps exactly one record", () => {
  const { context, storage } = setup();
  const room = loadModule(practiceSource, context);
  const history = loadModule(historySource, context);
  const id = room.newBillId();
  // Simulate the review flow submitting twice for the same receipt.
  for (let round = 0; round < 2; round++) {
    const code = room.roomForBill(id);
    room.saveBill({ ...room.createWholeBill(13825, "Dinner", code), billId: id });
  }
  const code = [...storage._store.keys()].find(k => k.startsWith("tablesplit.bill-")).slice("tablesplit.bill-".length);
  // Settle it (payer + one guest, equal split).
  const bill = room.loadBill(code);
  bill.settled = true;
  room.saveBill(bill);
  // "Refresh" the history several times.
  for (let i = 0; i < 3; i++) {
    const listed = history.listSavedBills();
    assert.equal(listed.length, 1, `refresh ${i}: exactly one record`);
    assert.equal(listed[0].settled, true, `refresh ${i}: settled state kept`);
    assert.equal(listed[0].receiptTotalCents, 13825);
  }
});

test("history status: unfinished owner bill continues, finished bill is done", () => {
  const { context } = setup();
  const history = loadModule(historySource, context);
  const practice = loadModule(practiceSource, context);
  const storage = context.localStorage;
  const code = "AAA11111";
  practice.setRoomOwner(code);
  const unfinished = sampleBill(code, { settled: false, billId: "u1" });
  storage.setItem(`tablesplit.bill-${code}`, JSON.stringify(unfinished));
  assert.equal(history.canContinueBill({ ...unfinished, members: unfinished.members.map(m => m.id === unfinished.payer.memberId ? m : { ...m, paid: false }) }), true, "unsettled owner bill shows Continue");
  assert.equal(history.paymentComplete({ ...unfinished, members: unfinished.members.map(m => m.id === unfinished.payer.memberId ? m : { ...m, paid: false }) }), false, "guest has not reported paid yet");
  const settledUnpaid = { ...sampleBill(code, { settled: true, paid: false, billId: "u1" }) };
  storage.setItem(`tablesplit.bill-${code}`, JSON.stringify(settledUnpaid));
  assert.equal(history.canContinueBill(settledUnpaid), true, "settled but guest unpaid still continues");
  assert.equal(history.paymentComplete(settledUnpaid), false);
  const done = sampleBill(code, { settled: true, paid: true, billId: "u1" });
  storage.setItem(`tablesplit.bill-${code}`, JSON.stringify(done));
  assert.equal(history.canContinueBill(done), false, "fully paid bill shows Done, no Continue");
  assert.equal(history.paymentComplete(done), true);
});

test("payer prepaid with 0/0 guests does not wrongly mark a bill done", () => {
  const { context } = setup();
  const history = loadModule(historySource, context);
  const practice = loadModule(practiceSource, context);
  const storage = context.localStorage;
  const code = "AAA11111";
  practice.setRoomOwner(code);
  // Owner alone, nothing owed to anyone, but the bill is not settled yet.
  const alone = sampleBill(code, { settled: false, billId: "p1" });
  alone.members = [alone.members[0]];
  alone.payer.memberId = alone.members[0].id;
  storage.setItem(`tablesplit.bill-${code}`, JSON.stringify(alone));
  assert.equal(history.canContinueBill(alone), true, "unsettled solo bill still shows Continue");
  assert.equal(history.paymentComplete(alone), true, "no outstanding transfers — but Continue is driven by settled flag");
});

test("back navigation returns to the real previous layer, not home", () => {
  const session = makeStorage();
  const documentRef = { referrer: "" };
  const winLoc = { origin: "https://splitlah.test", pathname: "/", search: "" };
  const context = { exports: {}, module: { exports: {} }, sessionStorage: session, document: documentRef, window: { location: winLoc }, location: winLoc, URL };
  loadModule(backNavSource, context);
  const { rememberOrigin, popBackTarget } = context.exports;
  // Owner flow: table progress → summary. On the summary, back goes to table.
  documentRef.referrer = "https://splitlah.test/new/table?room=6D19EF6F";
  winLoc.pathname = "/new/table/summary"; winLoc.search = "?room=6D19EF6F";
  rememberOrigin("6D19EF6F");
  assert.equal(
    popBackTarget("6D19EF6F", "/new/table/summary?room=6D19EF6F", "/"),
    "/new/table?room=6D19EF6F",
    "summary back must return to table progress",
  );
  // Entered from History instead: back goes to history, never home.
  documentRef.referrer = "https://splitlah.test/history";
  winLoc.pathname = "/history/record"; winLoc.search = "?room=6D19EF6F";
  rememberOrigin("6D19EF6F");
  assert.equal(
    popBackTarget("6D19EF6F", "/history/record?room=6D19EF6F", "/history"),
    "/history",
    "record back must return to history list",
  );
  // Deep link with no recorded history falls back to the declared parent.
  assert.equal(popBackTarget("9999AAAA", "/new/table/summary?room=9999AAAA", "/"), "/");
});

test("back navigation never loops back to the current page", () => {
  const session = makeStorage();
  const documentRef = { referrer: "" };
  const winLoc = { origin: "https://splitlah.test", pathname: "/new/table", search: "?room=ABCDEF01" };
  const context = { exports: {}, module: { exports: {} }, sessionStorage: session, document: documentRef, window: { location: winLoc }, location: winLoc, URL };
  loadModule(backNavSource, context);
  const { rememberOrigin, popBackTarget } = context.exports;
  documentRef.referrer = "https://splitlah.test/new/table?room=ABCDEF01";
  rememberOrigin("ABCDEF01");
  assert.equal(
    popBackTarget("ABCDEF01", "/new/table?room=ABCDEF01", "/new/invite?room=ABCDEF01"),
    "/new/invite?room=ABCDEF01",
    "an entry equal to the current page is skipped in favour of the fallback",
  );
});
