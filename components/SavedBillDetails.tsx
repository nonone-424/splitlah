"use client";

import { useId, useRef, useState } from "react";
import { computeSplit, distributeRemainder, payerMemberId, type Bill } from "../lib/bill";
import { billTitle, paymentComplete } from "../lib/bill-history";
import { feeRate, rm } from "../lib/money";
import { useLang, t, K } from "../lib/i18n";
import { copyText } from "../lib/clipboard";
import { Button } from "./Button";
import "../app/new/table/summary/summary.css";
import "../app/history/history.css";

export function SavedBillDetails({ bill, memberId }: { bill: Bill; memberId?: string }) {
  const lang = useLang();
  const split = computeSplit(bill);
  const dishesCents = bill.items.reduce((sum, item) => sum + item.cents, 0);
  const rateFor = (label: string) => label === t(lang, K.serviceChargeLabel)
    ? feeRate(bill.serviceCents, dishesCents)
    : label === t(lang, K.sstLabel) ? feeRate(bill.sstCents, dishesCents + bill.serviceCents) : "";
  const own = split.shares.find(share=>share.memberId===memberId);
  return <>
    <div className="summary-total"><span>{t(lang, K.totalTitle)}</span><strong>{rm(bill.receiptTotalCents)}</strong></div>
    <p className="summary-note">{paymentComplete(bill) ? t(lang, K.allTransfers) : t(lang, K.awaitingTransfers)} · {t(lang, K.paidUpfrontBy, { name: bill.payer.name })}</p>
    <section className="summary-who"><h2>{t(lang, K.everyonesShare)}</h2><ul>
      {bill.members.map(member => <li key={member.id}><span>{member.name}<small className="history-meta">
        {member.id === payerMemberId(bill) ? t(lang, K.paidUpfront) : (split.shares.find(s=>s.memberId===member.id)?.totalCents??0)<=0 ? t(lang, K.noPaymentReq) : member.paid ? t(lang, K.transferReportedTitle) : t(lang, K.paymentPending)}{member.transferredAt ? ` · ${new Date(member.transferredAt).toLocaleString()}` : ""}
      </small></span><strong>{rm(split.shares.find(s => s.memberId === member.id)?.totalCents ?? 0)}</strong></li>)}
    </ul></section>
    {own && bill.mode === "dishes" && <section className="summary-who"><h2>{t(lang, K.yourBreakdown)}</h2><ul>
      {bill.items.map((item,index)=>{
        const claimers=bill.members.filter(m=>m.claims.includes(item.id));
        const position=claimers.findIndex(m=>m.id===memberId);
        if(position<0)return null;
        return <li key={item.id}><span>{item.name}{claimers.length>1&&<small className="history-meta">1/{claimers.length} share</small>}</span><strong>{rm(distributeRemainder(item.cents,claimers.map(()=>1),index)[position])}</strong></li>;
      })}
      {([[t(lang,K.serviceChargeLabel),own.serviceCents],[t(lang,K.sstLabel),own.sstCents],[t(lang,K.roundingLabel),own.roundingCents],[t(lang,K.receiptDiffLabel),own.adjustmentCents]] as const).filter(([,amount])=>amount!==0).map(([label,amount])=><li key={label}><span>{label}</span><strong>{rm(amount)}</strong></li>)}
      <li><strong>Your total</strong><strong>{rm(own.totalCents)}</strong></li>
    </ul></section>}
    <section className="summary-who"><h2>{bill.mode === "equal" ? t(lang, K.billBreakdown) : t(lang, K.dishesPrices)}</h2><ul>
      {bill.items.map(item => <li key={item.id}><span>{item.name}<small className="history-meta">{bill.mode === "equal" ? t(lang, K.splitEquallyShare) :
        bill.members.filter(m => m.claims.includes(item.id)).map(m => m.name).join(", ")}</small></span><strong>{rm(item.cents)}</strong></li>)}
      {([[t(lang,K.serviceChargeLabel),bill.serviceCents],[t(lang,K.sstLabel),bill.sstCents],[t(lang,K.roundingLabel),bill.roundingCents],
        ["Receipt difference",split.shares.reduce((sum,s) => sum+s.adjustmentCents,0)]] as const).filter(([,amount]) => amount !== 0).map(([label,amount]) =>
        <li key={label}><span>{label}{rateFor(label) && <small className="history-meta"> {rateFor(label)}</small>}</span><strong>{rm(amount)}</strong></li>)}
    </ul></section>
  </>;
}

export function ShareBillBreakdown({ bill }: { bill: Bill }) {
  const lang = useLang();
  const [copied,setCopied] = useState(false);
  const split = computeSplit(bill);
  async function share() {
    const text = [billTitle(bill), `Total ${rm(bill.receiptTotalCents)}`, ...bill.items.map(i=>`${i.name}: ${rm(i.cents)}`), ...split.shares.map(s=>`${bill.members.find(m=>m.id===s.memberId)?.name}: ${rm(s.totalCents)}`)].join("\n");
    try { if(navigator.share) await navigator.share({text}); else setCopied(await copyText(text)); }
    catch { setCopied(false); }
  }
  return <Button variant="secondary" onClick={share}>{copied ? t(lang, K.copied) : t(lang, K.shareBreakdownBtn)}</Button>;
}

export function SavedBillSheet({ bill, memberId }: { bill: Bill; memberId?: string }) {
  const lang = useLang();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return <>
    <Button variant="secondary" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>{t(lang, K.viewSavedBill)}</Button>
    <dialog ref={dialog} className="saved-bill-sheet" aria-labelledby={titleId} onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close();}}>
      <div className="saved-bill-sheet-layout">
        <header className="saved-bill-sheet-header">
          <button className="join-panel-close" type="button" aria-label={t(lang, K.closeSaved)} onClick={()=>dialog.current?.close()}>‹</button>
          <div><h2 id={titleId}>{t(lang, K.savedBillTitle)}</h2><p>{billTitle(bill)} · {t(lang, K.room)} {bill.roomCode}</p></div>
        </header>
        <div className="saved-bill-sheet-body"><SavedBillDetails bill={bill} memberId={memberId}/><div className="saved-bill-share"><ShareBillBreakdown bill={bill}/></div></div>
      </div>
    </dialog>
  </>;
}
