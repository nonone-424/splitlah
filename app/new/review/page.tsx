"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "../../../components/Button";
import { BillHeader } from "../../../components/BillHeader";
import type { BillItem } from "../../../lib/bill";
import { feeRate, money, parseAmount } from "../../../lib/money";
import { canReadReceipts, readReceiptLines } from "../../../lib/receipt-ocr";
import { scanReceiptOnServer } from "../../../lib/ilmu-scan";
import type { ScanResult } from "../../../lib/ilmu-scan";
import { parseReceipt, rowsFromLines } from "../../../lib/receipt-parse";
import { takePendingReceipt } from "../../../lib/pending-photo";
import { applyReviewItems, activeRoomCode, SAMPLE_RECEIPT } from "../../../lib/practice-room";
import "./review.css";

type ReceiptItem = BillItem;
type Amounts = { service: string; tax: string; receipt: string };
const emptyAmounts = { service: "", tax: "", receipt: "" };
type Adjustment = "" | "equal" | "proportional";
type ScanSource = "ai" | "device" | "sample" | "none";
type Draft = { items: ReceiptItem[]; amounts: Amounts; adjustment: Adjustment; sample: boolean; printed?: number | null; scanSource?: ScanSource };
const scanMessages = {
  photo: "This photo format or size could not be read. Try a JPEG or retake the photo.",
  "no-items": "No priced items could be read. Try again with a clearer photo, or add the items manually.",
  "rate-limit": "The online reader is busy. Wait a minute and try again.",
  network: "Could not connect to the online reader. Check your internet and try again.",
  service: "The online reader is temporarily unavailable. Try the scan again or add items below.",
};

