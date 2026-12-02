// The Room Durable Object: one room per 8-char code. All room state lives in
// ctx.storage under "state". Tokens are the only secret: 32 random hex chars
// mapping to memberId + role, never serialized into any room JSON.

import type { Item, Member, Payer, Room as RoomJson, Share } from "../../shared/types";
import { DEMO_SEED_MEMBERS } from "./demo";
import {
  computePreview,
  computeSettlement,
  SplitMismatchError,
  type SplitInput,
  type SplitMember,
} from "./split";

const ROOM_MAX_MEMBERS = 30;
const ROOM_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredMember {
  id: string;
  name: string;
  claims: string[];
  done: boolean;
  paid: boolean;
  role: "host" | "member";
}

interface RoomState {
  code: string;
  revision: number;
  title: string;
  createdAt: string;
  payer: Payer;
  items: Item[];
  serviceCents: number;
  sstCents: number;
  roundingCents: number;
  totalCents: number;
  members: StoredMember[];
  settled: boolean;
  settlement: RoomJson["settlement"];
  tokens: Record<string, { memberId: string; role: "host" | "member" }>;
}

export class Room implements DurableObject {
  constructor(
    private readonly ctx: DurableObjectState,
    _env: unknown,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // POST /create?code=X[&seed=demo] — endpoint 2 (and 3): create the room in
    // this object. The code comes from the router, which owns idFromName(code).
    // seed=demo (endpoint 3) adds the judge-demo members on top of the body.
    if (request.method === "POST" && url.pathname === "/create") {
      const existing = await this.ctx.storage.get<RoomState>("state");
      if (existing) {
        return Response.json({ codeTaken: true });
      }
      const code = url.searchParams.get("code") ?? "";
      if (!/^[A-F0-9]{8}$/.test(code)) {
        return badRequest("Invalid room code.");
      }
      const body = (await request.json().catch(() => null)) as CreateRoomBody | null;
      if (!body) return badRequest("Send a JSON body.");
      const seed = url.searchParams.get("seed") === "demo" ? DEMO_SEED_MEMBERS : [];
      return this.createRoom(code, body, seed);
    }

    // POST /join — endpoint 5.
    if (request.method === "POST" && url.pathname === "/join") {
      const state = await this.requireState();
      if (!state) return notFound();
      const body = await request.json().catch(() => null);
      return this.join(state, body);
    }

    // POST /claim, /done, /settle and /paid — endpoints 6-9. All need a
    // Bearer token except settle which checks the host role itself.
    if (
      request.method === "POST"
      && (url.pathname === "/claim" || url.pathname === "/done"
        || url.pathname === "/settle" || url.pathname === "/paid")
    ) {
      const state = await this.requireState();
      if (!state) return notFound();
      const auth = this.authenticate(state, request);
      if (!auth) return unauthorized();
      if (url.pathname === "/claim") {
        const body = await request.json().catch(() => null);
        return this.claim(state, auth.memberId, body);
      }
      if (url.pathname === "/done") {
        const body = await request.json().catch(() => null);
        return this.setDone(state, auth.memberId, body);
      }
      if (url.pathname === "/settle") {
        return this.settle(state, auth);
      }
      const body = await request.json().catch(() => null);
      return this.setPaid(state, auth.memberId, body);
    }

    // GET /get?since=N — endpoint 4.
    if (request.method === "GET" && url.pathname === "/get") {
      const state = await this.requireState();
      if (!state) return notFound();
      const since = Number(url.searchParams.get("since"));
      if (Number.isInteger(since) && since === state.revision) {
        return Response.json({ unchanged: true, revision: state.revision });
      }
      return Response.json({ room: this.toRoomJson(state) });
    }

    return Response.json({ error: "Not found", code: "NOT_FOUND" }, { status: 404 });
  }

  // The Bearer token maps to a member; unknown tokens get 401 BAD_TOKEN.
  private authenticate(
    state: RoomState,
    request: Request,
  ): { memberId: string; role: "host" | "member" } | undefined {
    const header = request.headers.get("authorization") ?? "";
    const match = header.match(/^Bearer ([0-9a-f]{32})$/i);
    const token = match?.[1] ?? "";
    const entry = state.tokens[token];
    return entry ? { memberId: entry.memberId, role: entry.role } : undefined;
  }

