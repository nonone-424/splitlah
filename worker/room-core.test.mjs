import { test } from "node:test";
import assert from "node:assert/strict";
import { applyRoomAction } from "./room-core.mjs";

const QR = "data:image/png;base64,AAAA";
const QR2 = "data:image/jpeg;base64,BBBB";

function bill(overrides = {}) {
  return {
    roomCode: "ABCDEF01",
    mode: "dishes",
    title: "Dinner",
    createdAt: 1700000000000,
    receiptTotalCents: 1000,
    serviceCents: 0,
    sstCents: 0,
    roundingCents: 0,
    payer: { memberId: "m1", name: "Lin", phone: "0123456789", qrDataUrl: QR },
    items: [{ id: "i1", name: "Nasi Lemak", cents: 1000 }],
    members: [
      { id: "m1", name: "Lin", colour: "#ff0000", claims: ["i1"] },
      { id: "m2", name: "Sam", colour: "#00ff00", claims: [] },
    ],
    ...overrides,
  };
}

function publishExisting(room, overrides = {}) {
  return applyRoomAction(room, {
    code: "ABCDEF01",
    action: "publish",
    token: "owner-token",
    callerId: "caller-owner",
    data: { bill: bill(overrides) },
  });
}

test("republish with a new qrDataUrl updates the payer QR and bumps the revision", () => {
  const first = applyRoomAction(undefined, {
    code: "ABCDEF01", action: "publish", token: "owner-token", callerId: "caller-owner",
    data: { bill: bill() },
  });
  assert.equal(first.changed, true);
  assert.equal(first.room.revision, 1);

  const second = publishExisting(first.room, {
    payer: { memberId: "m1", name: "Lin", phone: "0123456789", qrDataUrl: QR2 },
  });
  assert.equal(second.changed, true);
  assert.equal(second.room.revision, 2);
  assert.equal(second.room.bill.payer.qrDataUrl, QR2);
  assert.equal(second.response.revision, 2);
  assert.equal(second.response.invite, first.room.invite);
});

test("republish cannot overwrite members or items", () => {
  const first = applyRoomAction(undefined, {
    code: "ABCDEF01", action: "publish", token: "owner-token", callerId: "caller-owner",
    data: { bill: bill() },
  });
  const second = publishExisting(first.room, {
    payer: { memberId: "m9", name: "Hacker", phone: "000", qrDataUrl: QR },
    items: [{ id: "x1", name: "Fake", cents: 999999 }],
    members: [{ id: "m9", name: "Hacker", colour: "#ffffff", claims: ["x1"] }],
  });
  assert.deepEqual(second.room.bill.items, [{ id: "i1", name: "Nasi Lemak", cents: 1000 }]);
  assert.deepEqual(second.room.bill.members.map(m => m.id), ["m1", "m2"]);
  assert.equal(second.room.bill.payer.memberId, "m1");
  assert.equal(second.room.bill.payer.name, "Hacker");
  assert.equal(second.room.bill.payer.phone, "000");
  assert.equal(second.room.bill.payer.qrDataUrl, QR);
});

test("republish with a different token is rejected with 409", () => {
  const first = applyRoomAction(undefined, {
    code: "ABCDEF01", action: "publish", token: "owner-token", callerId: "caller-owner",
    data: { bill: bill() },
  });
  assert.throws(
    () => applyRoomAction(first.room, {
      code: "ABCDEF01", action: "publish", token: "other-token", callerId: "caller-other",
      data: { bill: bill() },
    }),
    error => error.status === 409,
  );
});

test("republish with an invalid qrDataUrl fails with 400", () => {
  const first = applyRoomAction(undefined, {
    code: "ABCDEF01", action: "publish", token: "owner-token", callerId: "caller-owner",
    data: { bill: bill() },
  });
  for (const bad of ["https://example.com/qr.png", "data:text/html;base64,AAAA", "x".repeat(3500001)]) {
    assert.throws(
      () => publishExisting(first.room, {
        payer: { memberId: "m1", name: "Lin", phone: "0123456789", qrDataUrl: bad },
      }),
      error => error.status === 400 && error.message === "Invalid payer details",
    );
  }
  assert.throws(
    () => publishExisting(first.room, { payer: { memberId: "m1", name: "  ", phone: "0123456789", qrDataUrl: QR } }),
    error => error.status === 400,
  );
  assert.throws(
    () => publishExisting(first.room, { payer: { memberId: "m1", name: "Lin", phone: "x".repeat(31), qrDataUrl: QR } }),
    error => error.status === 400,
  );
});

test("republish with identical payer details leaves the revision unchanged", () => {
  const first = applyRoomAction(undefined, {
    code: "ABCDEF01", action: "publish", token: "owner-token", callerId: "caller-owner",
    data: { bill: bill() },
  });
  const second = publishExisting(first.room);
  assert.equal(second.changed, false);
  assert.equal(second.room.revision, 1);
  assert.equal(second.response.revision, 1);
});

test("republish is a no-op once the table has settled", () => {
  const first = applyRoomAction(undefined, {
    code: "ABCDEF01", action: "publish", token: "owner-token", callerId: "caller-owner",
    data: { bill: bill() },
  });
  first.room.bill.settled = true;
  const settledBill = JSON.parse(JSON.stringify(first.room.bill));
  const second = publishExisting(first.room, {
    payer: { memberId: "m1", name: "Lin", phone: "0123456789", qrDataUrl: QR2 },
  });
  assert.equal(second.changed, false);
  assert.deepEqual(second.room.bill, settledBill);
});
