import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { roomOrigin } from "./shared-room";
import { PRACTICE_ROOM_CODE } from "./practice-room";
import { logClientError } from "./client-log";

export type ServerScan = {
  items: { name: string; cents: number }[];
  serviceCents: number;
  sstCents: number;
  totalCents: number | null;
  model?: string;
};

type ScanFailure = "photo" | "no-items" | "rate-limit" | "network" | "service";
export type ScanResult = { scan: ServerScan; failure?: never } | { scan?: never; failure: ScanFailure };

function normalise(payload: unknown): ServerScan | null {
  // Capacitor HTTP may return JSON as a string rather than an object.
  if (typeof payload === "string") {
    try { payload = JSON.parse(payload); } catch { return null; }
  }
  const data = payload as Partial<ServerScan> | null;
  if (!data || !Array.isArray(data.items)) return null;
  const items = data.items
    .filter(item => item && typeof item.name === "string" && item.name.trim() && Number.isSafeInteger(item.cents) && item.cents > 0)
    .map(item => ({ name: item.name.trim(), cents: item.cents }));
  if (items.length === 0) return null;
  const validAmount = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  return {
    items,
    serviceCents: validAmount(data.serviceCents) ? data.serviceCents : 0,
    sstCents: validAmount(data.sstCents) ? data.sstCents : 0,
    totalCents: validAmount(data.totalCents) && data.totalCents > 0 ? data.totalCents : null,
    model: typeof data.model === "string" ? data.model : undefined,
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image"));
    image.src = src;
  });
}

// Long receipts need greater vertical resolution to preserve tiny text.
// JPEG encoding also converts formats such as HEIC when the browser can decode them.
const MAX_DATA_URL_LENGTH = 7 * 1024 * 1024;
const supported = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
async function preparePhoto(dataUrl: string): Promise<string | null> {
  if (!dataUrl.startsWith("data:image/")) return null;
  try {
    const image = await loadImage(dataUrl);
    const { naturalWidth: w, naturalHeight: h } = image;
    if (!w || !h) return null;
    const scale = Math.min(1, 3200 / Math.max(w, h), Math.sqrt(5_000_000 / (w * h)));
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("canvas");
    for (const [size, quality] of [[1, 0.92], [1, 0.82], [0.8, 0.82], [0.65, 0.78]]) {
      canvas.width = Math.max(1, Math.round(w * scale * size));
      canvas.height = Math.max(1, Math.round(h * scale * size));
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL("image/jpeg", quality);
      if (jpeg.startsWith("data:image/jpeg;base64,") && jpeg.length <= MAX_DATA_URL_LENGTH) return jpeg;
    }
  } catch {
    // Send the original only if its format and size are supported by the Worker.
  }
  return dataUrl.length <= MAX_DATA_URL_LENGTH && supported.test(dataUrl) ? dataUrl : null;
}

// Log only the stage, exception kind and HTTP status — never raw photos,
// response text, origins of failed rooms or keys.
function failed(failure: ScanFailure, detail?: string): ScanResult {
  logClientError("receipt-scan", detail ? `${failure}: ${detail}` : failure);
  return { failure };
}

function fromResponse(status: number, body: unknown, transport: string): ScanResult {
  if (status === 400 || status === 413 || status === 415) return failed("photo", `${transport} status ${status}`);
  if (status === 422) return failed("no-items", `${transport} status ${status}`);
  if (status === 429) return failed("rate-limit", `${transport} status ${status}`);
  if (status !== 200) return failed("service", `${transport} status ${status}`);
  const scan = normalise(body);
  return scan ? { scan } : failed("no-items", `${transport} status ${status} empty`);
}

async function fetchScan(url: string, photo: string): Promise<ScanResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dataUrl: photo }),
      signal: controller.signal,
    });
    return fromResponse(response.status, response.ok ? await response.json().catch(() => null) : null, "fetch");
  } catch (error) {
    // Distinguish a timeout from a connection failure without leaking details.
    if (error instanceof DOMException && error.name === "AbortError") return failed("network", "fetch timeout");
    throw error; // let the caller try the next transport
  } finally { clearTimeout(timer); }
}

async function nativeScan(url: string, photo: string): Promise<ScanResult> {
  try {
    const response = await CapacitorHttp.request({
      url,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      data: { dataUrl: photo },
      connectTimeout: 8000,
      readTimeout: 90000,
    });
    return fromResponse(response.status, response.data, "native");
  } catch (error) {
    return failed("network", `native ${error instanceof Error && /timeout/i.test(error.message) ? "timeout" : "error"}`);
  }
}

/**
 * Reads a bill with the ILMU vision model through our own room server.
 * The API key never reaches the phone; the server holds it.
 * Returns a classified failure so the caller can offer the right fallback.
 *
 * Transport: the app's WKWebView loads the deployed HTTPS origin, so a plain
 * same-origin fetch is the most reliable path and is tried first. The native
 * HTTP bridge is only a fallback for fetch rejections (it bypasses the
 * WebView's network stack, but also its cookies and TLS stack).
 */
export async function scanReceiptOnServer(code: string, dataUrl: string): Promise<ScanResult> {
  let photo: string | null = null;
  try { photo = await preparePhoto(dataUrl); } catch { photo = null; }
  if (!photo) return failed("photo");

  // Prefer the served origin rather than the origin saved by an older room.
  const served = typeof location !== "undefined" && location.protocol === "https:" ? location.origin : "";
  const origin = served
    || (!Capacitor.isNativePlatform() ? location.origin : process.env.NEXT_PUBLIC_ROOM_ORIGIN || roomOrigin(code || PRACTICE_ROOM_CODE));
  if (!origin) return failed("service", "no origin");
  const url = `${origin.replace(/\/$/, "")}/api/receipt`;

  try {
    const viaFetch = await fetchScan(url, photo);
    if (viaFetch.scan || !Capacitor.isNativePlatform()) return viaFetch;
    // fetch reached the network but the server answered with an error —
    // retrying over another transport cannot fix a 4xx/5xx response.
    return viaFetch;
  } catch {
    if (!Capacitor.isNativePlatform()) return failed("network", "fetch error");
    return nativeScan(url, photo);
  }
}
