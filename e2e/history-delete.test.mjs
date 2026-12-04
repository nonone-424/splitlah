import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Regression tests for the history Delete feature, run against the real
// TypeScript in an isolated VM with a synthetic localStorage — never against
// the user's real data. Browser interaction coverage lives in
// e2e/history-delete-e2e.mjs.

const historySource = readFileSync(new URL("../lib/bill-history.ts", import.meta.url), "utf8");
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

function makeBill(code, { settled = true, paid = true, mine = true } = {}) {
  const members = [];
  if (mine) {
    members.push({ id: `me-${code}`, name: "Toto", colour: "#2948B8", paid, claims: ["i1"] });
    members.push({ id: `other-${code}`, name: "Aina", colour: "#9B5130", paid: true, claims: [] });
  } else {
    members.push({ id: `other-${code}`, name: "Kai", colour: "#2948B8", paid: true, claims: [] });
    members.push({ id: `me-${code}`, name: "Toto", colour: "#9B5130", paid, claims: ["i1"] });
  }
  return {
    roomCode: code, mode: "equal", title: "",
    items: [{ id: "i1", name: "Nasi lemak", cents: 1000 }],
    members, serviceCents: 0, sstCents: 0, roundingCents: 0,
    receiptTotalCents: 1000, createdAt: 1, settled,
    payer: { name: mine ? "Toto" : "Kai", phone: "", qrDataUrl: "", memberId: mine ? `me-${code}` : `other-${code}` },
  };
}

