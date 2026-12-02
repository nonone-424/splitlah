// One switch per API function. false = return mock data without calling fetch.
// All endpoints are live since B3/B4: everything true (F3 requirement).
export const LIVE = {
  readReceipt: true,
  createRoom: true,
  createDemo: true,
  getRoom: true,
  joinRoom: true,
  claimItem: true,
  setDone: true,
  settleRoom: true,
  markPaid: true,
  health: true,
} as const;

export type LiveKey = keyof typeof LIVE;
