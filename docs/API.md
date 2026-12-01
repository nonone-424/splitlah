# API contract v1

Base URL: same origin (https://splitlah.a215445.workers.dev). Bodies are JSON.
Money is always integer cents. Times are ISO 8601 strings.
Error response: HTTP status + {"error": "<message a user can read>", "code": "<CODE>"}.
Auth: create, demo and join return a token. Send it as "Authorization: Bearer <token>".
The frontend stores it in localStorage key ts.room.<code> = {"token","memberId","role":"host"|"member"}.
CORS: http://localhost:3000 is allowed for frontend development.
Common errors on every room endpoint: 400 BAD_REQUEST (invalid body), 401 BAD_TOKEN
(missing or wrong token on a write), 404 ROOM_NOT_FOUND (unknown or expired code).
Unknown paths (anything not in this file) return 404 NOT_FOUND.

## Types
Item   {"id":"i1","name":"Nasi Lemak","cents":850}
Member {"id":"m1","name":"Lin","claims":["i1"],"done":false,"paid":false}
Share  {"memberId":"m1","subtotalCents":1150,"serviceCents":115,"sstCents":69,
        "roundingCents":0,"adjustCents":0,"totalCents":1334}
Room   {
  "code":"7F3A9C21", "revision":5, "title":"Dinner at Kopitiam Maju",
  "createdAt":"2026-12-02T12:00:00Z",
  "payer":{"memberId":"m1","name":"Lin","payNote":"DuitNow 012-000 0000","qrImage":null},
  "items":[Item], "serviceCents":290, "sstCents":174, "roundingCents":0, "totalCents":3364,
  "members":[Member],
  "unclaimedItemIds":["i4"],
  "preview":[Share],            // live split of claimed dishes, see SPLIT-RULES rule 6
  "settled":false,
  "settlement":null             // after settle: {"shares":[Share],"settledAt":"..."}
}
An even-split room has "items":[] and "unclaimedItemIds":[]; the total is split
by headcount (SPLIT-RULES rule 9). payer.qrImage is the payer's collection QR
code (png, jpeg or webp data URL, at most 200 KB) or null when not uploaded.
Room code: 8 characters from A-F and 0-9. A room expires 7 days after it was created.

## Endpoints

1. POST /api/receipt  (anyone)
   Body {"image":"data:image/jpeg;base64,..."}  jpeg, png or webp; data URL at most 4 MB.
   200 {"items":[{"name":"Teh Tarik x2","cents":600}], "serviceCents":290, "sstCents":174,
        "roundingCents":0, "totalCents":3364, "source":"ai"}   totalCents may be null.
   Errors: 400 BAD_IMAGE, 413 IMAGE_TOO_LARGE, 422 NO_ITEMS, 429 RATE_LIMITED (10 per minute
   per IP), 502 AI_FAILED, 503 AI_NOT_CONFIGURED.

2. POST /api/rooms  (anyone; creates a room, caller becomes host)
   Body {"title","payerName","payNote"?, "qrImage"?, "items":[{"name","cents"}],
         "serviceCents","sstCents","roundingCents","totalCents"}
   "items" may be []: an even-split room with no dishes, split by headcount
   (SPLIT-RULES rule 9). "qrImage" is the payer's collection QR code as a
   png, jpeg or webp data URL, at most 200 KB; omit it or send null for none.
   201 {"code","token","memberId":"m1","room"}
   Item ids are i1..iN in the order sent. The payer is member m1.
   Errors: 400 BAD_REQUEST, 413 IMAGE_TOO_LARGE (qrImage over 200 KB).

3. POST /api/demo  (anyone; for judges)
   No body. 201 same shape as endpoint 2. Reference receipt from SPLIT-RULES.md, payer "You"
   (the caller, host), members Aisyah (claims i1, done) and Wei Jie (claims i3 and i4, done).
   i2 is left unclaimed.

4. GET /api/rooms/{code}?since={revision}  (anyone with the link)
   200 {"room"}, or {"unchanged":true,"revision":5} when since equals the current revision.
   Pages poll this every 3 seconds while visible.

5. POST /api/rooms/{code}/join  (anyone with the link)
   Body {"name"} 1-40 characters. 200 {"token","memberId","room"}.
   Errors: 409 NAME_TAKEN, 409 ROOM_FULL (30 members), 409 ROOM_SETTLED.

6. POST /api/rooms/{code}/claim  (token: host or member)
   Body {"itemId":"i2","claimed":true}. Sets that member's done to false. 200 {"room"}.
   Errors: 400 BAD_ITEM, 409 ROOM_SETTLED.

7. POST /api/rooms/{code}/done  (token: host or member)
   Body {"done":true}. 200 {"room"}. Error: 409 ROOM_SETTLED.

8. POST /api/rooms/{code}/settle  (token: host only)
   No body. 200 {"room"} with settled true and settlement filled.
   Rooms with no items (even-split) may settle immediately: rule 7's
   "every dish claimed" check does not apply.
   Errors: 403 NOT_HOST, 409 UNCLAIMED_ITEMS (also returns "itemIds":[...]), 409 ROOM_SETTLED.

9. POST /api/rooms/{code}/paid  (token: member who is not the payer)
   Body {"paid":true}. 200 {"room"}. Errors: 409 NOT_SETTLED, 403 PAYER_CANNOT_PAY.

10. GET /api/health  ->  200 {"ok":true}
