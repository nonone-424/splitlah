"use client";

/**
 * Source-aware back navigation.
 *
 * The top-left back button must return to the screen the user actually came
 * from (table progress, History detail, the invite screen…) instead of a fixed
 * home link. Pages push their "flow parent" here; BillHeader pops it for the
 * room it belongs to. Only the history of the current room is consulted, so
 * one room's navigation can never leak into another's.
 *
 * The stack also acts as a fallback list: when nothing was recorded (deep link
 * or fresh app open) the page's own declared parent is used, so the user never
 * gets bounced out of the app and never loops.
 */

const STACK_KEY = "tablesplit.back-history";

type Entry = { room: string; from: string };

function readStack(): Entry[] {
  try {
    const raw = sessionStorage.getItem(STACK_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(e => e && typeof e.room === "string" && typeof e.from === "string") : [];
  } catch {
    return [];
  }
}

function writeStack(stack: Entry[]) {
  try { sessionStorage.setItem(STACK_KEY, JSON.stringify(stack.slice(-40))); } catch {}
}

function rememberBackTarget(room: string, from: string | null | undefined) {
  if (!from || from === "/") return;
  const stack = readStack().filter(entry => !(entry.room === room && entry.from === from));
  stack.push({ room, from });
  writeStack(stack);
}

/**
 * Records where the current page (belonging to `room`) was entered from, so
 * later screens in the same room's flow can back-navigate to it. Uses the
 * client-side referrer, which Next sets to the previous in-app page; external
 * or cold openings yield no referrer and are ignored.
 */
export function rememberOrigin(room: string) {
  let from: string | null = null;
  try {
    const ref = document.referrer;
    if (ref) {
      const url = new URL(ref);
      if (url.origin === window.location.origin) from = url.pathname + url.search;
    }
  } catch {}
  rememberBackTarget(room, from);
}

/**
 * Returns the most recent recorded origin for `room`, excluding the current
 * page itself. Falls back to `fallback` when nothing was recorded — this is
 * the page's own declared parent for deep links.
 */
export function popBackTarget(room: string, current: string, fallback: string): string {
  const stack = readStack();
  const candidates = stack.filter(entry => entry.room === room && entry.from !== current);
  const target = candidates.length ? candidates[candidates.length - 1].from : fallback;
  // Loop guard: never return something equal to the current page.
  return target === current ? fallback : target;
}
