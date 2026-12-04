"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { BillHeader } from "../../../../components/BillHeader";
import { Button } from "../../../../components/Button";
import { Toast } from "../../../../components/Toast";
import { SavedBillSheet } from "../../../../components/SavedBillDetails";
import { payerMemberId, computeSplit } from "../../../../lib/bill";
import type { Bill } from "../../../../lib/bill";
import { rm } from "../../../../lib/money";
import { memberUrl, isRoomOwner, loadBill, activeRoomCode } from "../../../../lib/practice-room";
import { useLang, t, K } from "../../../../lib/i18n";
import { inviteLink } from "../../../../lib/shared-room";
import { copyText } from "../../../../lib/clipboard";
import { useResume } from "../../../../lib/use-resume";
import "./summary.css";

// Counts a cents value up from 0 so settle results feel alive; integer-safe.
function useCountUp(target: number, duration = 600): number {
  const [value, setValue] = useState(target === 0 ? 0 : 0);
  useEffect(() => {
    if (target === 0) { setValue(0); return; }
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setValue(target); return; }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setValue(Math.round(target * eased));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

function AnimatedRM({ cents }: { cents: number }) {
  const animated = useCountUp(cents);
  return <>{rm(animated)}</>;
}


export default function BillSummaryPage() {
  const lang = useLang();
  const router = useRouter();
  const [bill, setBill] = useState<Bill | null>(null);
  const [ready, setReady] = useState(false);
  const [reshareNotice, setReshareNotice] = useState("");
  const [toast, setToast] = useState("");

  async function reshareInvite() {
    const link = inviteLink(activeRoomCode());
    if (!link) return;
    const copied = await copyText(link);
    setToast(copied ? t(lang, K.inviteCopied) : t(lang, K.reshareHint));
  }

  const refresh = useCallback(() => {
    const loaded = loadBill(activeRoomCode());
    setBill(loaded);
    setReady(true);
    if (loaded && !isRoomOwner(activeRoomCode())) {
      router.replace(memberUrl(loaded.roomCode, "/share"));
    }
  }, [router]);
  useEffect(refresh, [refresh]);
  useResume(refresh);

  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);

  if (!ready) return <main className="summary-screen" />;

  if (!bill || !split) {
    return (
      <main className="summary-screen">
        <BillHeader backHref="/" backLabel={t(lang, K.backToHome)} navigationTitle={t(lang, K.billSummaryNav)} title={t(lang, K.billSummary)} description={t(lang, K.noBillStarted)} />
        <div className="summary-empty"><Button onClick={() => router.push("/")}>Start a bill</Button></div>
      </main>
    );
  }

  const payerName = bill.payer.name || "You";
  const equal = bill.mode === "equal";
  const transfers=split.shares.filter(s=>s.memberId!==payerMemberId(bill)&&s.totalCents>0);
  const reported=transfers.filter(s=>bill.members.find(m=>m.id===s.memberId)?.paid);
  const awaitingCents=transfers.filter(s=>!bill.members.find(m=>m.id===s.memberId)?.paid).reduce((sum,s)=>sum+s.totalCents,0);

  return (
    <main className="summary-screen">
      <BillHeader
        backHref="/"
        backLabel={t(lang, K.backToHome)}
        navigationTitle={`Room ${bill.roomCode}`}
        title={t(lang, K.billSummary)}
        description={equal ? `${bill.title} · ${t(lang, K.equalSplit)}` : t(lang, K.youPaidTable)}
      />

      <div className="summary-total">
        <span>Table total</span>
        <strong>{rm(bill.receiptTotalCents)}</strong>
      </div>

      <div className="summary-awaiting">
        <span>Awaiting transfer updates</span>
        <strong>{rm(awaitingCents)}</strong>
        <small>{reported.length} of {transfers.length} reported</small>
      </div>

      <section className="summary-who" aria-label={t(lang, K.whoOwesAria)}>
        <h2>Who owes what</h2>
        <ul>
          {bill.members.map((member) => {
            const share = split.shares.find(entry => entry.memberId === member.id);
            const role = member.id === payerMemberId(bill) ? t(lang, K.youPaidRole) : (share?.totalCents??0)<=0 ? t(lang, K.noPaymentReq) : member.paid ? t(lang, K.transferReportedTitle) : t(lang, K.awaitingTransfer);
            const tone = member.id === payerMemberId(bill) || (share?.totalCents??0)<=0 ? "payer" : member.paid ? "paid" : "awaiting";
            return (
              <li key={member.id}>
                <span className={`summary-name summary-status--${tone}`}><span className="summary-status-dot" aria-hidden="true" />{member.name}<small> · {role}</small></span>
                <span className="summary-value summary-value--animated">{<AnimatedRM cents={share?.totalCents ?? 0} />}</span>
              </li>
            );
          })}
          {bill.members.length === 0 && <li><span className="summary-name">Nobody has joined yet.</span></li>}
        </ul>
      </section>

      <div className="summary-footer">
        <Button onClick={() => router.replace("/")}>Done · Back to home</Button>
        {bill.settled && <SavedBillSheet bill={bill}/>}
        {isRoomOwner(bill.roomCode) && inviteLink(bill.roomCode) && (
          <>
            <Button variant="secondary" onClick={reshareInvite}>{t(lang, K.shareInviteAgain)}</Button>
            {reshareNotice && <p className="notice" role="status">{reshareNotice}</p>}
          </>
        )}
      </div>
      <Toast message={toast} />
    </main>
  );
}
