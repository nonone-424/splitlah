"use client";

// /new per SPEC 02-new: scan or upload a receipt photo, compress in the
// browser, then call readReceipt and stash the result for /check.
// ?mode=manual goes straight to the manual equal-split form (SPEC 02-new-manual).
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { readReceipt, ApiError } from "../../lib/api";
import type { ReceiptResult } from "../../../shared/types";

export const RESULT_KEY = "ts.receipt";

export default function New() {
  const router = useRouter();
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "manual") router.replace("/check?mode=manual");
  }, [router]);

  async function handleFile(file: File) {
    setError("");
    setBusy(true);
    try {
      const dataUrl = await compressImage(file);
      const result = await readReceipt(dataUrl);
      sessionStorage.setItem(RESULT_KEY, JSON.stringify(result));
      router.push("/check");
    } catch (e) {
      if (e instanceof ApiError) {
        setError(errorText(e.code));
      } else {
        setError("Could not read the receipt. Try again.");
      }
      setBusy(false);
    }
  }

  return (
    <main className="px-6 py-6 max-w-[430px] w-full mx-auto flex flex-col min-h-screen">
      <TopBar title="New bill" />
      <h1 className="text-primary text-[30px] font-bold mt-6">Scan receipt</h1>
      <p className="text-gray-500 text-[15px] mt-1">
        Take a photo of the receipt and the dishes are read for you.
      </p>

      <div className="mt-8 space-y-4">
        <button className="btn-primary" disabled={busy} onClick={() => cameraRef.current?.click()}>
          Scan receipt
        </button>
        <button className="btn-outline" disabled={busy} onClick={() => uploadRef.current?.click()}>
          Upload a photo
        </button>
        <a href="/check?mode=manual" className="text-link pt-2">
          Enter manually
        </a>
      </div>

      {/* camera: rear camera on phones; upload: gallery on desktop */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />
      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />

      {busy && <p className="text-center text-gray-500 text-[14px] mt-6">Reading the receipt…</p>}
      {error && (
        <div className="mt-6">
          <p className="text-red-600 text-[14px] text-center">{error}</p>
          <button className="btn-outline mt-4" onClick={() => router.push("/check?mode=blank")}>
            Type it in myself
          </button>
        </div>
      )}
    </main>
  );
}

// Long edge max 1600px, JPEG 0.8; retry at 0.6 if the data URL is still > 4MB
// (docs/API.md rejects over 4MB with 413 IMAGE_TOO_LARGE).
export async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas context");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  let dataUrl = canvas.toDataURL("image/jpeg", 0.8);
  if (dataUrl.length > 4 * 1024 * 1024) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.6);
  }
  return dataUrl;
}

export function errorText(code: string): string {
  switch (code) {
    case "BAD_IMAGE":
      return "That file is not a photo we can read. Try JPG, PNG or WebP.";
    case "IMAGE_TOO_LARGE":
      return "The photo is too large even after compressing. Try another one.";
    case "NO_ITEMS":
      return "No dishes found on that receipt. Check it is a food receipt, or type it in yourself.";
    case "RATE_LIMITED":
      return "Too many scans right now. Wait a minute and try again.";
    case "AI_FAILED":
      return "The reader is having trouble. Please try again.";
    case "AI_NOT_CONFIGURED":
      return "Receipt reading is not set up yet. Type it in yourself for now.";
    default:
      return "Something went wrong. Please try again.";
  }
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
