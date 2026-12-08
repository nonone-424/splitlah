# SplitLah - rules for AI coding agents

Read this file before every task. The live app is https://splitlah.a215445.workers.dev
(Worker name "splitlah", deployed from main).

## Product
Mobile web app for Malaysia (currency RM). After a meal the payer photographs the receipt,
AI reads the dishes and prices, friends open a shared link and tick the dishes they ate,
and the app works out what each person owes. Service charge and SST are split in proportion.

## Team and ownership
- nonone-424 (backend) owns: worker/, wrangler.toml, docs/ (including docs/screenshots/,
  docs/USER-TEST.md and docs/TOOLS-LOG.md).
- a215445-coder (frontend) owns: app/, components/, lib/, public/, e2e/, ios/.
- Both must agree before changing: AGENTS.md, README.md, root package.json, wrangler.toml.
- Only edit files you own. If a task needs a change in the other person's files,
  STOP and say so. Do not make that change.

## Tech
- Backend: Cloudflare Worker in JavaScript (worker/index.mjs, worker/room-do.mjs,
  worker/room-core.mjs, worker/bill-calculation.mjs). Worker name "splitlah".
  Rooms live in a Durable Object (class Room, binding ROOMS, SQLite storage).
  Static files come from ./out (binding ASSETS, run_worker_first = true so every
  response gets the security headers).
- Frontend: Next.js App Router + TypeScript, statically exported with
  `npm run build:ios` (TABLE_SPLIT_IOS=1 sets output: 'export'). Mobile-first, 375px.
  Room pages use /b/[code] route segments; all state lives in localStorage.
- AI: ILMU API (Anthropic-compatible endpoint https://api.ilmu.ai/anthropic/v1/messages),
  model ilmu-glm-5.3-flash for receipt photos. Called only from the Worker.
  The key is the Worker secret ILMU_API_KEY, sent as the x-api-key header.
- iOS shell: Capacitor 8 (ios/App), loads the live URL (capacitor.config.ts server.url).

## Money
- All amounts are integer cents (sen). Never use floating point for money. RM 8.50 = 850.
- The AI only reads the receipt. All splitting maths is in worker/bill-calculation.mjs;
  settle validates that the shares add up to the receipt total exactly.

## API
- POST /api/receipt — body {"dataUrl": "data:image/jpeg;base64,..."} (max 6 MB,
  12 requests/min per IP). Returns items, serviceCents, sstCents, totalCents.
- /api/rooms/{code} and /api/rooms/{code}/{publish|join|claim|ready|settle|paid|review|remove|leave}
  — forwarded to the Room Durable Object. Room codes are 8 hex chars (A-F 0-9),
  validated by regex whitelist on every entry point.
- Auth: Bearer device token per member; invite token gates joining; only the payer
  can settle. CORS: same origin and capacitor://localhost only.

## Security and privacy
- Never put API keys, tokens or passwords in code, commits, logs, error messages or chat.
  Never print any part of ILMU_API_KEY.
- .gitignore must exclude: node_modules, .env*, .dev.vars, .wrangler, .next, out.
- Every response carries security headers: CSP (frame-ancestors 'none'),
  X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy no-referrer,
  Permissions-Policy (camera=self only).
- Use fake names and amounts in tests and demos.
- Do not use the ILMU or YTL name or logo in the app. README may say "Built with ILMUcode".
- Anything read by AI is labelled in the UI: "Read by AI - please check".

## Git
- When a task is finished, run its checks (npm run build / typecheck; skip them when only README.md, AGENTS.md or docs/ changed), then show a short
  summary of what changed and the result. Do not commit or push until the user
  says so (for example "提交并推送" / "commit and push").
- When asked to commit, stage only the files the task changed, use a clear message,
  run git pull first, then commit and push directly to origin main.
- Never run interactive commands (vim, git rebase -i, git add -p).
- main is the only branch. Commit directly to main; do not create branches or pull requests.
- Only deploy from main: npm run ship (build:ios + wrangler deploy).
- Code changes ship the full chain: commit+push to main -> wrangler deploy
  -> rebuild the iOS app and reinstall it on the connected iPhone (device id
  00008140-0004791A22F3001C). Check `xcrun devicectl list devices` first; skip the
  install if the phone is unplugged and tell the user.
- Changes to README.md, AGENTS.md or docs/ only are committed and pushed to main. No build, no deploy, no iOS rebuild.

## Release notes (persistent rule)

Every time a SplitLah update is released, update the existing GitHub v1.0 release
in place: move the v1.0 tag to the commit that was just deployed, refresh any
release assets, and keep the release page, its existing notes and links intact.
Never create a v1.1 or another tag for ordinary updates. After pushing, verify
the tag target and assets against the remote and report the before/after commit,
the asset check and the release URL.
