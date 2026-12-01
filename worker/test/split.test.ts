import { describe, expect, it } from "vitest";

import {
  allocate,
  computePreview,
  computeSettlement,
  type SplitInput,
  type Share,
} from "../src/split";

// Reference receipt from docs/SPLIT-RULES.md:
// i1 Nasi Lemak 850, i2 Teh Tarik x2 600, i3 Roti Canai x3 450, i4 Mee Goreng 1000.
// Service 290, SST 174, rounding 0, total 3364.
function referenceInput(overrides: Partial<SplitInput> = {}): SplitInput {
  return {
    items: [
      { id: "i1", name: "Nasi Lemak", cents: 850 },
      { id: "i2", name: "Teh Tarik x2", cents: 600 },
      { id: "i3", name: "Roti Canai x3", cents: 450 },
      { id: "i4", name: "Mee Goreng", cents: 1000 },
    ],
    members: [
      { id: "mA", name: "A", claims: ["i1", "i2"], done: true, paid: false },
      { id: "mB", name: "B", claims: ["i2", "i3", "i4"], done: true, paid: false },
    ],
    serviceCents: 290,
    sstCents: 174,
    roundingCents: 0,
    totalCents: 3364,
    payerId: "mA",
    ...overrides,
  };
}

function sharesByMember(shares: Share[]): Map<string, Share> {
  return new Map(shares.map((s) => [s.memberId, s]));
}

// Rule 1/7 invariant: every number is an integer, the field sum equals the
// member total, nothing is lost or created, and nobody owes a negative total.
// (roundingCents and adjustCents may legitimately be negative: rules 4 and 5.)
function expectIntegerSumNoNegative(shares: Share[], total: number) {
  expect(shares.length).toBeGreaterThan(0);
  for (const s of shares) {
    for (const value of [
      s.subtotalCents,
      s.serviceCents,
      s.sstCents,
      s.roundingCents,
      s.adjustCents,
      s.totalCents,
    ]) {
      expect(Number.isInteger(value)).toBe(true);
    }
    expect(s.subtotalCents + s.serviceCents + s.sstCents + s.roundingCents + s.adjustCents).toBe(
      s.totalCents,
    );
    expect(s.totalCents).toBeGreaterThanOrEqual(0);
  }
  const sum = shares.reduce((acc, s) => acc + s.totalCents, 0);
  expect(sum).toBe(total);
}

describe("allocate", () => {
  it("splits 1000 between three members as 334, 333, 333 (rule 2)", () => {
    expect(allocate(1000, [1, 1, 1], 0)).toEqual([334, 333, 333]);
  });

  it("breaks ties by rotating the starting member (rule 2)", () => {
    // Same split, but the extra cent goes to the member at startIndex.
    expect(allocate(1000, [1, 1, 1], 1)).toEqual([333, 334, 333]);
    expect(allocate(1000, [1, 1, 1], 2)).toEqual([333, 333, 334]);
  });

  it("keeps zero-weight members at zero and loses nothing", () => {
    const out = allocate(900, [0, 1, 2], 0);
    expect(out).toEqual([0, 300, 600]);
    expect(out.reduce((a, b) => a + b, 0)).toBe(900);
  });

  it("returns exact split when weights divide the total evenly", () => {
    expect(allocate(900, [1, 2], 0)).toEqual([300, 600]);
  });
});

