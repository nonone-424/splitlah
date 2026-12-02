import { describe, expect, it } from "vitest";

import { DEMO_CREATE_BODY, DEMO_SEED_MEMBERS } from "../src/demo";
import { computeSettlement, type SplitInput, type SplitMember } from "../src/split";

// The demo room as the Room object stores it: the payer "You" is m1, the
// seeded members follow (Aisyah m2, Wei Jie m3), item ids are i1..iN in the
// order of DEMO_CREATE_BODY.items.
function demoRoomSplitInput(youClaims: string[]): SplitInput {
  const items = DEMO_CREATE_BODY.items.map((item, index) => ({
    id: `i${index + 1}`,
    name: item.name,
    cents: item.cents,
  }));

  const members: SplitMember[] = [
    { id: "m1", name: DEMO_CREATE_BODY.payerName, claims: youClaims, done: true, paid: false },
    ...DEMO_SEED_MEMBERS.map((member, index) => ({
      id: `m${index + 2}`,
      name: member.name,
      claims: [...member.claims],
      done: member.done,
      paid: false,
    })),
  ];

  return {
    items,
    members,
    serviceCents: DEMO_CREATE_BODY.serviceCents,
    sstCents: DEMO_CREATE_BODY.sstCents,
    roundingCents: DEMO_CREATE_BODY.roundingCents,
    totalCents: DEMO_CREATE_BODY.totalCents,
    payerId: "m1",
  };
}

describe("the demo room (endpoint 3)", () => {
  it("matches the reference receipt in docs/SPLIT-RULES.md", () => {
    expect(DEMO_CREATE_BODY.title).toBe("Demo dinner at Kopitiam Maju");
    expect(DEMO_CREATE_BODY.payerName).toBe("You");
    expect(DEMO_CREATE_BODY.items).toEqual([
      { name: "Nasi Lemak", cents: 850 },
      { name: "Teh Tarik x2", cents: 600 },
      { name: "Roti Canai x3", cents: 450 },
      { name: "Mee Goreng", cents: 1000 },
    ]);
    expect(DEMO_CREATE_BODY.serviceCents).toBe(290);
    expect(DEMO_CREATE_BODY.sstCents).toBe(174);
    expect(DEMO_CREATE_BODY.roundingCents).toBe(0);
    expect(DEMO_CREATE_BODY.totalCents).toBe(3364);
  });

  it("seeds Aisyah on i1, Wei Jie on i3 and i4, and leaves i2 unclaimed", () => {
    expect(DEMO_SEED_MEMBERS).toEqual([
      { name: "Aisyah", claims: ["i1"], done: true },
      { name: "Wei Jie", claims: ["i3", "i4"], done: true },
    ]);

    // The unclaimed set, as the room would compute it before "You" picks.
    const claimed = new Set([
      ...DEMO_SEED_MEMBERS.flatMap((member) => member.claims),
    ]);
    const allIds = DEMO_CREATE_BODY.items.map((_, index) => `i${index + 1}`);
    expect(allIds.filter((id) => !claimed.has(id))).toEqual(["i2"]);
  });

  it("settles exactly to 3364 sen with no negative totals once You claims i2", () => {
    const input = demoRoomSplitInput(["i2"]);
    const shares = computeSettlement(input);

    const sum = shares.reduce((acc, share) => acc + share.totalCents, 0);
    expect(sum).toBe(3364);
    for (const share of shares) {
      expect(share.totalCents).toBeGreaterThanOrEqual(0);
      expect(
        share.subtotalCents + share.serviceCents + share.sstCents
          + share.roundingCents + share.adjustCents,
      ).toBe(share.totalCents);
    }
  });
});
