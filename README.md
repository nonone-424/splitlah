# SplitLah

**Split the bill with friends from one receipt photo.** Built with ILMUcode.

| Live app | Demo video | Real user test |
| --- | --- | --- |
| **[splitlah.a215445.workers.dev](https://splitlah.a215445.workers.dev)** | **[Watch on YouTube](https://youtu.be/DWK1DBR46yY)** | **[Two real users](docs/USER-TEST.md)** |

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
5. In the first window go back to the home screen and tap **Continue bill** → **Settle bill** → **Confirm and settle**.
6. The bill is saved under **Bill history** on the home screen.

With a real receipt, tap **Scan receipt** or **Upload a photo** instead of **Enter manually**.

**Try a sample receipt.** Save one of these photos, open SplitLah, tap **Upload a photo**, then **Read this receipt**.

| Paper receipt (photo) | Digital receipt (screenshot) |
| --- | --- |
| <a href="docs/sample-receipt-paper.jpg"><img src="docs/sample-receipt-paper.jpg" alt="Paper receipt from a Kuala Lumpur izakaya, total RM 742.50" width="200"></a> | <a href="docs/sample-receipt-digital.jpg"><img src="docs/sample-receipt-digital.jpg" alt="Digital receipt screenshot, total 74.28" width="200"></a> |
| 17 dishes, a free dessert (F.O.C) and a 10% service charge. Total **RM 742.50**. | 11 items, some bought more than once, and 6% tax. Total **74.28** (a US receipt, shown in RM). |

Check every line against the photo before you continue; tap the pencil to fix a line. On the paper receipt, remove the free Ferrero Lava line, because SplitLah does not read the −25.00 F.O.C line. The AI can also misread a blurry price.

## Real user test: friends split a real bill

We put SplitLah in front of real users. Friends opened the live app on
**their own phones** and split a sample receipt from start to finish — no
install, no help from us. Two of them recorded it.

| User test 1 — on a phone | User test 2 — picking dishes |
| --- | --- |
| [▶ Watch on YouTube](https://youtube.com/shorts/4jW8hnJqDXA) | [▶ Watch on YouTube](https://youtu.be/mvl010gLZwM) |

<details>
<summary><b>What each user did, and the result</b></summary>

**Join → Pick dishes → See share → Settle.** Everyone joined from a QR code,
ticked what they ate, saw an itemised share with service charge and SST split
in proportion, and the payer settled the bill — nobody had to chase.

| Measure | Result |
| --- | --- |
| Sample receipt total | **RM 54.50** |
| Each person's exact share | **RM 40.50 + RM 14.00** |
| Still owed after everyone marked as paid | **RM 0.00** |

- Friends joined from a QR code, with nothing to install.
- Nobody had to read the receipt line by line; service charge and SST were split by code.
- It worked in a phone browser and on a laptop.

📄 Full user-test report — [docs/USER-TEST.md](docs/USER-TEST.md)

</details>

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
   Friends open it in any browser — nothing to install.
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

Tools other than ILMUcode are recorded in [docs/TOOLS-LOG.md](docs/TOOLS-LOG.md).


## App access link & getting started guide

SplitLah is a PWA (Progressive Web App). You access it in your browser and add it
to your home screen — there is no App Store or Google Play download and no APK to install.

**App access link: [https://splitlah.a215445.workers.dev](https://splitlah.a215445.workers.dev)**

### Use on iPhone (iOS)

1. Open the link above in **Safari** on your iPhone. If it opens inside another app, open Safari and paste the link into the address bar.
2. Tap the **Share** icon (a square with an upward arrow).
3. Scroll down the share menu and tap **Add to Home Screen**.
4. If shown, enable **Open as Web App**, then tap **Add** in the top-right corner.
5. Return to your home screen and tap the **SplitLah** icon to open SplitLah.

### Use on Android

1. Open the link above in **Google Chrome** on your Android phone.
2. Tap the **three-dot menu (⋮)** in the top-right corner.
3. Tap **Add to Home Screen** — some Chrome versions may show **Install app** instead.
4. Confirm by tapping **Add** (or **Install**).
5. Open **SplitLah** from your home screen or app drawer.

### Use without adding to the home screen

[**Open SplitLah in your browser**](https://splitlah.a215445.workers.dev/) — works directly on mobile and desktop, with no app store needed.

To try a shared bill, use two devices or a normal window and a private window. Allow camera access only when scanning a receipt or QR code.

### Source code

[**Download the source code (ZIP)**](https://github.com/nonone-424/splitlah/archive/refs/heads/main.zip) — extract it and follow the **Run locally** section. See the [v1.0 release notes](https://github.com/nonone-424/splitlah/releases/tag/v1.0) for more details.