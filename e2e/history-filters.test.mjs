import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const deep = v => JSON.parse(JSON.stringify(v));

// Unit coverage for the History grouping/filter helpers, on the real
// TypeScript in an isolated VM with synthetic bills spanning two years.

const historySource = readFileSync(new URL("../lib/bill-history.ts", import.meta.url), "utf8");

function makeStorage() {
  const store = new Map();
  return { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), key: i => [...store.keys()][i] ?? null, get length() { return store.size; } };
}
function setup() {
  const storage = makeStorage();
  const exports = {};
  vm.runInNewContext(ts.transpileModule(historySource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, localStorage: storage, structuredClone, JSON,
    require(name) {
      if (name === "./bill") return { payerMemberId: b => b.payer.memberId ?? null, computeSplit: b => ({ shares: b.members.map(m => ({ memberId: m.id, totalCents: m.claims.length ? 500 : 0 })) }) };
      if (name === "./practice-room") return {
        getCurrentMemberId: () => "me-x",
        isRoomOwner: () => true,
        loadBill: code => { try { const b = storage.getItem(`tablesplit.bill-${code}`) && JSON.parse(storage.getItem(`tablesplit.bill-${code}`)); return b ? structuredClone(b) : null; } catch { return null; } },
        memberUrl: (c, p) => p,
      };
      throw new Error(name);
    },
  });
  return { exports, storage };
}

const day = (y, m, d) => new Date(y, m, d).getTime();
function bill(code, { year, month, day: d, payer, settled = true, paid = true, title = "" }) {
  return {
    roomCode: code, mode: "equal", title,
    items: [{ id: "i1", name: "Nasi lemak", cents: 1000 }],
    members: [{ id: `me-${code}`, name: "Toto", colour: "#2948B8", paid, claims: ["i1"] }, { id: `o-${code}`, name: payer, colour: "#9B5130", paid: true, claims: [] }],
    serviceCents: 0, sstCents: 0, roundingCents: 0, receiptTotalCents: 1000,
    createdAt: day(year, month, d), settled,
    payer: { name: payer, phone: "", qrDataUrl: "", memberId: `me-${code}` },
  };
}

// Two years, several months, three payers.
const FIXTURE = [
  bill("AAA00001", { year: 2026, month: 11, day: 1, payer: "Wei Lin" }),        // Dec 2026
  bill("AAA00002", { year: 2026, month: 11, day: 15, payer: "Aina" }),          // Dec 2026, another payer
  bill("AAA00003", { year: 2026, month: 0,  day: 5, payer: "Wei Lin" }),        // Jan 2026
  bill("AAA00004", { year: 2025, month: 11, day: 20, payer: "Wei Lin" }),       // Dec 2025
  bill("AAA00005", { year: 2025, month: 11, day: 25, payer: "Kai", settled: false }), // Dec 2025, active
];

test("options: years newest first, months ascending, payers deduped and sorted", () => {
  const { exports } = setup();
  const { years, months, payers } = exports.historyFilterOptions(FIXTURE);
  assert.deepEqual(deep(years), [2026, 2025]);
  assert.deepEqual(deep(months), [0, 11]);
  assert.deepEqual(deep(payers), ["Aina", "Kai", "Wei Lin"]);
});

test("year filter splits December 2026 from December 2025", () => {
  const { exports } = setup();
  const dec2026 = exports.filterHistory(FIXTURE, "all", "", { year: "2026", month: "11", payer: "all" });
  assert.equal(dec2026.length, 2);
  const dec2025 = exports.filterHistory(FIXTURE, "all", "", { year: "2025", month: "11", payer: "all" });
  assert.equal(dec2025.length, 2);
});