export default function ReviewReceipt() {
  const router = useRouter();
  const [items, setItems] = useState<ReceiptItem[]>(SAMPLE_RECEIPT.items);
  const [amounts, setAmounts] = useState<Amounts>(emptyAmounts);
  const [adjustment, setAdjustment] = useState<Adjustment>("");
  const [sample, setSample] = useState(false);
  const [scanSource, setScanSource] = useState<ScanSource>("none");
  const [ready, setReady] = useState(false);
  const photo = useRef<ReturnType<typeof takePendingReceipt>>(null);
  const [scanAttempt, setScanAttempt] = useState(0);
  const scanRequest = useRef<{ attempt: number; request: Promise<ScanResult> } | null>(null);
  const [reading, setReading] = useState(false);
  const [scanError, setScanError] = useState("");
  const [sawLines, setSawLines] = useState<string[]>([]);
  const [editing, setEditing] = useState<ReceiptItem | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [quantity,setQuantity] = useState("1");
  const [price, setPrice] = useState("");
  const [printed, setPrinted] = useState<number | null>(null);
  const [error, setError] = useState("");

  const dialog = useRef<HTMLDialogElement>(null);

  const itemsTotal = items.reduce((sum, item) => sum + item.cents, 0);
  const service = parseAmount(amounts.service || "0");
  const tax = parseAmount(amounts.tax || "0");
  const listed = itemsTotal + (service ?? 0) + (tax ?? 0);
  const receipt = amounts.receipt ? parseAmount(amounts.receipt) : listed;
  const difference = (receipt ?? listed) - listed;
  const valid = ready && !reading && items.length > 0 && service !== null && tax !== null &&
    receipt !== null && receipt > 0 && itemsTotal > 0;

  useEffect(() => {
    photo.current ??= takePendingReceipt();
    const pending = photo.current;
    if (!pending) {
      const raw = sessionStorage.getItem("tablesplit.review-items");
      let draft: Draft | undefined;
      try { draft = raw ? JSON.parse(raw) : undefined; } catch {}
      if (draft?.amounts && Array.isArray(draft.items)) {
        setItems(draft.items);
        setAmounts(draft.amounts);
        setAdjustment(draft.adjustment);
        setSample(draft.sample);
        setScanSource(draft.scanSource ?? (draft.sample ? "sample" : "none"));
        setPrinted(draft.printed ?? null);
      } else {
        if (Array.isArray(draft) && draft.every(item => typeof item?.name === "string" && Number.isSafeInteger(item.cents))) setItems(draft);
        setSample(true);
        setScanSource("sample");
        setPrinted(SAMPLE_RECEIPT.receiptTotalCents);
        setAmounts({ service: money(SAMPLE_RECEIPT.serviceCents), tax: money(SAMPLE_RECEIPT.sstCents), receipt: money(SAMPLE_RECEIPT.receiptTotalCents) });
      }
      setReady(true);
      return;
    }
    setItems([]);
    setAmounts(emptyAmounts);
    setSample(false);
    setScanSource("none");
    setScanError("");
    setSawLines([]);
    setPrinted(null);
    setReady(false);
    let active = true;
    setReading(true);
    (async () => {
      // The ILMU vision model runs behind our own server, so the API key stays
      // off the phone. Fall back to on-device Vision if the service is down.
      // React may replay effects in development. Reuse the same request so a
      // single user action does not spend two scans or hit the rate limit.
      if (scanRequest.current?.attempt !== scanAttempt) {
        scanRequest.current = { attempt: scanAttempt, request: scanReceiptOnServer(activeRoomCode(), pending.dataUrl) };
      }
      const result = await scanRequest.current.request;
      if (!active) return;
      const remote = result.scan;
      if (remote) {
        setItems(remote.items.map((item, index) => ({ id: `scan-${index + 1}`, name: item.name, cents: item.cents })));
        setAmounts({
          service: money(remote.serviceCents),
          tax: money(remote.sstCents),
          receipt: remote.totalCents === null ? "" : money(remote.totalCents),
        });
        setPrinted(remote.totalCents);
        setScanSource("ai");
        setReading(false);
        setReady(true);
        return;
      }
      if (!canReadReceipts()) {
        setScanError(scanMessages[result.failure]);
        setReading(false);
        setReady(true);
        return;
      }
      try {
        const lines = await readReceiptLines(pending.dataUrl);
        if (!active) return;
        const rows = rowsFromLines(lines);
        const parsed = parseReceipt(rows);
        setSawLines(rows.slice(0, 12).map(row => row.cells.map(cell => cell.text).join(" ")));
        setPrinted(parsed.totalCents);
        setItems(parsed.items);
        setAmounts({ service: money(parsed.serviceCents), tax: money(parsed.sstCents),
          receipt: parsed.totalCents === null ? "" : money(parsed.totalCents) });
        setScanSource("device");
        // A single line far above any plausible meal price means the phone
        // read a barcode or order number as an amount. Show nothing as a
        // usable result — the user must recheck or type the items.
        const absurd = parsed.items.filter(item => item.cents > 1_000_000);
        if (absurd.length) {
          setItems([]);
          setPrinted(null);
          setScanError(`${scanMessages[result.failure]} This photo was misread — a barcode or long number was taken for a price. Retake the photo or add the items manually.`);
        } else if (!parsed.items.length) setScanError(`${scanMessages[result.failure]} No items were read on this phone either.`);
        else setScanError(`${scanMessages[result.failure]} Items below were read on this phone; check them carefully.`);
      } catch {
        if (active) setScanError(scanMessages[result.failure]);
      } finally {
        if (active) { setReading(false); setReady(true); }
      }
    })();
    return () => { active = false; };
  }, [scanAttempt]);

  useEffect(() => {
    if (ready) sessionStorage.setItem("tablesplit.review-items", JSON.stringify({ items, amounts, adjustment, sample, printed, scanSource }));
  }, [ready, items, amounts, adjustment, sample, printed, scanSource]);

  function openEditor(item?: ReceiptItem) {
    setEditing(item ?? null);
    setName(item?.name ?? "");
    setQuantity(String(item?.quantity ?? 1));
    setPrice(item ? money(item.cents) : "");
    setError("");
    dialog.current?.showModal();
  }

  function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(price);
    if (!name.trim() || price.trim() === "" || !Number.isFinite(amount) || amount < 0 || !/^\d+(\.\d{1,2})?$/.test(price)) {
      setError("Enter a name and a valid price with up to two decimal places.");
      return;
    }
    const count = Number(quantity);
    if (!Number.isInteger(count) || count < 1 || count > 100) { setError("Enter 1 to 100 servings."); return; }
    const item = { quantity:count, id: editing?.id ?? `item-${crypto.randomUUID()}`, name: name.trim(), cents: Math.round(amount * 100) };
    setAdjustment("");
    setItems(current => editing ? current.map(row => row.id === editing.id ? item : row) : [...current, item]);
    dialog.current?.close();
  }

  function continueReview() {
    if (!valid || receipt === null || service === null || tax === null) return;
    // Keep the confirmed total authoritative without showing any difference UI:
    // a mismatch is folded into everyone's share in proportion to what they ate.
    applyReviewItems(items, { serviceCents: service, sstCents: tax, receiptTotalCents: receipt }, "proportional");
    router.push("/new/payer");
  }

  return (
    <main className="review-screen">
      <BillHeader backHref="/" backLabel="Back to home" title="Review receipt" description="Check the items before you split." />

      {reading ? (
        <div className="review-skeleton" role="status" aria-label="Reading your receipt">
          <div className="review-reading">
            {/* Spinner adapted from uiverse.io/galaxy by AHMED-MIT (MIT) */}
            <div className="reading-spinner" aria-hidden="true" />
            <p className="review-sample">Reading your receipt…</p>
          </div>
          <div className="skeleton-row" />
          <div className="skeleton-row" />
          <div className="skeleton-row skeleton-row--short" />
          <div className="skeleton-charges">
            <div className="skeleton-block" />
            <div className="skeleton-block" />
            <div className="skeleton-block" />
          </div>
        </div>
      ) : scanSource === "ai" ? (
        <p className="review-sample review-sample--scan">Read by AI — please check each line against your receipt.</p>
      ) : scanSource === "device" ? (
        <p className="review-sample review-sample--scan">Read on this phone (the online reader was unavailable). Check each line against your receipt.</p>
      ) : scanSource === "sample" ? (
        <p className="review-sample">Sample receipt — take a photo to read a real one.</p>
      ) : null}

      {scanError && (
        <div className="review-scan-error" role="alert">
          <p>{scanError}</p>
          {photo.current && !reading && <div className="review-retry-actions">
            <Button variant="secondary" onClick={() => setScanAttempt(attempt => attempt + 1)}>{items.length ? "Scan again (replace items)" : "Scan again"}</Button>
            <Button variant="text" onClick={() => router.push("/new/retry")}>Retake photo</Button>
          </div>}
          {sawLines.length > 0 && (
            <details>
              <summary>What the phone saw</summary>
              <ol>
                {sawLines.map((line, index) => <li key={index}>{line}</li>)}
              </ol>
            </details>
          )}
        </div>
      )}
      {photo.current && <details className="receipt-original"><summary>View original receipt</summary><div className="receipt-scroll"><img src={photo.current.dataUrl} alt="Original receipt" /></div></details>}

      <section className="review-items" aria-label="Receipt items">
        {items.map(item => (
          <div className={`review-item ${leavingId === item.id ? "review-item--leaving" : ""}`} key={item.id}>
            <span>{item.name}{item.quantity !== undefined && item.unitCents !== undefined && item.quantity * item.unitCents !== item.cents &&
              <small className="review-warning">Check: {item.quantity} × {money(item.unitCents)} ≠ {money(item.cents)}</small>}</span>
            <span className="review-item-price">{money(item.cents)}</span>
            <button type="button" className="review-edit" aria-label={`Edit ${item.name}`} onClick={() => openEditor(item)}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m16 4 4 4M4 20l4-1L21 6l-4-4L4 15l-1 5Z" /></svg>
            </button>
          </div>
        ))}
        <Button variant="secondary" className="review-add" onClick={() => openEditor()}>+ Add item</Button>
      </section>

      <div className="review-charges">
        {([
          ["service", "Service charge", feeRate(service ?? 0, itemsTotal)],
          ["tax", "SST", feeRate(tax ?? 0, itemsTotal + (service ?? 0))],
          ["receipt", "Total price", ""],
        ] as const).map(([key, label, rate]) => (
          <label key={key}>{label}{rate && <small className="fee-rate">{rate}</small>}<input inputMode="decimal" placeholder="0.00"
            value={amounts[key]} onChange={e => { setAmounts({ ...amounts, [key]: e.target.value }); setAdjustment(""); }} /></label>
        ))}
      </div>
      <div className="review-footer">
        <Button onClick={continueReview} disabled={!valid}>Continue</Button>

      </div>

      <dialog ref={dialog} className="receipt-editor">
        <form onSubmit={saveItem}>
          <h2>{editing ? "Edit item" : "Add item"}</h2>
          <label>Item name<input autoFocus value={name} onChange={e => setName(e.target.value)} required /></label>
          <label>Line total (RM)<input inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} required /></label>
          <label>Servings<input type="number" min="1" max="100" value={quantity} onChange={e=>setQuantity(e.target.value)} required /></label>
          {error && <p className="error-message" role="alert">{error}</p>}
          <Button type="submit">Save item</Button>
          {editing && <Button variant="text" onClick={() => {
            const removeId = editing.id;
            if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
              setLeavingId(removeId);
              window.setTimeout(() => { setItems(rows => rows.filter(row => row.id !== removeId)); setLeavingId(null); }, 300);
            } else {
              setItems(rows => rows.filter(row => row.id !== removeId));
            }
            setAdjustment(""); dialog.current?.close();
          }}>Remove item</Button>}
          <Button variant="text" onClick={() => dialog.current?.close()}>Cancel</Button>
        </form>
      </dialog>
    </main>
  );
}
