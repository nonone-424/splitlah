"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BillHeader } from "../../components/BillHeader";
import { billTitle, billMatchesQuery, listSavedBills,paymentComplete,canContinueBill,continuationHref } from "../../lib/bill-history";
import { computeSplit } from "../../lib/bill";
import { getCurrentMemberId,isRoomOwner } from "../../lib/practice-room";
import type { Bill } from "../../lib/bill";
import { rm } from "../../lib/money";
import "../new/table/summary/summary.css";
import "./history.css";

export default function HistoryPage() {
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [filter,setFilter]=useState("all");
  const [query,setQuery]=useState("");
  useEffect(() => {
    const refresh = () => setBills(listSavedBills().filter(b=>b.payer.name&&(isRoomOwner(b.roomCode)||b.members.some(m=>m.id===getCurrentMemberId(b.roomCode)))));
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
  return <main className="summary-screen">
    <BillHeader backHref="/" backLabel="Back to home" navigationTitle="Bill history" title="Bill history" description="Your bills saved on this device." />
    <input className="history-search" aria-label="Search bills" placeholder="Search name, date or room" value={query} onChange={e=>setQuery(e.target.value)} />
    <div className="claim-filters">{[["all","All"],["active","Active"],["pending","Pending"],["done","Done"]].map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</div>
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
    <ul className="history-list">{bills?.filter(b=> (filter==="all"||filter===(!b.settled?"active":paymentComplete(b)?"done":"pending")) && billMatchesQuery(b, query)).map(bill => {
      const own=computeSplit(bill).shares.find(s=>s.memberId===getCurrentMemberId(bill.roomCode))?.totalCents ?? 0;
      const resume=canContinueBill(bill);
      return <li key={bill.roomCode}><Link draggable={false} href={resume?continuationHref(bill):`/history/record?room=${encodeURIComponent(bill.roomCode)}`}>
        <span><strong>{billTitle(bill)}</strong><small>{new Date(bill.createdAt).toLocaleDateString()} · {bill.settled?paymentComplete(bill)?"Done":"Pending":"Active"}</small><small>My share {rm(own)}</small>{resume&&<small className="history-continue">Continue bill ›</small>}</span>
        <strong>{rm(bill.receiptTotalCents)} ›</strong>
      </Link></li>})}</ul>
  </main>;
}
