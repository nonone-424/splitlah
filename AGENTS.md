# SplitLah - rules for AI coding agents

Read this file, docs/API.md and docs/SPLIT-RULES.md before every task.

## Product
Mobile web app for Malaysia (currency RM). After a meal the payer photographs the receipt,
AI reads the dishes and prices, friends open a shared link and tick the dishes they ate,
and the app works out what each person owes. Service charge and SST are split in proportion.
Judges must be able to try it alone: the home page has a "Try a demo table" button.

## Team and ownership
- nonone-424 (backend) owns: worker/, shared/, wrangler.toml, docs/API.md, docs/SPLIT-RULES.md. Branch: be.
- TOTO-LIN (frontend) owns: web/, docs/screenshots/, docs/user-test.md. Branch: fe.
- Both must agree before changing: AGENTS.md, README.md, root package.json.
- Only edit files you own. If a task needs a change in the other person's files or in
  docs/API.md, STOP and say so. Do not make that change.
- docs/API.md is the contract. Frontend and backend must match it exactly. Never change an
  endpoint, field name or error code without updating docs/API.md in the same commit.

## Tech
- Backend: Cloudflare Worker in TypeScript (worker/src), Worker name "splitlah".
  Rooms live in a Durable Object (class Room, binding ROOMS). Static files come from web/out
  (binding ASSETS). Tests: vitest in worker/test.
- Frontend: Next.js with TypeScript and static export (output: 'export'). Mobile-first, 375px.
  No dynamic route segments: use query strings, e.g. /room?code=7F3A9C21.
- Shared types: shared/types.ts (import with "import type").
- AI: ILMU API, model ilmu-glm-5.3-flash for receipt photos. Called only from the Worker.
  The key is the Worker secret ILMU_API_KEY.

## Money
- All amounts are integer cents (sen). Never use floating point for money. RM 8.50 = 850.
- The AI only reads the receipt. All splitting maths is in worker/src/split.ts and follows
  docs/SPLIT-RULES.md.

## Security and privacy
- Never put API keys, tokens or passwords in code, commits, logs, error messages or chat.
  Never print any part of ILMU_API_KEY.
- .gitignore must exclude: node_modules, .env*, .dev.vars, .wrangler, web/.next, web/out.
- Use fake names and amounts in tests and demos.
- Do not use the ILMU or YTL name or logo in the app. README may say "Built with ILMUcode".
- Anything read by AI is labelled in the UI: "Read by AI - please check".

## Git
- Work on your own branch (frontend or backend).
- When a task is finished, run its tests and type check (or build), then show a short
  summary of what changed and the test result. Do not commit or push until the user
  says so (for example "提交并推送" / "commit and push").
- When asked to commit, stage only the files the task changed (never git add -A or
  use a clear message, and push to your own branch (origin frontend or origin backend).
- Never run interactive commands (vim, git rebase -i, git add -p). Never force-push.
- main is what gets deployed. Changes reach main through a GitHub pull request.
- Only deploy from main.
