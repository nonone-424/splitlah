import type { Bill } from "./bill";
import { payerMemberId, computeSplit } from "./bill";
import { getCurrentMemberId, isRoomOwner, loadBill, memberUrl } from "./practice-room";

export function listSavedBills(): Bill[] {
  const bills: Bill[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith("tablesplit.bill-")) continue;
    const bill = loadBill(key.slice("tablesplit.bill-".length));
    if (bill) bills.push(bill);
  }
  return bills.sort((a,b) => b.createdAt - a.createdAt);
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
 * Deletes selected *completed* bills from this device only: removes the
 * bill record and the per-room local state keyed by each roomCode, and
 * marks the room deleted so room sync will not restore it. Rooms that are
 * still unsettled, or settled with payments not yet complete, are refused —
 * the caller decides how to surface that. Never touches other rooms.
 * Returns the codes actually deleted and the ones protected.
 */
export function deleteSavedBills(codes: string[]): { deleted: string[]; protected: string[] } {
  const deleted: string[] = [];
  const refused: string[] = [];
  for (const code of codes) {
    const bill = loadBill(code);
    // Only completed records may be removed: settled, with every owing
    // member marked paid. Anything still in progress is protected.
    if (!bill || !bill.settled || !paymentComplete(bill)) { refused.push(code); continue; }
    for (const key of [
      `tablesplit.bill-${code}`,
      `tablesplit.me-${code}`,
      `tablesplit.owner-${code}`,
      `tablesplit.activity-${code}`,
      `tablesplit.shared.${code}`,
      `tablesplit.shared.${code}.identity`,
      `tablesplit.shared.${code}.origin`,
      `tablesplit.shared.${code}.lastSync`,
    ]) {
      try { localStorage.removeItem(key); } catch {}
    }
    try { localStorage.setItem(deletedKey(code), String(Date.now())); } catch {}
    deleted.push(code);
  }
  return { deleted, protected: refused };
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
