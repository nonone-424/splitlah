# Split rules (implemented in worker/src/split.ts)

Input: items, members with their claims, serviceCents, sstCents, roundingCents,
totalCents, and the payer's memberId (m1).

1. Integer cents only. Every number in the result is an integer. Nothing is lost or created.
2. Dishes: a dish claimed by k members is split equally between them. Leftover cents go one
   each to the largest fractional parts (largest-remainder method). On ties, rotate the
   starting member by the dish's index so the same person does not always pay the extra cent.
3. Service charge and SST: split in proportion to each member's dish subtotal, with the
   same largest-remainder method.
4. Rounding line on the receipt (for example -0.02): carried entirely by the payer.
5. Difference: if totalCents != dishes + service + SST + rounding (a misread or a line the AI
   missed), the difference is split in proportion to each member's subtotal + service + SST.
   It is shown as adjustCents.
6. Preview (before settle): only claimed dishes count. Service, SST and the difference are
   charged only on the claimed share: allocated = round(amount x claimedDishes / allDishes).
   Unclaimed dish ids are listed in unclaimedItemIds.
7. Settle: allowed only when every dish is claimed, otherwise 409 UNCLAIMED_ITEMS. After
   settle the members' totalCents must add up to totalCents exactly, and none may be
   negative. If not, refuse with 500 SPLIT_MISMATCH (this must never happen).
8. A member with no claims owes 0 in every field.
9. Even-split room (items empty): every member's subtotalCents is 0. Service and
   SST are split evenly by headcount (largest-remainder method). The rounding
   line is still carried by the payer alone. The remaining amount
   (totalCents - service - SST - rounding) is split evenly by headcount and
   recorded in adjustCents. Headcount is all members, including the payer.
   The preview is computed the same way. Rule 8 does not apply: even with no
   claims, every member owes their even share. Example: total 1000 with 3
   members gives 334, 333, 333. Example: total 3364 (service 290, SST 174) with
   2 members gives each service 145, SST 87, adjustCents 1450, total 1682.

## Reference example (must be a unit test)
Receipt: i1 Nasi Lemak 850, i2 Teh Tarik x2 600, i3 Roti Canai x3 450, i4 Mee Goreng 1000.
Service 290, SST 174, rounding 0, total 3364.
A claims i1 and i2. B claims i2, i3 and i4.
A: dishes 850 + 300 = 1150, service 115, SST 69, total 1334.
B: dishes 300 + 450 + 1000 = 1750, service 175, SST 105, total 2030.
1334 + 2030 = 3364.

## Extra tests
- Three members share one dish of 1000: they pay 334, 333 and 333 (order follows rule 2).
- Same receipt with rounding -2 and total 3362: the payer's roundingCents is -2, others 0,
  and all totals add up to 3362.
- Same receipt with total 3374 (10 more than the lines): adjustCents A = 4, B = 6,
  so A = 1338 and B = 2036.
- A third member C with no claims: every field 0.
