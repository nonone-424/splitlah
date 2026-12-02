import { handleReceipt, type Env as ReceiptEnv } from "./receipt";
import { json, preflight, readJson, withCorsResponse } from "./http";
import { Room } from "./room";

export { Room };

// The full worker env: receipt vars + rate limiter + the ROOMS DO binding.
interface Env extends ReceiptEnv {
  ROOMS: DurableObjectNamespace;
}

const CODE_PATTERN = /^[A-F0-9]{8}$/;
const CREATE_CODE_ATTEMPTS = 5;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return preflight();
    }

    if (request.method === "GET" && url.pathname === "/api/health") {
      return json({ ok: true });
    }

    if (url.pathname === "/api/receipt") {
      return handleReceipt(request, env);
    }

    // Endpoint 2: POST /api/rooms — create; retry with a new code if taken.
    if (request.method === "POST" && url.pathname === "/api/rooms") {
      const body = await readJson(request);
      if (!body) {
        return json(
          { error: "Send a JSON body.", code: "BAD_REQUEST" },
          400,
        );
      }
      for (let attempt = 0; attempt < CREATE_CODE_ATTEMPTS; attempt++) {
        const code = generateRoomCode();
        const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        const response = await stub.fetch(`https://room/create?code=${code}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = (await response.json().catch(() => null)) as
          | { codeTaken?: boolean }
          | Record<string, unknown>
          | null;
        if (result && "codeTaken" in result) {
          continue; // that code is already a live room: pick another
        }
        return withCorsResponse(
          new Response(JSON.stringify(result), {
            status: response.status,
            headers: { "content-type": "application/json" },
          }),
        );
      }
      return json(
        { error: "Could not allocate a room code. Try again.", code: "ROOM_CODE_UNAVAILABLE" },
        503,
      );
    }

    // Endpoints 4 and 5: /api/rooms/{code}[/join] — forward to the DO.
    const roomMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)(\/join)?$/);
    if (roomMatch) {
      const code = roomMatch[1].toUpperCase();
      if (!CODE_PATTERN.test(code)) {
        return json(
          { error: "This room does not exist or has expired.", code: "ROOM_NOT_FOUND" },
          404,
        );
      }
      const isJoin = Boolean(roomMatch[2]);
      if (isJoin && request.method !== "POST") {
        return json({ error: "Use POST to join.", code: "BAD_REQUEST" }, 400);
      }
      if (!isJoin && request.method !== "GET") {
        return json({ error: "Use GET to read a room.", code: "BAD_REQUEST" }, 400);
      }
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      if (isJoin) {
        const body = await readJson(request);
        if (!body) {
          return json({ error: "Send a JSON body.", code: "BAD_REQUEST" }, 400);
        }
        const response = await stub.fetch("https://room/join", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        return withCorsResponse(response);
      }
      const since = url.searchParams.get("since");
      const target = since === null ? "https://room/get" : `https://room/get?since=${encodeURIComponent(since)}`;
      const response = await stub.fetch(target);
      return withCorsResponse(response);
    }

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("SplitLah is running", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }

    return json({ error: "Not found", code: "NOT_FOUND" }, 404);
  },
};

const ROOM_CODE_ALPHABET = "ABCDEF0123456789";

function generateRoomCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const byte of bytes) {
    code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
  }
  return code;
}
