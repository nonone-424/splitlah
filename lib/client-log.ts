// Client-side error journal. Keeps the last 20 entries in localStorage so a
// user can screenshot them when something goes wrong (no server round-trip).
type Entry = { ts: string; where: string; message: string };
const KEY = "tablesplit.error-log";

export function logClientError(where: string, message: string): void {
  try {
    const raw = localStorage.getItem(KEY);
    const log: Entry[] = raw ? JSON.parse(raw) : [];
    log.unshift({ ts: new Date().toISOString(), where, message: String(message).slice(0, 300) });
    localStorage.setItem(KEY, JSON.stringify(log.slice(0, 20)));
    console.error(`[${where}]`, message);
  } catch { // logging must never break the app
  }
}

export function readClientLog(): Entry[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}

export function clearClientLog(): void {
  try { localStorage.removeItem(KEY); } catch {}
}
