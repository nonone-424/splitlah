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
    <svg width="230" height="190" viewBox="0 0 230 190" fill="none" aria-hidden>
      <ellipse cx="115" cy="160" rx="100" ry="18" fill="#F5E9B8" />
      <g transform="rotate(-6 80 90)">
        <path d="M40 30h90v120l-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6V30z" fill="#fff" stroke="#2545E0" strokeWidth="3" />
        <text x="85" y="58" textAnchor="middle" fill="#2545E0" fontSize="16" fontStyle="italic" fontWeight="bold">Kopitiam</text>
        <text x="52" y="82" fontSize="9" fill="#1F2937">Nasi lemak</text>
        <text x="122" y="82" fontSize="9" fill="#1F2937">RM 8.00</text>
        <text x="52" y="96" fontSize="9" fill="#1F2937">Mee goreng</text>
        <text x="122" y="96" fontSize="9" fill="#1F2937">RM 10.00</text>
        <text x="52" y="110" fontSize="9" fill="#1F2937">Satay</text>
        <text x="122" y="110" fontSize="9" fill="#1F2937">RM 4.00</text>
        <text x="52" y="124" fontSize="9" fill="#1F2937">Iced tea</text>
        <text x="122" y="124" fontSize="9" fill="#1F2937">RM 4.00</text>
        <text x="52" y="140" fontSize="10" fontWeight="bold" fill="#1F2937">Total</text>
        <text x="122" y="140" fontSize="10" fontWeight="bold" fill="#2545E0">RM 36.00</text>
      </g>
      <circle cx="170" cy="90" r="26" fill="#fff" stroke="#2545E0" strokeWidth="3" />
      <path d="M144 82h52" stroke="#2545E0" strokeWidth="3" />
      <circle cx="170" cy="90" r="12" fill="#B56A3C" />
      <path d="M198 64l6-8M204 72l8-4" stroke="#E8862E" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
