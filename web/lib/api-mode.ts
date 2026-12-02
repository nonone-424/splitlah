// One switch per API function. false = return mock data without calling fetch.
// Flip to true as the backend endpoints go live (B3, B4).
export const LIVE = {
  readReceipt: false,
  createRoom: false,
  createDemo: false,
  getRoom: false,
  joinRoom: false,
  claimItem: false,
  setDone: false,
  settleRoom: false,
  markPaid: false,
  health: false,
} as const;

export type LiveKey = keyof typeof LIVE;
