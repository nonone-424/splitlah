import { handleReceipt, type Env } from "./receipt";
import { json, preflight } from "./http";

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

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("SplitLah is running", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }

    return json({ error: "Not found", code: "NOT_FOUND" }, 404);
  },
};
