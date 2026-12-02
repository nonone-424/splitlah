"use client";

// /settle per SPEC 06: settlement.shares breakdown (food, service, SST,
// rounding, adjust, total) via formatRM; payer sees who paid; members see
// payNote and "I have paid". UNCLAIMED_ITEMS 409 highlights dishes on /room.
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { getRoom, markPaid, loadSession, ApiError } from "../../lib/api";
import { formatRM } from "../../lib/money";
import type { Room } from "../../../shared/types";

export default function SettlePage() {
  return (
    <Suspense fallback={null}>
      <SettleInner />
    </Suspense>
  );
}

function SettleInner() {
  const params = useSearchParams();
  const code = params.get("code") ?? "";
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState("");
  const [paidBusy, setPaidBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const revisionRef = useRef<number | undefined>(undefined);
  const session = loadSession(code);

  const refresh = useCallback(async () => {
    if (!code) return;
    try {
      const res = await getRoom(code, revisionRef.current);
      if ("unchanged" in res && res.unchanged) return;
      if (!("room" in res)) return;
      setRoom(res.room);
      revisionRef.current = res.room.revision;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.code === "ROOM_NOT_FOUND")) setNotFound(true);
      else setError(e instanceof ApiError ? e.message : "Could not load the room");
    }
  }, [code]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [refresh]);

  async function doMarkPaid() {
    setPaidBusy(true);
    setError("");
    try {
      const res = await markPaid(code, true);
      setRoom(res.room);
      revisionRef.current = res.room.revision;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not mark as paid");
    } finally {
      setPaidBusy(false);
    }
  }

  if (!code) {
    return (
      <main className="px-6 py-6 max-w-[430px] w-full mx-auto">
        <h1 className="text-primary text-[30px] font-bold">Missing room code</h1>
        <a href="/" className="text-link mt-6">Back to home</a>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="px-6 py-6 max-w-[430px] w-full mx-auto">
        <TopBar title={`Room ${code}`} />
        <p className="text-gray-500 mt-8 text-center">This room has expired.</p>
        <a href="/" className="text-link mt-6">Back to home</a>
      </main>
    );
  }

  if (!room) {
    return (
      <main className="px-6 py-6 max-w-[430px] w-full mx-auto">
        <TopBar title={`Room ${code}`} />
        <p className="text-gray-500 mt-8 text-center">Loading…</p>
      </main>
    );
  }

  const isManual = room.items.length === 0;
  const isPayer = session?.memberId === room.payer.memberId;
  const settled = room.settlement?.shares ?? room.preview;
  const reported = room.members.filter((m) => m.paid && m.id !== room.payer.memberId).length;
  const owing = room.members.filter((m) => m.id !== room.payer.memberId).length;
  const paidShares = room.settlement?.shares ?? room.preview;
  const receivedCents = room.members
    .filter((m) => m.paid || m.id === room.payer.memberId)
    .reduce((sum, m) => {
      const s = paidShares.find((sh) => sh.memberId === m.id);
      return sum + (s?.totalCents ?? 0);
    }, 0);
  const awaitingCents = Math.max(0, room.totalCents - receivedCents);

  return (
    <main className="px-6 py-6 max-w-[430px] w-full mx-auto flex flex-col min-h-screen">
      <TopBar title={`Room ${room.code}`} />
      <h1 className="text-primary text-[30px] font-bold mt-6">Bill summary</h1>
      <p className="text-gray-500 text-[15px] mt-1">
        {room.title} · {isManual ? "Equal split" : "Claimed dishes"}
      </p>

      <div className="mt-6 rounded-xl bg-primary text-white text-center py-6">
        <p className="text-[14px]">Table total</p>
        <p className="text-[34px] font-bold">{formatRM(room.totalCents)}</p>
      </div>
      <div className="mt-3 rounded-xl bg-tint text-center py-4">
        <p className="text-[13px] text-gray-500">Awaiting transfer updates</p>
        <p className="text-[22px] font-bold text-primary">{formatRM(awaitingCents)}</p>
        <p className="text-[13px] text-gray-500">{reported} of {owing} reported</p>
      </div>

      <section className="mt-6">
        <h2 className="text-[15px] font-semibold">Who owes what</h2>
        {settled.map((share) => {
          const m = room.members.find((mm) => mm.id === share.memberId);
          if (!m) return null;
          const isSelf = m.id === room.payer.memberId;
          return (
            <div key={m.id} className="py-3 border-b border-gray-100">
              <div className="flex justify-between items-center">
                <span className="text-[15px] flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${m.paid ? "bg-green-600" : "bg-primary"}`} aria-hidden />
                  <span className="font-semibold">{m.name}</span>
                  {isSelf && <span className="text-gray-400 text-[13px]">· You paid</span>}
                  {!isSelf && m.paid && <span className="text-gray-400 text-[13px]">· Paid</span>}
                </span>
                <span className="text-[15px] font-semibold">{formatRM(share.totalCents)}</span>
              </div>
              {!isManual && (
                <p className="text-gray-400 text-[12px] mt-1 pl-4">
                  Food {formatRM(share.subtotalCents)} · Service {formatRM(share.serviceCents)} · SST{" "}
                  {formatRM(share.sstCents)} · Adjust {formatRM(share.adjustCents)}
                </p>
              )}
            </div>
          );
        })}
      </section>

      {!isPayer && room.payer.payNote && (
        <p className="mt-4 rounded-lg bg-tint px-4 py-3 text-[14px]">
          Pay {room.payer.name}: {room.payer.payNote}
        </p>
      )}
      {room.payer.qrImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={room.payer.qrImage} alt="Payer collection QR" className="mt-3 rounded-lg w-40" />
      )}

      {error && <p className="text-red-600 text-[13px] mt-3">{error}</p>}

      <div className="mt-auto space-y-4 pb-2 pt-6">
        {isPayer ? (
          <a href="/" className="btn-primary">Done · Back to home</a>
        ) : (
          <button className="btn-primary" disabled={paidBusy} onClick={doMarkPaid}>
            {paidBusy ? "Saving…" : "I have paid"}
          </button>
        )}
        <a href="/history" className="btn-outline">View saved bill</a>
      </div>
    </main>
  );
}

function TopBar({ title }: { title: string }) {
  return (
    <header className="flex items-center pt-2 relative">
      <a href="/" aria-label="Back to home" className="text-primary p-1 absolute left-0">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </a>
      <span className="mx-auto text-[16px] font-semibold">{title}</span>
    </header>
  );
}
