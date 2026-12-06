"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BillHeader } from "../../../components/BillHeader";
import { Button } from "../../../components/Button";
import { payerMemberId, computeSplit, settleBill } from "../../../lib/bill";
import type { Bill } from "../../../lib/bill";
import { money, rm } from "../../../lib/money";
import { isRoomOwner, loadBill, membersClaiming, activeRoomCode, saveBill } from "../../../lib/practice-room";
import { rememberOrigin } from "../../../lib/back-nav";
import { useResume } from "../../../lib/use-resume";
import { shared, roomRequest, roomRevision } from "../../../lib/shared-room";
import "./table.css";
import { useLang, t, plural, K } from "../../../lib/i18n";

export default function TablePage() {
  const lang = useLang();
  const router = useRouter();
  const [bill, setBill] = useState<Bill | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [owner, setOwner] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [confirmation, setConfirmation] = useState({ snapshot: "", count: 0, unfinished: 0, unclaimedCents: 0 });
  async function removeMember(memberId:string) {
    if (!bill || !owner || busy || bill.settled || !window.confirm(t(lang, K.removeMember))) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      setLeaving(memberId);
      await new Promise(resolve => setTimeout(resolve, 300));
      setLeaving(null);
    }
    setBusy(true);
    try { if (shared(bill.roomCode)) setBill(await roomRequest(bill.roomCode,"remove",{memberId})); else { const next={...bill,members:bill.members.filter(m=>m.id!==memberId)};saveBill(next);setBill(next); } }
    catch { window.alert(t(lang, K.removeMemberFail)); } finally {setBusy(false);}
  }

  const refresh = useCallback(() => {
    const code = activeRoomCode();
    rememberOrigin(code);
    setBill(loadBill(code));
    setOwner(isRoomOwner(code));
    setReady(true);
  }, []);
  useEffect(refresh, [refresh]);
  useResume(refresh);

  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  const unclaimed = split?.unclaimedItemIds ?? [];
  const claimedCount = bill ? bill.items.filter(item => membersClaiming(bill, item.id).length > 0).length : 0;
  const canSettle = Boolean(bill && bill.members.length > 0 && !bill.settled);

  async function settle(confirmed = false) {
    if (busy || !isRoomOwner(activeRoomCode())) return;
    const latest = loadBill(activeRoomCode());
    setBill(latest);
    if (!latest || latest.settled || !latest.members.length) { dialog.current?.close(); return; }
    const ids = computeSplit(latest).unclaimedItemIds;
    const unclaimedCents = latest.items.filter(item => ids.includes(item.id)).reduce((sum, item) => sum + item.cents, 0);
    const unfinished = latest.mode === "equal" ? [] : latest.members.filter(m => !m.ready).map(m => m.id);
    const snapshot = JSON.stringify([latest.createdAt, latest.members, latest.items.filter(i => ids.includes(i.id))]);
    if (!confirmed || snapshot !== confirmation.snapshot) {
      setConfirmation({ snapshot, count: ids.length, unfinished: unfinished.length, unclaimedCents });
      if (!dialog.current?.open) dialog.current?.showModal();
      return;
    }
    dialog.current?.close();
    setBusy(true);
    if (shared(latest.roomCode)) {
      try {
        await roomRequest(latest.roomCode,"settle",{ids,members:latest.members.map(m=>m.id),unfinished,revision:roomRevision(latest.roomCode)});
        router.push(`/new/table/summary?room=${latest.roomCode}`);
      } catch { setBusy(false); window.alert(t(lang, K.settleFail)); }
      return;
    }
    const next = settleBill(latest, ids);
    if(!next.settled){setBusy(false);window.alert(t(lang, K.settleUnbalanced));return;}
    saveBill(next);
    setBill(next);
    router.push(`/new/table/summary?room=${next.roomCode}`);
  }

  if (!ready) return <main className="table-screen" />;

  if (!bill || !split) {
    return (
      <main className="table-screen">
        <BillHeader backHref="/" backLabel={t(lang, K.backToHome)} navigationTitle={t(lang, K.tableNavTitle)} title={t(lang, K.noTableYet)} description={t(lang, K.startBillFirstTable)} />
        <div className="table-empty"><Button onClick={() => router.push("/")}>{t(lang, K.startBillBtn)}</Button></div>
      </main>
    );
  }

  const payerName = bill.payer.name || t(lang, K.yourTableName);
  const equal = bill.mode === "equal";

  return (
    <main className="table-screen">
      <BillHeader
        backRoom={bill.roomCode}
        backHref={bill.settled ? owner ? `/new/table/summary?room=${bill.roomCode}` : "/" : `/new/invite?room=${bill.roomCode}`}
        backLabel={bill.settled ? owner ? t(lang, K.backToSummary) : t(lang, K.backToHome) : t(lang, K.backToInvitation)}
        navigationTitle={t(lang, K.roomNav, { code: bill.roomCode })}
        title={equal ? bill.title : `${payerName}’s table`}
        description={
          owner
            ? equal
              ? plural(lang, bill.members.length, "table.equalSplitMembersOne", "table.equalSplitMembers")
              : t(lang, K.checkDishes)
            : t(lang, K.readOnlyPayer)
        }
      />

      {!equal && (
        <>
          <p className="table-strip table-strip--ok">{bill.members.filter(m => m.ready).length} of {bill.members.length} finished picking</p>
          <div className="claim-progress table-progress">
            <span className="claim-progress-names">{bill.members.map(member => member.name).slice(0, 2).join(" + ") || payerName}</span>
            <span className="claim-progress-count">{claimedCount} of {bill.items.length} claimed</span>
            <span className="claim-progress-bar" aria-hidden="true">
              <span style={{ transform: `scaleX(${bill.items.length ? claimedCount / bill.items.length : 0})` }} />
            </span>
          </div>

          <ul className="table-items">
            {bill.items.map(item => {
              const claimers = membersClaiming(bill, item.id);
              const owner = claimers.length ? claimers.map(member => member.name).join(" + ") : "";
              return (
                <li key={item.id} className={claimers.length ? "" : "table-item--unclaimed"}>
                  <span className="table-item-main">
                    <span className="table-item-name">{item.name}</span>
                    <span className="table-item-owner">{claimers.length ? owner : bill.settled && bill.unclaimedPayer ? t(lang, K.payerCovers) : t(lang, K.unclaimedShort)}</span>
                  </span>
                  <span className="table-item-price">{money(item.cents)}</span>
                </li>
              );
            })}
          </ul>

          {unclaimed.length > 0 ? (
            <p className="table-strip table-strip--warn">
              {plural(lang, unclaimed.length, "table.itemStillNeedOne", "table.itemStillNeedMany")}
            </p>
          ) : (
            <p className="table-strip table-strip--ok">{t(lang, K.allClaimedTable)}</p>
          )}
        </>
      )}

      {equal && (
        <section className="table-equal" aria-label={t(lang, K.membersAria)}>
          <h2>Members</h2>
          <ul>
            {bill.members.map(member => {
              const share = split.shares.find(entry => entry.memberId === member.id);
              return (
                <li key={member.id}>
                  <span>{member.name}{member.id === payerMemberId(bill) ? " · Payer" : ""}</span>
                  <span className="table-amount">{rm(share?.totalCents ?? 0)}</span>
                </li>
              );
            })}
            {bill.members.length === 0 && <li><span>{t(lang, K.nobodyJoined)}</span></li>}
          </ul>
        </section>
      )}

      <div className="table-total">
        <span>{t(lang, K.billTotal)}</span>
        <strong>{rm(bill.receiptTotalCents)}</strong>
      </div>
      {!bill.settled && owner && <section className="summary-who table-members"><h2>{t(lang, K.membersTitle, { n: bill.members.length })}</h2><ul>{bill.members.map(m=><li key={m.id} className={`table-member-row ${leaving === m.id ? "table-member-row--leaving" : ""}`}><span className="table-member-name">{m.name} · {equal ? t(lang, K.joinedShort) : m.ready ? t(lang, K.readyShort) : t(lang, K.pickingShort)}</span>{m.id!==payerMemberId(bill)&&<button disabled={busy} className="table-member-remove" onClick={()=>removeMember(m.id)}>{t(lang, K.removeMemberBtn)}</button>}</li>)}</ul></section>}

      <div className="table-footer">
        {bill.settled ? (
          <>
            <p className="table-settled" role="status">{t(lang, K.tableSettled)}</p>
          </>
        ) : !owner ? (
          <p className="table-hint">Only {payerName} can settle. You can close this screen and wait for the update.</p>
        ) : (
          <>
            <Button onClick={() => router.push(`/new/invite?room=${bill.roomCode}`)}>{t(lang, K.inviteMore)}</Button>
            <Button onClick={() => settle()} disabled={!canSettle || busy}>{t(lang, K.settleBill)}</Button>
            {!canSettle && (
              <p className="table-hint">
                {bill.members.length === 0
                  ? t(lang, K.needFriend)
                  : equal
                    ? t(lang, K.waitingMembers)
                    : t(lang, K.everyDishOwner)}
              </p>
            )}
          </>
        )}
      </div>
      <dialog ref={dialog} className="settle-confirm" aria-labelledby="settle-title" aria-describedby="settle-message">
        <h2 id="settle-title">{t(lang, K.settleTitle)}</h2>
        <p id="settle-message">{confirmation.count > 0 && `${plural(lang, confirmation.count, "table.settleUnclaimedOne", "table.settleUnclaimedMany", { amount: rm(confirmation.unclaimedCents) })} `}{confirmation.unfinished > 0 && t(lang, K.settleUnfinished, { n: confirmation.unfinished })}{confirmation.count > 0 && <><br />{t(lang, K.settleReturn)}</>}</p>
        <ul className="settlement-preview">{computeSplit(settleBill(bill,unclaimed)).shares.map(s=><li key={s.memberId}>{bill.members.find(m=>m.id===s.memberId)?.name} <strong>{rm(s.totalCents)}</strong></li>)}</ul>
        <Button onClick={() => settle(true)}>{t(lang, K.settleConfirmBtn)}</Button>
        <Button variant="secondary" onClick={() => dialog.current?.close()}>{t(lang, K.cancel)}</Button>
      </dialog>
    </main>
  );
}
