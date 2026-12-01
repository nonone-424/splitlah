// Shared types for the API contract in docs/API.md.
// Type-only file: no runtime code, no imports. Frontend and backend both
// import these with "import type".

// Endpoints 1, 2 (body), 3 — one dish line read from a receipt.
export type Item = {
  id: string;
  name: string;
  cents: number;
};

// Rooms (endpoints 2–9) — one friend at the table and the dishes they claim.
export type Member = {
  id: string;
  name: string;
  claims: string[];
  done: boolean;
  paid: boolean;
};

// Rooms (endpoints 2–9), preview and settlement — what one member owes.
export type Share = {
  memberId: string;
  subtotalCents: number;
  serviceCents: number;
  sstCents: number;
  roundingCents: number;
  adjustCents: number;
  totalCents: number;
};

// Rooms, after settle (endpoint 8) — the final shares and when they were fixed.
export type Settlement = {
  shares: Share[];
  settledAt: string;
};

// Rooms (endpoints 2–9) — who paid the bill.
export type Payer = {
  memberId: string;
  name: string;
  payNote: string;
  qrImage: string | null;
};

// Endpoints 2, 3, 4, 5, 6, 7, 8, 9 — the room as returned in responses.
export type Room = {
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
  members: Member[];
  unclaimedItemIds: string[];
  preview: Share[];
  settled: boolean;
  settlement: Settlement | null;
};

// Every endpoint — error body: {"error": "...", "code": "..."}.
export type ApiError = {
  error: string;
  code: ErrorCode;
};

// All error codes in docs/API.md.
export type ErrorCode =
  | "BAD_REQUEST"
  | "BAD_TOKEN"
  | "ROOM_NOT_FOUND"
  | "NOT_FOUND"
  | "BAD_IMAGE"
  | "IMAGE_TOO_LARGE"
  | "NO_ITEMS"
  | "RATE_LIMITED"
  | "AI_FAILED"
  | "AI_NOT_CONFIGURED"
  | "NAME_TAKEN"
  | "ROOM_FULL"
  | "ROOM_SETTLED"
  | "BAD_ITEM"
  | "NOT_HOST"
  | "UNCLAIMED_ITEMS"
  | "NOT_SETTLED"
  | "PAYER_CANNOT_PAY"
  | "SPLIT_MISMATCH";

// Endpoint 1 — the parsed receipt.
export type ReceiptResult = {
  items: Array<{ name: string; cents: number }>;
  serviceCents: number;
  sstCents: number;
  roundingCents: number;
  totalCents: number | null;
  source: "ai";
};

// Endpoint 2 — create a room (caller becomes host, payer m1).
export type CreateRoomRequest = {
  title: string;
  payerName: string;
  payNote?: string;
  qrImage?: string;
  items: Array<{ name: string; cents: number }>;
  serviceCents: number;
  sstCents: number;
  roundingCents: number;
  totalCents: number;
};

// Endpoints 2, 3 — room created (201).
export type CreateRoomResponse = {
  code: string;
  token: string;
  memberId: string;
  room: Room;
};

// Endpoint 5 — join a room with a name (1–40 characters).
export type JoinRequest = {
  name: string;
};

// Endpoint 5 — joined (200).
export type JoinResponse = {
  token: string;
  memberId: string;
  room: Room;
};

// Endpoint 6 — claim or unclaim a dish.
export type ClaimRequest = {
  itemId: string;
  claimed: boolean;
};

// Endpoint 7 — mark yourself done choosing.
export type DoneRequest = {
  done: boolean;
};

// Endpoint 9 — mark yourself as having paid.
export type PaidRequest = {
  paid: boolean;
};

// Endpoints 2, 3, 5, 6, 7, 8, 9 — a room response with the full room.
export type RoomResponse = {
  room: Room;
};

// Endpoint 4 — nothing changed since the requested revision.
export type RoomUnchangedResponse = {
  unchanged: true;
  revision: number;
};

// Frontend localStorage: key ts.room.<code>, set by create, demo and join.
export type StoredRoomToken = {
  token: string;
  memberId: string;
  role: "host" | "member";
};
