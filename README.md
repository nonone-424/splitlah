# Table Split (SplitLah)

Split the bill with friends — from one receipt photo. Built with ILMUcode.

**Live app:** https://splitlah.a215445.workers.dev

## The problem

Eating out with friends in Malaysia is easy — settling the bill afterwards is not.
One person pays, somebody subtracts the service charge and SST in their head, and
someone always over- or under-pays. Nobody enjoys doing that math at the mamak table.

## How it works

1. **The payer photographs the receipt.** AI (ilmu-glm-5.3-flash) reads the dishes,
   quantities, service charge and SST. Everything the AI reads is labelled
   "Read by AI - please check" and can be corrected before continuing.
2. **The payer creates a room** and shares the link or QR code. No app install
   needed for friends — the room opens in any browser.
3. **Everyone claims the dishes they ate.** A dish shared by several people is
   split equally between them.
4. **The app does the math.** Service charge and SST are split in proportion to
   each person's dishes, everything is calculated in integer sen, and the shares
   always add up to the receipt total exactly.
5. **Settle and track.** The payer locks the bill, friends mark themselves as paid,
   and the bill history stays on each device.

## Highlights

- Mobile-first web app (375 px), installable on iPhone via the Capacitor shell in `ios/`
- Rooms are powered by a Cloudflare Durable Object (SQLite) — everyone in the room
  sees claims and payments update live
- Receipt photos are compressed in the browser before upload (long edge 1600 px,
  JPEG 0.8) so scanning works on any phone
- QR code scanning to join a room without typing the code
- WhatsApp share button for the invite link
- Bills are saved locally in the Bill history with search and status filters
- The AI is only trusted to read the receipt — all money math is done by code in
  `worker/bill-calculation.mjs`, with unit-tested rules and e2e tests in `e2e/`

## Tech stack

- Next.js (App Router) + TypeScript, statically exported and served by a
  Cloudflare Worker (`wrangler.toml`, assets binding)
- Cloudflare Durable Object `Room` per bill, SQLite storage
- ILMU API (`ilmu-glm-5.3-flash`) for receipt reading — the key is a Worker secret,
  never exposed to the client
- Capacitor 8 for the iOS shell, Tailwind-style theme with a custom kopitiam look

## Running locally

```bash
npm install
npm run dev            # web app on localhost:3000
npm run build          # type-check + production build
npm run e2e            # end-to-end flow tests (needs a deployed backend)
npx wrangler deploy    # deploy Worker + static assets
```

`ILMU_API_KEY` is set as a Worker secret: `npx wrangler secret put ILMU_API_KEY`.

## Team

- **nonone-424** (a214087) — backend, deployment
- **a215445-coder** (a215445) — frontend pages, testing

Built with ILMUcode for the Jom Bina hackathon.
