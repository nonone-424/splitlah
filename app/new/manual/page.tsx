"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BillHeader } from "../../../components/BillHeader";
import { Button } from "../../../components/Button";
import { parseAmount } from "../../../lib/money";
import { createWholeBill, newBillId, roomForBill, saveBill } from "../../../lib/practice-room";
import "./manual.css";
import { useLang, t, K } from "../../../lib/i18n";

export default function ManualBillPage() {
  const lang = useLang();
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [total, setTotal] = useState("");
  const [error, setError] = useState("");
  // Stable identity of this logical bill, kept across draft edits so returning
  // to this screen and resubmitting never mints a second room for one meal.
  const [billId, setBillId] = useState(() => newBillId());
  const cents = parseAmount(total);
  const amountInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try { const draft = JSON.parse(sessionStorage.getItem("tablesplit.manual-draft") || "null"); if (draft) { setDescription(draft.description); setTotal(draft.total); if (typeof draft.billId === "string") setBillId(draft.billId); } } catch {}
  }, []);
  function updateDraft(description: string, total: string) {
    setDescription(description); setTotal(total); setError("");
    sessionStorage.setItem("tablesplit.manual-draft",JSON.stringify({description,total,billId}));
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (cents === null || cents <= 0) {
      setError(t(lang, K.manualInvalid));
      return;
    }
    // The same draft resubmitted (user went back and pressed Continue again)
    // reuses its untouched draft room instead of minting a duplicate.
    const code = roomForBill(billId);
    saveBill({ ...createWholeBill(cents, description.trim(), code), billId });
    sessionStorage.setItem("tablesplit.active-room", code);
    router.push("/new/payer?manual=1");
  }

  return (
    <main className="manual-screen">
      <BillHeader
        backHref="/"
        backLabel={t(lang, K.backToHome)}
        navigationTitle={t(lang, K.newBillNav)}
        title={t(lang, K.manualTitle)}
        description={t(lang, K.manualDesc)}
      />
      <form className="manual-form" onSubmit={create}>
        <label className="manual-field">
          <span>{t(lang, K.manualDescription)}</span>
          <input
            type="text"
            autoFocus
            enterKeyHint="next"
            value={description}
            maxLength={60}
            onChange={event => updateDraft(event.target.value,total)}
            onKeyDown={event=>{if(event.key === "Enter") {event.preventDefault(); amountInput.current?.focus();}}}
          />
        </label>
        <label className="manual-field">
          <span>{t(lang, K.manualTotal)}</span>
          <input
            inputMode="decimal"
            ref={amountInput}
            enterKeyHint="done"
            value={total}
            onChange={event => updateDraft(description,event.target.value)}
            required
          />
        </label>

        <div className="manual-footer">
          {error && <p className="error-message" role="alert">{error}</p>}
          <Button type="submit">{t(lang, K.continueReview)}</Button>
        </div>
      </form>
    </main>
  );
}
