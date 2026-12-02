import { test } from "node:test";
import assert from "node:assert/strict";
import { formatRM, parseRM } from "./money.ts";

test("formatRM basic", () => {
  assert.equal(formatRM(850), "RM 8.50");
  assert.equal(formatRM(0), "RM 0.00");
  assert.equal(formatRM(3364), "RM 33.64");
});

test("formatRM negative (rounding carried by payer)", () => {
  assert.equal(formatRM(-2), "-RM 0.02");
});

test("parseRM basic", () => {
  assert.equal(parseRM("8.50"), 850);
  assert.equal(parseRM("8.7"), 870);
  assert.equal(parseRM("36.00"), 3600);
});

test("parseRM float trap", () => {
  // parseFloat("8.70") * 100 would be 869.9999...
  assert.equal(parseRM("8.70"), 870);
});

test("parseRM with prefix and spaces", () => {
  assert.equal(parseRM("RM 8.50"), 850);
  assert.equal(parseRM("  12.25 "), 1225);
});

test("parseRM invalid", () => {
  assert.equal(parseRM(""), 0);
  assert.equal(parseRM("abc"), 0);
});

test("round trip", () => {
  assert.equal(parseRM(formatRM(1234)), 1234);
});
