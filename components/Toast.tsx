"use client";

import { useEffect, useState } from "react";

// Centered confirmation that appears on demand and fades away on its own.
export function Toast({ message }: { message: string }) {
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!message) return;
    setShown(true);
    setLeaving(false);
    const timers = [
      window.setTimeout(() => setLeaving(true), 1400),
      window.setTimeout(() => setShown(false), 1800),
    ];
    return () => timers.forEach(clearTimeout);
  }, [message]);

  if (!shown) return null;
  return (
    <div className={`toast ${leaving ? "toast--leaving" : ""}`} role="status">
      {message}
    </div>
  );
}