test("month alone matches across both years; year+month combine", () => {
  const { exports } = setup();
  const bothDecembers = exports.filterHistory(FIXTURE, "all", "", { year: "all", month: "11", payer: "all" });
  assert.equal(bothDecembers.length, 4, "month filter spans years");
  const dec2026WeiLin = exports.filterHistory(FIXTURE, "all", "", { year: "2026", month: "11", payer: "Wei Lin" });
  assert.equal(dec2026WeiLin.length, 1);
  assert.equal(dec2026WeiLin[0].payer.name, "Wei Lin");
});

test("payer filter matches the display name exactly", () => {
  const { exports } = setup();
  const wei = exports.filterHistory(FIXTURE, "all", "", { year: "all", month: "all", payer: "Wei Lin" });
  assert.equal(wei.length, 3);
  const kai = exports.filterHistory(FIXTURE, "all", "", { year: "all", month: "all", payer: "Kai" });
  assert.equal(kai.length, 1);
  assert.equal(kai[0].settled, false, "Kai's active bill matches too");
});

test("status + search compose with the date filters", () => {
  const { exports } = setup();
  const active2025 = exports.filterHistory(FIXTURE, "active", "", { year: "2025", month: "all", payer: "all" });
  assert.equal(active2025.length, 1);
  const searchRoom = exports.filterHistory(FIXTURE, "all", "AAA00001", { year: "all", month: "all", payer: "all" });
  assert.equal(searchRoom.length, 1);
});

test("grouping: newest month first, January 2026 never merges with December", () => {
  const { exports } = setup();
  const groups = exports.groupHistoryByMonth(FIXTURE);
  assert.deepEqual(deep(groups.map(g => g.label)), ["December 2026", "January 2026", "December 2025"]);
  const dec2026 = groups[0];
  assert.equal(dec2026.bills.length, 2);
  // inside a group, newest first: day 15 before day 1
  assert.ok(dec2026.bills[0].createdAt > dec2026.bills[1].createdAt);
});

test("custom bill titles still group and the record keeps the payer name", () => {
  const { exports } = setup();
  const titled = [bill("AAA00009", { year: 2026, month: 2, day: 3, payer: "Aina", title: "Team dinner" })];
  const groups = exports.groupHistoryByMonth(titled);
  assert.equal(groups[0].label, "March 2026");
  assert.equal(titled[0].payer.name, "Aina");
});

// --- page wiring ---
const pageSource = readFileSync(new URL("../app/history/page.tsx", import.meta.url), "utf8");
const i18nSource = readFileSync(new URL("../lib/i18n.ts", import.meta.url), "utf8");

test("page: selection collapses to visible rows on any filter/search change", () => {
  assert.match(pageSource, /const visible = bills \? filterHistory\(bills, filter, query, filters\) : \[\];/);
  assert.match(pageSource, /const visibleCodes = new Set\(visible\.map\(b => b\.roomCode\)\);\s*\n\s*const kept = \[\.\.\.current\]\.filter\(code => visibleCodes\.has\(code\)\);/,
    "selection must drop rows hidden by filters/search");
});

test("page: no-matching state differs from the true empty state; Start a bill stays removed", () => {
  assert.match(pageSource, /K\.noMatching/);
  assert.match(i18nSource, /No matching bills/);
  assert.match(pageSource, /K\.noBillsYet/);
  assert.match(i18nSource, /No bills yet/);
  assert.doesNotMatch(pageSource, /Start a bill/, "Start a bill must stay removed");
  assert.doesNotMatch(i18nSource, /"Start a bill"/, "Start a bill must stay removed");
});

test("page: filters panel and Clear filters exist; delete semantics untouched", () => {
  assert.match(pageSource, /K\.clearFilters/);
  assert.match(i18nSource, /Clear filters/);
  assert.match(pageSource, /historyFilterOptions\(bills\)/);
  assert.match(pageSource, /groupHistoryByMonth\(visible\)/);
  assert.match(pageSource, /K\.paidByLine, \{ name: bill\.payer\.name \}/, "payer name always visible on the record");
  assert.match(i18nSource, /Paid by \{name\}/);
  assert.match(pageSource, /deleteSavedBills\(codes\)/, "delete flow unchanged");
});

