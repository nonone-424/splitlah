"use client";

// /room per SPEC 04-room-host / 04-room-invite / 05-room-member (member view
// follows the same styles; the old screenshots only show host + invite).
// Join form when this device has no token for the room; 3s polling while visible;
// front end never computes money — it shows room.preview only.
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  getRoom,
  joinRoom,
  claimItem,
  setDone,
  settleRoom,
  loadSession,
  ApiError,
} from "../../lib/api";
import { formatRM } from "../../lib/money";
import type { Room } from "../../../shared/types";

export default function RoomPage() {
  return (
    <Suspense fallback={null}>
      <RoomInner />
    </Suspense>
  );
}

function RoomInner() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params.get("code") ?? "";
  const [room, setRoom] = useState<Room | null>(null);
  const [session, setSession] = useState(loadSession(code));
  const [name, setName] = useState("");
  const [joinError, setJoinError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const revisionRef = useRef<number | undefined>(undefined);

  // polling: every 3s while visible, stop when hidden
  useEffect(() => {
    if (!code) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const poll = async () => {
      try {
        const res = await getRoom(code, revisionRef.current);
        if ("unchanged" in res && res.unchanged) return;
        if (!("room" in res)) return;
        setRoom(res.room);
        revisionRef.current = res.room.revision;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
          setRoom(null);
          if (timer) clearInterval(timer);
        }
      }
    };
    const start = () => {
      if (!timer) {
        poll();
        timer = setInterval(poll, 3000);
      }
    };
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") start();
      else stop();
    };
    document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [code]);

  const isHost = session?.role === "host";
  const me = room?.members.find((m) => m.id === session?.memberId);
  const othersDone = room?.members.every(
    (m) => m.id === session?.memberId || m.done,
  );

  async function doJoin() {
    setJoinError("");
    if (!name.trim()) return;
    try {
      const res = await joinRoom(code, name.trim());
      setSession(loadSession(code));
      setRoom(res.room);
      revisionRef.current = res.room.revision;
    } catch (e) {
      if (e instanceof ApiError && e.code === "NAME_TAKEN") {
        setJoinError("That name is already in the room");
      } else if (e instanceof ApiError) {
        setJoinError(e.message);
      } else {
        setJoinError("Could not join. Try again.");
      }
    }
  }

  async function toggleClaim(itemId: string, claimed: boolean) {
    setActionError("");
    try {
      const res = await claimItem(code, itemId, claimed);
      setRoom(res.room);
      revisionRef.current = res.room.revision;
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : "Could not update");
    }
  }

  async function markDone() {
    setActionError("");
    try {
      const res = await setDone(code, true);
      setRoom(res.room);
      revisionRef.current = res.room.revision;
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : "Could not update");
    }
  }

  async function doSettle() {
    setActionError("");
    setBusy(true);
    try {
      const res = await settleRoom(code);
      setRoom(res.room);
      revisionRef.current = res.room.revision;
      setConfirming(false);
      router.push(`/settle?code=${code}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "UNCLAIMED_ITEMS") {
        setActionError("Some dishes are still unclaimed — they are highlighted below.");
      } else {
        setActionError(e instanceof ApiError ? e.message : "Could not settle");
      }
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  const inviteLink = room
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/room?code=${room.code}`
    : "";

  const openInvite = useCallback(async () => {
    setShowInvite(true);
    if (room && !qrDataUrl) {
      const QRCode = (await import("qrcode")).default;
      setQrDataUrl(await QRCode.toDataURL(inviteLink, { width: 240, margin: 1 }));
    }
  }, [room, inviteLink, qrDataUrl]);

  if (!code) {
    return (
      <main className="px-6 py-6 max-w-[430px] w-full mx-auto">
        <h1 className="text-primary text-[30px] font-bold">Missing room code</h1>
        <p className="text-gray-500 mt-2">Open the link your friend shared, with ?code= in it.</p>
        <a href="/" className="text-link mt-6">Back to home</a>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="px-6 py-6 max-w-[430px] w-full mx-auto flex flex-col min-h-screen">
        <TopBar title={`Room ${code}`} />
        <h1 className="text-primary text-[30px] font-bold mt-8">Join the table</h1>
        <p className="text-gray-500 text-[15px] mt-1">Enter your name to join room {code}.</p>
        <label className="field-label mt-6" htmlFor="name">Your name</label>
        <input id="name" className="field-input" value={name} onChange={(e) => setName(e.target.value)} />
        {joinError && <p className="text-red-600 text-[13px] mt-2">{joinError}</p>}
        <button className="btn-primary mt-6" onClick={doJoin}>Join</button>
      </main>
    );
  }

  if (!room) {
    return (
      <main className="px-6 py-6 max-w-[430px] w-full mx-auto">
        <TopBar title={`Room ${code}`} />
        <p className="text-gray-500 mt-8 text-center">Loading room…</p>
        <a href="/" className="text-link mt-6">Back to home</a>
      </main>
    );
  }

  const isManual = room.items.length === 0;
  const myPreview = room.preview.find((s) => s.memberId === session.memberId);

  return (
    <main className="px-6 py-6 max-w-[430px] w-full mx-auto flex flex-col min-h-screen">
      <TopBar title={`Room ${room.code}`} />

      {showInvite ? (
        <>
          <h1 className="text-primary text-[30px] font-bold mt-6">Invite friends</h1>
          <p className="text-gray-500 text-[15px] mt-1">
            Scan to join {room.payer.name}&apos;s table.
          </p>
          <div className="mt-6 rounded-xl bg-primary text-white text-center py-6 px-4">
            <p className="text-[14px]">Room code</p>
            <p className="text-[36px] font-bold tracking-wide">{room.code}</p>
            {qrDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrDataUrl} alt={`Scan to join room ${room.code}`} className="mx-auto mt-4 bg-white p-2 rounded" />
            )}
          </div>
          <p className="text-gray-500 text-[13px] text-center mt-2">
            {room.members.length} joined · {room.payer.name}
          </p>
          <button
            className="btn-primary mt-6"
            onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`Join my table: ${inviteLink}`)}`, "_blank")}
          >
            Share on WhatsApp
          </button>
          <button
            className="btn-outline mt-4"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(inviteLink);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch { /* clipboard unavailable */ }
            }}
          >
            {copied ? "Copied!" : "Copy room link"}
          </button>
          <button className="text-link mt-4" onClick={() => setShowInvite(false)}>
            Back to the table
          </button>
        </>
      ) : (
        <>
          <h1 className="text-primary text-[30px] font-bold mt-6">{room.title}</h1>
          <p className="text-gray-500 text-[15px] mt-1">
            {isManual ? "Equal split" : "Pick your dishes"} · {room.members.length} member{room.members.length === 1 ? "" : "s"}
          </p>

          {/* host quick numbers */}
          <section className="mt-6">
            <h2 className="text-[15px] font-semibold">Members</h2>
            {room.members.map((m) => {
              const share = room.preview.find((s) => s.memberId === m.id);
              return (
                <div key={m.id} className="flex justify-between items-center py-2">
                  <span className="text-[15px]">
                    {m.name}
                    {m.id === room.payer.memberId && <span className="text-gray-400"> · Payer</span>}
                    {m.done && <span className="text-gray-400"> · Done</span>}
                  </span>
                  <span className="text-[15px] font-semibold">{share ? formatRM(share.totalCents) : "RM 0.00"}</span>
                </div>
              );
            })}
            <div className="mt-2 rounded-lg bg-tint flex justify-between items-center px-4 py-3">
              <span className="text-[15px] font-semibold">Bill total</span>
              <span className="text-primary font-bold">{formatRM(room.totalCents)}</span>
            </div>
          </section>

          {/* dish claiming (member + host can claim) */}
          {!isManual && (
            <section className="mt-6">
              <h2 className="text-[15px] font-semibold">Dishes</h2>
              {room.items.map((item) => {
                const claimedBy = room.members.filter((m) => m.claims.includes(item.id));
                const unclaimed = room.unclaimedItemIds.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className={`flex items-center gap-3 py-3 border-b border-gray-100 ${unclaimed && actionError ? "bg-red-50 rounded-lg px-2" : ""}`}
                  >
                    <input
                      type="checkbox"
                      className="w-5 h-5 accent-[#2545E0]"
                      checked={me?.claims.includes(item.id) ?? false}
                      onChange={(e) => toggleClaim(item.id, e.target.checked)}
                    />
                    <span className="flex-1">
                      <span className="text-[15px]">{item.name}</span>
                      {claimedBy.length > 0 && (
                        <span className="block text-[13px] text-gray-400">
                          {claimedBy.map((m) => m.name).join(", ")} · shares {formatRM(Math.round(item.cents / claimedBy.length))}
                        </span>
                      )}
                    </span>
                    <span className="text-[15px] font-semibold">{formatRM(item.cents)}</span>
                  </label>
                );
              })}
              {actionError && <p className="text-red-600 text-[13px] mt-2">{actionError}</p>}
              {myPreview && (
                <div className="mt-4 rounded-lg bg-tint flex justify-between items-center px-4 py-3">
                  <span className="text-[15px] font-semibold">My share so far</span>
                  <span className="text-primary font-bold">{formatRM(myPreview.totalCents)}</span>
                </div>
              )}
              {!isHost && !me?.done && (
                <button className="btn-primary mt-4" onClick={markDone}>
                  Done picking
                </button>
              )}
              {!isHost && me?.done && (
                <p className="text-gray-500 text-[14px] text-center mt-4">You are done — wait for the others.</p>
              )}
            </section>
          )}

          {isHost && (
            <div className="mt-auto space-y-4 pb-2 pt-6">
              <button className="btn-outline" onClick={openInvite}>Invite more friends</button>
              <button className="btn-primary" disabled={busy} onClick={() => setConfirming(true)}>
                Settle bill
              </button>
            </div>
          )}
        </>
      )}

      {confirming && room && (
        <div className="fixed inset-0 bg-black/40 flex items-end justify-center" onClick={() => setConfirming(false)}>
          <div
            className="bg-white rounded-t-2xl w-full max-w-[430px] px-6 py-6"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Settle this table?"
          >
            <h2 className="text-[20px] font-bold">Settle this table?</h2>
            <div className="mt-4 space-y-2">
              {room.preview.map((s) => {
                const m = room.members.find((mm) => mm.id === s.memberId);
                return (
                  <div key={s.memberId} className="flex justify-between text-[15px]">
                    <span>{m?.name ?? s.memberId}</span>
                    <strong>{formatRM(s.totalCents)}</strong>
                  </div>
                );
              })}
            </div>
            <button className="btn-primary mt-6" disabled={busy} onClick={doSettle}>
              {busy ? "Settling…" : "Confirm and settle"}
            </button>
            <button className="btn-outline mt-3" onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        </div>
      )}
    </main>
  );
}

export function TopBar({ title }: { title: string }) {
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
