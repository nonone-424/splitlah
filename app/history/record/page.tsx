"use client";

import { useCallback, useEffect, useState } from "react";
import { BillHeader } from "../../../components/BillHeader";
import { SavedBillDetails, ShareBillBreakdown } from "../../../components/SavedBillDetails";
import type { Bill } from "../../../lib/bill";
import { billTitle } from "../../../lib/bill-history";
import { loadBill } from "../../../lib/practice-room";
import { rememberOrigin } from "../../../lib/back-nav";
import { useResume } from "../../../lib/use-resume";
import { useLang, t, K } from "../../../lib/i18n";

export default function BillRecord() {
  const lang = useLang();
  const [bill,setBill] = useState<Bill | null | undefined>(undefined);
  const [room,setRoom] = useState<string | null>(null);
  const refresh = useCallback(() => {
    const room = new URLSearchParams(location.search).get("room");
    setRoom(room);
    rememberOrigin(room || "");
    const saved = room ? loadBill(room) : null;
    setBill(saved?.settled ? saved : null);
  }, []);
  useEffect(refresh,[refresh]);
  useResume(refresh, false);
  return <main className="summary-screen">
    <BillHeader backRoom={room || undefined} backHref="/history" backLabel={t(lang, K.backToHistory)} navigationTitle={bill ? billTitle(bill) : "Bill record"} title={bill ? billTitle(bill) : t(lang, K.billRecord)}
      description={bill ? new Date(bill.createdAt).toLocaleDateString() + " · " + t(lang, K.room) + " " + bill.roomCode : ""} />
    {bill === null && <p>{t(lang, K.noSavedRecord)}</p>}
    {bill && <><SavedBillDetails bill={bill}/><div className="summary-footer"><ShareBillBreakdown bill={bill}/></div></>}
  </main>;
}
