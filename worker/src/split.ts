// Splitting maths per docs/SPLIT-RULES.md. Integer cents only: every operation
// uses Math.floor and remainders, never floating-point rounding of money.

import type { Share } from "../../shared/types";

export type { Share };

export interface SplitItem {
  id: string;
  name: string;
  cents: number;
}

export interface SplitMember {
  id: string;
  name: string;
  claims: string[];
  done: boolean;
  paid: boolean;
}

export interface SplitInput {
  items: SplitItem[];
  members: SplitMember[];
  serviceCents: number;
  sstCents: number;
  roundingCents: number;
  totalCents: number;
  payerId: string;
}

export class SplitMismatchError extends Error {
  code = "SPLIT_MISMATCH";
}

function assertIntegers(input: SplitInput): void {
  const values = [
    input.serviceCents,
    input.sstCents,
    input.roundingCents,
    input.totalCents,
    ...input.items.map((item) => item.cents),
  ];
  if (values.some((value) => !Number.isInteger(value))) {
    throw new Error("All amounts must be integer cents (rule 1)");
  }
}

// Rule 2: split totalCents across weights with the largest-remainder method.
// Leftover cents go one each to the largest fractional parts; ties rotate so
// the member at startIndex receives the first extra cent. Zero-weight members
// always get zero. The outputs always sum to totalCents exactly.
export function allocate(totalCents: number, weights: number[], startIndex: number): number[] {
  const count = weights.length;
  if (count === 0) {
    if (totalCents !== 0) throw new SplitMismatchError();
    return [];
  }

  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weightSum === 0) {
    if (totalCents !== 0) throw new SplitMismatchError();
    return weights.map(() => 0);
  }

  const floors: number[] = [];
  const remainders: number[] = [];
  let allocated = 0;
  for (const weight of weights) {
    const floor = Math.floor((totalCents * weight) / weightSum);
    floors.push(floor);
    remainders.push((totalCents * weight) % weightSum);
    allocated += floor;
  }

  let leftover = totalCents - allocated;

  if (leftover > 0) {
    // Indices ordered by remainder descending; ties rotate from startIndex.
    const order = [...weights.keys()].sort((a, b) => {
      if (remainders[a] !== remainders[b]) return remainders[b] - remainders[a];
      return ((a - startIndex + count) % count) - ((b - startIndex + count) % count);
    });
    for (let i = 0; i < leftover; i++) {
      floors[order[i % count]] += 1;
    }
  } else if (leftover < 0) {
    // Only possible with negative inputs; give back from the smallest remainders.
    const order = [...weights.keys()].sort(
      (a, b) => remainders[a] - remainders[b] || floors[b] - floors[a],
    );
    for (let i = 0; i < -leftover; i++) {
      floors[order[i % count]] -= 1;
    }
  }

  return floors;
}

// Each member's dish subtotal: a dish claimed by k members is split equally
// between them (rule 2), rotating the extra cent by the dish's index.
function dishSubtotals(input: SplitInput): number[] {
  const byMember = new Map(input.members.map((member, index) => [member.id, index]));
  const subtotals = input.members.map(() => 0);

  input.items.forEach((item, itemIndex) => {
    const claimers = input.members.filter((member) => member.claims.includes(item.id));
    if (claimers.length === 0) return; // unclaimed: not part of anyone's share
    const weights = claimers.map(() => 1);
    const startIndex = itemIndex % claimers.length;
    const shares = allocate(item.cents, weights, startIndex);
    claimers.forEach((member, i) => {
      subtotals[byMember.get(member.id)!] += shares[i];
    });
  });

  return subtotals;
}

// Rule 9: an even-split room (no items). Every member's subtotal is 0;
// service and SST split evenly by headcount, rounding stays with the payer,
// and the remainder (total - service - SST - rounding) splits evenly into
// adjustCents. Headcount includes the payer.
function evenSplitShares(input: SplitInput): Share[] {
  const headcount = input.members.length;
  const evenWeights = input.members.map(() => 1);

  const serviceShares = allocate(input.serviceCents, evenWeights, 0);
  const sstShares = allocate(input.sstCents, evenWeights, 0);

  const roundingShares = input.members.map((member) =>
    member.id === input.payerId ? input.roundingCents : 0,
  );

  const remainder =
    input.totalCents - input.serviceCents - input.sstCents - input.roundingCents;
  const adjustShares = allocate(remainder, evenWeights, 0);

  return input.members.map((member, index) => ({
    memberId: member.id,
    subtotalCents: 0,
    serviceCents: serviceShares[index],
    sstCents: sstShares[index],
    roundingCents: roundingShares[index],
    adjustCents: adjustShares[index],
    totalCents:
      serviceShares[index] + sstShares[index] + roundingShares[index] + adjustShares[index],
  }));
}

