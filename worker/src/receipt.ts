// POST /api/receipt: read a receipt photo with the ILMU API and parse the
// reply into integer sen. All money math is string-based; the model only
// transcribes, it never computes.

import { error, json } from "./http";
import type { ReceiptResult } from "../../shared/types";

export interface Env {
  ILMU_API_KEY?: string;
  ILMU_BASE_URL: string;
  ILMU_MODEL: string;
  RECEIPT_LIMITER: RateLimiter;
}

interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

const ALLOWED_MEDIA_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const PROMPT = `Read this receipt photo. Reply with JSON only, no other text, no markdown:
{"items":[{"name":"","price":""}],"service":"","sst":"","rounding":"","total":""}
- Copy each dish line from the receipt: "name" is the dish name, "price" is the
price exactly as printed, for example "8.50" or "12.00".
- "service", "sst", "rounding" and "total" are the service charge, SST, rounding
and grand total exactly as printed. Use "" if the line is absent.
- The receipt may be in English, Malay or Chinese.
- Do not calculate anything. Only copy what is printed.`;

// "RM 12.00" -> 1200. String arithmetic only: split on ".", never parseFloat.
export function priceToCents(raw: string): number | null {
  let text = raw.trim();
  const negative = text.startsWith("-");
  if (negative) text = text.slice(1);

  // Strip a currency prefix such as "RM " or "MYR".
  text = text.replace(/^(rm|myr|\$)\s*/i, "").trim();
  // Drop thousands separators: 1,234.50 -> 1234.50
  text = text.replace(/,/g, "");

  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;

  const dot = text.indexOf(".");
  let wholePart: string;
  let fractionPart: string;
  if (dot === -1) {
    wholePart = text;
    fractionPart = "";
  } else {
    wholePart = text.slice(0, dot);
    fractionPart = text.slice(dot + 1);
  }

  const sen2 = fractionPart.padEnd(2, "0");
  const whole = wholePart.length === 0 ? 0 : Number(wholePart);
  const fraction = sen2.length === 0 ? 0 : Number(sen2);
  const cents = whole * 100 + fraction;
  return negative ? -cents : cents;
}

export function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (match) return match[1];
  return trimmed;
}

interface AnthropicResponse {
  stop_reason?: string;
  content?: Array<{ type: string; text?: string }>;
}

// A reply cut off at max_tokens cannot be trusted: treat it as a failure.
export function isTruncated(response: AnthropicResponse): boolean {
  return response.stop_reason === "max_tokens";
}

// Extract the JSON object from a reply that may have extra sentences around
// it: take everything from the first "{" to the last "}".
export function extractJson(text: string): string {
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first === -1 || last === -1 || last < first) return text;
  return text.slice(first, last + 1);
}

interface ModelReceipt {
  items?: Array<{ name?: string; price?: string }>;
  service?: string;
  sst?: string;
  rounding?: string;
  total?: string;
}

function optionalCents(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return 0;
  const cents = priceToCents(raw);
  return cents === null ? 0 : cents;
}

// Parse the model's JSON reply into the API response shape. The model may add
// a sentence or a code fence around the JSON; extract the object first.
export function parseReceiptReply(replyText: string): ReceiptResult {
  const parsed: ModelReceipt = JSON.parse(extractJson(stripCodeFences(replyText)));

  const items: ReceiptResult["items"] = [];
  for (const entry of parsed.items ?? []) {
    const name = (entry.name ?? "").trim();
    const cents = priceToCents(entry.price ?? "");
    if (name === "" || cents === null || cents === 0) continue;
    items.push({ name, cents });
  }

  const totalRaw = parsed.total;
  const totalCents =
    totalRaw === undefined || totalRaw.trim() === ""
      ? null
      : (() => {
          const cents = priceToCents(totalRaw);
          return cents === null ? null : cents;
        })();

  return {
    items,
    serviceCents: optionalCents(parsed.service),
    sstCents: optionalCents(parsed.sst),
    roundingCents: optionalCents(parsed.rounding),
    totalCents,
    source: "ai",
  };
}

async function callIlm(
  env: Env,
  mediaType: string,
  base64Data: string,
): Promise<string> {
  const response = await fetch(`${env.ILMU_BASE_URL}/v1/messages`, {
    method: "POST",
    headers: {
      "x-api-key": env.ILMU_API_KEY!,
      Authorization: `Bearer ${env.ILMU_API_KEY}`,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: env.ILMU_MODEL,
      max_tokens: 8192,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mediaType, data: base64Data },
            },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });

  // Log the status only: never the key, never the provider's response body.
  console.log("ilmu status", response.status);

  if (!response.ok) {
    throw new Error("ai_error");
  }

  const body = (await response.json()) as AnthropicResponse;
  if (isTruncated(body)) {
    throw new Error("ai_error");
  }

  // Only text blocks carry the reply; thinking blocks are skipped.
  const textBlock = body.content?.find((block) => block.type === "text");
  if (!textBlock || !textBlock.text) {
    throw new Error("ai_error");
  }
  return textBlock.text;
}

export async function handleReceipt(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") {
    return error(400, "BAD_REQUEST", "Use POST with a JSON body.");
  }

  let body: { image?: unknown };
  try {
    body = await request.json();
  } catch {
    return error(400, "BAD_IMAGE", "Send a receipt photo as a data URL.");
  }

  const image = typeof body.image === "string" ? body.image : "";
  const match = image.match(/^data:([^;,]+);base64,(.*)$/s);
  if (!match) {
    return error(400, "BAD_IMAGE", "Send a receipt photo as a data URL.");
  }
  const [, mediaType, base64Data] = match;

  if (!ALLOWED_MEDIA_TYPES.has(mediaType)) {
    return error(400, "BAD_IMAGE", "Only jpeg, png or webp photos are accepted.");
  }

  // API.md: the whole data URL string is at most 4 MB. Base64: 4 chars = 3 bytes.
  const decodedBytes = Math.floor((base64Data.length * 3) / 4);
  if (image.length > MAX_IMAGE_BYTES || decodedBytes > MAX_IMAGE_BYTES) {
    return error(413, "IMAGE_TOO_LARGE", "Photo must be under 4 MB.");
  }

  // Rate limit before any AI call.
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  try {
    const { success } = await env.RECEIPT_LIMITER.limit({ key: ip });
    if (!success) {
      return error(429, "RATE_LIMITED", "Too many receipts. Try again in a minute.");
    }
  } catch {
    // Limiter unavailable: fail closed so the AI is never called unthrottled.
    return error(429, "RATE_LIMITED", "Too many receipts. Try again in a minute.");
  }

  if (!env.ILMU_API_KEY) {
    return error(503, "AI_NOT_CONFIGURED", "Receipt reading is not configured.");
  }

  let replyText: string;
  try {
    replyText = await callIlm(env, mediaType, base64Data);
    const result = parseReceiptReply(replyText);
    if (result.items.length === 0) {
      return error(422, "NO_ITEMS", "No dishes were found on this receipt.");
    }
    return json(result);
  } catch {
    // Never include the provider's error body or the API key: status only.
    return error(502, "AI_FAILED", "Could not read the receipt. Try again.");
  }
}