describe("computePreview (rule 6)", () => {
  it("charges only the claimed share of service, SST and difference", () => {
    const input = referenceInput();
    const shares = computePreview(input);
    const byMember = sharesByMember(shares);

    // i2 is shared: A claims i1+i2, B claims i2+i3+i4.
    // A dishes 850 + 300 = 1150. All dishes = 2900, A's claimed dishes = 1150.
    const a = byMember.get("mA")!;
    expect(a.subtotalCents).toBe(1150);
    // allocated = round(amount x claimed / all): service round(290*1150/2900)=115,
    // SST round(174*1150/2900)=69. Total matches, so adjust 0.
    expect(a.serviceCents).toBe(115);
    expect(a.sstCents).toBe(69);
    expect(a.adjustCents).toBe(0);
    expect(a.roundingCents).toBe(0);
    // Preview covers both members, but only claimed dishes count: sum of the
    // preview totals = A's claimed share + B's claimed share (rules 6 and 2).
    const b = byMember.get("mB")!;
    expect(b.subtotalCents).toBe(1750);
    expectIntegerSumNoNegative(shares, 1150 + 1750 + 115 + 175 + 69 + 105);
  });

  it("allocates the difference only on the claimed share", () => {
    // Total 3374 is 10 more than the lines: claimed amounts scale too.
    const input = referenceInput({ totalCents: 3374 });
    const shares = computePreview(input);
    expectIntegerSumNoNegative(shares, 3374);
  });

  it("skips unclaimed dishes: m2 claims i1, m3 claims i3+i4, i2 unclaimed", () => {
    // Reference receipt: i1 850, i2 600, i3 450, i4 1000. All dishes = 2900.
    // Claimed = 850 + 450 + 1000 = 2300; m2 holds 850/2300, m3 1450/2300.
    // Rule 6: service/SST charged only on the claimed share, then split
    // between claimers by their dish subtotal (largest remainder).
    const input = referenceInput({
      members: [
        { id: "m1", name: "A", claims: [], done: true, paid: false },
        { id: "m2", name: "B", claims: ["i1"], done: true, paid: false },
        { id: "m3", name: "C", claims: ["i3", "i4"], done: true, paid: false },
      ],
      payerId: "m1",
    });
    const shares = computePreview(input);
    const byMember = sharesByMember(shares);

    // m2 claims 850 of 2300 claimed dishes (i2 worth 600 unclaimed).
    const m2 = byMember.get("m2")!;
    expect(m2.subtotalCents).toBe(850);
    expect(m2.serviceCents).toBe(85);
    expect(m2.sstCents).toBe(51);
    expect(m2.totalCents).toBe(986);

    const m3 = byMember.get("m3")!;
    expect(m3.subtotalCents).toBe(1450);
    expect(m3.serviceCents).toBe(145);
    expect(m3.sstCents).toBe(87);
    expect(m3.totalCents).toBe(1682);

    // m1 with no claims: every field 0 (rule 8).
    const m1 = byMember.get("m1")!;
    expect(m1.subtotalCents).toBe(0);
    expect(m1.serviceCents).toBe(0);
    expect(m1.sstCents).toBe(0);
    expect(m1.roundingCents).toBe(0);
    expect(m1.adjustCents).toBe(0);
    expect(m1.totalCents).toBe(0);

    expectIntegerSumNoNegative(shares, 986 + 1682);
  });

  it("all dishes unclaimed: everyone 0 in every field, no error", () => {
    const input = referenceInput({
      members: [
        { id: "m1", name: "A", claims: [], done: true, paid: false },
        { id: "m2", name: "B", claims: [], done: true, paid: false },
      ],
      payerId: "m1",
    });
    const shares = computePreview(input);
    for (const share of shares) {
      expect(share.subtotalCents).toBe(0);
      expect(share.serviceCents).toBe(0);
      expect(share.sstCents).toBe(0);
      expect(share.roundingCents).toBe(0);
      expect(share.adjustCents).toBe(0);
      expect(share.totalCents).toBe(0);
    }
  });
});

