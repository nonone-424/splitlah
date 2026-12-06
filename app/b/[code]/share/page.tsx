"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { BillHeader } from "../../../../components/BillHeader";
import { Button } from "../../../../components/Button";
import { SavedBillSheet } from "../../../../components/SavedBillDetails";
import { payerMemberId, computeSplit, distributeRemainder, shareFor } from "../../../../lib/bill";
import type { Bill } from "../../../../lib/bill";
import { money, rm } from "../../../../lib/money";
import { getCurrentMemberId, memberUrl, loadBill, membersClaiming, clearCurrentMemberId, saveBill, isRoomOwner, safeRoomCode,
} from "../../../../lib/practice-room";
import { shared,roomRequest } from "../../../../lib/shared-room";
import { useResume } from "../../../../lib/use-resume";
import { rememberOrigin } from "../../../../lib/back-nav";
import { useLang, t, K } from "../../../../lib/i18n";
import "./share.css";

export default function SharePage() {
  const lang = useLang();

  const router = useRouter();
  const code = safeRoomCode(useSearchParams().get("room") || "K7M4");
  const [bill, setBill] = useState<Bill | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(true);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(() => {
    rememberOrigin(code);
    const loaded = loadBill(code);
    const current = getCurrentMemberId(code);
    if (loaded && current) {
      setBill(loaded);
      setMemberId(current);
    } else {setBill(null);setMemberId(null);}
    setReady(true);
  }, [code]);
  useEffect(refresh, [refresh]);
  useResume(refresh);

  const me = bill && memberId ? bill.members.find(member => member.id === memberId) ?? null : null;
  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  const share = bill && split && memberId ? shareFor(split, memberId) : null;
  const paidGuest = Boolean(bill?.settled && me?.paid && me.id !== payerMemberId(bill));
  useEffect(() => { if (paidGuest) router.replace(memberUrl(code,"/paid")); }, [paidGuest, code, router]);

  const lines = useMemo(() => {
    if (!bill || !me) return [];
    return bill.items
      .filter(item => me.claims.includes(item.id))
      .map(item => {
        const claimers = membersClaiming(bill, item.id);
        const parts = distributeRemainder(item.cents, claimers.map(() => 1), bill.items.indexOf(item));
        const index = claimers.findIndex(member => member.id === me.id);
        return {
          id: item.id,
          name: item.name,
          cents: parts[index] ?? 0,
          ways: claimers.length,
          price: item.cents,
        };
      });
  }, [bill, me]);

  if (!ready || paidGuest) return <main className="share-screen" />;

  if (!bill || !me || !share) {
    return (
      <main className="share-screen">
        <BillHeader backHref={memberUrl(code)} backLabel={t(lang, K.backToTableShare)} navigationTitle={`Room ${code}`} title={t(lang, K.yourShareTitle)} description={t(lang, K.joinPickFirst)} />
        <div className="share-empty"><Button onClick={() => router.push(memberUrl(code))}>Join the table</Button></div>
      </main>
    );
  }

  const payerName = bill.payer.name || "the payer";
  const payer = me.id === payerMemberId(bill);
  const equal = bill.mode === "equal";

  return (
    <main className="share-screen">
      <BillHeader
        backRoom={code}
        backHref={payer && bill.settled ? `/new/table/summary?room=${code}` : payer && equal ? `/new/invite?room=${code}` : memberUrl(code, equal || bill.settled ? "" : "/dishes")}
        backLabel={payer && bill.settled ? t(lang, K.backToSummary) : payer && equal ? t(lang, K.backToInvitationShare) : equal || bill.settled ? t(lang, K.backToTableShare) : t(lang, K.backYourDishes)}
        navigationTitle={`Room ${bill.roomCode}`}
        title={t(lang, K.yourShareTitle)}
        description=""
      />

      <section className={`share-banner ${me.paid ? "share-banner--paid" : ""}`} aria-label={t(lang, K.payAmount)}>
        <p className="share-banner-label">{!bill.settled ? t(lang, K.estimatedShare) : payer ? t(lang, K.ownShare) : share.totalCents<=0 ? t(lang, K.noPaymentReq) : t(lang, K.youOwe, { payer: payerName })}</p>
        <p key={share.totalCents} className="share-banner-amount motion-amount">{rm(share.totalCents)}</p>
      </section>

      {equal ? (
        <section className="share-lines" aria-label={t(lang, K.howCalculated)}>
          <ul>
            <li>
              <span>{bill.title} <em>· split {bill.members.length} ways</em></span>
              <span className="share-value">{money(share.totalCents)}</span>
            </li>
          </ul>
        </section>
      ) : (
        <>
      <button type="button" className="share-toggle" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}>
        <span>Your breakdown</span>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={expanded ? "share-chevron share-chevron--open" : "share-chevron"} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>

      <div className={`share-reveal ${expanded ? "share-reveal--open" : ""}`}>
        <section className="share-lines" aria-label={t(lang, K.howCalculated)}>
          <ul>
            {lines.map(line => (
              <li key={line.id}>
                <span>{line.name}{line.ways > 1 ? <em> · 1/{line.ways} share</em> : null}</span>
                <span className="share-value">{money(line.cents)}</span>
              </li>
            ))}
            {share.adjustmentCents !== 0 && <li><span>Receipt difference</span><span className="share-value">{money(share.adjustmentCents)}</span></li>}
            {share.serviceCents > 0 && <li><span>Service charge</span><span className="share-value">{money(share.serviceCents)}</span></li>}
            {share.sstCents > 0 && <li><span>SST</span><span className="share-value">{money(share.sstCents)}</span></li>}
          </ul>
        </section>
      </div>
      {expanded ? null : (
        <section className="share-collapsed" aria-label="Items and fees">
          <span>Items and fees</span>
          <span className="share-value">{rm(share.totalCents)}</span>
        </section>
      )}
        </>
      )}

      {!payer && <div className="share-footer">
        {
          !bill.settled ? <><p role="status">{t(lang, K.waitingSettleBill, { payer: payerName })}</p>{!isRoomOwner(code)&&<Button variant="text" onClick={async()=>{if(!window.confirm(t(lang, K.leaveConfirmShort)))return;try{if(shared(code))await roomRequest(code,"leave",{});else saveBill({...bill,members:bill.members.filter(m=>m.id!==me.id)});clearCurrentMemberId(code);router.replace("/");}catch{window.alert(t(lang, K.leaveFailShort));}}}>{t(lang, K.leaveTable)}</Button>}</> : share.totalCents<=0 ? <><Button onClick={()=>router.replace("/")}>{t(lang, K.doneBackHome)}</Button><SavedBillSheet bill={bill}/></> : (
          <Button onClick={() => router.push(memberUrl(code, "/pay"))}>Pay {payerName} {rm(share.totalCents)}</Button>
        )}
      </div>}
    </main>
  );
}
