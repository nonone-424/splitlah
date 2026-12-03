"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BillHeader } from "../../components/BillHeader";
import { billTitle, billMatchesQuery, listSavedBills, paymentComplete, canContinueBill, continuationHref, deleteSavedBills } from "../../lib/bill-history";
import { computeSplit } from "../../lib/bill";
import { getCurrentMemberId, isRoomOwner } from "../../lib/practice-room";
import type { Bill } from "../../lib/bill";
import { rm } from "../../lib/money";
import { Button } from "../../components/Button";
import "../new/table/summary/summary.css";
import "./history.css";

/** Only completed records are deletable: settled and fully paid up. */
const isDeletable = (bill: Bill) => bill.settled && paymentComplete(bill);

export default function HistoryPage() {
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [filter,setFilter]=useState("all");
  const [query,setQuery]=useState("");
  // Edit mode: checkbox per completed bill, Delete (N) footer.
  const [managing,setManaging]=useState(false);
  const [selected,setSelected]=useState<Set<string>>(new Set());
  const [notice,setNotice]=useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const refresh = () => {
      setBills(listSavedBills().filter(b=>b.payer.name&&(isRoomOwner(b.roomCode)||b.members.some(m=>m.id===getCurrentMemberId(b.roomCode)))));
    };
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
    const result = deleteSavedBills([...selected]);
    setSelected(new Set());
    setManaging(false);
    setNotice(
      result.protected.length
        ? `Deleted ${result.deleted.length} record${result.deleted.length === 1 ? "" : "s"}. ${result.protected.length} bill${result.protected.length === 1 ? " was" : "s were"} not finished and kept.`
        : result.deleted.length ? `Deleted ${result.deleted.length} record${result.deleted.length === 1 ? "" : "s"}.` : "",
    );
  }

  const visible = bills?.filter(b=> (filter==="all"||filter===(!b.settled?"active":paymentComplete(b)?"done":"pending")) && billMatchesQuery(b, query)) ?? [];
  const anyDeletable = bills?.some(isDeletable) ?? false;
  const count = selected.size;
  return <main className="summary-screen">
    <BillHeader backHref="/" backLabel="Back to home" navigationTitle="Bill history" title="Bill history" description="Your bills saved on this device." />
    <input className="history-search" aria-label="Search bills" placeholder="Search name, date or room" value={query} onChange={e=>setQuery(e.target.value)} />
    <div className="claim-filters">{[["all","All"],["active","Active"],["pending","Pending"],["done","Done"]].map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</div>
    {anyDeletable && <button type="button" className="history-edit-toggle" aria-pressed={managing} onClick={toggleEdit}>{managing ? "Done" : "Edit"}</button>}
    {managing && <p className="history-notice">Tick completed bills to delete them. Active and Pending bills are kept until they are finished.</p>}
    {notice && <p className="history-notice" role="status">{notice}</p>}
    {bills?.length === 0 && (
      <div className="history-empty">
        <svg className="history-empty-icon" viewBox="0 0 64 64" width="56" height="56" fill="none" stroke="var(--blue)" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
          <path d="M14 8h36v48l-5-4-5 4-5-4-5 4-5-4-5 4V8z" />
          <path d="M22 20h20M22 28h20M22 36h12" />
        </svg>
        <h2>No bills yet</h2>
        <p>Scan a receipt or join a friend&apos;s table to get started.</p>
        <a className="button button--primary" href="/">Start a bill</a>
      </div>
    )}
    <ul className="history-list">{visible.map(bill => {
      const own=computeSplit(bill).shares.find(s=>s.memberId===getCurrentMemberId(bill.roomCode))?.totalCents ?? 0;
      const resume=canContinueBill(bill);
      const deletable=isDeletable(bill);
      const checked=selected.has(bill.roomCode);
      return <li key={bill.roomCode} className={managing ? (deletable ? "history-managing" : "history-protected") : undefined}>
        {managing && deletable && (
          <input type="checkbox" className="history-select" aria-label={`Select ${billTitle(bill)}`} checked={checked} onChange={() => toggleSelect(bill.roomCode)} />
        )}
        <Link draggable={false} href={resume&&!managing?continuationHref(bill):`/history/record?room=${encodeURIComponent(bill.roomCode)}`} onClick={event => { if (managing && deletable) { event.preventDefault(); toggleSelect(bill.roomCode); } }}>
          <span><strong>{billTitle(bill)}</strong><small>{new Date(bill.createdAt).toLocaleDateString()} · {bill.settled?paymentComplete(bill)?"Done":"Pending":"Active"}</small><small>My share {rm(own)}</small>{resume&&!managing&&<small className="history-continue">Continue bill ›</small>}</span>
          <strong>{rm(bill.receiptTotalCents)} ›</strong>
        </Link>
      </li>})}</ul>
    {managing && (
      <div className="history-delete-bar">
        <Button disabled={count === 0} onClick={() => dialog.current?.showModal()}>Delete ({count})</Button>
      </div>
    )}
    <dialog ref={dialog} className="settle-confirm history-delete-confirm" aria-labelledby="history-delete-title" aria-describedby="history-delete-message">
      <h2 id="history-delete-title">Delete selected bills?</h2>
      <p id="history-delete-message">These records will be removed from this device only.</p>
      <Button onClick={confirmDelete}>Delete</Button>
      <Button variant="secondary" onClick={() => dialog.current?.close()}>Cancel</Button>
    </dialog>
  </main>;
}
