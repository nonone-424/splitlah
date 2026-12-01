#!/usr/bin/env node
// Try POST /api/receipt with a local image file.
// Usage: node scripts/try-receipt.mjs <image file> [base URL]
// Defaults to the local dev server (http://127.0.0.1:8787).

import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const MEDIA_TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function usage() {
  console.log("Usage: node scripts/try-receipt.mjs <image file> [base URL]");
  console.log("");
  console.log("  <image file>  a jpg, png or webp receipt photo");
  console.log("  [base URL]    optional, default http://127.0.0.1:8787");
}

const [imagePath, baseUrlArg] = process.argv.slice(2);

if (!imagePath) {
  usage();
  process.exit(1);
}

const mediaType = MEDIA_TYPES[extname(imagePath).toLowerCase()];
if (!mediaType) {
  console.error(`Unsupported image type: ${extname(imagePath) || "(none)"}`);
  usage();
  process.exit(1);
}

const baseUrl = (baseUrlArg ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const data = await readFile(imagePath);
const body = JSON.stringify({
  image: `data:${mediaType};base64,${data.toString("base64")}`,
});

try {
  const response = await fetch(`${baseUrl}/api/receipt`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  const text = await response.text();
  console.log(response.status);
  try {
    console.log(JSON.stringify(JSON.parse(text), null, 2));
  } catch {
    console.log(text);
  }
  process.exit(response.ok ? 0 : 1);
} catch (err) {
  console.error(`Request failed: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
}
