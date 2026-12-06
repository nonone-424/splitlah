"use client";

import { useEffect, useState } from "react";
import { BillHeader } from "../../../components/BillHeader";
import { Toast } from "../../../components/Toast";
import { Button } from "../../../components/Button";
import {
  memberUrl, loadBill, activeRoomCode,
} from "../../../lib/practice-room";
import { useRouter } from "next/navigation";
import { copyText } from "../../../lib/clipboard";
import { publishRoom } from "../../../lib/shared-room";
import { useResume } from "../../../lib/use-resume";
import { useCallback } from "react";
import { rememberOrigin } from "../../../lib/back-nav";
import "./invite.css";
import { useLang, t, K } from "../../../lib/i18n";

export default function InvitePage() {
  const router = useRouter();
  const lang = useLang();
  const [payer, setPayer] = useState("Kai");
  const [roomCode, setRoomCode] = useState("");
  const [participates, setParticipates] = useState(false);
  const [roomLink, setRoomLink] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [notice, setNotice] = useState("");
  const [toast, setToast] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [members,setMembers] = useState<string[]>([]);
  const refresh = useCallback(()=>{
    rememberOrigin(activeRoomCode());
    setMembers(loadBill(activeRoomCode())?.members.map(m=>m.name) ?? []);
  },[]);
  useEffect(refresh,[refresh]);
  useResume(refresh);

  const [attempt, retry] = useState(0);
  useEffect(() => {
    const bill = loadBill(activeRoomCode());
    if (!bill?.payer.name) return;
    setParticipates(Boolean(bill.payer.memberId));
    setPayer(bill.payer.name);
    setRoomCode(bill.roomCode);
    let active = true;
    setNotice(t(lang, K.preparingInvite));
    publishRoom(bill).then(async link => {
      if (!active) return;
      // The server answers with the bill it holds. If the payer attached a QR
      // but it did not survive publishing, say so — members would otherwise
      // reach the Pay page with no code and no explanation.
      const stored = loadBill(bill.roomCode);
      if (bill.payer.qrDataUrl && stored && !stored.payer.qrDataUrl) {
        setNotice(t(lang, K.qrLost));
        setRoomLink(link);
        const { default: QRCode } = await import("qrcode");
        setQrImage(await QRCode.toDataURL(link, { width:456, margin:4, color:{dark:"#111A3C",light:"#FFFFFF"} }));
        return;
      }
      setRoomLink(link);
      setNotice("");
      // Loaded on demand: only this page needs the QR encoder.
      const { default: QRCode } = await import("qrcode");
      const image = await QRCode.toDataURL(link, { width:456, margin:4, color:{dark:"#111A3C",light:"#FFFFFF"} });
      if (active) setQrImage(image);
    }).catch(() => {
      if (active) setNotice(t(lang, K.inviteFailed));
    });
    return () => { active = false; };
  }, [attempt]);

  function continueAsPayer() {
    const bill = loadBill(activeRoomCode());
    if (!bill) { router.push("/"); return; }
    router.push(memberUrl(bill.roomCode, bill.mode === "equal" || bill.settled ? "/share" : "/dishes"));
  }

  async function copyRoomLink() {
    if (!roomLink) return;
    const copied = await copyText(roomLink);
    setToast(copied ? t(lang, K.linkCopied) : t(lang, K.copyHint));
    setShowLink(!copied);
  }

  async function shareRoomLink() {
    if (!roomLink) return;
    const message = t(lang, K.inviteMessage, { link: roomLink });
    // Standalone iOS (Add to Home Screen) has no window to open, so lead with
    // the native share sheet and fall back to wa.me only inside a browser.
    if (navigator.share) {
      try { await navigator.share({ title: "SplitLah", text: message }); return; } catch { return; }
    }
    const opened = window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    if (!opened) {
      const copied = await copyText(roomLink);
      setToast(copied ? t(lang, K.copiedPaste) : t(lang, K.copyHint));
      setShowLink(!copied);
    }
  }

  return (
    <main className="invite-screen">
      <BillHeader
        backRoom={roomCode || undefined}
        backHref="/"
        backLabel={t(lang, K.backToHome)}
        navigationTitle={`Room ${roomCode}`}
        title={t(lang, K.inviteTitle)}
        description={t(lang, K.inviteScanToJoin, { payer })}
      />
      <section className="invitation-ticket" aria-label={t(lang, K.inviteLabel)}>
        <p className="invitation-label">{t(lang, K.roomCode)}</p>
        <p className="invitation-code">{roomCode}</p>
        <div className="invitation-qr">
          {qrImage && <img src={qrImage} width={152} height={152} alt={t(lang, K.scanToJoinAlt, { code: roomCode })} />}
        </div>
      </section>
      <p className="notice">{t(lang, K.joinedCount, { n: members.length })}{members.length ? ` · ${members.join(", ")}` : ""}</p>
      <div className="invite-actions">
        <Button onClick={shareRoomLink} disabled={!roomLink}>{t(lang, K.shareWhatsapp)}</Button>
        <Button variant="secondary" onClick={copyRoomLink} disabled={!roomLink}>{t(lang, K.copyRoomLink)}</Button>
        {participates && <Button variant="text" className="invite-back" onClick={continueAsPayer}>{t(lang, K.myShareOfBill)}</Button>}
        <Button variant="text" onClick={() => router.push(`/new/table?room=${roomCode}`)}>{t(lang, K.viewTableProgress)}</Button>
        {!roomLink && <Button variant="text" onClick={() => retry(n => n+1)}>{t(lang, K.retryInvite)}</Button>}
        {notice && <p className="notice" role="status">{notice}</p>}
        <Toast message={toast} />
        {showLink && <input className="invite-link" aria-label={t(lang, K.invitationLink)} value={roomLink} readOnly onFocus={event => event.target.select()} />}
      </div>
    </main>
  );
}
