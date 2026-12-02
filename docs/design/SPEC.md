# SplitLah design spec (from screenshots of the previous live version)

Source: docs/design/*.png (desktop browser screenshots of the old app, mobile layout
centered at ~375px inside a gray page). Values measured from images; anything
uncertain is marked `TODO: verify`.

## Common styles

- Primary blue (headings, filled buttons, links): `#2545E0` (TODO: verify, could be #1D3FE0)
- Dark text (labels, list items): `#1F2937` (near-gray-800)
- Secondary gray text (subtitles, hints): `#6B7280` (gray-500)
- Red accent ("Required" tag): `#DC2626`
- App background: warm cream `#FFFDF0` (TODO: verify)
- Page background outside the phone column (desktop only): light gray `#F0EFEE`
- Card / input background: white `#FFFFFF`
- Light blue tint (highlight card "Bill total", "Awaiting transfer" box): `#E4E9FB`
- Font: system sans (looks like Inter / system-ui). Headings bold.
- Heading sizes: h1 ~28-32px bold; subtitle ~14px gray; labels ~14px semibold dark.
- Buttons: full width, height ~48px, border-radius ~10px (filled) / ~10px (outline),
  filled = primary blue with white text, outline = white bg, blue border ~1.5px, blue text.
- Inputs: full width, height ~44px, white bg, border ~1.5px gray `#D1D5DB`,
  border-radius ~8px.
- Screen padding: ~24px left/right. Top bar: back chevron left, centered title ~16px semibold.
- Motif: the brand shows a small blue receipt icon + wordmark; loading screen shows
  icon, "AA" in blue and tagline "Split the bill." (new version: use "SplitLah").

## 01-home.png

From top to bottom:
- Top bar: left = blue receipt icon + "Table Split" (blue, semibold, ~16px);
  right = link "Bill history" (blue, ~14px). No back button.
- H1: "Split the bill." two lines, blue, bold, ~34px. (New version wording may be
  "Split the bill, lah." — decide with team; keep old wording for now.)
- Illustration: receipt + teh tarik cup + satay (kopitiam style, yellow wash). In the
  new version this is a static image in web/public/.
- Button (filled): "Scan receipt" with camera icon
- Button (outline): "Upload a photo" with upload icon
- Text link (centered, blue, ~15px): "Enter manually"
- Text link (centered, blue, ~15px): "Join a table"
- NOTE (F0a): new version must also have a demo button "Try a demo table" (AGENTS.md
  requirement for judges). Place it after "Join a table" as a text link; exact style
  not in the old design — reuse the text-link style.

## 02-new-manual.png (manual bill, equal split)

- Top bar: back chevron, centered title "New bill".
- H1: "Enter a bill" (blue, bold, ~30px)
- Subtitle: "Split one total equally with your group." (gray ~15px)
- Label: "Description" (dark, semibold ~15px)
- Text input, white, rounded ~8px
- Label: "Total amount (RM)"
- Text input, white
- Bottom (pinned at bottom of screen): filled button "Continue"
- This page sends items: [] (SPLIT-RULES rule 9, equal split by headcount).

## 02b-payer.png (who paid)

- Top bar: back chevron, centered title "New bill".
- H1: "Who paid?" blue bold ~30px
- Subtitle: "Friends will transfer their share to you."
- Label row: "Your name" + red small text "Required" (~12px)
- Text input
- Label row: "Your phone number" + gray small text "Optional"
- Text input
- Checkbox row (checked): blue checkbox + "Include me in the split" (~14px dark)
- Section label: "Payment QR" (dark semibold)
- Dashed-border upload box, white bg, dashed light-blue border, radius ~8px,
  centered: upload icon (blue) + blue text "Upload payment QR" (~15px)
- Checkbox row (unchecked): "Remember payment details on this device"
- Bottom: filled button "Create room"
- API: qrImage optional data URL, max 200 KB (413 IMAGE_TOO_LARGE over that).

## 04-room-invite.png (host invite page)

- Top bar: back chevron, centered title "Room D8FE78E8" (code part semibold dark).
- H1: "Invite friends" blue bold ~30px
- Subtitle: "Scan to join Alex's table."
- Big blue card (radius ~12px, primary blue bg, white text, centered):
  - small text "Room code" (~14px)
  - huge code "D8FE78E8" bold ~36px white
  - white QR block (~150px) with QR image (npm `qrcode`)
- Under the card, centered gray ~13px: "1 joined · Alex"
- Filled button: "Share on WhatsApp"
- Outline button: "Copy room link"
- Below (from the old DOM, below the fold): outline button "My share of the bill",
  text link "View table progress"
- Invite link format: https://<domain>/room?code=<code>

## 04-room-host.png (table progress, host view)

- Top bar: back chevron, centered title "Room D8FE78E8".
- H1: room title, e.g. "Mamak dinner" blue bold ~30px
- Subtitle: "Equal split · 1 member" (gray; claim rooms show "Pick your dishes · N members")
- Section label: "Members" (dark semibold ~15px)
- Row: "Alex · Payer" left (dark, ~15px), right "RM 36.00" (dark semibold)
- Highlight card (light blue bg #E4E9FB, radius ~8px): left "Bill total" dark,
  right "RM 36.00" blue bold
- Small gray label: "Members · 1"
- Row: "Alex · Joined" (dark ~14px)
- Bottom: filled button "Invite more friends"
- Bottom: filled button "Settle bill" (in the old app it opens a confirm dialog
  "Settle this table?" listing each member's amount + "Confirm and settle" / "Cancel";
  keep this dialog)
- Claim-room additions (not in old screenshots; follow same styles):
  each item row = dish name + cents, a "I ate this" checkbox; claimed-by names under
  the dish in gray ~13px; unclaimed rows highlighted; member view has "Done picking"
  button; host sees who is done ("· Done" gray) and unclaimedItemIds list.

## 06-settle.png (bill summary)

- Top bar: back chevron, centered title "Room D8FE78E8".
- H1: "Bill summary" blue bold ~30px
- Subtitle: "Mamak dinner · Equal split" (room title + mode)
- Big blue card (primary blue, white text, radius ~12px, centered):
  small text "Table total" (~14px), "RM 36.00" bold ~34px
- Light blue card (radius ~12px, centered): small gray text "Awaiting transfer updates",
  "RM 0.00" blue bold ~22px, small gray "0 of 0 reported"
- Section label: "Who owes what" dark semibold
- Row: blue dot (~8px) + name "Alex" dark, small gray "· You paid",
  right "RM 36.00" dark semibold
  (member rows: name + gray "· RM x.xx" share; paid members show a green dot and
  "· Paid" — green not in screenshots, use #16A34A TODO: verify)
- Breakdown per member (settlement detail, not in old screenshots; use a small gray
  line under each row): "Food RM x.xx · Service RM x.xx · SST RM x.xx · Adjust RM x.xx"
  using settlement.shares fields (subtotalCents, serviceCents, sstCents, roundingCents,
  adjustCents, totalCents), all via formatRM.
- Filled button: "Done · Back to home"
- Outline button: "View saved bill"
- Outline button: "Reshare invite link"
- Member extra: payer.payNote shown as a gray info line; outline button "I have paid"
  (markPaid).

## 07-history.png (bill history)

- Top bar: back chevron, centered title "New bill" (old wording; new: "Bill history").
- H1: "Bill history" blue bold ~30px
- Subtitle: "Your bills saved on this device."
- Search input: white, radius ~8px, placeholder "Search name, date or room"
- Filter chips row, 4 chips radius ~8px: "All" (active = filled blue, white text,
  pressed), "Active", "Pending", "Done" (inactive = white bg, blue border, blue text)
- Bill rows (separated by ~1px light gray divider lines):
  - Title dark semibold ~16px, e.g. "Mamak dinner"
  - Gray ~13px: "12/1/2026 · Done" (status: Done / Pending / Active)
  - Gray ~13px: "My share RM 36.00"
  - Right side: "RM 36.00 ›" dark semibold, chevron gray
  - If not settled: blue link "Continue bill ›" (~14px)
- Empty state: gray centered text "No bills yet." (TODO: verify exact wording)
- Expired rooms (API 404): status text "Expired" in gray.
- Data: localStorage ts.room.* entries; newest first by createdAt.