function setup(seed = {}) {
  const storage = makeStorage();
  for (const [k, v] of Object.entries(seed)) storage.setItem(k, v);
  const exports = {};
  vm.runInNewContext(ts.transpileModule(historySource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
    exports, localStorage: storage, structuredClone, JSON,
    require(name) {
      if (name === "./bill") return { payerMemberId: bill => bill.payer.memberId ?? null, computeSplit: bill => ({ shares: bill.members.map(m => ({ memberId: m.id, totalCents: m.claims.length ? 500 : 0 })) }) };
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
const DONE = "AAAAAA01", ACTIVE = "BBBBBB01", PENDING = "CCCCCC01", UNKNOWN = "FFFFFF01";

function seedAll() {
  return {
    [`tablesplit.bill-${DONE}`]: JSON.stringify(makeBill(DONE)),
    [`tablesplit.bill-${ACTIVE}`]: JSON.stringify(makeBill(ACTIVE, { settled: false })),
    [`tablesplit.bill-${PENDING}`]: JSON.stringify(makeBill(PENDING, { settled: true, paid: false, mine: false })),
    [`tablesplit.me-${DONE}`]: `me-${DONE}`,
    [`tablesplit.owner-${DONE}`]: "1",
    [`tablesplit.activity-${DONE}`]: "1",
    [`tablesplit.shared.${DONE}`]: "d".repeat(48),
    [`tablesplit.shared.${DONE}.identity`]: "1".repeat(48),
    [`tablesplit.shared.${DONE}.origin`]: "https://splitlah.example",
    [`tablesplit.shared.${DONE}.lastSync`]: "1",
    [`tablesplit.bill-UNRELAT1`]: JSON.stringify(makeBill("UNRELAT1")),
  };
}

test("every state is deletable: Done, Active and Pending all succeed", async () => {
  const { exports, storage } = setup(seedAll());
  const results = exports.deleteSavedBills([DONE, ACTIVE, PENDING]);
  assert.ok(results.every(r => r.deleted), "all three states deleted");
  assert.equal(storage.getItem(`tablesplit.bill-${DONE}`), null);
  assert.equal(storage.getItem(`tablesplit.bill-${ACTIVE}`), null);
  assert.equal(storage.getItem(`tablesplit.bill-${PENDING}`), null);
  const byCode = Object.fromEntries(deep(results).map(r => [r.code, r]));
  assert.equal(byCode[DONE].unfinished, false);
  assert.equal(byCode[ACTIVE].unfinished, true);
  assert.equal(byCode[PENDING].unfinished, true);
});

test("unfinished shared rooms keep owner/invite/identity/origin for restoration", async () => {
  const { exports, storage } = setup({
    [`tablesplit.bill-${ACTIVE}`]: JSON.stringify(makeBill(ACTIVE, { settled: false })),
    [`tablesplit.owner-${ACTIVE}`]: "1",
    [`tablesplit.shared.${ACTIVE}`]: "d".repeat(48),
    [`tablesplit.shared.${ACTIVE}.identity`]: "1".repeat(48),
    [`tablesplit.shared.${ACTIVE}.origin`]: "https://splitlah.example",
    [`tablesplit.shared.${ACTIVE}.lastSync`]: "9",
  });
  const [result] = deep(exports.deleteSavedBills([ACTIVE]));
  assert.equal(result.deleted, true);
  assert.equal(result.unfinished, true);
  assert.ok(storage.getItem(`tablesplit.owner-${ACTIVE}`), "owner flag kept");
  assert.ok(storage.getItem(`tablesplit.shared.${ACTIVE}`), "invite kept");
  assert.ok(storage.getItem(`tablesplit.shared.${ACTIVE}.identity`), "identity kept");
  assert.ok(storage.getItem(`tablesplit.shared.${ACTIVE}.origin`), "origin kept");
  assert.equal(storage.getItem(`tablesplit.bill-${ACTIVE}`), null);
  assert.ok(storage.getItem(`tablesplit.deleted.${ACTIVE}`));
});

test("completed shared rooms drop the shared metadata; unpublished bills report no server copy", async () => {
  const { exports, storage } = setup(seedAll());
  const [doneResult] = deep(exports.deleteSavedBills([DONE]));
  assert.equal(doneResult.unfinished, false);
  assert.equal(storage.getItem(`tablesplit.shared.${DONE}`), null, "completed room drops invite");
  assert.equal(storage.getItem(`tablesplit.owner-${DONE}`), null);
  const { exports: exports2, storage: storage2 } = setup({
    [`tablesplit.bill-${UNKNOWN}`]: JSON.stringify(makeBill(UNKNOWN, { settled: false })),
  });
  const [unpub] = deep(exports2.deleteSavedBills([UNKNOWN]));
  assert.equal(unpub.deleted, true);
  assert.equal(unpub.unfinished, true);
  assert.equal(unpub.sharedRoom, false, "unpublished local bill has no server copy");
});

test("deletion never touches unrelated rooms", async () => {
  const { exports, storage } = setup(seedAll());
  exports.deleteSavedBills([DONE, ACTIVE, PENDING]);
  assert.ok(storage.getItem("tablesplit.bill-UNRELAT1"));
});

test("unknown room codes are marked deleted but report deleted:false", async () => {
  const { exports, storage } = setup(seedAll());
  const [result] = deep(exports.deleteSavedBills([UNKNOWN]));
  assert.equal(result.deleted, false);
  assert.ok(storage.getItem(`tablesplit.deleted.${UNKNOWN}`), "marker still set");
  assert.equal(storage._store.size, Object.keys(seedAll()).length + 1);
});

test("deletion marker semantics: shared-room guard skips saveBill, acceptInvite clears", () => {
  assert.match(sharedRoomSource, /locallyDeleted\(code\)/);
  assert.match(sharedRoomSource, /action !== "publish" && locallyDeleted\(code\)/, "publish bypasses the marker");
  const guard = sharedRoomSource.indexOf('action !== "publish" && locallyDeleted(code)');
  const save = sharedRoomSource.indexOf("saveBill(result.bill)");
  assert.ok(guard > -1 && save > guard, "guard precedes saveBill(result.bill)");
  assert.match(sharedRoomSource, /removeItem\(`tablesplit\.deleted\.\$\{code\}`\)/, "acceptInvite clears the marker");
});

test("listSavedBills no longer returns deleted bills; other rooms still listed", async () => {
  const { exports } = setup(seedAll());
  const before = exports.listSavedBills().length;
  exports.deleteSavedBills([DONE]);
  const after = exports.listSavedBills();
  assert.equal(after.length, before - 1);
  assert.ok(!after.some(b => b.roomCode === DONE));
  assert.ok(after.some(b => b.roomCode === ACTIVE));
});

// --- page wiring: real list refresh after confirmDelete ---
const pageSource = readFileSync(new URL("../app/history/page.tsx", import.meta.url), "utf8");
const i18nSource = readFileSync(new URL("../lib/i18n.ts", import.meta.url), "utf8");

test("confirmDelete re-reads storage and updates the list immediately", () => {
  assert.match(pageSource, /const remaining = refreshSaved\(\);\s*\n\s*setBills\(remaining\);/,
    "confirmDelete must setBills from a fresh read, not rely on storage events");
  assert.match(pageSource, /const refreshSaved = \(\) => listSavedBills\(\)/, "refresh reads real storage");
});

test("Edit appears for any visible record and every row is selectable", () => {
  assert.match(pageSource, /const editToggle = bills\?\.length \? \(/, "Edit shows whenever records exist (nav slot)");
  assert.match(pageSource, /navRight=\{editToggle\}/, "Edit toggle renders in the nav-right slot");
  assert.match(pageSource, /\{managing && \(\s*\n\s*<input type="checkbox"/, "checkbox on every row, no state filter");
  assert.doesNotMatch(pageSource, /history-protected/, "no more dimmed/protected rows");
  assert.match(pageSource, /managing\) \{ event\.preventDefault\(\); toggleSelect/, "row tap selects in edit mode");
});

test("unfinished warning and honest failure handling", () => {
  assert.match(pageSource, /\{t\(lang, K\.deleteUnfinished\)\}/);
  assert.match(i18nSource, /This bill is unfinished\. Removing it here does not settle it or delete the shared room\./);
  assert.match(pageSource, /selectedUnfinished > 0/, "warning only when unfinished bills are selected");
  assert.match(pageSource, /K\.nothingDeleted/, "failure is reported, not faked");
  assert.match(pageSource, /\{t\(lang, K\.deleteOnlyDevice\)\}/);
  assert.match(i18nSource, /These records will be removed from this device only\./);
  assert.match(pageSource, /variant="secondary" onClick=\{\(\) => dialog\.current\?\.close\(\)\}>\{t\(lang, K\.cancel\)\}/);
});
