"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLang, setLang, getLang, t, K } from "../lib/i18n";
import "./language-switcher.css";

/** Minimum clearance between the menu and the viewport edges. */
const EDGE = 12;

/** Globe button + lightweight language menu. Used on the home header.
 * The menu is a fixed-position sheet anchored to the trigger's real viewport
 * rect and clamped to the viewport edges, so no parent overflow, transform
 * or iOS safe-area can push it off-screen. */
export function LanguageSwitcher() {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  // Position against the real viewport after the menu mounts (layout, before
  // paint, so it never flashes at a wrong spot), clamped to the safe edges.
  useLayoutEffect(() => {
    if (!open || !trigger.current || !menu.current) return;
    const box = menu.current.getBoundingClientRect();
    const anchor = trigger.current.getBoundingClientRect();
    const vw = window.innerWidth;
    let left = anchor.right - box.width; // right-align with the globe button
    left = Math.max(EDGE, Math.min(left, vw - EDGE - box.width));
    const top = anchor.bottom + 6;
    setPos({ left: Math.round(left), top: Math.round(top) });
  }, [open]);

  // Keep the clamped position honest on rotation / resize while open.
  useEffect(() => {
    if (!open) return;
    const reposition = () => setPos(null);
    window.addEventListener("resize", reposition);
    return () => window.removeEventListener("resize", reposition);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("visibilitychange", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("visibilitychange", close);
    };
  }, [open]);

  const options: { id: "en" | "ms"; label: string }[] = [
    { id: "en", label: t(lang, K.english) },
    { id: "ms", label: t(lang, K.malay) },
  ];
  return (
    <div className="lang-switcher" ref={wrap}>
      <button type="button" ref={trigger} className="lang-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={t(lang, K.language)} onClick={() => setOpen(o => !o)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z" />
        </svg>
      </button>
      {open && (
        <div
          ref={menu}
          className={`lang-menu${pos ? " lang-menu--placed" : ""}`}
          style={pos ? { left: pos.left, top: pos.top } : undefined}
          role="menu"
          aria-label={t(lang, K.language)}
        >
          {options.map(option => (
            <button key={option.id} type="button" role="menuitemradio" aria-checked={getLang() === option.id} onClick={() => { setLang(option.id); setOpen(false); }}>
              <span>{option.label}</span>
              {getLang() === option.id && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