  private async claim(state: RoomState, memberId: string, body: unknown): Promise<Response> {
    if (!body || typeof body !== "object") {
      return badRequest("Send a JSON body.");
    }
    if (typeof (body as { claimed?: unknown }).claimed !== "boolean") {
      return badRequest("claimed must be true or false.");
    }
    const claimed = (body as { claimed: boolean }).claimed;
    const itemId =
      typeof (body as { itemId?: unknown }).itemId === "string"
        ? (body as { itemId: string }).itemId
        : "";
    if (!state.items.some((item) => item.id === itemId)) {
      return badItem();
    }
    if (state.settled) {
      return conflict("ROOM_SETTLED", "This room is already settled.");
    }

    const member = state.members.find((m) => m.id === memberId);
    if (!member) return unauthorized();
    if (claimed) {
      if (!member.claims.includes(itemId)) {
        member.claims.push(itemId);
      }
    } else {
      member.claims = member.claims.filter((id) => id !== itemId);
    }
    // Claiming a dish means picking again: the member is no longer done.
    member.done = false;
    state.revision += 1;

    const room = await this.commit(state);
    return Response.json({ room }, { status: 200 });
  }

  private async setDone(state: RoomState, memberId: string, body: unknown): Promise<Response> {
    if (!body || typeof body !== "object") {
      return badRequest("Send a JSON body.");
    }
    if (typeof (body as { done?: unknown }).done !== "boolean") {
      return badRequest("done must be true or false.");
    }
    if (state.settled) {
      return conflict("ROOM_SETTLED", "This room is already settled.");
    }

    const member = state.members.find((m) => m.id === memberId);
    if (!member) return unauthorized();
    member.done = (body as { done: boolean }).done;
    state.revision += 1;

    const room = await this.commit(state);
    return Response.json({ room }, { status: 200 });
  }

  // Endpoint 8: settle — host only, every dish claimed (except even-split
  // rooms), then freeze the final shares. A split that does not add up
  // refuses with 500 SPLIT_MISMATCH and leaves the room unsettled.
  private async settle(
    state: RoomState,
    auth: { memberId: string; role: "host" | "member" },
  ): Promise<Response> {
    if (auth.role !== "host") {
      return Response.json(
        { error: "Only the host can settle this room.", code: "NOT_HOST" },
        { status: 403 },
      );
    }
    if (state.settled) {
      return conflict("ROOM_SETTLED", "This room is already settled.");
    }

    // Rule 7: every dish must be claimed. Even-split rooms have no dishes
    // and may settle immediately.
    const unclaimedItemIds = state.items
      .filter((item) => !state.members.some((m) => m.claims.includes(item.id)))
      .map((item) => item.id);
    if (unclaimedItemIds.length > 0) {
      return Response.json(
        {
          error: "Some dishes are still unclaimed.",
          code: "UNCLAIMED_ITEMS",
          itemIds: unclaimedItemIds,
        },
        { status: 409 },
      );
    }

    let shares: Share[];
    try {
      shares = computeSettlement(this.splitInput(state));
    } catch (error) {
      if (error instanceof SplitMismatchError) {
        return Response.json(
          {
            error: "The split does not add up to the bill total.",
            code: "SPLIT_MISMATCH",
          },
          { status: 500 },
        );
      }
      throw error;
    }

    state.settled = true;
    state.settlement = { shares, settledAt: new Date().toISOString() };
    state.revision += 1;

    const room = await this.commit(state);
    return Response.json({ room }, { status: 200 });
  }

  // Endpoint 9: a member (never the payer) marks themselves paid.
  private async setPaid(state: RoomState, memberId: string, body: unknown): Promise<Response> {
    if (!body || typeof body !== "object") {
      return badRequest("Send a JSON body.");
    }
    if (typeof (body as { paid?: unknown }).paid !== "boolean") {
      return badRequest("paid must be true or false.");
    }
    if (!state.settled) {
      return conflict("NOT_SETTLED", "This room is not settled yet.");
    }
    if (memberId === state.payer.memberId) {
      return Response.json(
        { error: "The payer cannot mark themselves paid.", code: "PAYER_CANNOT_PAY" },
        { status: 403 },
      );
    }

    const member = state.members.find((m) => m.id === memberId);
    if (!member) return unauthorized();
    member.paid = (body as { paid: boolean }).paid;
    state.revision += 1;

    const room = await this.commit(state);
    return Response.json({ room }, { status: 200 });
  }

