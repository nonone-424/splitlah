"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Button } from "./Button";
import "./qr-scanner.css";

type BarcodeDetectorLike = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };
type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

/**
 * Cross-platform invitation QR scanning: every browser with a camera, desktop
 * included. Prefers the standard BarcodeDetector API and falls back to jsQR
 * (pure JS, works on iOS Safari and in-app browsers). The iOS native plugin
 * path stays in the page that mounts this component.
 */
export function QrScanner({ onResult, onCancel }: { onResult: (link: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const stopped = useRef(false);
  const [error, setError] = useState("");

  const stop = useCallback(() => {
    stopped.current = true;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  }, []);

  const fail = useCallback((message: string) => {
    stop();
    setError(message);
  }, [stop]);

  useEffect(() => {
    let raf = 0;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return fail("This browser cannot open the camera. Paste the invitation link instead.");
      const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
      try {
        stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      } catch {
        return fail("Camera access was denied. Allow the camera, or paste the invitation link instead.");
      }
      const nativeDetector = Detector ? new Detector({ formats: ["qr_code"] }) : null;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (video.current) {
        video.current.srcObject = stream.current;
        await video.current.play().catch(() => {});
      }
      let backoff = 0; // jsQR on every frame is heavy; decode every 3rd frame
      const tick = async () => {
        if (stopped.current || !video.current || !context) return;
        const frame = video.current;
        if (frame.readyState >= 2 && frame.videoWidth) {
          canvas.width = frame.videoWidth;
          canvas.height = frame.videoHeight;
          context.drawImage(frame, 0, 0);
          try {
            let payload: string | null = null;
            if (nativeDetector) {
              const hit = (await nativeDetector.detect(canvas)).find(code => /^https?:\/\//i.test(code.rawValue));
              if (hit) payload = hit.rawValue;
            } else if (backoff % 3 === 0) {
              const image = context.getImageData(0, 0, canvas.width, canvas.height);
              const found = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
              if (found?.data && /^https?:\/\//i.test(found.data)) payload = found.data;
            }
            backoff += 1;
            if (payload) { stop(); onResult(payload); return; }
          } catch { // a failed frame is not fatal; keep scanning
          }
        }
        raf = requestAnimationFrame(() => void tick());
      };
      void tick();
    })();
    return () => { cancelAnimationFrame(raf); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="qr-scanner" role="dialog" aria-label="Scan invitation QR">
      {error ? (
        <>
          <p className="qr-scanner-error" role="alert">{error}</p>
          <Button variant="secondary" onClick={onCancel}>Back</Button>
        </>
      ) : (
        <>
          <video ref={video} className="qr-scanner-video" muted playsInline aria-label="Camera view" />
          <p className="qr-scanner-hint" role="status">Point the camera at the invitation QR.</p>
          <Button variant="secondary" onClick={() => { stop(); onCancel(); }}>Cancel</Button>
        </>
      )}
    </div>
  );
}
