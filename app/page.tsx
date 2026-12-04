"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "../components/Button";
import { ReceiptIllustration } from "../components/ReceiptIllustration";
import { HomeIcon } from "../components/HomeIcons";
import { QrScanner } from "../components/QrScanner";
import { isNativeApp, nativePhoto } from "../lib/native-photo";
import type { Bill } from "../lib/bill";
import { billTitle, listSavedBills, canContinueBill, continuationHref } from "../lib/bill-history";
import { isRecentBill } from "../lib/bill-activity";
import { memberUrl, fileToDataUrl, SAMPLE_RECEIPT } from "../lib/practice-room";
import { money } from "../lib/money";
import { setPendingReceipt } from "../lib/pending-photo";
import { canReadReceipts, readNativeQr, scanNativeQr } from "../lib/receipt-ocr";
import { shared, roomRequest, roomOrigin } from "../lib/shared-room";
import { useLang, t, plural, K } from "../lib/i18n";
import { LanguageSwitcher } from "../components/LanguageSwitcher";

export default function HomePage() {
  const router = useRouter();
  const lang = useLang();
  const [ongoing, setOngoing] = useState<Bill[]>([]);
  useEffect(() => {
    // Finished bills live in Bill history; the shortcut is only for bills that
    // still need something from you (picking dishes, settling, transfers).
    const refresh = () => setOngoing(listSavedBills().filter(b => !b.settled && canContinueBill(b) && isRecentBill(b)));
    refresh();
    let syncing = false;
    const sync = async () => {
      if (syncing || document.hidden) return;
      syncing = true;
      try {
        await Promise.allSettled(listSavedBills().filter(b => shared(b.roomCode) && Date.now() - b.createdAt < 7*86400000).map(b => roomRequest(b.roomCode)));
        refresh();
      } finally { syncing = false; }
    };
    void sync();
    const timer = window.setInterval(()=>{refresh(); void sync();}, 5000);
    const onVisible = () => { if (!document.hidden) { refresh(); void sync(); } };
    window.addEventListener("pageshow",refresh);
    window.addEventListener("storage",refresh);
    document.addEventListener("visibilitychange",onVisible);
    return () => { clearInterval(timer); window.removeEventListener("pageshow",refresh); window.removeEventListener("storage",refresh); document.removeEventListener("visibilitychange",onVisible); };
  }, []);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const joinPanel = useRef<HTMLDialogElement>(null);
  const [joinError,setJoinError] = useState("");
  const [scanning,setScanning] = useState(false);
  const [invite,setInvite] = useState("");
  const [web,setWeb] = useState(false);
  useEffect(()=>setWeb(!isNativeApp()),[]);
  function join(value=invite) {
    try {
      const url = new URL(value.trim());
      const code = url.searchParams.get("room") || "";
      const key = new URLSearchParams(url.hash.slice(1)).get("invite") || "";
      if (!/^[A-F0-9]{8}$/.test(code) || !/^[a-f0-9]{48}$/.test(key) || url.origin !== roomOrigin(code)) throw new Error();
      joinPanel.current?.close();
      router.push(memberUrl(code)+"#invite="+key);
    } catch { setJoinError(t(lang, K.joinInvalidPaste)); }
  }
  async function scanInvite() {
    setJoinError("");
    try {
      // Live in-app scanner overlay (styled viewfinder, real-time detection).
      const result = await scanNativeQr();
      join(result.value);
    } catch (error) {
      if (/cancel/i.test(String(error))) return; // user closed the scanner
      // fallback: take a photo with the system camera, then read the QR from it
      try {
        const file = await nativePhoto("camera");
        if (!file) return;
        const result = await readNativeQr(await fileToDataUrl(file));
        join(result.value);
      } catch {
        setJoinError(t(lang, K.joinQrFail));
      }
    }
  }

  useEffect(() => {
    if (!photo) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    setPreviewFailed(false);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    acceptPhoto(selected);
  }

  function acceptPhoto(selected?: File | null) {
    if (!selected) return;
    setNotice("");
    if (!selected.type.startsWith("image/") && !/\.(heic|heif)$/i.test(selected.name)) {
      setError(t(lang, K.chooseImage));
      return;
    }
    if (selected.size === 0) {
      setError(t(lang, K.emptyImage));
      return;
    }
    setError("");
    setPhoto(selected);
  }

  async function openPhoto(source: "camera" | "gallery") {
    if (!isNativeApp()) {
      (source === "camera" ? cameraInput : galleryInput).current?.click();
      return;
    }
    try { acceptPhoto(await nativePhoto(source)); }
    catch { setError(t(lang, K.openCameraFail)); }
  }

  async function review() {
    if (!photo) return;
    try {
      const dataUrl = await fileToDataUrl(photo);
      setPendingReceipt({ dataUrl, name: photo.name });
    } catch {
      setError(t(lang, K.photoUnreadable));
      return;
    }
    try { sessionStorage.removeItem("tablesplit.review-items"); } catch {}
    router.push("/new/review");
  }

  function clearPhoto() {
    setPhoto(null);
    setError("");
    setNotice("");
  }

  return (
    <main className={`home${photo ? " home--photo" : ""}`}>
      <header className="home-header">
        <span className="home-brand">SPLITLAIT</span>
        <span className="home-header-spacer" />
        <Link className="home-history" href="/history">{t(lang, K.homeHistory)}</Link>
        <LanguageSwitcher />
      </header>

      {!photo && ongoing.length > 0 && <div className="home-ongoing" aria-label="Ongoing bills">{ongoing.map(b => <Link className="continue-room" key={b.roomCode} href={continuationHref(b)}>
        <strong>{t(lang, K.continueBill)}</strong><span>{billTitle(b)} · {b.settled ? t(lang, K.transfers) : b.mode === "equal" ? t(lang, K.openTable) : t(lang, K.pickingDishes)} ›</span>
      </Link>)}</div>}
      <section className="intro">
        <h1>Split the<br />bill.</h1>
      </section>

      <div className="home-visual">
        {photo ? (
          <section className="photo-preview" aria-label="Selected receipt">
            {preview && !previewFailed ? (
              /* Local photographs use a temporary object URL. */
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Your selected receipt" onError={() => setPreviewFailed(true)} />
            ) : (
              <div className="photo-fallback"><strong>Image selected</strong><span>{photo.name}</span></div>
            )}
            <button className="remove-photo" onClick={clearPhoto} aria-label="Remove selected receipt">×</button>
          </section>
        ) : <ReceiptIllustration />}
      </div>

      <div className="actions">
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" onChange={choosePhoto} hidden />
        <input ref={galleryInput} type="file" accept="image/*" onChange={choosePhoto} hidden />
        <Button onClick={() => void openPhoto("camera")}>
          <HomeIcon name="camera" /> {t(lang, K.scanReceipt)}
        </Button>
        <Button variant="secondary" onClick={() => void openPhoto("gallery")}>
          <HomeIcon name="upload" /> {t(lang, K.uploadPhoto)}
        </Button>
        <Link href="/new/manual" className="button button--text" onClick={()=>sessionStorage.removeItem("tablesplit.manual-draft")}>{t(lang, K.enterManually)}</Link>
        <Button variant="text" aria-haspopup="dialog" onClick={()=>{setJoinError(""); joinPanel.current?.showModal();}}>{t(lang, K.joinTable)}</Button>
        {photo && (
          <>
            <p className="selection-status" role="status">
              {canReadReceipts() ? t(lang, K.receiptSelected) : t(lang, K.receiptSelectedApp)}
            </p>
            <Button onClick={() => void review()}>{t(lang, K.readReceipt)}</Button>
          </>
        )}
        {error && <p className="error-message" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
      </div>
      <dialog ref={joinPanel} className="join-panel" aria-labelledby="join-panel-title" onClick={e=>{if(e.target===e.currentTarget) joinPanel.current?.close();}}>
        <div className="join-panel-content">
          <div className="join-panel-header">
            <h2 id="join-panel-title">{t(lang, K.joinPanelTitle)}</h2>
            <button className="join-panel-close" type="button" aria-label={t(lang, K.closeJoin)} onClick={()=>joinPanel.current?.close()}>×</button>
          </div>
          <p>{t(lang, K.joinPanelDesc)}</p>
          <form className="join-panel-form" onSubmit={e=>{e.preventDefault(); join();}}>
            <label className="join-panel-field">{t(lang, K.invitationLink)}<input className="join-link-input" value={invite} onChange={e=>{setInvite(e.target.value); setJoinError("");}} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!joinError} aria-describedby={joinError ? "join-panel-error" : undefined} /></label>
            {joinError && <p className="error-message" id="join-panel-error" role="alert">{joinError}</p>}
            <Button type="submit" disabled={!invite.trim()}>{t(lang, K.joinTableBtn)}</Button>
            {scanning
              ? <QrScanner onResult={link => { setScanning(false); join(link); }} onCancel={() => setScanning(false)} />
              : <Button variant="secondary" onClick={() => { setJoinError(""); if (canReadReceipts()) void scanInvite(); else setScanning(true); }}>{t(lang, K.scanInviteQr)}</Button>}
          </form>
        </div>
      </dialog>
    </main>
  );
}