  // Rooms expire 7 days after creation: delete everything.
  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }

  private async requireState(): Promise<RoomState | undefined> {
    const state = await this.ctx.storage.get<RoomState>("state");
    return state && state.code ? state : undefined;
  }

  private async createRoom(
    code: string,
    body: CreateRoomBody,
    seed: typeof DEMO_SEED_MEMBERS = [],
  ): Promise<Response> {
    const problem = validateCreateRoom(body);
    if (problem) return problem;

    // Trimmed at the door: store the trimmed title and payer name.
    const title = (body.title as string).trim();
    const payerName = (body.payerName as string).trim();

    const items: Item[] = (body.items as Array<{ name: string; cents: number }>).map(
      (item, index) => ({
        id: `i${index + 1}`,
        name: item.name,
        cents: item.cents,
      }),
    );

    const token = generateToken();
    const payerMember: StoredMember = {
      id: "m1",
      name: payerName,
      claims: [],
      done: false,
      paid: false,
      role: "host",
    };

    // Seeded demo members (endpoint 3) join after the payer, in order. They
    // never own tokens: only the caller plays "You", the payer and host.
    const seededMembers: StoredMember[] = seed.map((entry, index) => ({
      id: `m${index + 2}`,
      name: entry.name,
      claims: entry.claims.filter((id) => items.some((item) => item.id === id)),
      done: entry.done,
      paid: false,
      role: "member",
    }));

    const createdAt = new Date().toISOString();
    const state: RoomState = {
      code,
      revision: 1,
      title,
      createdAt,
      payer: {
        memberId: "m1",
        name: payerName,
        payNote: (body.payNote as string | undefined) ?? "",
        qrImage: (body.qrImage as string | undefined | null) ?? null,
      },
      items,
      serviceCents: body.serviceCents as number,
      sstCents: body.sstCents as number,
      roundingCents: body.roundingCents as number,
      totalCents: body.totalCents as number,
      members: [payerMember, ...seededMembers],
      settled: false,
      settlement: null,
      tokens: { [token]: { memberId: "m1", role: "host" } },
    };

    await this.ctx.storage.put("state", state);
    await this.ctx.storage.setAlarm(Date.parse(createdAt) + ROOM_TTL_MS);

    return Response.json(
      { code, token, memberId: "m1", room: this.toRoomJson(state) },
      { status: 201 },
    );
  }

  private async join(state: RoomState, body: unknown): Promise<Response> {
    const name =
      body && typeof (body as { name?: unknown }).name === "string"
        ? ((body as { name: string }).name).trim()
        : "";
    if (name.length < 1 || name.length > 40) {
      return badRequest("Pick a name of 1 to 40 characters.");
    }
    if (state.settled) {
      return conflict("ROOM_SETTLED", "This room is already settled.");
    }
    if (state.members.length >= ROOM_MAX_MEMBERS) {
      return conflict("ROOM_FULL", "This room is full (30 members).");
    }

    const lower = name.toLowerCase();
    if (state.members.some((member) => member.name.toLowerCase() === lower)) {
      return conflict("NAME_TAKEN", "That name is already taken.");
    }

    const memberId = `m${state.members.length + 1}`;
    const token = generateToken();
    state.members.push({
      id: memberId,
      name,
      claims: [],
      done: false,
      paid: false,
      role: "member",
    });
    state.tokens[token] = { memberId, role: "member" };
    state.revision += 1;

    const room = await this.commit(state);
    return Response.json({ token, memberId, room }, { status: 200 });
  }

  // Persist, bump nothing extra (revision already bumped), and return the
  // public room JSON with a live preview.
  private async commit(state: RoomState): Promise<RoomJson> {
    await this.ctx.storage.put("state", state);
    return this.toRoomJson(state);
  }

  // The shared SplitInput for preview and settlement.
  private splitInput(state: RoomState): SplitInput {
    return {
      items: state.items,
      members: state.members.map((member): SplitMember => ({
        id: member.id,
        name: member.name,
        claims: member.claims,
        done: member.done,
        paid: member.paid,
      })),
      serviceCents: state.serviceCents,
      sstCents: state.sstCents,
      roundingCents: state.roundingCents,
      totalCents: state.totalCents,
      payerId: state.payer.memberId,
    };
  }

  // The public room JSON: tokens are stripped, preview is computed live.
  private toRoomJson(state: RoomState): RoomJson {
    const members: Member[] = state.members.map((member) => ({
      id: member.id,
      name: member.name,
      claims: member.claims,
      done: member.done,
      paid: member.paid,
    }));

    const preview = computePreview(this.splitInput(state));

    const unclaimedItemIds = state.items
      .filter((item) => !state.members.some((m) => m.claims.includes(item.id)))
      .map((item) => item.id);

    return {
      code: state.code,
      revision: state.revision,
      title: state.title,
      createdAt: state.createdAt,
      payer: state.payer,
      items: state.items,
      serviceCents: state.serviceCents,
      sstCents: state.sstCents,
      roundingCents: state.roundingCents,
      totalCents: state.totalCents,
      members,
      unclaimedItemIds,
      preview,
      settled: state.settled,
      settlement: state.settlement,
    };
  }
}

