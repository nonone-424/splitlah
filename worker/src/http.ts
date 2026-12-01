// HTTP response helpers for the API contract in docs/API.md.

const CORS_ORIGIN = "http://localhost:3000";

function withCors(headers: Record<string, string>): Headers {
  const out = new Headers(headers);
  out.set("access-control-allow-origin", CORS_ORIGIN);
  out.set("access-control-allow-methods", "GET, POST, OPTIONS");
  out.set("access-control-allow-headers", "authorization, content-type");
  return out;
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: withCors({ "content-type": "application/json" }),
  });
}

export function error(status: number, code: string, message: string): Response {
  return json({ error: message, code }, status);
}

// CORS preflight for the frontend dev origin.
export function preflight(): Response {
  return new Response(null, { status: 204, headers: withCors({}) });
}
