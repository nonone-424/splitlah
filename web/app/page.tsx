"use client";

// Home page per docs/design/SPEC.md 01-home. Actions wired to the live API.
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();
  return (
    <main className="px-6 py-6 max-w-[430px] w-full mx-auto flex flex-col min-h-screen">
      <header className="flex items-center justify-between pt-2">
        <span className="flex items-center gap-2 text-primary font-semibold text-[16px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/app-icon-192.png" alt="" width={20} height={20} className="rounded" />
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
        {/* same hero artwork as the previous app version */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home-hero.jpg" alt="Kopitiam receipt illustration" width={392} height={344} className="w-[300px] h-auto" />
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
      </div>
    </main>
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

