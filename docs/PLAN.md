# SplitLah team plan (1–8 Dec 2026)

**This is the one file we both keep up to date.** Open it on GitHub:
https://github.com/nonone-424/splitlah/blob/main/docs/PLAN.md
Either of us may edit it directly on `main` (pencil icon on GitHub → Commit changes).
Tick a box `[x]` when a task is done and live. Write blockers in section 4.

**How to do each task (steps, exact ILMUcode prompts, diagrams), three docs:**
- Who does what, day plan, handoffs, where each command runs: https://claude.ai/artifact/4kpYuyRXdSwzZqco5mV776 — "SplitLah 任务分工总表"
- Backend steps B0–B5 (nonone-424): https://claude.ai/artifact/3JLHjtAZLhay62xmniGjhD — "nonone-424 后端操作手册"
- Frontend steps F0a–F4 (Toto): https://claude.ai/artifact/C1iJhuuZWTbqy5w5JwvpRF — "Toto 前端操作手册"

This file says *what is done*; the guides say *how to do it*.
(The old single guide SeMqVZ2brHBQdD1tDuiiCT is replaced.)

Owners: **nonone-424** = backend + deploy (branch `be`) · **TOTO-LIN** = frontend (branch `fe`).
Live URL: https://splitlah.a215445.workers.dev · Submit: evening of 7 Dec (deadline 8 Dec 12:00).
ILMUcode writes the product code. If any code is written with another tool or by hand,
add a row to docs/TOOLS-LOG.md.

---

## 1. Overall workflow

### Daily table

| Day | nonone-424 (backend) | TOTO-LIN (frontend) | Together |
| --- | --- | --- | --- |
| 1 Dec night | Foundation, B0 | Foundation, F0a | — |
| 2 Dec | B1, B2 | F0, F1 | — |
| 3 Dec | B3, merge + deploy | F2 (switch to live API) | Evening: try a room on two phones |
| 4 Dec | B4, merge + deploy | F3 | **Evening: everything live** |
| 5 Dec | B5 | F4 | Test together; **real dinner with friends** |
| 6 Dec | Fix feedback; README | Fix feedback; screenshots | Film the video |
| 7 Dec | Make repo public; final checks; **submit** | Edit the video | Check the submission |
| 8 Dec AM | Buffer: confirm submission before 12:00 | — | — |

### How we work at the same time

1. **docs/API.md is the contract.** Both sides code against it from day 1, so nobody waits.
2. **Frontend starts on a mock.** `web/lib/api.ts` has one function per endpoint. Mock mode returns
   the exact shapes from API.md. `NEXT_PUBLIC_API_BASE` switches to the live Worker.
   CORS allows http://localhost:3000, so `next dev` can call the live backend.
3. **Backend ships endpoints in the order the frontend needs them** and deploys `main` after every
   merge. Toto switches one endpoint at a time from mock to live.
4. **Contract changes go through GitHub Issues, not chat.** Title: `CHANGE <endpoint no.> | what | why`.
   nonone-424 edits docs/API.md in a PR and closes the issue. Neither AI edits the other person's files.
5. **Merging:** open a PR from `be` or `fe` to `main`. nonone-424 merges and deploys.
   Each morning: `git pull origin main` into your own branch.
6. **One deploy = frontend + backend.** From B3 on: `npm --prefix web run build`, then
   `npx wrangler deploy` (nonone-424 only, from `main` only).

### Flow of one task

```
write a specific ILMUcode prompt (files + goal)
  -> ILMUcode codes on your branch -> read the diff -> commit + push
  -> PR to main -> nonone-424 merges + deploys -> check on the live URL -> tick the box here
```

---

## 2. nonone-424 plan (backend)

### Foundation
- [x] Private repo nonone-424/splitlah, cloned, `git push` works
- [x] wrangler logged in, can deploy to account A215445
- [ ] Toto invited as GitHub `a215445-coder` (write). Waiting for him to accept
- [x] Spec pack + this plan pushed to `main`
- [ ] ILMUcode signed in
- [ ] ILMU API key from console.ilmu.ai → `npx wrangler secret put ILMU_API_KEY` (type it yourself; never in chat, code or a commit)

