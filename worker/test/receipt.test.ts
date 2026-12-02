import { describe, expect, it } from "vitest";

import {
  isTruncated,
  parseReceiptReply,
  priceToCents,
  stripCodeFences,
} from "../src/receipt";

describe("priceToCents (string arithmetic, rule: integer sen)", () => {
  it.each([
    ["8.50", 850],
    ["RM 12.00", 1200],
    ["3", 300],
    ["1,234.50", 123450],
    ["-0.02", -2],
  ])('"%s" -> %i', (input, expected) => {
    expect(priceToCents(input)).toBe(expected);
  });

  it("rejects junk that is not a price", () => {
    expect(priceToCents("abc")).toBeNull();
    expect(priceToCents("")).toBeNull();
    expect(priceToCents("1.234")).toBeNull();
  });
});

describe("stripCodeFences", () => {
  it("unwraps a ```json fenced reply", () => {
    expect(stripCodeFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it("passes plain JSON through", () => {
    expect(stripCodeFences('{"a":1}')).toBe('{"a":1}');
  });
});

describe("parseReceiptReply", () => {
  it("parses a plain JSON reply with items and all fields", () => {
    const reply = JSON.stringify({
      items: [
        { name: "Nasi Lemak", price: "8.50" },
        { name: "Teh Tarik x2", price: "6.00" },
      ],
      service: "2.90",
      sst: "1.74",
      rounding: "",
      total: "33.64",
    });
    const result = parseReceiptReply(reply);
    expect(result.items).toEqual([
      { name: "Nasi Lemak", cents: 850 },
      { name: "Teh Tarik x2", cents: 600 },
    ]);
    expect(result.serviceCents).toBe(290);
    expect(result.sstCents).toBe(174);
    expect(result.roundingCents).toBe(0);
    expect(result.totalCents).toBe(3364);
    expect(result.source).toBe("ai");
  });

  it("parses a reply wrapped in a json code fence", () => {
    const reply = '```json\n{"items":[{"name":"Roti Canai x3","price":"4.50"}],"service":"","sst":"","rounding":"","total":"33.62"}\n```';
    const result = parseReceiptReply(reply);
    expect(result.items).toEqual([{ name: "Roti Canai x3", cents: 450 }]);
    expect(result.serviceCents).toBe(0);
    expect(result.totalCents).toBe(3362);
  });

  it("missing total -> null; missing service/sst/rounding -> 0", () => {
    const reply = JSON.stringify({
      items: [{ name: "Mee Goreng", price: "10.00" }],
    });
    const result = parseReceiptReply(reply);
    expect(result.totalCents).toBeNull();
    expect(result.serviceCents).toBe(0);
    expect(result.sstCents).toBe(0);
    expect(result.roundingCents).toBe(0);
  });

  it("drops items with an empty name or 0 sen", () => {
    const reply = JSON.stringify({
      items: [
        { name: "Kuih", price: "1.50" },
        { name: "", price: "2.00" },
        { name: "Free refills", price: "0.00" },
        { name: "Bad line", price: "n/a" },
      ],
      total: "1.50",
    });
    const result = parseReceiptReply(reply);
    expect(result.items).toEqual([{ name: "Kuih", cents: 150 }]);
  });

  it("handles a negative rounding line", () => {
    const reply = JSON.stringify({
      items: [{ name: "Mee Goreng", price: "10.00" }],
      rounding: "-0.02",
    });
    const result = parseReceiptReply(reply);
    expect(result.roundingCents).toBe(-2);
  });

  it("throws on JSON that cannot be read (caller maps to 502 AI_FAILED)", () => {
    expect(() => parseReceiptReply("not json at all")).toThrowError();
  });

  it("parses JSON with extra sentences around it", () => {
    const reply = 'Sure! Here is the receipt:\n{"items":[{"name":"Nasi Lemak","price":"8.50"}],"total":"8.50"}\nHope that helps.';
    const result = parseReceiptReply(reply);
    expect(result.items).toEqual([{ name: "Nasi Lemak", cents: 850 }]);
    expect(result.totalCents).toBe(850);
  });

  it("parses JSON inside a fence with extra text outside it", () => {
    const reply = 'Here you go:\n```json\n{"items":[{"name":"Kuih","price":"1.20"}]}\n```\nAnything else?';
    const result = parseReceiptReply(reply);
    expect(result.items).toEqual([{ name: "Kuih", cents: 120 }]);
  });
});

describe("isTruncated (stop_reason handling)", () => {
  it("treats stop_reason max_tokens as truncated", () => {
    expect(isTruncated({ stop_reason: "max_tokens" })).toBe(true);
  });

  it("treats end_turn, stop_sequence and missing as not truncated", () => {
    expect(isTruncated({ stop_reason: "end_turn" })).toBe(false);
    expect(isTruncated({ stop_reason: "stop_sequence" })).toBe(false);
    expect(isTruncated({})).toBe(false);
  });
});
