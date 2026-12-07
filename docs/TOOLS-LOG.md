# Tools log

ILMUcode is our main build tool. The organisers said other AI coding tools are fine for part of
the build if we note where and why (Discord #support, 1 Dec 2026). Non-code work (planning,
README, demo script) may use any tool and is not logged here.

Add one row every time product code (worker/, app/, lib/, components/) is written or changed with a tool
other than ILMUcode, or by hand.

| Date | Who | Tool | Files | What we were trying to do | Why ILMUcode could not do it at the time |
| --- | --- | --- | --- | --- | --- |
| 2026-12-03 | both | ILMUcode | worker/index.mjs, lib/client-log.ts, lib/shared-room.ts | Add structured server logging and a client error journal so incidents can be traced | ILMUcode wrote all of it; no external tool needed |
| 2026-12-03 | both | uiverse.io/galaxy (open-source UI components) | app/new/review/page.tsx, review.css | Better loading indicator for AI reading | Component library reference; code adapted and recolored by ILMUcode |
