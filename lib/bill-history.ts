import type { Bill } from "./bill";
import { payerMemberId, computeSplit } from "./bill";
import { getCurrentMemberId, isRoomOwner, loadBill, memberUrl } from "./practice-room";

/**
 * Merges two records that provably carry the same stable billId into one,
 * keeping the most complete data: prefer the newest non-empty fields, the
 * longer member list and the settled state once reached. Records without a
 * billId (legacy data) are never merged — similar name, amount or date alone
 * prove nothing and must not cause a different room to be dropped.
 */
function mergeSameBill(bills: Bill[]): Bill[] {
  const byId = new Map<string, Bill>();
  const kept: Bill[] = [];
  for (const bill of bills) {
    if (!bill.billId) { kept.push(bill); continue; }
    const existing = byId.get(bill.billId);
    if (!existing) { byId.set(bill.billId, bill); kept.push(bill); continue; }
    const [newer, older] = bill.createdAt >= existing.createdAt ? [bill, existing] : [existing, bill];
    const merged: Bill = {
      ...older,
      ...newer,
      // Keep whichever side has the richer data per field.
      items: newer.items.length >= older.items.length ? newer.items : older.items,
      members: newer.members.length >= older.members.length ? newer.members : older.members,
      payer: newer.payer.name ? newer.payer : older.payer,
      title: newer.title || older.title,
      createdAt: Math.min(older.createdAt, newer.createdAt),
      // Once settled it stays settled; a stale unset copy must not reopen it.
      settled: older.settled || newer.settled,
    };
    byId.set(bill.billId, merged);
    kept[kept.findIndex(b => b.billId === bill.billId)] = merged;
  }
  return kept;
}

export function listSavedBills(): Bill[] {
  const bills: Bill[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith("tablesplit.bill-")) continue;
    const bill = loadBill(key.slice("tablesplit.bill-".length));
    if (bill) bills.push(bill);
  }
  return mergeSameBill(bills)
    .sort((a,b) => b.createdAt - a.createdAt);
}

export const listSettledBills = () => listSavedBills().filter(bill => bill.settled);

/**
 * Marks a room as deleted on this device. roomRequest honours the marker and
 * stops re-saving room snapshots, so a background sync can never resurrect a
 * record the user deleted. acceptInvite clears the marker — the user actively
 * reopening an invite link gets normal access again.
 */
const deletedKey = (code: string) => `tablesplit.deleted.${code}`;
export const isLocallyDeleted = (code: string) =>
  Boolean(localStorage.getItem(deletedKey(code)));

/**
 * Deletes the selected bills' History records from this device, whatever
 * their state. For each exact roomCode the bill record and the session
 * members/keys are removed and a deletion marker stops background sync from
 * re-saving the snapshot. Unfinished bills need the room metadata preserved
 * (owner flag, invite, identity, origin) so the payer keeps access and the
 * room can be restored by reopening the original invite link; fully
 * completed shared rooms may drop everything. Unpublished local bills have
 * no server copy — removing them is unrecoverable. Never touches other
 * rooms. Returns per-code results so the caller can confirm precisely.
 */
export type DeleteOutcome = {
  code: string;
  deleted: boolean;
  /** bill existed and was an unfinished (unsettled or unpaid) record */
  unfinished: boolean;
  /** bill was a shared room (published) — metadata kept when unfinished */
  sharedRoom: boolean;
};

export function deleteSavedBills(codes: string[]): DeleteOutcome[] {
  return codes.map(code => {
    const bill = loadBill(code);
    if (!bill) {
      // Nothing to remove, but still mark so a stale sync cannot restore it.
      try { localStorage.setItem(deletedKey(code), String(Date.now())); } catch {}
      return { code, deleted: false, unfinished: false, sharedRoom: false };
    }
    const unfinished = !bill.settled || !paymentComplete(bill);
    const sharedRoom = Boolean(localStorage.getItem(`tablesplit.shared.${code}`));
    for (const key of [
      `tablesplit.bill-${code}`,
      `tablesplit.me-${code}`,
      `tablesplit.activity-${code}`,
      // owner flag: keep for unfinished shared rooms so the payer retains
      // settle access after restoring the room via its invite link
      ...(unfinished && sharedRoom ? [] : [`tablesplit.owner-${code}`]),
    ]) {
      try { localStorage.removeItem(key); } catch {}
    }
    // Unfinished shared rooms keep invite/identity/origin: deleting history
    // must not cut the payer off from the room itself.
    if (!(unfinished && sharedRoom)) {
      for (const key of [
        `tablesplit.shared.${code}`,
        `tablesplit.shared.${code}.identity`,
        `tablesplit.shared.${code}.origin`,
        `tablesplit.shared.${code}.lastSync`,
      ]) {
        try { localStorage.removeItem(key); } catch {}
      }
    }
    try { localStorage.setItem(deletedKey(code), String(Date.now())); } catch {}
    return { code, deleted: true, unfinished, sharedRoom };
  });
}

export function paymentComplete(bill: Bill) {
  const payer = payerMemberId(bill);
  const shares = computeSplit(bill).shares;
  return bill.members.every(member => member.id === payer || (shares.find(s=>s.memberId===member.id)?.totalCents ?? 0) <= 0 || member.paid);
}

