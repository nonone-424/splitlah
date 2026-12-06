"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { BillHeader } from "../../../../components/BillHeader";
import { Button } from "../../../../components/Button";
import { payerMemberId, computeSplit, shareFor } from "../../../../lib/bill";
import type { Bill } from "../../../../lib/bill";
import { money, rm } from "../../../../lib/money";
import { getCurrentMemberId, memberUrl, loadBill, markPaid, saveBill } from "../../../../lib/practice-room";
import { copyText } from "../../../../lib/clipboard";
import { Toast } from "../../../../components/Toast";
import { canReadReceipts,saveNativeImage } from "../../../../lib/receipt-ocr";
import { useResume } from "../../../../lib/use-resume";
import { shared, roomRequest } from "../../../../lib/shared-room";
import "./pay.css";
import { useLang, t, K } from "../../../../lib/i18n";
import { isWeChatBrowser } from "../../../../lib/wechat";

export default function PayPage() {
  const lang = useLang();
  const router = useRouter();
  const code = useSearchParams().get("room") || "K7M4";
  const [bill, setBill] = useState<Bill | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const [toast, setToast] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note,setNote] = useState("");
  const [qrNotice,setQrNotice] = useState("");
  const [qrFailed,setQrFailed] = useState(false);
  const [qrReload,setQrReload] = useState(0);
  const [qrPreview,setQrPreview] = useState(false);
  const [wechat] = useState(() => isWeChatBrowser());

  const refresh = useCallback(() => {
    const loaded = loadBill(code);
    const current = getCurrentMemberId(code);
    if (loaded && current) {
      setBill(loaded);
      setMemberId(current);
    }
    setReady(true);
  }, [code]);
  useEffect(refresh, [refresh]);
  useResume(refresh);

  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  const share = bill && split && memberId ? shareFor(split, memberId) : null;

  async function copy(value: string, label: string) {
    const copied = await copyText(value);
    setToast(copied ? (label === "phone" ? t(lang, K.phoneNotShared).replace(t(lang, K.phoneNotShared), t(lang, K.copied)) : t(lang, K.copied)) : t(lang, K.copyFailed));
    window.setTimeout(() => setCopied(""), 2000);
  }

  async function pay() {
    if (!bill || !memberId || busy) return;
    setBusy(true);
    const latest = loadBill(code);
    if (!latest?.settled || latest.payer.memberId === memberId) { setBusy(false); refresh(); return; }
    if (shared(code)) {
      try { await roomRequest(code,"paid",{paid:true,note}); router.push(memberUrl(code,"/paid")); }
      catch { setBusy(false); window.alert(t(lang, K.payStatusFailShort)); }
      return;
    }
    const next = markPaid(latest, memberId, true,note);
    saveBill(next);
    setBill(next);
    router.push(memberUrl(code, "/paid"));
  }

  if (!ready) return <main className="pay-screen" />;

  if (!bill || !share) {
    return (
      <main className="pay-screen">
        <BillHeader backHref={memberUrl(code)} backLabel="Back to the table" navigationTitle={`Room ${code}`} title="Pay" description="Join the table and pick your dishes first." />
      </main>
    );
  }

  if (!bill.settled || memberId === payerMemberId(bill)) return <main className="pay-screen"><BillHeader backHref={memberUrl(code, "/share")} backLabel={t(lang, K.backToShare)} title={t(lang, K.noTransferDue)} description="See your share for the current status." /></main>;
  if (share.totalCents<=0 || bill.members.find(m=>m.id===memberId)?.paid) return <main className="pay-screen"><BillHeader backHref="/" backLabel="Back to home" title={share.totalCents<=0?t(lang,K.noTransferDue):t(lang,K.transferReported)} description={t(lang, K.seeSaved)} /><Button onClick={()=>router.replace(memberUrl(code,share.totalCents<=0?"/share":"/paid"))}>{t(lang, K.viewDetails)}</Button></main>;

  const payerName = bill.payer.name || "the payer";
  const amount = rm(share.totalCents);

  return (
    <main className="pay-screen">
      <BillHeader
        backHref={memberUrl(code, "/share")}
        backLabel={t(lang, K.backToShare)}
        navigationTitle={`Room ${bill.roomCode}`}
        title={t(lang, K.payTitle, { payer: payerName })}
        description={t(lang, K.payAmount)}
      />

      <p className="pay-amount">{amount}</p>

      <div className="pay-qr">
        {bill.payer.qrDataUrl && !qrFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={qrReload} src={bill.payer.qrDataUrl} alt={t(lang, K.payQrAlt, { payer: payerName })} onError={() => setQrFailed(true)} />
        ) : qrFailed ? (
          <p role="alert">
            {t(lang, K.qrFail)}{" "}
            <button type="button" className="pay-retry" onClick={() => { setQrFailed(false); setQrReload(n => n + 1); }}>{t(lang, K.tryAgain)}</button>{" "}
            {t(lang, K.orAsk, { payer: payerName })}
          </p>
        ) : (
          <p>{t(lang, K.askForQr, { payer: payerName })}</p>
        )}
      </div>
      {bill.payer.qrDataUrl && (canReadReceipts() ? <Button variant="secondary" onClick={async()=>{try{await saveNativeImage(bill.payer.qrDataUrl);setQrNotice(t(lang, K.qrSaved));}catch{setQrNotice(t(lang, K.qrSaveFail));}}}>{t(lang, K.saveQr)}</Button> : wechat ? <Button variant="secondary" onClick={()=>setQrPreview(true)}>{t(lang, K.openPreview)}</Button> : <a className="button button--secondary" download="payment-qr.png" href={bill.payer.qrDataUrl}>{t(lang, K.saveQr)}</a>)}
      {wechat && bill.payer.qrDataUrl && <p className="pay-wechat-hint">{t(lang, K.isWeChat)} {t(lang, K.longPressHint)}</p>}
      {qrNotice&&<p role="status">{qrNotice}</p>}

      <div className="pay-meta">
        <div>
          <span>{bill.payer.phone || t(lang, K.phoneNotShared)}</span>
          <button type="button" onClick={() => copy(bill.payer.phone, "phone")} disabled={!bill.payer.phone}>
            {copied === "phone" ? t(lang, K.copied) : t(lang, K.copyPhone)}
          </button>
        </div>
        <div>
          <span>{amount}</span>
          <button type="button" onClick={() => copy(money(share.totalCents), "amount")}>
            {copied === "amount" ? t(lang, K.copied) : t(lang, K.copyAmount)}
          </button>
        </div>
      </div>

      <div className="pay-footer">
        <label className="manual-field">Transfer note (optional)<input value={note} maxLength={200} onChange={e=>setNote(e.target.value)} className="join-link-input" /></label>
        <p className="pay-note">Only mark this after you have transferred the money.</p>
        <Button onClick={pay} disabled={busy}>I’ve transferred</Button>
      </div>
      {qrPreview && bill.payer.qrDataUrl && (
        <div className="qr-preview-overlay" role="dialog" aria-modal="true" aria-label={t(lang, K.openPreview)}>
          <div className="qr-preview-card">
            <p className="qr-preview-hint">{t(lang, K.isWeChat)}</p>
            <p className="qr-preview-subhint">{t(lang, K.longPressHint)}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="qr-preview-img" src={bill.payer.qrDataUrl} alt={t(lang, K.qrPreviewAlt)} />
            {canReadReceipts() && <Button variant="secondary" onClick={async()=>{try{await saveNativeImage(bill.payer.qrDataUrl);setQrNotice(t(lang, K.qrSaved));setQrPreview(false);}catch{setQrNotice(t(lang, K.qrSaveFail));}}}>{t(lang, K.saveQr)}</Button>}
            <p className="qr-preview-fallback">{t(lang, K.useSystemBrowser)}</p>
            <button type="button" className="qr-preview-close" onClick={() => setQrPreview(false)}>{t(lang, K.closePreview)}</button>
          </div>
        </div>
      )}
      <Toast message={toast} />
    </main>
  );
}
