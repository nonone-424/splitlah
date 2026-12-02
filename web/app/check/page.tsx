"use client";

// /check per SPEC 03 (not in the old app; new page): shows what the AI read
// with "Read by AI - please check", lets the payer fix lines, then creates the
// room (endpoint 2). Modes: ?mode=manual (equal split, items: []) and
// ?mode=blank (type it in myself) skip the AI result.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createRoom, ApiError } from "../../lib/api";
import { formatRM, parseRM } from "../../lib/money";
import type { ReceiptResult } from "../../../shared/types";
import { RESULT_KEY } from "../new/page";

type Line = { name: string; cents: number };

export default function Check() {
  const router = useRouter();
  const [mode, setMode] = useState<"ai" | "manual" | "blank">("ai");
  const [loaded, setLoaded] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [service, setService] = useState("");
  const [sst, setSst] = useState("");
  const [rounding, setRounding] = useState("");
  const [total, setTotal] = useState("");
  const [title, setTitle] = useState("");
  const [payerName, setPayerName] = useState("");
  const [payNote, setPayNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const m = params.get("mode");
    if (m === "manual" || m === "blank") {
      setMode(m);
      setLines([]);
    } else {
      const raw = sessionStorage.getItem(RESULT_KEY);
      if (raw) {
        const result = JSON.parse(raw) as ReceiptResult;
        setLines(result.items.map((it) => ({ ...it })));
        setService(result.serviceCents ? String(result.serviceCents / 100) : "");
        setSst(result.sstCents ? String(result.sstCents / 100) : "");
        setRounding(result.roundingCents ? String(result.roundingCents / 100) : "");
        setTotal(result.totalCents !== null ? String(result.totalCents / 100) : "");
      } else {
        setMode("blank");
      }
    }
    setLoaded(true);
  }, []);

  const linesSum = useMemo(() => lines.reduce((sum, l) => sum + l.cents, 0), [lines]);
  const otherSum = useMemo(
    () => parseRM(service) + parseRM(sst) + parseRM(rounding),
    [service, sst, rounding],
  );
  const totalCents = parseRM(total);
  // mismatch reminder: lines + service + SST + rounding should equal the total
  const mismatch = total !== "" && linesSum + otherSum !== totalCents;

  function addLine() {
    setLines((ls) => [...ls, { name: "", cents: 0 }]);
  }
  function removeLine(i: number) {
    setLines((ls) => ls.filter((_, idx) => idx !== i));
  }
  function updateLine(i: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  async function submit() {
    setError("");
    if (mode === "manual") {
      // equal split: one total, no dishes (SPLIT-RULES rule 9)
      if (total === "") {
        setError("Please enter the total amount.");
        return;
      }
      setBusy(true);
      try {
        const res = await createRoom({
          title: title || "Shared bill",
          payerName: payerName,
          payNote: payNote || undefined,
          items: [],
          serviceCents: 0,
          sstCents: 0,
          roundingCents: 0,
          totalCents: totalCents,
        });
        router.push(`/room?code=${res.code}`);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Could not create the room");
        setBusy(false);
      }
      return;
    }
    if (!payerName) {
      setError("Please enter your name.");
      return;
    }
    if (lines.length === 0) {
      setError("Add at least one dish.");
      return;
    }
    setBusy(true);
    try {
      const res = await createRoom({
        title: title || "Meal",
        payerName: payerName,
        payNote: payNote || undefined,
        items: lines.map((l) => ({ name: l.name, cents: l.cents })),
        serviceCents: parseRM(service),
        sstCents: parseRM(sst),
        roundingCents: parseRM(rounding),
        totalCents: totalCents || linesSum + otherSum,
      });
      router.push(`/room?code=${res.code}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not create the room");
      setBusy(false);
    }
  }

  if (!loaded) return null;

  return (
    <main className="px-6 py-6 max-w-[430px] w-full mx-auto flex flex-col min-h-screen">
      <TopBar title="Check the bill" />

      {mode === "ai" && (
        <p className="mt-4 rounded-lg bg-tint text-primary text-[13px] font-semibold text-center py-2 px-3">
          Read by AI - please check
        </p>
      )}

      {mode === "manual" ? (
        <>
          <h1 className="text-primary text-[30px] font-bold mt-6">Enter a bill</h1>
          <p className="text-gray-500 text-[15px] mt-1">Split one total equally with your group.</p>
          <label className="field-label mt-6" htmlFor="desc">Description</label>
          <input id="desc" className="field-input" value={title} onChange={(e) => setTitle(e.target.value)} />
          <label className="field-label mt-4" htmlFor="total">Total amount (RM)</label>
          <input id="total" className="field-input" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} />
        </>
      ) : (
        <>
          <h1 className="text-primary text-[30px] font-bold mt-6">Check the bill</h1>
          <label className="field-label mt-4" htmlFor="title">Meal name</label>
          <input
            id="title"
            className="field-input"
            placeholder="e.g. Mamak dinner"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="mt-6 space-y-3">
            {lines.map((line, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  className="field-input flex-1"
                  placeholder="Dish name"
                  value={line.name}
                  aria-label={`Dish ${i + 1} name`}
                  onChange={(e) => updateLine(i, { name: e.target.value })}
                />
                <input
                  className="field-input w-28"
                  placeholder="0.00"
                  inputMode="decimal"
                  aria-label={`Dish ${i + 1} amount (RM)`}
                  value={line.cents ? (line.cents / 100).toFixed(2) : ""}
                  onChange={(e) => updateLine(i, { cents: parseRM(e.target.value) })}
                />
                <button aria-label={`Remove dish ${i + 1}`} onClick={() => removeLine(i)} className="text-gray-400 p-1">
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button onClick={addLine} className="text-link mt-3">+ Add a line</button>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <div>
              <label className="field-label text-[13px]" htmlFor="svc">Service (RM)</label>
              <input id="svc" className="field-input" inputMode="decimal" value={service} onChange={(e) => setService(e.target.value)} />
            </div>
            <div>
              <label className="field-label text-[13px]" htmlFor="sst">SST (RM)</label>
              <input id="sst" className="field-input" inputMode="decimal" value={sst} onChange={(e) => setSst(e.target.value)} />
            </div>
            <div>
              <label className="field-label text-[13px]" htmlFor="rnd">Rounding (RM)</label>
              <input id="rnd" className="field-input" inputMode="decimal" value={rounding} onChange={(e) => setRounding(e.target.value)} />
            </div>
          </div>
          <div className="mt-4">
            <label className="field-label" htmlFor="totalAll">Total (RM)</label>
            <input id="totalAll" className="field-input" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} />
          </div>
          {mismatch && (
            <p className="text-red-600 text-[13px] mt-2">
              The lines add up to {formatRM(linesSum + otherSum)}, not {formatRM(totalCents)}. The
              difference is shared out fairly — fix it here if the AI misread.
            </p>
          )}
        </>
      )}

      <div className="mt-8 space-y-4 pb-4">
        <label className="field-label" htmlFor="payer">Your name</label>
        <input id="payer" className="field-input" value={payerName} onChange={(e) => setPayerName(e.target.value)} />
        <label className="field-label" htmlFor="paynote">Payment note (optional)</label>
        <input
          id="paynote"
          className="field-input"
          placeholder="e.g. DuitNow 012-345 6789"
          value={payNote}
          onChange={(e) => setPayNote(e.target.value)}
        />
        <button className="btn-primary" disabled={busy} onClick={submit}>
          {busy ? "Creating…" : "Create room"}
        </button>
        {error && <p className="text-red-600 text-[13px] text-center">{error}</p>}
      </div>
    </main>
  );
}

function TopBar({ title }: { title: string }) {
  return (
    <header className="flex items-center pt-2 relative">
      <a href="/new" aria-label="Back" className="text-primary p-1 absolute left-0">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </a>
      <span className="mx-auto text-[16px] font-semibold">{title}</span>
    </header>
  );
}
