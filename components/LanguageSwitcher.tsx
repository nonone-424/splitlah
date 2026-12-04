"use client";
import { useEffect, useRef, useState } from "react";
import { useLang, setLang, getLang, t, K } from "../lib/i18n";
import "./language-switcher.css";

/** Globe button + lightweight language menu. Used on the home header. */
export function LanguageSwitcher() {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (panel.current && !panel.current.contains(event.target as Node)) setOpen(false);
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
    <div className="lang-switcher" ref={panel}>
      <button type="button" className="lang-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={t(lang, K.language)} onClick={() => setOpen(o => !o)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z" />
        </svg>
      </button>
      {open && (
        <div className="lang-menu" role="menu" aria-label={t(lang, K.language)}>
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
