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

function setup({ native = false, status = 200, payload = good, decode = true, networkError = false } = {}) {
  const requests = [];
  const sizes = [];
  const logs = [];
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
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === "@capacitor/core") return { Capacitor: { isNativePlatform: () => native }, CapacitorHttp: { request: opt => send(opt.url, opt.data) } };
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
    fetch: (url, options) => send(url, JSON.parse(options.body)),
  });
  return { scan: url => exports.scanReceiptOnServer("AABBCCDD", url), requests, sizes, logs };
}

test("long receipt preserves text resolution and encodes JPEG", async () => {
  const s = setup();
  const result = await s.scan("data:image/heic;base64,QUJD");
  assert.equal(result.scan.items[0].cents, 450);
  assert.deepEqual(s.sizes[0], [533, 3200, "image/jpeg"]);
  assert.deepEqual(s.requests[0], { url: "https://splitlah.example/api/receipt", data: { dataUrl: jpeg } });
});

test("unsupported photo is rejected locally when it cannot be decoded", async () => {
  const s = setup({ decode: false });
  assert.equal((await s.scan("data:image/heic;base64,QUJD")).failure, "photo");
  assert.equal(s.requests.length, 0);
});

test("native HTTP bridge accepts a stringified JSON response", async () => {
  const s = setup({ native: true, payload: JSON.stringify(good) });
  assert.equal((await s.scan(jpeg)).scan.totalCents, 450);
});

for (const [status, expected] of [[400, "photo"], [413, "photo"], [422, "no-items"], [429, "rate-limit"], [502, "service"], [503, "service"]]) {
  test(`Worker ${status} produces ${expected}`, async () => {
    const s = setup({ status });
    assert.equal((await s.scan(jpeg)).failure, expected);
    assert.equal(s.logs[0][1], `${expected} (${status})`);
  });
}

test("connection failures are classified without leaking data", async () => {
  const s = setup({ networkError: true });
  assert.equal((await s.scan(jpeg)).failure, "network");
  assert.deepEqual(s.logs, [["receipt-scan", "network"]]);
});

test("empty results and invalid prices are not presented as successful AI results", async () => {
  const s = setup({ payload: { items: [{ name: " ", cents: 100 }, { name: "Tea", cents: -1 }] } });
  assert.equal((await s.scan(jpeg)).failure, "no-items");
});