export function billTitle(bill: Bill) {
  return bill.title || bill.payer.name + "’s table";
}

export function canContinueBill(bill: Bill) {
  if (!bill.payer.name) return false;
  if (isRoomOwner(bill.roomCode)) return !bill.settled || !paymentComplete(bill);
  const member = bill.members.find(m => m.id === getCurrentMemberId(bill.roomCode));
  return Boolean(member && (!bill.settled || (!member.paid && (computeSplit(bill).shares.find(s=>s.memberId===member.id)?.totalCents ?? 0)>0)));
}

export function continuationHref(bill: Bill) {
  return isRoomOwner(bill.roomCode)
    ? `/new/table${bill.settled ? "/summary" : ""}?room=${bill.roomCode}`
    : memberUrl(bill.roomCode,bill.settled || bill.mode === "equal" ? "/share" : "/dishes");
}

/**
 * One search box for the history: table name, payer, room code, dish names and
 * a date written in the forms people actually type (2026-11-30, 30/11/2026,
 * 30 Nov, Nov 30, 11/2026 …).
 */
export function billMatchesQuery(bill: Bill, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;

  const created = new Date(bill.createdAt);
  const day = created.getDate();
  const month = created.getMonth() + 1;
  const year = created.getFullYear();
  const pad = (value: number) => String(value).padStart(2, "0");
  const shortMonth = created.toLocaleDateString("en-GB", { month: "short" }).toLowerCase();
  const longMonth = created.toLocaleDateString("en-GB", { month: "long" }).toLowerCase();

  const dateForms = [
    `${year}-${pad(month)}-${pad(day)}`,
    `${pad(day)}/${pad(month)}/${year}`,
    `${pad(day)}-${pad(month)}-${year}`,
    `${pad(month)}/${pad(day)}/${year}`,
    `${day} ${shortMonth} ${year}`,
    `${shortMonth} ${day} ${year}`,
    `${day} ${longMonth} ${year}`,
    `${longMonth} ${day}`,
    `${day} ${shortMonth}`,
    `${shortMonth} ${day}`,
    `${pad(day)}/${pad(month)}`,
    `${pad(day)}-${pad(month)}`,
    `${pad(month)}/${year}`,
    `${year}/${pad(month)}/${pad(day)}`,
  ];

  const haystack = [
    billTitle(bill),
    bill.payer.name,
    bill.title,
    bill.roomCode,
    ...bill.items.map(item => item.name),
    ...dateForms,
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(query);
}

// ---------- History grouping and filters ----------

export type HistoryFilters = {
  /** four-digit year, or "all" */
  year: string;
  /** 0–11 month index, or "all" */
  month: string;
  /** payer display name exactly as printed on the record, or "all" */
  payer: string;
};

export const defaultHistoryFilters: HistoryFilters = { year: "all", month: "all", payer: "all" };

export const hasActiveFilters = (f: HistoryFilters) => f.year !== "all" || f.month !== "all" || f.payer !== "all";

/** Distinct years, months and payer names across the given records, newest first. */
export function historyFilterOptions(bills: Bill[]) {
  const years = [...new Set(bills.map(b => new Date(b.createdAt).getFullYear()))].sort((a, b) => b - a);
  const months = [...new Set(bills.map(b => new Date(b.createdAt).getMonth()))].sort((a, b) => a - b);
  const payers = [...new Set(bills.map(b => b.payer.name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { years, months, payers };
}

/** Applies status, search and the year/month/payer combination in one pass. */
export function filterHistory(bills: Bill[], status: string, query: string, filters: HistoryFilters): Bill[] {
  const year = Number(filters.year);
  const month = Number(filters.month);
  return bills.filter(bill => {
    const created = new Date(bill.createdAt);
    if (filters.year !== "all" && created.getFullYear() !== year) return false;
    if (filters.month !== "all" && created.getMonth() !== month) return false;
    if (filters.payer !== "all" && bill.payer.name.trim() !== filters.payer) return false;
    if (status !== "all" && status !== (!bill.settled ? "active" : paymentComplete(bill) ? "done" : "pending")) return false;
    return billMatchesQuery(bill, query);
  });
}

/** Groups filtered records into "December 2026" sections, newest first, each
 * section newest-first inside. Cross-year same months never merge because the
 * group key carries the year. */
export function groupHistoryByMonth(bills: Bill[]): { key: string; year: number; month: number; bills: Bill[] }[] {
  const map = new Map<string, { year: number; month: number; bills: Bill[] }>();
  for (const bill of bills) {
    const created = new Date(bill.createdAt);
    const key = `${created.getFullYear()}-${created.getMonth()}`;
    const group = map.get(key) ?? { year: created.getFullYear(), month: created.getMonth(), bills: [] };
    group.bills.push(bill);
    map.set(key, group);
  }
  return [...map.values()]
    .sort((a, b) => (b.year - a.year) || (b.month - a.month))
    .map(group => ({
      key: `${group.year}-${group.month}`,
      year: group.year,
      month: group.month,
      bills: group.bills.sort((a, b) => b.createdAt - a.createdAt),
    }));
}
