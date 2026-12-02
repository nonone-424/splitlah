# Table Split (SplitLah)

Split the bill with friends from one receipt photo. Built with ILMUcode.

- Live app: https://splitlah.a215445.workers.dev
- Photograph a receipt, the dishes are read by AI (ilmu-glm-5.3-flash), friends join the
  room and claim what they ate, and the app works out what each person owes — service
  charge and SST split in proportion, integer sen only.
- Rooms live in a Cloudflare Durable Object (SQLite). The receipt reader runs in the
  Worker; the API key is a Worker secret and never reaches the client.
- iOS shell: Capacitor project in `ios/` (loads the live URL).
- Based on our earlier prototype (before 1 Dec).
