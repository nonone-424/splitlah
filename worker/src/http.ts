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

// Add the CORS headers to a response built elsewhere (e.g. returned by a
// Durable Object) so every room endpoint response carries them.
export function withCorsResponse(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", CORS_ORIGIN);
  headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
  headers.set("access-control-allow-headers", "authorization, content-type");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// Read a JSON object body; null when the body is not valid JSON.
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}