interface CreateRoomBody {
  title?: unknown;
  payerName?: unknown;
  payNote?: unknown;
  qrImage?: unknown;
  items?: Array<{ name?: unknown; cents?: unknown }>;
  serviceCents?: unknown;
  sstCents?: unknown;
  roundingCents?: unknown;
  totalCents?: unknown;
}

const QR_MAX_BYTES = 200 * 1024;

function validateCreateRoom(body: CreateRoomBody): Response | undefined {
  // title and payerName are checked and stored trimmed.
  if (
    typeof body.title !== "string"
    || body.title.trim().length < 1
    || body.title.trim().length > 80
  ) {
    return badRequest("title must be 1 to 80 characters.");
  }
  if (
    typeof body.payerName !== "string"
    || body.payerName.trim().length < 1
    || body.payerName.trim().length > 40
  ) {
    return badRequest("payerName must be 1 to 40 characters.");
  }
  if (body.payNote !== undefined && typeof body.payNote !== "string") {
    return badRequest("payNote must be a string.");
  }
  if (body.payNote && body.payNote.length > 120) {
    return badRequest("payNote must be at most 120 characters.");
  }

  if (body.qrImage !== undefined && body.qrImage !== null) {
    if (typeof body.qrImage !== "string") {
      return badRequest("qrImage must be a data URL string.");
    }
    const match = body.qrImage.match(/^data:([^;,]+);base64,(.*)$/s);
    if (!match || !["image/png", "image/jpeg", "image/webp"].includes(match[1])) {
      return badRequest("qrImage must be a png, jpeg or webp data URL.");
    }
    // 4 base64 chars encode 3 bytes; the whole data URL counts against 200 KB.
    const decodedBytes = Math.floor((match[2].length * 3) / 4);
    if (body.qrImage.length > QR_MAX_BYTES || decodedBytes > QR_MAX_BYTES) {
      return new Response(
        JSON.stringify({ error: "qrImage must be under 200 KB.", code: "IMAGE_TOO_LARGE" }),
        { status: 413, headers: { "content-type": "application/json" } },
      );
    }
  }

  if (!Array.isArray(body.items) || body.items.length > 100) {
    return badRequest("items must be an array of at most 100 dishes.");
  }
  for (const item of body.items) {
    if (typeof item.name !== "string" || item.name.length < 1 || item.name.length > 60) {
      return badRequest("Each dish name must be 1 to 60 characters.");
    }
    if (!isNonNegativeInteger(item.cents)) {
      return badRequest("Each dish price must be a non-negative integer in sen.");
    }
  }

  for (const key of ["serviceCents", "sstCents", "totalCents"] as const) {
    if (!isNonNegativeInteger(body[key])) {
      return badRequest(`${key} must be a non-negative integer in sen.`);
    }
  }
  if (!isInteger(body.roundingCents)) {
    return badRequest("roundingCents must be an integer in sen (it may be negative).");
  }

  return undefined;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function generateToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function badRequest(message: string): Response {
  return Response.json(
    { error: message, code: "BAD_REQUEST" },
    { status: 400 },
  );
}

function conflict(code: string, message: string): Response {
  return Response.json({ error: message, code }, { status: 409 });
}

function badItem(): Response {
  return Response.json(
    { error: "That dish is not on this receipt.", code: "BAD_ITEM" },
    { status: 400 },
  );
}

function unauthorized(): Response {
  return Response.json(
    { error: "Send a valid Bearer token.", code: "BAD_TOKEN" },
    { status: 401 },
  );
}

function notFound(): Response {
  return Response.json(
    { error: "This room does not exist or has expired.", code: "ROOM_NOT_FOUND" },
    { status: 404 },
  );
}
