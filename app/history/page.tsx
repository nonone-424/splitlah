"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BillHeader } from "../../components/BillHeader";
import { billTitle, billMatchesQuery, listSavedBills, paymentComplete, canContinueBill, continuationHref, deleteSavedBills, historyFilterOptions, filterHistory, groupHistoryByMonth, hasActiveFilters, defaultHistoryFilters } from "../../lib/bill-history";
import type { HistoryFilters } from "../../lib/bill-history";
import { computeSplit } from "../../lib/bill";
import { getCurrentMemberId, isRoomOwner } from "../../lib/practice-room";
import type { Bill } from "../../lib/bill";
import { rm } from "../../lib/money";
import { Button } from "../../components/Button";
import "../new/table/summary/summary.css";
import "./history.css";

const refreshSaved = () => listSavedBills().filter(b => b.payer.name && (isRoomOwner(b.roomCode) || b.members.some(m => m.id === getCurrentMemberId(b.roomCode))));
/** An unfinished record: unsettled, or settled with someone still owing. */
const isUnfinished = (bill: Bill) => !bill.settled || !paymentComplete(bill);
const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const filterChip = (f: HistoryFilters) => [
  f.year !== "all" ? `Year ${f.year}` : "",
  f.month !== "all" ? `Month ${monthNames[Number(f.month)]}` : "",
  f.payer !== "all" ? `Paid by ${f.payer}` : "",
].filter(Boolean).join(" · ");

