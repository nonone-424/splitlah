import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { execSync } from "node:child_process";

// i18n coverage: every K.<name> referenced from any page/component must exist
// in BOTH the English and Bahasa Melayu dictionaries with non-empty text.
// Also catches duplicate dictionary keys (a later add silently overwriting).

const libSrc = readFileSync(new URL("../lib/i18n.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(libSrc, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;

const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, key: () => null, length: 0 };
const exports = {};
vm.runInNewContext(compiled, {
  exports, localStorage: storage,
  window: { dispatchEvent: () => {}, addEventListener: () => {}, removeEventListener: () => {} },
  CustomEvent: class CustomEvent { constructor(type, opts) { this.type = type; this.detail = opts?.detail; } },
  require: () => ({ useEffect: () => {}, useState: v => [v, () => {}] }),
});

const { getLang, setLang, t, K } = exports;

// 1) every K property is a non-empty string (the dictionary itself is complete)
const dictKeys = Object.values(K);
test(`dictionary: all ${dictKeys.length} keys are non-empty strings in English`, () => {
  const bad = dictKeys.filter(k => { const s = t("en", k); return typeof s !== "string" || !s.trim(); });
  assert.deepEqual(bad, []);
});

// 2) same keys must exist in Bahasa Melayu, non-empty, and not fall back to
// the English text or the raw key (a missing BM entry returns en[key] or key)
test("dictionary: all keys non-empty in Bahasa Melayu (no silent English fallback, no raw key names)", () => {
  // Keys that are intentionally identical in both languages (SST, the
  // language names themselves) are whitelisted.
  const sameAllowed = new Set(["home.english", "home.malay", "review.sst", "share.sst"]);
  const missing = dictKeys.filter(k => {
    const en = t("en", k);
    const bm = t("ms", k);
    if (sameAllowed.has(k)) return false;
    return typeof bm !== "string" || !bm.trim() || bm === k || bm === en;
  });
  assert.deepEqual(missing, []);
});

// 3) pages reference only keys that exist
const pageFiles = execSync(
  `grep -rl "K\\." app components --include='*.tsx'`,
  { cwd: new URL("..", import.meta.url).pathname }
).toString().trim().split("\n").filter(Boolean);

test(`all ${pageFiles.length} translated files reference only registered keys`, () => {
  const referenced = new Set();
  for (const file of pageFiles) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    for (const m of src.matchAll(/\bK\.(\w+)/g)) referenced.add(m[1]);
  }
  const missing = [...referenced].filter(name => !(name in K));
  assert.deepEqual(missing, []);
});

// 4) no duplicate dictionary registration (later add overwrites earlier)
test("no duplicate dictionary keys (last add would silently overwrite)", () => {
  const seen = new Map();
  for (const m of libSrc.matchAll(/add\("([\w.]+)"/g)) {
    const key = m[1];
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const dupes = [...seen.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  assert.deepEqual(dupes, []);
});

// 5) the two buttons from the acceptance screenshot exist in both languages
test("summary/table buttons: Jemput lebih ramai rakan / Selesaikan bil in BM", () => {
  assert.equal(t("en", "table.inviteMore"), "Invite more friends");
  assert.equal(t("en", "table.settleBill"), "Settle bill");
  assert.equal(t("ms", "table.inviteMore"), "Jemput lebih ramai rakan");
  assert.equal(t("ms", "table.settleBill"), "Selesaikan bil");
});
