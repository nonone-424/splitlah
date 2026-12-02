// One async function per endpoint in docs/API.md. Field names and error codes
// must match the contract exactly. Types come from shared/types.ts.
import type {
  CreateRoomRequest,
  CreateRoomResponse,
  JoinResponse,
  PaidRequest,
  RoomResponse,
  RoomUnchangedResponse,
  ClaimRequest,
  DoneRequest,
  ReceiptResult,
} from "../../shared/types";
import { LIVE } from "./api-mode";
import { mockReceipt, mockRoom, mockPreview } from "./mock";

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";

// localStorage key per docs/API.md: ts.room.<code>
export type StoredRoom = { token: string; memberId: string; role: "host" | "member" };

export function saveSession(code: string, session: StoredRoom): void {
  try {
    localStorage.setItem(`ts.room.${code}`, JSON.stringify(session));
  } catch {
    // private mode: session is lost on reload, pages still work via URL
  }
}

export function loadSession(code: string): StoredRoom | null {
  try {
    const raw = localStorage.getItem(`ts.room.${code}`);
    return raw ? (JSON.parse(raw) as StoredRoom) : null;
  } catch {
    return null;
  }
}

export function listStoredRooms(): string[] {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith("ts.room."))
      .map((k) => k.slice("ts.room.".length));
  } catch {
    return [];
  }
}

function authHeaders(code: string): HeadersInit {
  const session = loadSession(code);
  return session
    ? { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` }
    : { "Content-Type": "application/json" };
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (body ?? {}) as { error?: string; code?: string };
    throw new ApiError(res.status, err.code ?? "UNKNOWN", err.error ?? "Something went wrong");
  }
  return body as T;
}

// Endpoint 1: POST /api/receipt
export async function readReceipt(imageDataUrl: string): Promise<ReceiptResult> {
  if (!LIVE.readReceipt) return mockReceipt;
  return request<ReceiptResult>("/api/receipt", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: imageDataUrl }),
  });
}

// Endpoint 2: POST /api/rooms
export async function createRoom(body: CreateRoomRequest): Promise<CreateRoomResponse> {
  if (!LIVE.createRoom) {
    const res: CreateRoomResponse = {
      code: mockRoom.code,
      token: "mock-token",
      memberId: "m1",
      room: { ...mockRoom, preview: mockPreview },
    };
    saveSession(res.code, { token: res.token, memberId: res.memberId, role: "host" });
    return res;
  }
  const res = await request<CreateRoomResponse>("/api/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  saveSession(res.code, { token: res.token, memberId: res.memberId, role: "host" });
  return res;
}

// Endpoint 3: POST /api/demo (judge walkthrough)
export async function createDemo(): Promise<CreateRoomResponse> {
  if (!LIVE.createDemo) {
    const res: CreateRoomResponse = {
      code: mockRoom.code,
      token: "mock-token",
      memberId: "m1",
      room: { ...mockRoom, preview: mockPreview },
    };
    saveSession(res.code, { token: res.token, memberId: res.memberId, role: "host" });
    return res;
  }
  const res = await request<CreateRoomResponse>("/api/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  saveSession(res.code, { token: res.token, memberId: res.memberId, role: "host" });
  return res;
}

// Endpoint 4: GET /api/rooms/{code}?since={revision}
// Returns RoomResponse, or an unchanged marker the caller must check.
export type GetRoomResult = RoomResponse | RoomUnchangedResponse;

export async function getRoom(code: string, since?: number): Promise<GetRoomResult> {
  if (!LIVE.getRoom) {
    if (since === mockRoom.revision) {
      return { unchanged: true, revision: mockRoom.revision };
    }
    return { room: { ...mockRoom, preview: mockPreview } };
  }
  const query = since === undefined ? "" : `?since=${since}`;
  return request<GetRoomResult>(`/api/rooms/${encodeURIComponent(code)}${query}`, {
    method: "GET",
    headers: authHeaders(code),
  });
}

// Endpoint 5: POST /api/rooms/{code}/join
export async function joinRoom(code: string, name: string): Promise<JoinResponse> {
  if (!LIVE.joinRoom) {
    const res: JoinResponse = {
      token: "mock-token",
      memberId: "m4",
      room: { ...mockRoom, preview: mockPreview },
    };
    saveSession(code, { token: res.token, memberId: res.memberId, role: "member" });
    return res;
  }
  const res = await request<JoinResponse>(`/api/rooms/${encodeURIComponent(code)}/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  saveSession(code, { token: res.token, memberId: res.memberId, role: "member" });
  return res;
}

// Endpoint 6: POST /api/rooms/{code}/claim
export async function claimItem(code: string, itemId: string, claimed: boolean): Promise<RoomResponse> {
  if (!LIVE.claimItem) {
    return { room: { ...mockRoom, preview: mockPreview } };
  }
  return request<RoomResponse>(`/api/rooms/${encodeURIComponent(code)}/claim`, {
    method: "POST",
    headers: authHeaders(code),
    body: JSON.stringify({ itemId, claimed } satisfies ClaimRequest),
  });
}

// Endpoint 7: POST /api/rooms/{code}/done
export async function setDone(code: string, done: boolean): Promise<RoomResponse> {
  if (!LIVE.setDone) {
    return { room: { ...mockRoom, preview: mockPreview } };
  }
  return request<RoomResponse>(`/api/rooms/${encodeURIComponent(code)}/done`, {
    method: "POST",
    headers: authHeaders(code),
    body: JSON.stringify({ done } satisfies DoneRequest),
  });
}

// Endpoint 8: POST /api/rooms/{code}/settle (host only)
export async function settleRoom(code: string): Promise<RoomResponse> {
  if (!LIVE.settleRoom) {
    return { room: { ...mockRoom, preview: mockPreview, settled: true } };
  }
  return request<RoomResponse>(`/api/rooms/${encodeURIComponent(code)}/settle`, {
    method: "POST",
    headers: authHeaders(code),
    body: JSON.stringify({}),
  });
}

// Endpoint 9: POST /api/rooms/{code}/paid (member, not the payer)
export async function markPaid(code: string, paid: boolean): Promise<RoomResponse> {
  if (!LIVE.markPaid) {
    return { room: { ...mockRoom, preview: mockPreview } };
  }
  return request<RoomResponse>(`/api/rooms/${encodeURIComponent(code)}/paid`, {
    method: "POST",
    headers: authHeaders(code),
    body: JSON.stringify({ paid } satisfies PaidRequest),
  });
}

// Endpoint 10: GET /api/health
export async function health(): Promise<boolean> {
  if (!LIVE.health) return true;
  const res = await fetch(`${BASE}/api/health`);
  return res.ok;
}