export default function HistoryPage() {
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [filter,setFilter]=useState("all");
  const [query,setQuery]=useState("");
  const [filters,setFilters]=useState<HistoryFilters>(defaultHistoryFilters);
  const [filtersOpen,setFiltersOpen]=useState(false);
  // Edit mode: checkbox per record, Delete (N) footer.
  const [managing,setManaging]=useState(false);
  const [selected,setSelected]=useState<Set<string>>(new Set());
  const [notice,setNotice]=useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const refresh = () => setBills(refreshSaved());
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  function toggleEdit() {
    setManaging(editing => !editing);
    setSelected(new Set());
    setNotice("");
  }

  function toggleSelect(code: string) {
    setSelected(current => {
      const next = new Set(current);
      if (next.has(code)) next.delete(code); else next.add(code);
      return next;
    });
  }

  function confirmDelete() {
    dialog.current?.close();
    const codes = [...selected];
    if (!codes.length) return;
    const results = deleteSavedBills(codes);
    // Re-read what actually survived the deletion — never trust the previous
    // list or the storage event (same window does not get one).
    const remaining = refreshSaved();
    setBills(remaining);
    setSelected(new Set());
    const removed = results.filter(r => r.deleted);
    const unfinished = removed.filter(r => r.unfinished);
    if (!removed.length && !remaining.some(b => codes.includes(b.roomCode))) {
      setNotice("Nothing was deleted on this device. Try again.");
      return;
    }
    const parts = [
      `Deleted ${removed.length} record${removed.length === 1 ? "" : "s"}.`,
      unfinished.length ? `The ${unfinished.length} unfinished ${unfinished.length === 1 ? "record stays" : "records stay"} unfinished on the server for everyone else.` : "",
    ].filter(Boolean);
    setNotice(parts.join(" "));
    // Leave edit mode only when nothing is left to manage.
    if (!remaining.length) setManaging(false);
  }

  // Selection only ever covers rows the user can currently see. Any filter,
  // search or data change that hides a selected record drops it from the
  // selection, so Delete can never touch a hidden bill.
  const visible = bills ? filterHistory(bills, filter, query, filters) : [];
  useEffect(() => {
    setSelected(current => {
      const visibleCodes = new Set(visible.map(b => b.roomCode));
      const kept = [...current].filter(code => visibleCodes.has(code));
      return kept.length === current.size ? current : new Set(kept);
    });
  }, [filter, query, filters, visible]);

  const options = bills ? historyFilterOptions(bills) : { years: [], months: [], payers: [] };
  const groups = groupHistoryByMonth(visible);
  const filtersActive = hasActiveFilters(filters);
  const count = selected.size;
  const selectedUnfinished = visible.filter(b => selected.has(b.roomCode) && isUnfinished(b)).length;
  const editToggle = bills?.length ? (
    <button type="button" className="history-edit-toggle" aria-pressed={managing} onClick={toggleEdit}>{managing ? "Done" : "Edit"}</button>
  ) : null;
  return <main className="summary-screen">
    <BillHeader backHref="/" backLabel="Back to home" navigationTitle="Bill history" title="Bill history" description="Your bills saved on this device." navRight={editToggle} />
    <div className="history-toolbar">
      <input className="history-search" aria-label="Search bills" placeholder="Search name, date or room" value={query} onChange={e=>setQuery(e.target.value)} />
      {bills?.length ? <button type="button" className="history-filters-toggle" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(open=>!open)}>
        <svg className="history-filter-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h16M7 12h10M10 18h4" />
        </svg>
        Filters{filtersActive ? <span className="history-filter-dot" aria-hidden="true" /> : null}
      </button> : null}
    </div>
    <div className="claim-filters history-status-row">{[["all","All"],["active","Active"],["pending","Pending"],["done","Done"]].map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</div>
    {filtersOpen && (
      <div className="history-filters-panel">
        <div className="history-filter-pair">
          <label className="history-filter-field">
            <span>Year</span>
            <select value={filters.year} onChange={e=>setFilters(f=>({...f, year:e.target.value}))}>
              <option value="all">All years</option>
              {options.years.map(y=><option key={y} value={String(y)}>{y}</option>)}
            </select>
          </label>
          <label className="history-filter-field">
            <span>Month</span>
            <select value={filters.month} onChange={e=>setFilters(f=>({...f, month:e.target.value}))}>
              <option value="all">All months</option>
              {options.months.map(m=><option key={m} value={String(m)}>{monthNames[m]}</option>)}
            </select>
          </label>
        </div>
        <label className="history-filter-field history-filter-wide">
          <span>Paid by</span>
          <select value={filters.payer} onChange={e=>setFilters(f=>({...f, payer:e.target.value}))}>
            <option value="all">All payers</option>
            {options.payers.map(p=><option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        {filtersActive && <button type="button" className="history-filters-clear" onClick={()=>setFilters(defaultHistoryFilters)}>Clear filters</button>}
      </div>
    )}
    {filtersActive && !filtersOpen && <p className="history-active-filters">{filterChip(filters)}</p>}
    {managing && <p className="history-notice">Tick bills to remove their records from this device. Deleting here does not settle or change anything for other people.</p>}
    {notice && <p className="history-notice" role="status">{notice}</p>}
    {bills?.length === 0 && (
      <div className="history-empty">
        <svg className="history-empty-icon" viewBox="0 0 64 64" width="56" height="56" fill="none" stroke="var(--blue)" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
          <path d="M14 8h36v48l-5-4-5 4-5-4-5 4-5-4-5 4V8z" />
          <path d="M22 20h20M22 28h20M22 36h12" />
        </svg>
        <h2>No bills yet</h2>
        <p>Scan a receipt or join a friend&apos;s table to get started.</p>
      </div>
    )}
    {bills?.length && visible.length === 0 ? (
      <div className="history-empty">
        <h2>No matching bills</h2>
        <p>No records match the current search and filters.</p>
        {filtersActive && <button type="button" className="history-filters-clear" onClick={()=>setFilters(defaultHistoryFilters)}>Clear filters</button>}
        <Button variant="secondary" onClick={()=>{setQuery(""); setFilters(defaultHistoryFilters);}}>Reset search too</Button>
      </div>
    ) : null}
    {groups.map(group => <section key={group.key} className="history-group">
      <h3 className="history-group-title">{group.label}</h3>
      <ul className="history-list">{group.bills.map(bill => {
        const own=computeSplit(bill).shares.find(s=>s.memberId===getCurrentMemberId(bill.roomCode))?.totalCents ?? 0;
        const resume=canContinueBill(bill);
        const checked=selected.has(bill.roomCode);
        return <li key={bill.roomCode} className={managing ? "history-managing" : undefined}>
          {managing && (
            <input type="checkbox" className="history-select" aria-label={`Select ${billTitle(bill)}`} checked={checked} onChange={() => toggleSelect(bill.roomCode)} />
          )}
          <Link draggable={false} href={resume&&!managing?continuationHref(bill):`/history/record?room=${encodeURIComponent(bill.roomCode)}`} onClick={event => { if (managing) { event.preventDefault(); toggleSelect(bill.roomCode); } }}>
            <span><strong>{billTitle(bill)}</strong><small>Paid by {bill.payer.name}</small><small>{new Date(bill.createdAt).toLocaleDateString()} · {bill.settled?paymentComplete(bill)?"Done":"Pending":"Active"}</small><small>My share {rm(own)}</small>{resume&&!managing&&<small className="history-continue">Continue bill ›</small>}</span>
            <strong>{rm(bill.receiptTotalCents)} ›</strong>
          </Link>
        </li>})}</ul>
    </section>)}
    {managing && (
      <div className="history-delete-bar">
        <Button disabled={count === 0} onClick={() => dialog.current?.showModal()}>Delete ({count})</Button>
      </div>
    )}
    <dialog ref={dialog} className="settle-confirm history-delete-confirm" aria-labelledby="history-delete-title" aria-describedby="history-delete-message">
      <h2 id="history-delete-title">Delete selected bills?</h2>
      <p id="history-delete-message">These records will be removed from this device only.</p>
      {selectedUnfinished > 0 && (
        <p className="history-delete-warning" role="alert">
          This bill is unfinished. Removing it here does not settle it or delete the shared room.
        </p>
      )}
      <Button onClick={confirmDelete}>Delete</Button>
      <Button variant="secondary" onClick={() => dialog.current?.close()}>Cancel</Button>
    </dialog>
  </main>;
}
