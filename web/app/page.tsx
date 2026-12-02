"use client";

// Home page per docs/design/SPEC.md 01-home. F1: actions wired to mock API.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createDemo, ApiError } from "../lib/api";

export default function Home() {
  const router = useRouter();
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState("");

  async function startDemo() {
    setDemoLoading(true);
    setDemoError("");
    try {
      const res = await createDemo();
      router.push(`/room?code=${res.code}`);
    } catch (e) {
      setDemoError(e instanceof ApiError ? e.message : "Could not start the demo table");
      setDemoLoading(false);
    }
  }

  return (
    <main className="px-6 py-6 max-w-[430px] w-full mx-auto flex flex-col min-h-screen">
      <header className="flex items-center justify-between pt-2">
        <span className="flex items-center gap-2 text-primary font-semibold text-[16px]">
          <ReceiptIcon />
          SplitLah
        </span>
        <a href="/history" className="text-primary text-[14px] font-medium">
          Bill history
        </a>
      </header>

      <h1 className="text-primary text-[34px] font-bold leading-tight mt-8">
        Split the
        <br />
        bill.
      </h1>

      <div className="my-8 flex justify-center">
        {/* kopitiam illustration placeholder: real artwork lands with F4 polish */}
        <ReceiptArt />
      </div>

      <div className="mt-auto space-y-4 pb-4">
        <button className="btn-primary" onClick={() => router.push("/new")}>
          <CameraIcon />
          Scan receipt
        </button>
        <button className="btn-outline" onClick={() => router.push("/new?mode=upload")}>
          <UploadIcon />
          Upload a photo
        </button>
        <a href="/new?mode=manual" className="text-link pt-2">
          Enter manually
        </a>
        <a href="/join" className="text-link">
          Join a table
        </a>
        <button onClick={startDemo} disabled={demoLoading} className="text-link pt-2 disabled:opacity-60">
          {demoLoading ? "Starting demo…" : "Try a demo table"}
        </button>
        {demoError && <p className="text-red-600 text-[13px] text-center">{demoError}</p>}
      </div>
    </main>
  );
}

function ReceiptIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M5 3h14v18l-2-1.5L15 21l-2-1.5L11 21l-2-1.5L7 21l-2-1.5V3z" />
      <path d="M9 8h6M9 12h6" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M4 8h3l2-3h6l2 3h3v11H4V8z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 16V5m0 0-4 4m4-4 4 4" />
      <path d="M4 17v3h16v-3" />
    </svg>
  );
}

function ReceiptArt() {
  return (
    <svg width="260" height="200" viewBox="0 0 260 200" fill="none" aria-hidden>
      <ellipse cx="130" cy="172" rx="110" ry="16" fill="#F5E9B8" />
      <g transform="rotate(-6 78 90)">
        <path d="M30 28h92v124l-8-6-7 6-8-6-7 6-8-6-7 6-8-6-7 6-8-6-7 6-8-6-7 6V28z" fill="#fff" stroke="#2545E0" strokeWidth="3" />
        <text x="76" y="56" textAnchor="middle" fill="#2545E0" fontSize="15" fontStyle="italic" fontWeight="bold" textDecoration="underline">Kopitiam</text>
        <line x1="40" y1="64" x2="112" y2="64" stroke="#2545E0" strokeWidth="1" strokeDasharray="3 2" />
        <text x="42" y="82" fontSize="9" fill="#1F2937">Nasi lemak</text>
        <text x="114" y="82" fontSize="9" fill="#1F2937">RM 8.00</text>
        <text x="42" y="96" fontSize="9" fill="#1F2937">Mee goreng</text>
        <text x="114" y="96" fontSize="9" fill="#1F2937">RM 10.00</text>
        <text x="42" y="110" fontSize="9" fill="#1F2937">Satay</text>
        <text x="114" y="110" fontSize="9" fill="#1F2937">RM 4.00</text>
        <text x="42" y="124" fontSize="9" fill="#1F2937">Iced tea</text>
        <text x="114" y="124" fontSize="9" fill="#1F2937">RM 4.00</text>
        <text x="42" y="141" fontSize="11" fontWeight="bold" fill="#1F2937">Total</text>
        <text x="114" y="141" fontSize="11" fontWeight="bold" fill="#2545E0">RM 36.00</text>
      </g>
      <g transform="translate(186 44)">
        <ellipse cx="0" cy="88" rx="32" ry="9" fill="#B98A2E" opacity="0.5" />
        <path d="M-25 14h50v32a25 25 0 0 1-50 0V14z" fill="#fff" stroke="#2545E0" strokeWidth="3" />
        <ellipse cx="0" cy="14" rx="25" ry="7" fill="#B56A3C" stroke="#2545E0" strokeWidth="3" />
        <path d="M25 22c13 0 15-10 9-16" stroke="#2545E0" strokeWidth="3" fill="none" />
        <circle cx="7" cy="34" r="4" fill="#E8862E" />
        <circle cx="-7" cy="40" r="3" fill="#E8862E" />
      </g>
      <g stroke="#E8862E" strokeWidth="3" strokeLinecap="round">
        <path d="M238 48l8-10" />
        <path d="M246 62l12-4" />
      </g>
    </svg>
  );
}
