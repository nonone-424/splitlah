// The judge demo room (endpoint 3, docs/API.md): the reference receipt from
// docs/SPLIT-RULES.md with two members already halfway through picking.
// The router sends this body down the same /create path as endpoint 2, with
// seed=demo so the Room object adds DEMO_SEED_MEMBERS. Seeded members have no
// tokens: the caller plays the payer "You", friends join fresh.

import type { CreateRoomRequest } from "../../shared/types";

// Reference receipt (docs/SPLIT-RULES.md): i1 Nasi Lemak 850, i2 Teh Tarik x2 600,
// i3 Roti Canai x3 450, i4 Mee Goreng 1000; service 290, SST 174, total 3364.
export const DEMO_CREATE_BODY: CreateRoomRequest = {
  title: "Demo dinner at Kopitiam Maju",
  payerName: "You",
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
};

// Members seeded into the demo room at create time. i2 stays unclaimed so the
// judge (the payer "You") has one dish left to pick before settling.
export interface DemoSeedMember {
  name: string;
  claims: string[];
  done: boolean;
}

export const DEMO_SEED_MEMBERS: DemoSeedMember[] = [
  { name: "Aisyah", claims: ["i1"], done: true },
  { name: "Wei Jie", claims: ["i3", "i4"], done: true },
];