describe("computeSettlement (rules 1-5, 7, 8)", () => {
  it("matches the reference example: A 1334, B 2030, sum 3364", () => {
    const shares = computeSettlement(referenceInput());
    const byMember = sharesByMember(shares);

    const a = byMember.get("mA")!;
    expect(a.subtotalCents).toBe(1150);
    expect(a.serviceCents).toBe(115);
    expect(a.sstCents).toBe(69);
    expect(a.roundingCents).toBe(0);
    expect(a.adjustCents).toBe(0);
    expect(a.totalCents).toBe(1334);

    const b = byMember.get("mB")!;
    expect(b.subtotalCents).toBe(1750);
    expect(b.serviceCents).toBe(175);
    expect(b.sstCents).toBe(105);
    expect(b.roundingCents).toBe(0);
    expect(b.adjustCents).toBe(0);
    expect(b.totalCents).toBe(2030);

    expectIntegerSumNoNegative(shares, 3364);
  });

  it("three members share one dish of 1000: they pay 334, 333, 333", () => {
    const input: SplitInput = {
      items: [{ id: "i1", name: "Mee Goreng", cents: 1000 }],
      members: [
        { id: "mA", name: "A", claims: ["i1"], done: true, paid: false },
        { id: "mB", name: "B", claims: ["i1"], done: true, paid: false },
        { id: "mC", name: "C", claims: ["i1"], done: true, paid: false },
      ],
      serviceCents: 0,
      sstCents: 0,
      roundingCents: 0,
      totalCents: 1000,
      payerId: "mA",
    };
    const shares = computeSettlement(input);
    const byMember = sharesByMember(shares);
    expect(byMember.get("mA")!.totalCents).toBe(334);
    expect(byMember.get("mB")!.totalCents).toBe(333);
    expect(byMember.get("mC")!.totalCents).toBe(333);
    expectIntegerSumNoNegative(shares, 1000);
  });

  it("rounding -2 and total 3362: the payer carries the rounding alone", () => {
    const input = referenceInput({ roundingCents: -2, totalCents: 3362 });
    const shares = computeSettlement(input);
    const byMember = sharesByMember(shares);

    // Payer mA: dishes+service+SST = 1334, rounding -2 => 1332.
    expect(byMember.get("mA")!.roundingCents).toBe(-2);
    expect(byMember.get("mA")!.totalCents).toBe(1332);
    expect(byMember.get("mB")!.roundingCents).toBe(0);
    expect(byMember.get("mB")!.totalCents).toBe(2030);
    expectIntegerSumNoNegative(shares, 3362);
  });

  it("total 3374 (10 more than the lines): adjust A 4, B 6", () => {
    const input = referenceInput({ totalCents: 3374 });
    const shares = computeSettlement(input);
    const byMember = sharesByMember(shares);

    // A 1334 + 4 = 1338, B 2030 + 6 = 2036. 1338 + 2036 = 3374.
    expect(byMember.get("mA")!.adjustCents).toBe(4);
    expect(byMember.get("mA")!.totalCents).toBe(1338);
    expect(byMember.get("mB")!.adjustCents).toBe(6);
    expect(byMember.get("mB")!.totalCents).toBe(2036);
    expectIntegerSumNoNegative(shares, 3374);
  });

  it("a member with no claims owes 0 in every field (rule 8)", () => {
    const input = referenceInput({
      members: [
        { id: "mA", name: "A", claims: ["i1", "i2"], done: true, paid: false },
        { id: "mB", name: "B", claims: ["i2", "i3", "i4"], done: true, paid: false },
        { id: "mC", name: "C", claims: [], done: true, paid: false },
      ],
    });
    const shares = computeSettlement(input);
    const c = sharesByMember(shares).get("mC")!;
    expect(c.subtotalCents).toBe(0);
    expect(c.serviceCents).toBe(0);
    expect(c.sstCents).toBe(0);
    expect(c.roundingCents).toBe(0);
    expect(c.adjustCents).toBe(0);
    expect(c.totalCents).toBe(0);
    expectIntegerSumNoNegative(shares, 3364);
  });

  it("throws SPLIT_MISMATCH when a member total would go negative (rule 7)", () => {
    // A rounding line far larger than the payer's share drives the payer's
    // total below zero; the split must refuse instead of showing a debt that
    // cannot exist.
    const input = referenceInput({ roundingCents: -2000, totalCents: 1364 });
    expect(() => computeSettlement(input)).toThrowError(
      expect.objectContaining({ code: "SPLIT_MISMATCH" }),
    );
  });

  it("rejects non-integer input cents (rule 1)", () => {
    const input = referenceInput();
    input.items[0].cents = 850.5;
    expect(() => computeSettlement(input)).toThrowError(/integer/i);
  });
});