### Tasks
- [ ] **B0 (1 Dec)** Worker skeleton (`worker/src/index.ts`, `wrangler.toml`, root `package.json`, `.gitignore`), branch `be`, deployed.
      Done when: `/api/health` on the live URL returns `{"ok":true}`.
- [ ] **B0.5 (2 Dec, first thing)** `shared/types.ts` from docs/API.md, merged to `main` at once so the frontend can import it.
- [ ] **B1 (2 Dec)** `worker/src/split.ts` + vitest tests in `worker/test`.
      Done when: the reference example (A=1334, B=2030, total 3364) and all extra tests in SPLIT-RULES.md pass.
- [ ] **B2 (2 Dec)** Endpoint 1 `POST /api/receipt` with ilmu-glm-5.3-flash. Errors as API.md; the key never appears in any message.
      Done when: a real receipt photo returns items on the live URL.
- [ ] **B3 (3 Dec)** Durable Object `Room`; endpoints 2, 4, 5, 6, 7, 10; serve `web/out` as assets.
      Done when: create → join from a second phone → claim works on the live URL.
- [ ] **B4 (4 Dec)** Endpoints 3 (demo), 8 (settle), 9 (paid).
      Done when: "Try a demo table" works for one person alone, and settle totals match the receipt.
- [ ] **B5 (5 Dec)** Security pass: no secrets in history, safe error messages, rate limit 10/min on endpoint 1, rooms expire after 7 days.
- [ ] **Docs (6–7 Dec)** README (one-liner, problem, features, screenshots, live link, how to run, team, "Built with ILMUcode"), repo public, submission.

---

## 3. TOTO-LIN plan (frontend)

### Foundation
- [ ] Accept the GitHub invite (sent to `a215445-coder`; if you want to use `TOTO-LIN` instead, tell nonone-424)
- [ ] ILMUcode signed in; Node.js installed
- [ ] Clone the repo; create branch `fe` from `main`
- [ ] Export every Figma page as PNG into `docs/design/` (one file per screen, clear names)
- No Cloudflare login needed.

### Tasks
- [ ] **F0a (1 Dec)** Read AGENTS.md and docs/API.md from the frontend side. Open a GitHub Issue for each change needed (`CHANGE <n> | what | why`), or write "no changes" in section 4.
- [ ] **F0b (2 Dec, morning)** With ilmu-glm-5.3-flash, turn docs/design/*.png into docs/design/SPEC.md; check values in Figma Dev Mode.
- [ ] **F0 (2 Dec)** Next.js static-export skeleton in `web/` + `web/lib/api.ts` with mock mode. **Merge to `main` by 2 Dec evening** (B3 builds web/out).
- [ ] **F1 (2 Dec)** Home page, photo compression (< 4 MB before upload), receipt check page with "Read by AI - please check" label.
- [ ] **F2 (3 Dec)** Payer page, invite link / QR, claim page; switch these endpoints to the live API.
- [ ] **F3 (4 Dec)** Settlement breakdown, history, "Try a demo table" on the home page.
- [ ] **F4 (5 Dec)** Mobile polish at 375 px; match `docs/design/*.png` exactly.
- [ ] **Docs (6 Dec)** Screenshots in `docs/screenshots/`, `docs/user-test.md` (friends' feedback, quotes), video edit.

---

## 4. Blockers and notes

| Date | Who | Blocker or note | Resolved? |
| --- | --- | --- | --- |
| 1 Dec | nonone-424 | Official #support answer: other AI tools are OK for parts of the code if logged in docs/TOOLS-LOG.md | — |

---

## 5. Definition of done (every task)
- ILMUcode was given the exact files and goal, and told to commit and push.
- The diff was read before merging.
- Checked on the live URL (or with `wrangler dev` before merge).
- No keys in code, commits, logs or error messages. Fake names and amounts in tests.
