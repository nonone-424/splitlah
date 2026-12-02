// Reference receipt from docs/SPLIT-RULES.md and demo members from docs/API.md
// endpoint 3. Used when the LIVE switch for a function is false.
import type { Room, ReceiptResult, Share } from "../../shared/types";

export const mockReceipt: ReceiptResult = {
  items: [
    { name: "Nasi Lemak", cents: 850 },
    { name: "Teh Tarik x2", cents: 600 },
    { name: "Roti Canai x3", cents: 450 },
    { name: "Mee Goreng", cents: 1000 },
  ],
  serviceCents: 290,
  sstCents: 174,
  roundingCents: 0,
  totalCents: 3364,
  source: "ai",
};

export const mockRoom: Room = {
  code: "D8FE78E8",
  revision: 5,
  title: "Dinner at Kopitiam Maju",
  createdAt: "2026-12-02T12:00:00Z",
  payer: { memberId: "m1", name: "You", payNote: "DuitNow 012-000 0000", qrImage: null },
  items: [
    { id: "i1", name: "Nasi Lemak", cents: 850 },
    { id: "i2", name: "Teh Tarik x2", cents: 600 },
    { id: "i3", name: "Roti Canai x3", cents: 450 },
    { id: "i4", name: "Mee Goreng", cents: 1000 },
  ],
  serviceCents: 290,
  sstCents: 174,
  roundingCents: 0,
  totalCents: 3364,
  members: [
    { id: "m1", name: "You", claims: [], done: false, paid: false },
    { id: "m2", name: "Aisyah", claims: ["i1"], done: true, paid: false },
    { id: "m3", name: "Wei Jie", claims: ["i3", "i4"], done: true, paid: false },
  ],
  unclaimedItemIds: ["i2"],
  preview: [],
  settled: false,
  settlement: null,
};

// Placeholder preview matching the judge walkthrough in the frontend handbook:
// You RM 6.96, Aisyah RM 9.86, Wei Jie RM 16.82 (sum 3364). Replaced by the
// real preview from the API once LIVE.readReceipt/createRoom are true.
export const mockPreview: Share[] = [
  { memberId: "m1", subtotalCents: 0, serviceCents: 0, sstCents: 0, roundingCents: 0, adjustCents: 0, totalCents: 696 },
  { memberId: "m2", subtotalCents: 850, serviceCents: 60, sstCents: 36, roundingCents: 0, adjustCents: 0, totalCents: 986 },
  { memberId: "m3", subtotalCents: 1450, serviceCents: 230, sstCents: 138, roundingCents: 0, adjustCents: 0, totalCents: 1682 },
];