describe("even-split rooms (rule 9: no items, split by headcount)", () => {
  function evenSplitInput(overrides: Partial<SplitInput> = {}): SplitInput {
    return {
      items: [],
      members: [
        { id: "mA", name: "A", claims: [], done: true, paid: false },
        { id: "mB", name: "B", claims: [], done: true, paid: false },
        { id: "mC", name: "C", claims: [], done: true, paid: false },
      ],
      serviceCents: 0,
      sstCents: 0,
      roundingCents: 0,
      totalCents: 1000,
      payerId: "mA",
      ...overrides,
    };
  }

  it("settle: total 1000, 3 members -> 334, 333, 333", () => {
    const shares = computeSettlement(evenSplitInput());
    const byMember = sharesByMember(shares);

    expect(byMember.get("mA")!.subtotalCents).toBe(0);
    expect(byMember.get("mA")!.serviceCents).toBe(0);
    expect(byMember.get("mA")!.sstCents).toBe(0);
    expect(byMember.get("mA")!.roundingCents).toBe(0);
    expect(byMember.get("mA")!.adjustCents).toBe(334);
    expect(byMember.get("mA")!.totalCents).toBe(334);

    expect(byMember.get("mB")!.totalCents).toBe(333);
    expect(byMember.get("mC")!.totalCents).toBe(333);
    expectIntegerSumNoNegative(shares, 1000);
  });

  it("settle: total 3364, service 290, SST 174, 2 members -> 1682 each", () => {
    const input = evenSplitInput({
      members: [
        { id: "mA", name: "A", claims: [], done: true, paid: false },
        { id: "mB", name: "B", claims: [], done: true, paid: false },
      ],
      serviceCents: 290,
      sstCents: 174,
      totalCents: 3364,
    });
    const shares = computeSettlement(input);
    const byMember = sharesByMember(shares);

    for (const id of ["mA", "mB"]) {
      const s = byMember.get(id)!;
      expect(s.subtotalCents).toBe(0);
      expect(s.serviceCents).toBe(145);
      expect(s.sstCents).toBe(87);
      expect(s.adjustCents).toBe(1450);
      expect(s.totalCents).toBe(1682);
    }
    expectIntegerSumNoNegative(shares, 3364);
  });

  it("settle: rounding is still carried by the payer alone", () => {
    const input = evenSplitInput({
      members: [
        { id: "mA", name: "A", claims: [], done: true, paid: false },
        { id: "mB", name: "B", claims: [], done: true, paid: false },
      ],
      serviceCents: 290,
      sstCents: 174,
      roundingCents: -2,
      totalCents: 3362,
    });
    const shares = computeSettlement(input);
    const byMember = sharesByMember(shares);

    expect(byMember.get("mA")!.roundingCents).toBe(-2);
    // 3362 - 290 - 174 + 2 = 2900 -> 1450 each; mA: 1450+145+87-2 = 1680.
    expect(byMember.get("mA")!.totalCents).toBe(1680);
    expect(byMember.get("mB")!.totalCents).toBe(1682);
    expectIntegerSumNoNegative(shares, 3362);
  });

  it("preview follows rule 9 too", () => {
    const input = evenSplitInput({
      members: [
        { id: "mA", name: "A", claims: [], done: true, paid: false },
        { id: "mB", name: "B", claims: [], done: true, paid: false },
      ],
      serviceCents: 290,
      sstCents: 174,
      totalCents: 3364,
    });
    const shares = computePreview(input);
    const byMember = sharesByMember(shares);

    for (const id of ["mA", "mB"]) {
      const s = byMember.get(id)!;
      expect(s.subtotalCents).toBe(0);
      expect(s.serviceCents).toBe(145);
      expect(s.sstCents).toBe(87);
      expect(s.adjustCents).toBe(1450);
      expect(s.totalCents).toBe(1682);
    }
    expectIntegerSumNoNegative(shares, 3364);
  });
});
