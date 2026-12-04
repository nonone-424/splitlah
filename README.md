# SplitLah

**Split the bill with friends from one receipt photo.** Built with ILMUcode.

| Live app | Demo video | Real users |
| --- | --- | --- |
| **[splitlah.a215445.workers.dev](https://splitlah.a215445.workers.dev)** | _link added before submission_ | _added after our 5 Dec test dinner_ |

| Home | New bill | Room | Settle | History |
| --- | --- | --- | --- | --- |
| <img src="docs/screenshots/01-home.png" width="150"> | <img src="docs/screenshots/02-new.png" width="150"> | <img src="docs/screenshots/04-room.png" width="150"> | <img src="docs/screenshots/05-settle.png" width="150"> | <img src="docs/screenshots/06-history.png" width="150"> |

## Try it in one minute

You can do this alone; a second browser stands in for a friend.

1. Open the [live app](https://splitlah.a215445.workers.dev) on your phone (or a narrow browser window).
2. Tap **Enter manually**, type a description and a total (for example RM 30), then **Continue**.
3. Enter your name and tap **Create room**. You get a room code, a QR code and a share link.
4. Open the room link in a second browser or private window and join as a friend.
   The friend's share appears straight away (RM 15.00 when two people split RM 30).
5. In the first window tap **View table progress** → **Settle bill** → **Confirm and settle**.
6. The bill is saved under **Bill history** on the home screen.

With a real receipt, tap **Scan receipt** or **Upload a photo** instead of **Enter manually**.

## Why we built it

We built SplitLah for the people we split bills with every week: our roommates and our
friends at university. We often go out together, for makan after class, birthday
dinners, trips and group shopping, and usually one person pays for everyone.

Splitting that bill is harder than it sounds. A receipt can have a dozen items, some
shared and some not, plus service charge and SST. And once everyone is busy again,
people forget. The payer ends up chasing friends for days, or never gets paid back.

SplitLah makes it simple: the payer snaps the receipt, everyone ticks what they ate, the
app does the maths, and everyone can see who has paid.

## How it works

1. **The payer photographs the receipt.** AI (`ilmu-glm-5.3-flash`) reads the dishes,
   service charge and SST. Everything the AI reads is labelled "Read by AI - please
   check" and can be corrected.
2. **The payer creates a room** and shares the link, QR code or WhatsApp message.
   Friends open it in any browser, no install needed.
3. **Everyone ticks the dishes they ate.** A shared dish is split equally.
4. **The app does the maths.** Service charge and SST are split in proportion to each
   person's dishes. All amounts are integer sen, so the shares always add up to the
   receipt total.
5. **Settle and track.** The payer settles the bill, friends mark themselves as paid,
   and each phone keeps a bill history.

The AI only reads the receipt. Every ringgit is calculated by our own code in
`worker/bill-calculation.mjs`, and the API key stays on the server.

## Tech

| Part | What we used |
| --- | --- |
| Frontend | Next.js (App Router) + TypeScript, mobile-first, statically exported |
| Backend | Cloudflare Worker; one Durable Object (SQLite) per room, so everyone sees claims and payments live |
| AI | ILMU API, `ilmu-glm-5.3-flash`, for reading receipts only |
| iPhone | Capacitor shell |
| Tests | End-to-end flow and receipt-parsing tests in `e2e/` |

## What is in this repository

| Folder or file | What it holds |
| --- | --- |
| `app/` | Every screen: home, new bill, room, dishes, pay, settle, history |
| `components/` | Pieces shared by screens: buttons, QR scanner, splash, illustration |
| `lib/` | App logic: receipt reading, money helpers, room sync, bill history |
| `worker/` | Backend: room API, receipt API, bill calculation, security headers |
| `e2e/` | Automated tests |
| `ios/`, `capacitor.config.ts` | iPhone app shell |
| `public/` | Images and the web app manifest |
| `docs/` | Screenshots and our tools log |
| `AGENTS.md` | Project rules that ILMUcode reads before each task |
| `package.json`, `next.config.ts`, `tsconfig.json`, `wrangler.toml` | Build and deploy settings |

## Run locally

```bash
npm install
npm run dev            # web app on localhost:3000
npm run build          # type-check + production build
npm run e2e            # end-to-end tests (needs a deployed backend)
npx wrangler deploy    # deploy Worker + static assets
```

Set the API key once with `npx wrangler secret put ILMU_API_KEY`.

## Credits

SplitLah is built on these open-source projects and services. Thank you to their authors.

| Component | What we use it for | License |
| --- | --- | --- |
| Next.js, React | App framework | MIT |
| Tailwind CSS | Styling | MIT |
| Capacitor (core, camera, haptics, iOS) | iPhone app shell | MIT |
| qrcode | Room QR codes | MIT |
| jsQR | Scanning a room QR code | Apache-2.0 |
| Uiverse.io galaxy loader (`components/galaxy/`) | Loading animation while the receipt is read | MIT |
| Playwright | End-to-end tests | Apache-2.0 |
| TypeScript | Type checking | Apache-2.0 |
| Cloudflare Workers + Durable Objects | Hosting and live rooms | Service |
| ILMU API (`ilmu-glm-5.3-flash`) | Reading receipt photos | Service |

## Team

- **nonone-424**: backend, deployment
- **a215445-coder**: frontend, testing

Product code was written with ILMUcode. Any product code written with another tool is recorded in [docs/TOOLS-LOG.md](docs/TOOLS-LOG.md). Planning notes and parts of this README and AGENTS.md were drafted with Claude; the organisers allow any tool for non-code work.
