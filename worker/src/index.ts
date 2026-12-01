export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/health") {
      return Response.json({ ok: true });
    }

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("SplitLah is running", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }

    return Response.json(
      { error: "Not found", code: "NOT_FOUND" },
      { status: 404 },
    );
  },
};
