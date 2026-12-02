"use client";

// /history per SPEC 07: rooms saved in localStorage (ts.room.*), newest first,
// search + status chips. 404 rooms show "Expired". Status derived from room data.
import { useEffect, useMemo, useState } from "react";
import { getRoom, ApiError } from "../../lib/api";
import { formatRM } from "../../lib/money";
import type { Room } from "../../../shared/types";

type Entry = {
  code: string;
  room: Room | null;
  expired: boolean;
  status: "Active" | "Pending" | "Done" | "Expired";
  myShareCents: number | null;
};

export default function HistoryPage() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"All" | "Active" | "Pending" | "Done">("All");

  useEffect(() => {
    (async () => {
      const codes = Object.keys(localStorage)
        .filter((k) => k.startsWith("ts.room."))
        .map((k) => k.slice("ts.room.".length));
      const loaded: Entry[] = [];
      for (const code of codes) {
        try {
          const res = await getRoom(code);
          if ("unchanged" in res && res.unchanged) continue;
          const room = "room" in res ? res.room : null;
          if (!room) continue;
          const myShare = room.preview.find((s) => s.totalCents !== undefined);
          const status: Entry["status"] = room.settled
            ? room.members.every((m) => m.paid || m.id === room.payer.memberId)
              ? "Done"
              : "Pending"
            : "Active";
          loaded.push({
            code,
            room,
            expired: false,
            status,
            myShareCents: myShare?.totalCents ?? 0,
          });
        } catch (e) {
          if (e instanceof ApiError && (e.status === 404 || e.code === "ROOM_NOT_FOUND")) {
            loaded.push({ code, room: null, expired: true, status: "Expired", myShareCents: null });
          }
        }
      }
      loaded.sort((a, b) => (b.room?.createdAt ?? "").localeCompare(a.room?.createdAt ?? ""));
      setEntries(loaded);
    })();
  }, []);

  const filtered = useMemo(() => {
    if (!entries) return null;
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter !== "All" && e.status !== filter) return false;
      if (!q) return true;
      const hay = `${e.room?.title ?? ""} ${e.room?.createdAt ?? ""} ${e.code}`.toLowerCase();
      return hay.includes(q);
    });
  }, [entries, query, filter]);

  const chips = ["All", "Active", "Pending", "Done"] as const;

  return (
    <main className="px-6 py-6 max-w-[430px] w-full mx-auto flex flex-col min-h-screen">
      <header className="flex items-center pt-2 relative">
        <a href="/" aria-label="Back to home" className="text-primary p-1 absolute left-0">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
        <span className="mx-auto text-[16px] font-semibold">Bill history</span>
      </header>

      <h1 className="text-primary text-[30px] font-bold mt-6">Bill history</h1>
      <p className="text-gray-500 text-[15px] mt-1">Your bills saved on this device.</p>

      <input
        className="field-input mt-4"
        placeholder="Search name, date or room"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search bills"
      />

      <div className="flex gap-2 mt-3">
        {chips.map((c) => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            aria-pressed={filter === c}
            className={`px-4 h-9 rounded-lg text-[14px] font-semibold border-[1.5px] ${
              filter === c ? "bg-primary text-white border-primary" : "bg-white text-primary border-primary"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {filtered === null && <p className="text-gray-500 text-center mt-8">Loading…</p>}
      {filtered?.length === 0 && <p className="text-gray-500 text-center mt-8">No bills yet.</p>}

      <div className="mt-4">
        {filtered?.map((e) => (
          <a
            key={e.code}
            href={e.room?.settled ? `/settle?code=${e.code}` : `/room?code=${e.code}`}
            className="block py-3 border-b border-gray-100"
          >
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[16px] font-semibold">
                  {e.room?.title ?? `Room ${e.code}`}
                </p>
                <p className="text-[13px] text-gray-400 mt-0.5">
                  {e.room ? `${new Date(e.room.createdAt).toLocaleDateString()} · ${e.status}` : "Expired"}
                </p>
                {e.myShareCents !== null && e.room && (
                  <p className="text-[13px] text-gray-400">
                    My share {formatRM(e.myShareCents)} · Total {formatRM(e.room.totalCents)}
                  </p>
                )}
                {!e.room?.settled && e.room && <p className="text-primary text-[14px] mt-1">Continue bill ›</p>}
              </div>
              {e.room && (
                <p className="text-[15px] font-semibold whitespace-nowrap">
                  {formatRM(e.room.totalCents)} <span className="text-gray-400">›</span>
                </p>
              )}
            </div>
          </a>
        ))}
      </div>
    </main>
  );
}
