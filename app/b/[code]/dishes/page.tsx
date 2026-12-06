"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { BillHeader } from "../../../../components/BillHeader";
import Link from "next/link";
import { Button } from "../../../../components/Button";
import { computeSplit, distributeRemainder } from "../../../../lib/bill";
import { dishFilterSummary, type DishFilter } from "../../../../lib/dish-filter";
import type { Bill } from "../../../../lib/bill";
import { money, rm } from "../../../../lib/money";
import {
  getCurrentMemberId, isRoomOwner, memberUrl, loadBill, membersClaiming, saveBill, toggleClaim, clearCurrentMemberId,
  safeRoomCode,
} from "../../../../lib/practice-room";
import { useResume } from "../../../../lib/use-resume";
import { rememberOrigin } from "../../../../lib/back-nav";
import { shared, roomRequest } from "../../../../lib/shared-room";
import "./dishes.css";
import { useLang, t, plural, K } from "../../../../lib/i18n";

export default function DishesPage() {
  const lang = useLang();
  const router = useRouter();
  const code = safeRoomCode(useSearchParams().get("room") || "K7M4");
  const [bill, setBill] = useState<Bill | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [burstId, setBurstId] = useState<string | null>(null);
  const [filter,setFilter] = useState<DishFilter>("all");

  const refresh = useCallback(() => {
    rememberOrigin(code);
    const loaded = loadBill(code);
    const current = getCurrentMemberId(code);
    if (loaded && current && loaded.members.some(entry => entry.id === current)) {
      setBill(loaded);
      setMemberId(current);
    } else {setBill(null);setMemberId(null);}
    setReady(true);
  }, [code]);
  useEffect(refresh, [refresh]);
  useResume(refresh);

  const me = bill && memberId ? bill.members.find(entry => entry.id === memberId) ?? null : null;
  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  const claimedCount = bill ? bill.items.filter(item => membersClaiming(bill, item.id).length > 0).length : 0;
  const allClaimed = Boolean(bill && claimedCount === bill.items.length && bill.items.length > 0);
  const myShare = bill && split && memberId ? split.shares.find(share => share.memberId === memberId) ?? null : null;

  async function toggle(itemId: string) {
    if (!memberId || busy || me?.ready) return;
    setBurstId(itemId);
    // Read the latest persisted bill so two quick taps never overwrite each other.
    const latest = loadBill(code) ?? bill;
    if (!latest) return;
    if (shared(code)) {
      setBusy(true);
      try {
        const selected = !latest.members.find(m=>m.id === memberId)?.claims.includes(itemId);
        setBill(await roomRequest(code,"claim",{itemId,selected}));
      } catch { window.alert(t(lang, K.claimFail)); }
      finally { setBusy(false); }
      return;
    }
    const next = toggleClaim(latest, memberId, itemId);
    saveBill(next);
    setBill({ ...next, members: next.members.map(member => ({ ...member, claims: [...member.claims] })) });
  }

  // One tap claims (or releases) every dish the current user can still change,
  // leaving other members' claims untouched. Reads the latest persisted bill so
  // quick taps never work from a stale snapshot, and retries each request once.
  async function setAllClaims(select: boolean) {
    if (!memberId || bulkBusy || me?.ready || !bill || bill.settled) return;
    setBulkBusy(true);
    try {
      const latest = loadBill(code) ?? bill;
      if (!latest) return;
      const me0 = latest.members.find(m => m.id === memberId)!;
      const changes = latest.items
        .filter(item => me0.claims.includes(item.id) !== select)
        .map(item => ({ itemId: item.id, selected: select }));
      if (!changes.length) return;
      if (shared(code)) {
        let next: Bill | null = null;
        for (const change of changes) {
          for (let attempt = 0; attempt < 2; attempt++) {
            try { next = await roomRequest(code, "claim", change); break; }
            catch { if (attempt === 1) window.alert(t(lang, K.claimFail)); }
          }
        }
        if (next) setBill(next);
      } else {
        const next = { ...latest, members: latest.members.map(m => m.id === memberId
          ? { ...m, ready: false, claims: select
            ? [...new Set([...m.claims, ...changes.map(c => c.itemId)])]
            : m.claims.filter(id => !changes.some(c => c.itemId === id)) }
          : m) };
        saveBill(next);
        setBill({ ...next, members: next.members.map(member => ({ ...member, claims: [...member.claims] })) });
      }
    } finally { setBulkBusy(false); }
  }

  const claimsOfMe = me?.claims ?? [];
  const claimableItems = bill ? bill.items : [];
  const selectedCount = claimableItems.filter(item => claimsOfMe.includes(item.id)).length;
  const allSelected = claimableItems.length > 0 && selectedCount === claimableItems.length;
  const anySelected = selectedCount > 0;

  async function finishPicking() {
    if (!bill || !me || busy || bill.settled) return;
    setBusy(true);
    try {
      if (shared(code)) setBill(await roomRequest(code, "ready", {ready: !me.ready}));
      else {
        const latest = loadBill(code) ?? bill;
        const next = {...latest, members: latest.members.map(m => m.id === me.id ? {...m, ready: !me.ready} : m)};
        saveBill(next);
        setBill(next);
      }
    } catch { window.alert(t(lang, K.readyFail)); }
    finally { setBusy(false); }
  }

  if (!ready) return <main className="dishes-screen" />;

  if (!bill || !me) {
    return (
      <main className="dishes-screen">
        <BillHeader backHref={memberUrl(code)} backLabel={t(lang, K.backToJoinJoin)} navigationTitle={t(lang, K.roomNav, { code })} title={t(lang, K.dishesTitle)} description={t(lang, K.joinFirst)} />
        <div className="dishes-empty"><Button onClick={() => router.push(memberUrl(code))}>Join the table</Button></div>
      </main>
    );
  }

  const payerName = bill.payer.name || "the payer";
  const names = bill.members.map(member => member.name).slice(0, 2).join(" + ") || payerName;
  const summary = dishFilterSummary(bill, me.id, split!, filter);

  return (
    <main className="dishes-screen">
      <BillHeader
        backRoom={code}
        backHref={memberUrl(code)}
        backLabel={t(lang, K.backToJoinJoin)}
        navigationTitle={`Room ${bill.roomCode}`}
        title={t(lang, K.dishesTitle)}
        description={t(lang, K.dishesDesc)}
      />

      <div className="claim-progress">
        <span className="claim-progress-names">{names}</span>
        <span className="claim-progress-count">{claimedCount} of {bill.items.length} claimed</span>
        <span className="claim-progress-bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${bill.items.length ? claimedCount / bill.items.length : 0})` }} />
        </span>
      </div>

      <div className="claim-bulk">
        <button className="claim-bulk-btn" disabled={bulkBusy || me.ready || bill.settled} onClick={() => setAllClaims(true)}>
          {t(lang, K.selectAll)}
        </button>
        <button className="claim-bulk-btn" disabled={bulkBusy || me.ready || bill.settled || !anySelected} onClick={() => setAllClaims(false)}>
          {t(lang, K.deselectAll)}
        </button>
      </div>

      <ul className="dish-list">
        <li className="claim-filters" role="group" aria-label={t(lang, K.filterDishesAria)}>{([["all",t(lang,K.all)],["mine",t(lang,K.mine)],["unclaimed",t(lang,K.unclaimed)]] as const).map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</li>
        {!summary.items.length && <li className="claim-hint">{filter === "mine" ? t(lang, K.notClaimedYet) : filter === "unclaimed" ? t(lang, K.allClaimedShort) : t(lang, K.noDishes)}</li>}
        {summary.items.map(item => {
          const claimers = membersClaiming(bill, item.id);
          const mine = claimers.some(member => member.id === me.id);
          const others = claimers.filter(member => member.id !== me.id).map(member => member.name);
          const meta = mine && others.length ? t(lang, K.youAnd, { names: others.join(", ") }) : mine ? t(lang, K.you) : claimers.length ? claimers.map(member => member.name).join(", ") : t(lang, K.unclaimed);
          const price = filter === "mine" && claimers.length > 1
            ? distributeRemainder(item.cents, claimers.map(() => 1), bill.items.findIndex(entry => entry.id === item.id))[claimers.findIndex(member => member.id === me.id)]
            : item.cents;
          return (
            <li key={item.id}>
              <label className={`claim-item ${mine ? "claim-item--mine" : ""} ${claimers.length === 0 ? "claim-item--unclaimed" : ""}`}>
                <input type="checkbox" checked={mine} disabled={bill.settled || me.ready || busy} onChange={() => toggle(item.id)} />
                {mine && burstId === item.id && (
                  <span className="claim-burst" aria-hidden="true">
                    {[0,1,2,3,4,5,6,7].map(i => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}
                  </span>
                )}
                <span className="claim-body">
                  <span className="claim-name">{item.name}</span>
                  <span className={`claim-owner ${claimers.length === 0 ? "claim-owner--none" : ""}`}>
                    <span className="claim-dot" style={claimers.length ? { backgroundColor: claimers[0].colour } : undefined} aria-hidden="true" />
                    {meta}
                  </span>
                </span>
                <span className="claim-price">{money(price)}</span>
                <span className="claim-check" aria-hidden="true">
                  {mine && (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <div className="claim-footer">
        <div className="claim-total" aria-live="polite">
          <span className="claim-total-label">{summary.label}<small>{filter === "mine" ? t(lang, K.yourPortion) : t(lang, K.beforeFees)}</small></span>
          <strong key={`${filter}-${summary.totalCents}`} className="motion-amount">{rm(summary.totalCents)}</strong>
        </div>
        {bill.settled && myShare ? (
          <Button onClick={() => router.push(memberUrl(code, "/share"))}>See my share · {rm(myShare.totalCents)}</Button>
        ) : (
          <>
            <div className="claim-waiting" role="status">
              <span className="claim-waiting-title">{me.ready ? t(lang, K.waitingSettle, { payer: payerName }) : t(lang, K.finishReady)}</span>
              <span className="claim-waiting-sub">
                {allClaimed
                  ? t(lang, K.allDishesClaimed)
                  : plural(lang, bill.items.length - claimedCount, "dishes.stillNeedOne", "dishes.stillNeedMany")}
              </span>
            </div>
            <Button disabled={busy} onClick={finishPicking}>{me.ready ? t(lang, K.editSelections) : t(lang, K.finishPicking)}</Button>
            <Link className="claim-payer-link" href="/">Back to home</Link>
            {!isRoomOwner(code)&&<button className="claim-payer-link" disabled={busy} onClick={async()=>{if(!window.confirm(t(lang, K.leaveConfirm)))return;setBusy(true);try{if(shared(code))await roomRequest(code,"leave",{});else saveBill({...bill,members:bill.members.filter(m=>m.id!==me.id)});clearCurrentMemberId(code);router.replace("/");}catch{window.alert(t(lang, K.leaveFail));}finally{setBusy(false);}}}>{t(lang, K.leaveTable)}</button>}
            {isRoomOwner(code) && <Link className="claim-payer-link" href={`/new/table?room=${code}`}>{t(lang, K.settleTable)}</Link>}
          </>
        )}
      </div>
    </main>
  );
}
