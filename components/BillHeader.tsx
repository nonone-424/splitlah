"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { lastRoomSync } from "../lib/shared-room";
import { activeRoomCode } from "../lib/practice-room";
import { popBackTarget } from "../lib/back-nav";

export function BillHeader({ backHref, backLabel, title, description, navigationTitle = "New bill", navRight, backRoom }: {
  backHref: string;
  backLabel: string;
  title: string;
  description: string;
  navigationTitle?: string;
  /** Optional absolute-right slot in the navigation bar (used by History). */
  navRight?: ReactNode;
  /**
   * Room code whose navigation history the back button follows. When set, the
   * back link returns to the most recent screen this room was entered from
   * (table progress, History, the invite screen…); backHref stays as the deep
   * link fallback so opening a URL directly still has a sane parent.
   */
  backRoom?: string;
}) {
  const [syncMessage, setSyncMessage] = useState("");
  const [originBack, setOriginBack] = useState<string | null>(null);
  useEffect(() => {
    if (!backRoom) return;
    const current = window.location.pathname + window.location.search;
    setOriginBack(popBackTarget(backRoom, current, backHref));
  }, [backRoom, backHref]);
  // Without a room history the declared parent wins and stays reactive to
  // props (e.g. the payer screen swaps review/manual depending on entry).
  const resolvedBack = backRoom ? (originBack ?? backHref) : backHref;
  useEffect(() => {
    const update = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (!detail || detail.code !== activeRoomCode()) return;
      const last = lastRoomSync(detail.code);
      setSyncMessage(detail.ok ? "" : `${detail.status===404?"Room expired or unavailable.":detail.status===403?"Invitation unavailable.":detail.status>=500?"Server unavailable.":"Connection unavailable."} ${last ? `Last synced ${new Date(last).toLocaleTimeString()}.` : "Waiting to sync."}`);
    };
    window.addEventListener("tablesplit-sync",update);
    return () => window.removeEventListener("tablesplit-sync",update);
  }, []);
  return (
    <>
      <header className="bill-navigation">
        <Link href={resolvedBack} className="bill-back" aria-label={backLabel}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </Link>
        <span>{navigationTitle}</span>
        {navRight ? <div className="bill-nav-right">{navRight}</div> : null}
      </header>
      {syncMessage && <p className="sync-message" role="status">{syncMessage}</p>}
      <section className="bill-heading">
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </section>
    </>
  );
}
