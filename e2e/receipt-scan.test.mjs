import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Test the client's actual TypeScript in isolation, with fake photos and a
// fake Worker response. No real receipt, network call or API key is needed.
const source = readFileSync(new URL("../lib/ilmu-scan.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const jpeg = "data:image/jpeg;base64,QUJD";
const good = { items: [{ name: "Tea", cents: 450 }], serviceCents: 0, sstCents: 0, totalCents: 450 };

function setup({ native = false, status = 200, payload = good, decode = true, fetchError = false, nativeFallback = false } = {}) {
  const requests = [];
  const sizes = [];
  const logs = [];
  const transports = [];
  const exports = {};
  const canvas = {
    width: 0, height: 0,
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toDataURL(type) { sizes.push([this.width, this.height, type]); return jpeg; },
  };
  const send = async (url, data) => {
    requests.push({ url, data });
    if (networkError) throw new Error("offline");
    return { status, ok: status === 200, json: async () => payload, data: payload };
  };
  let networkError = fetchError;
  const nativeSend = async (url, data) => {
    transports.push("native");
    if (networkError && !nativeFallback) throw new Error("offline");
    networkError = false;
    return send(url, data);
  };
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === "@capacitor/core") return { Capacitor: { isNativePlatform: () => native }, CapacitorHttp: { request: opt => nativeSend(opt.url, opt.data) } };
      if (name === "./shared-room") return { roomOrigin: () => "https://stale.invalid" };
      if (name === "./practice-room") return { PRACTICE_ROOM_CODE: "AABBCCDD" };
      if (name === "./client-log") return { logClientError: (...args) => logs.push(args) };
      throw new Error(name);
    },
    Image: class {
      naturalWidth = 1000; naturalHeight = 6000;
      set src(_) { queueMicrotask(() => decode ? this.onload() : this.onerror()); }
    },
    document: { createElement: () => canvas },
    location: { protocol: "https:", origin: "https://splitlah.example" },
    process: { env: {} }, AbortController, setTimeout, clearTimeout, queueMicrotask,
    fetch: async (url, options) => {
      transports.push("fetch");
      if (fetchError) throw new Error("offline");
      return send(url, JSON.parse(options.body));
    },
  });
  return { scan: url => exports.scanReceiptOnServer("AABBCCDD", url), requests, sizes, logs, transports };
}

test("long receipt preserves text resolution and encodes JPEG", async () => {
  const s = setup();
  const result = await s.scan("data:image/heic;base64,QUJD");
  assert.equal(result.scan.items[0].cents, 450);
  assert.deepEqual(s.sizes[0], [533, 3200, "image/jpeg"]);
  assert.deepEqual(s.requests[0], { url: "https://splitlah.example/api/receipt", data: { dataUrl: jpeg } });
  // Same-origin fetch is the primary transport, even in the native app.
  assert.deepEqual(s.transports, ["fetch"]);
});

test("unsupported photo is rejected locally when it cannot be decoded", async () => {
  const s = setup({ decode: false });
  assert.equal((await s.scan("data:image/heic;base64,QUJD")).failure, "photo");
  assert.equal(s.requests.length, 0);
});

test("native HTTP bridge accepts a stringified JSON response when fetch cannot reach the network", async () => {
  const s = setup({ native: true, fetchError: true, nativeFallback: true, payload: JSON.stringify(good) });
  assert.equal((await s.scan(jpeg)).scan.totalCents, 450);
  assert.deepEqual(s.transports, ["fetch", "native"]);
});

test("fetch rejection on web only is classified as network", async () => {
  const s = setup({ fetchError: true });
  assert.equal((await s.scan(jpeg)).failure, "network");
  assert.deepEqual(s.transports, ["fetch"]);
});

test("server error responses are not retried over the native transport", async () => {
  const s = setup({ native: true, status: 503 });
  assert.equal((await s.scan(jpeg)).failure, "service");
  assert.deepEqual(s.transports, ["fetch"]);
});

for (const [status, expected] of [[400, "photo"], [413, "photo"], [422, "no-items"], [429, "rate-limit"], [502, "service"], [503, "service"]]) {
  test(`Worker ${status} produces ${expected}`, async () => {
    const s = setup({ status });
    assert.equal((await s.scan(jpeg)).failure, expected);
    assert.match(s.logs[0][1], new RegExp(`${expected}`));
  });
}

test("connection failures are classified without leaking data", async () => {
  const s = setup({ fetchError: true });
  assert.equal((await s.scan(jpeg)).failure, "network");
  assert.match(s.logs[0][1], /^network/);
});

test("empty results and invalid prices are not presented as successful AI results", async () => {
  const s = setup({ payload: { items: [{ name: " ", cents: 100 }, { name: "Tea", cents: -1 }] } });
  assert.equal((await s.scan(jpeg)).failure, "no-items");
});

// --- receipt-parse identifier / absurd-amount guards ---
const parseSource = readFileSync(new URL("../lib/receipt-parse.ts", import.meta.url), "utf8");
const parseCompiled = ts.transpileModule(parseSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;

function parseContext(extra = {}) {
  const exports = {};
  vm.runInNewContext(parseCompiled, {
    exports, require: () => { throw new Error("no imports expected"); }, ...extra,
  });
  return exports;
}

test("barcode-style long digits are never read as an item price", async () => {
  const { parseReceipt } = parseContext();
  const parsed = parseReceipt([
    "MILK 2L          7.50",
    "BARCODE 9554100161389",
    "TOTAL            7.50",
  ]);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].cents, 750);
  assert.equal(parsed.totalCents, 750);
});

test("an absurd line amount above RM 10,000 is dropped", async () => {
  const { parseReceipt } = parseContext();
  const parsed = parseReceipt([
    "FISH  9554100161389.00",
    "TEA        3.50",
    "TOTAL      3.50",
  ]);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].name, "TEA");
});

test("a genuinely large bill still parses", async () => {
  const { parseReceipt } = parseContext();
  const parsed = parseReceipt([
    "BANQUET HALL A   1,288.00",
    "BANQUET HALL B     986.50",
    "TOTAL             2,274.50",
  ]);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.totalCents, 227450);
});

test("phone numbers and order ids on meta lines stay out of amounts", async () => {
  const { parseReceipt } = parseContext();
  const parsed = parseReceipt([
    "RECEIPT NO 881234",
    "TEL 03-89245112",
    "ORDER 998877",
    "MEAJI GORENG   6.20",
    "TOTAL          6.20",
  ]);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.totalCents, 620);
});
