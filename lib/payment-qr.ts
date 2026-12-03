import { logClientError } from "./client-log";

/**
 * Payment QR photos arrive as multi-megabyte HEIC/WEBP screenshots with EXIF
 * orientation quirks. The Worker only accepts data URLs up to 3.5M chars and
 * Android browsers cannot decode HEIC at all, so the payer's photo is
 * re-encoded to a compact PNG (preferred: sharp QR edges) or JPEG before it
 * is ever saved or published. Result is always image/png or image/jpeg so
 * every member's device can render it.
 */

export const QR_MAX_DATA_URL_CHARS = 3_000_000; // below the Worker's 3.5M limit
const QR_MAX_SIDE = 1600; // a QR stays scannable far below this
const QR_MIN_SIDE = 480;

export type PreparedQr =
  | { dataUrl: string; kind: "png" | "jpeg"; chars: number }
  | { error: "not-image" | "decode" | "too-large" };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("decode"));
    image.src = src;
  });
}

/**
 * Re-encodes the chosen photo to PNG/JPEG sized for scanning. Returns a
 * classified error so the payer page can show a concrete message instead of
 * publishing a room that silently loses the QR.
 */
export async function preparePaymentQr(file: File | string): Promise<PreparedQr> {
  const source = typeof file === "string" ? file : "";
  if (typeof file === "object" && (!file.type.startsWith("image/") || !file.size)) return { error: "not-image" };
  if (source && !source.startsWith("data:image/")) return { error: "not-image" };
  try {
    const image = await loadImage(typeof file === "string" ? file : URL.createObjectURL(file));
    const { naturalWidth: w, naturalHeight: h } = image;
    if (!w || !h) return { error: "decode" };

    // QR codes are square and high-contrast; downscale huge photos but never
    // below the smallest side that still scans reliably.
    const longest = Math.max(w, h);
    const scale = longest > QR_MAX_SIDE ? QR_MAX_SIDE / longest : 1;
    const width = Math.max(QR_MIN_SIDE, Math.round(w * scale));
    const height = Math.max(QR_MIN_SIDE, Math.round(h * scale));

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) return { error: "decode" };
    canvas.width = width;
    canvas.height = height;
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    // PNG first: QR edges stay crisp and screenshots compress well.
    const png = canvas.toDataURL("image/png");
    if (png.length <= QR_MAX_DATA_URL_CHARS) return { dataUrl: png, kind: "png", chars: png.length };
    // Photo backgrounds rarely fit as PNG; JPEG with white padding still scans.
    for (const quality of [0.9, 0.8, 0.7]) {
      const jpeg = canvas.toDataURL("image/jpeg", quality);
      if (jpeg.length <= QR_MAX_DATA_URL_CHARS) return { dataUrl: jpeg, kind: "jpeg", chars: jpeg.length };
    }
    logClientError("payment-qr", `too-large after encode (max ${QR_MAX_DATA_URL_CHARS})`);
    return { error: "too-large" };
  } catch {
    logClientError("payment-qr", "decode failed");
    return { error: "decode" };
  }
}

/** True when a data URL is renderable across devices: PNG or JPEG only. */
export const isPortableQr = (dataUrl: string) =>
  /^data:image\/(?:png|jpeg);base64,/.test(dataUrl);