function isEvenSplit(input: SplitInput): boolean {
  return input.items.length === 0;
}

// Rule 6: preview counts only claimed dishes. Service, SST and the difference
// are charged only on the claimed share: the claimed part of an amount is
// amount x claimedDishes / allDishes rounded by the largest-remainder method,
// then split between the claiming members by their dish subtotal.
export function computePreview(input: SplitInput): Share[] {
  assertIntegers(input);

  if (isEvenSplit(input)) {
    return evenSplitShares(input);
  }

  const allDishes = input.items.reduce((acc, item) => acc + item.cents, 0);
  const subtotals = dishSubtotals(input);
  const claimedDishes = subtotals.reduce((a, b) => a + b, 0);

  // The claimed part of a room-level amount (service, SST, difference):
  // allocate it between "claimed" and "unclaimed" and keep the claimed part.
  const claimedPart = (amount: number): number => {
    if (allDishes === 0 || amount === 0) return 0;
    return allocate(amount, [claimedDishes, allDishes - claimedDishes], 0)[0];
  };

  // Split a claimed amount between members by their claimed dish subtotal.
  const splitBetweenMembers = (amount: number): number[] => {
    if (claimedDishes === 0 || amount === 0) return input.members.map(() => 0);
    return allocate(amount, subtotals, 0);
  };

  const serviceClaimed = claimedPart(input.serviceCents);
  const sstClaimed = claimedPart(input.sstCents);
  const serviceShares = splitBetweenMembers(serviceClaimed);
  const sstShares = splitBetweenMembers(sstClaimed);

  // The receipt difference is also only charged on the claimed share.
  const difference = input.totalCents
    - (allDishes + input.serviceCents + input.sstCents + input.roundingCents);
  const adjustShares = splitBetweenMembers(claimedPart(difference));

  return input.members.map((member, index) => {
    const subtotalCents = subtotals[index];
    const roundingCents = 0;
    const adjustCents = adjustShares[index] ?? 0;
    const totalCents =
      subtotalCents + serviceShares[index] + sstShares[index] + roundingCents + adjustCents;
    return {
      memberId: member.id,
      subtotalCents,
      serviceCents: serviceShares[index],
      sstCents: sstShares[index],
      roundingCents,
      adjustCents,
      totalCents,
    };
  });
}

// Rules 1-5, 7, 8: every dish is claimed at settle time. Throws a
// SPLIT_MISMATCH error when the shares would not add up or a total is negative.
export function computeSettlement(input: SplitInput): Share[] {
  assertIntegers(input);

  if (isEvenSplit(input)) {
    const shares = evenSplitShares(input);
    const sum = shares.reduce((acc, s) => acc + s.totalCents, 0);
    if (sum !== input.totalCents || shares.some((s) => s.totalCents < 0)) {
      throw new SplitMismatchError();
    }
    return shares;
  }

  const subtotals = dishSubtotals(input);
  const subtotalSum = subtotals.reduce((a, b) => a + b, 0);

  // Rules 3: service and SST in proportion to each member's dish subtotal.
  const serviceShares = allocate(input.serviceCents, subtotals, 0);
  const sstShares = allocate(input.sstCents, subtotals, 0);

  // Rule 4: the rounding line is carried entirely by the payer.
  const roundingShares = input.members.map((member) =>
    member.id === input.payerId ? input.roundingCents : 0,
  );

  // Rule 5: the difference is split in proportion to subtotal + service + SST.
  const withCharges = subtotals.map((cents, i) => cents + serviceShares[i] + sstShares[i]);
  const linesTotal = withCharges.reduce((a, b) => a + b, 0) + input.roundingCents;
  const difference = input.totalCents - linesTotal;
  const chargeSum = withCharges.reduce((a, b) => a + b, 0);
  const adjustShares = chargeSum === 0
    ? input.members.map(() => difference)
    : allocate(difference, withCharges, 0);

  const shares = input.members.map((member, index) => ({
    memberId: member.id,
    subtotalCents: subtotals[index],
    serviceCents: serviceShares[index],
    sstCents: sstShares[index],
    roundingCents: roundingShares[index],
    adjustCents: adjustShares[index],
    totalCents:
      subtotals[index]
      + serviceShares[index]
      + sstShares[index]
      + roundingShares[index]
      + adjustShares[index],
  }));

  // Rule 7: totals must add up to totalCents exactly and none may be negative.
  const sum = shares.reduce((acc, s) => acc + s.totalCents, 0);
  if (sum !== input.totalCents || shares.some((s) => s.totalCents < 0)) {
    throw new SplitMismatchError();
  }

  return shares;
}
