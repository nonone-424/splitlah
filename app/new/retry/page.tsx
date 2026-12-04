"use client";

import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { ReceiptIllustration } from "../../../components/ReceiptIllustration";
import { BillHeader } from "../../../components/BillHeader";
import { Button } from "../../../components/Button";
import { isNativeApp, nativePhoto } from "../../../lib/native-photo";
import { fileToDataUrl } from "../../../lib/practice-room";
import { setPendingReceipt } from "../../../lib/pending-photo";
import "./retry.css";
import { useLang, t, K } from "../../../lib/i18n";

export default function RetryScanPage() {
  const router = useRouter();
  const lang = useLang();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  async function retake(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError(t(lang, K.choosePhoto));
      return;
    }
    try { await review(file); } catch { setError(t(lang, K.tryAnotherPhoto)); }
  }

  async function review(file: File) {
    setPendingReceipt({ dataUrl: await fileToDataUrl(file), name: file.name });
    router.push("/new/review");
  }

  async function openCamera() {
    if (!isNativeApp()) { input.current?.click(); return; }
    try { const file = await nativePhoto("camera"); if (file) await review(file); }
    catch { setError(t(lang, K.cameraPerm)); }
  }

  return (
    <main className="retry-screen">
      <BillHeader
        backHref="/"
        backLabel={t(lang, K.backToHome)}
        navigationTitle={t(lang, K.reviewScanNav)}
        title={t(lang, K.retakeTitle)}
        description={t(lang, K.retakeDesc)}
      />

      <div className="retry-artwork">
        <ReceiptIllustration />
      </div>
      <p className="retry-caption">{t(lang, K.retakeCaption)}</p>

      <div className="retry-footer">
        <input ref={input} type="file" accept="image/*" capture="environment" onChange={retake} hidden />
        <Button onClick={() => void openCamera()}>{t(lang, K.retakeBtn)}</Button>
        <Button variant="secondary" onClick={() => router.push("/new/manual")}>{t(lang, K.enterManualBtn)}</Button>
        {error && <p className="error-message" role="alert">{error}</p>}
      </div>
    </main>
  );
}
