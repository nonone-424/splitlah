/**
 * Global language state and dictionaries. English is the source of truth;
 * Bahasa Melayu is the only other supported language. The choice persists in
 * its own localStorage key and applies instantly — every translated surface
 * subscribes via useLang, and a window event updates anything reading
 * t() outside React.
 */
import { useEffect, useState } from "react";

export type Lang = "en" | "ms";
const LANG_KEY = "tablesplit.lang";
let current: Lang = "en";

try { current = localStorage.getItem(LANG_KEY) === "ms" ? "ms" : "en"; } catch {}

function persist(lang: Lang) {
  current = lang;
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
  window.dispatchEvent(new CustomEvent("tablesplit-lang", { detail: lang }));
}

export const getLang = () => current;

export function setLang(lang: Lang) {
  if (lang === current) return;
  persist(lang);
}

/** React hook: re-renders the component whenever the language changes. */
export function useLang(): Lang {
  const [lang, setLangState] = useState<Lang>(current);
  useEffect(() => {
    const onChange = (event: Event) => setLangState((event as CustomEvent).detail as Lang);
    window.addEventListener("tablesplit-lang", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener("tablesplit-lang", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);
  return lang;
}

type Dict = Record<string, string>;
const en: Dict = {};
const ms: Dict = {};
/** Registers a string in both languages. Returns the key. */
function add(key: string, english: string, malay: string) {
  en[key] = english;
  ms[key] = malay;
  return key;
}

/** Translate by key. Unknown keys fall back to their English text. */
export function t(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const text = (lang === "ms" ? ms[key] : undefined) ?? en[key] ?? key;
  if (typeof text !== "string") {
    // Never crash a page over a missing key: fall back to the key itself
    // (or an empty string when vars are involved) and log once for detection.
    console.error("[i18n] missing translation key:", JSON.stringify(key));
    return vars ? "" : String(key ?? "");
  }
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ""));
}

/** Pick between singular and plural variants. */
export function plural(lang: Lang, count: number, keySingular: string, keyPlural: string, vars?: Record<string, string | number>) {
  return t(lang, count === 1 ? keySingular : keyPlural, { n: count, ...vars });
}

// ---------- Home ----------
export const K: Record<string, string> = {
  homeHistory: add("home.history", "Bill history", "Sejarah bil"),
  continueBill: add("home.continue", "Continue bill", "Sambung bil"),
  openTable: add("home.openTable", "Open table", "Meja dibuka"),
  pickingDishes: add("home.picking", "Picking dishes", "Memilih juadah"),
  transfers: add("home.transfers", "Transfers", "Pindahan"),
  scanReceipt: add("home.scan", "Scan receipt", "Imbas resit"),
  uploadPhoto: add("home.upload", "Upload a photo", "Muat naik foto"),
  enterManually: add("home.manual", "Enter manually", "Masuk secara manual"),
  joinTable: add("home.join", "Join a table", "Sertai meja"),
  receiptSelected: add("home.receiptSelected", "Receipt selected — reading the lines next.", "Resit dipilih — baris akan dibaca seterusnya."),
  receiptSelectedApp: add("home.receiptSelectedApp", "Receipt selected — reading the lines next.", "Resit dipilih — baris akan dibaca seterusnya."),
  readReceipt: add("home.readReceipt", "Read this receipt", "Baca resit ini"),
  chooseImage: add("home.chooseImage", "Choose a receipt image to continue.", "Pilih imej resit untuk teruskan."),
  emptyImage: add("home.emptyImage", "This image is empty. Please choose another photo.", "Imej ini kosong. Sila pilih foto lain."),
  cameraError: add("home.cameraError", "Couldn't open the camera. Allow camera access and try again.", "Kamera tidak dapat dibuka. Benarkan akses kamera dan cuba lagi."),
  photoUnreadable: add("home.photoUnreadable", "That photo could not be read. Try another one.", "Foto itu tidak dapat dibaca. Cuba yang lain."),
  joinPanelTitle: add("home.joinPanelTitle", "Join a table", "Sertai meja"),
  joinPanelDesc: add("home.joinPanelDesc", "Join a friend's bill using their invitation link.", "Sertai bil rakan anda melalui pautan jemputan mereka."),
  invitationLink: add("home.invitationLink", "Invitation link", "Pautan jemputan"),
  joinTableBtn: add("home.joinTableBtn", "Join table", "Sertai meja"),
  scanInviteQr: add("home.scanInviteQr", "Scan invitation QR", "Imbas QR jemputan"),
  joinInvalid: add("home.joinInvalid", "That doesn't look like a SplitLah invite link. Check the link and try again.", "Nampaknya ini bukan pautan jemputan SplitLah. Semak pautan dan cuba lagi."),
  joinQrFail: add("home.joinQrFail", "Couldn't read that QR. Try again or paste the link.", "QR itu tidak dapat dibaca. Cuba lagi atau tampal pautan."),
  closeJoin: add("home.closeJoin", "Close join table", "Tutup sertai meja"),
  language: add("home.language", "Language", "Bahasa"),
  english: add("home.english", "English", "English"),
  malay: add("home.malay", "Bahasa Melayu", "Bahasa Melayu"),
};

// ---------- BillHeader (shared nav) ----------
K.historyNav = add("nav.history", "Bill history", "Sejarah bil");
K.backHome = add("nav.back", "Back to home", "Kembali ke utama");

// ---------- History ----------
K.noBillsYet = add("history.noBills", "No bills yet", "Tiada bil lagi");
K.noBillsHint = add("history.noBillsHint", "Scan a receipt or join a friend's table to get started.", "Imbas resit atau sertai meja rakan untuk bermula.");
K.noMatching = add("history.noMatching", "No matching bills", "Tiada bil sepadan");
K.noMatchingHint = add("history.noMatchingHint", "No records match the current search and filters.", "Tiada rekod sepadan dengan carian dan penapis semasa.");
K.searchPlaceholder = add("history.search", "Search name, date or room", "Cari nama, tarikh atau meja");
K.filters = add("history.filters", "Filters", "Penapis");
K.clearFilters = add("history.clearFilters", "Clear filters", "Kosongkan penapis");
K.resetSearch = add("history.resetSearch", "Reset search too", "Set semula carian juga");
K.year = add("history.year", "Year", "Tahun");
K.month = add("history.month", "Month", "Bulan");
K.paidBy = add("history.paidBy", "Paid by", "Dibayar oleh");
K.allYears = add("history.allYears", "All years", "Semua tahun");
K.allMonths = add("history.allMonths", "All months", "Semua bulan");
K.allPayers = add("history.allPayers", "All payers", "Semua pembayar");
K.edit = add("history.edit", "Edit", "Sunting");
K.done = add("history.done", "Done", "Selesai");
K.statusDone = add("history.statusDone", "Done", "Selesai");
K.statusPending = add("history.statusPending", "Pending", "Menunggu");
K.statusActive = add("history.statusActive", "Active", "Aktif");
K.deleteN = add("history.deleteN", "Delete ({n})", "Buang ({n})");
K.deleteSelected = add("history.deleteSelected", "Delete selected bills?", "Buang bil terpilih?");
K.deleteOnlyDevice = add("history.deleteOnlyDevice", "These records will be removed from this device only.", "Rekod ini akan dibuang daripada peranti ini sahaja.");
K.deleteUnfinished = add("history.deleteUnfinished", "This bill is unfinished. Removing it here does not settle it or delete the shared room.", "Bil ini belum selesai. Membuangnya di sini tidak melunaskannya atau membuang kongsi meja.");
K.cancel = add("history.cancel", "Cancel", "Batal");
K.delete = add("history.delete", "Delete", "Buang");
K.deletedOne = add("history.deletedOne", "Deleted 1 record.", "1 rekod dibuang.");
K.deletedN = add("history.deletedN", "Deleted {n} records.", "{n} rekod dibuang.");
K.unfinishedStays = add("history.unfinishedStays", "The unfinished record(s) stay unfinished on the server for everyone else.", "Rekod yang belum selesai kekal belum selesai pada pelayan untuk orang lain.");
K.nothingDeleted = add("history.nothingDeleted", "Nothing was deleted on this device. Try again.", "Tiada yang dibuang pada peranti ini. Cuba lagi.");
K.manageHint = add("history.manageHint", "Tick bills to remove their records from this device. Deleting here does not settle or change anything for other people.", "Tanda bil untuk membuang rekodnya daripada peranti ini. Pembuangan di sini tidak melunaskan atau mengubah apa-apa untuk orang lain.");
K.selectAria = add("history.selectAria", "Select {title}", "Pilih {title}");
K.myShare = add("history.myShare", "My share", "Bahagian saya");
K.continueHint = add("history.continueHint", "Continue bill ›", "Sambung bil ›");
K.paidByLine = add("history.paidByLine", "Paid by {name}", "Dibayar oleh {name}");
K.filtersHint = add("history.filtersHint", "Tick bills to remove their records from this device.", "Tanda bil untuk membuang rekodnya daripada peranti ini.");
K.monthNames = add("history.months", "January,February,March,April,May,June,July,August,September,October,November,December", "Januari,Februari,Mac,April,Mei,Jun,Julai,Ogos,September,Oktober,November,Disember");
K.monthShort = add("history.monthShort", "Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec", "Jan,Feb,Mac,Apr,Mei,Jun,Jul,Ogo,Sep,Okt,Nov,Dis");
K.all = add("history.all", "All", "Semua");

// ---------- New bill flow: manual ----------
K.newBill = add("new.newBill", "New bill", "Bil baru");
K.enterAmount = add("new.enterAmount", "Enter the bill total", "Masukkan jumlah bil");
K.next = add("new.next", "Next", "Seterusnya");
K.amountPlaceholder = add("new.amount", "Bill amount", "Jumlah bil");
K.description = add("new.description", "What was it for?", "Untuk apa?");
K.backToBillAmount = add("new.backToAmount", "Back to bill amount", "Kembali ke jumlah bil");
K.invalidAmount = add("new.invalidAmount", "Enter a valid amount.", "Masukkan jumlah yang sah.");

// review (receipt check)
K.reviewTitle = add("review.title", "Check the bill", "Semak bil");
K.reviewNav = add("review.nav", "New bill", "Bil baru");
K.readingReceipt = add("review.reading", "Reading your receipt…", "Membaca resit anda…");
K.readByAi = add("review.readByAi", "Read by AI — please check each line against your receipt.", "Dibaca oleh AI — sila semak setiap baris dengan resit anda.");
K.readOnPhone = add("review.readOnPhone", "Read on your phone because online scanning wasn't available. Check each line against your receipt.", "Dibaca pada telefon anda kerana imbasan dalam talian tidak tersedia. Sila semak setiap baris dengan resit anda.");
K.sampleReceipt = add("review.sample", "Sample receipt — take a photo to read a real one.", "Resit contoh — ambil foto untuk membaca resit sebenar.");
K.scanAgain = add("review.scanAgain", "Scan again", "Imbas semula");
K.scanAgainReplace = add("review.scanAgainReplace", "Scan again (replace items)", "Imbas semula (ganti juadah)");
K.retake = add("review.retake", "Retake photo", "Ambil foto semula");
K.addItem = add("review.addItem", "Add item", "Tambah item");
K.itemName = add("review.itemName", "Item name", "Nama juadah");
K.quantity = add("review.quantity", "Qty", "Kuantiti");
K.price = add("review.price", "Price", "Harga");
K.save = add("review.save", "Save", "Simpan");
K.serviceCharge = add("review.service", "Service charge", "Caj perkhidmatan");
K.sst = add("review.sst", "SST", "SST");
K.receiptTotal = add("review.receiptTotal", "Receipt total", "Jumlah resit");
K.continueReview = add("review.continue", "Continue", "Teruskan");
K.remove = add("review.remove", "Remove", "Buang");
K.checkItems = add("review.checkItems", "Please check each item and the totals.", "Sila semak setiap juadah dan jumlah.");

// payer
K.whoPaid = add("payer.whoPaid", "Who paid?", "Siapa yang bayar?");
K.payerDesc = add("payer.desc", "Friends will transfer their share to you.", "Rakan akan memindahkan bahagian mereka kepada anda.");
K.yourName = add("payer.yourName", "Your name", "Nama anda");
K.required = add("payer.required", "Required", "Wajib");
K.optional = add("payer.optional", "Optional", "Pilihan");
K.phone = add("payer.phone", "Your phone number", "Nombor telefon anda");
K.includeMe = add("payer.includeMe", "Include me in the split", "Masukkan saya dalam pembahagian");
K.paymentQr = add("payer.paymentQr", "Payment QR", "QR pembayaran");
K.uploadQr = add("payer.uploadQr", "Upload payment QR", "Muat naik QR pembayaran");
K.replaceQr = add("payer.replaceQr", "Replace payment QR", "Ganti QR pembayaran");
K.createRoom = add("payer.createRoom", "Create room", "Cipta meja");
K.creatingRoom = add("payer.creating", "Creating room…", "Mencipta meja…");
K.enterName = add("payer.enterName", "Enter your name.", "Masukkan nama anda.");
K.enterValidPhone = add("payer.enterValidPhone", "Enter a valid phone number.", "Masukkan nombor telefon yang sah.");
K.qrUnreadable = add("payer.qrUnreadable", "That QR image could not be read. Try another photo.", "Imej QR itu tidak dapat dibaca. Cuba foto lain.");
K.qrNotImage = add("payer.qrNotImage", "Choose a valid image of your payment QR.", "Pilih imej QR pembayaran yang sah.");
K.qrTooLarge = add("payer.qrTooLarge", "That QR photo is too large even after compression. Crop it closer to the code and try again.", "Foto QR terlalu besar walaupun selepas dimampatkan. Potong lebih hampir kepada kod dan cuba lagi.");
K.qrQuota = add("payer.qrQuota", "The payment QR is too large for this device to keep. Crop it closer to the code and try again.", "QR pembayaran terlalu besar untuk disimpan peranti ini. Potong lebih hampir kepada kod dan cuba lagi.");
K.startBillFirst = add("payer.startBillFirst", "Start a bill first.", "Mula bil dahulu.");
K.selectedQr = add("payer.selectedQr", "Selected payment QR", "QR pembayaran dipilih");

// ---------- Invite ----------
K.inviteNav = add("invite.nav", "Invite friends", "Jemput rakan");
K.inviteTitle = add("invite.title", "Invite friends", "Jemput rakan");
K.inviteScanToJoin = add("invite.scanToJoin", "Scan to join {payer}’s table.", "Imbas untuk sertai meja {payer}.");
K.roomCode = add("invite.roomCode", "Room code", "Kod meja");
K.inviteLabel = add("invite.ariaLabel", "Room invitation", "Jemputan meja");
K.scanToJoinAlt = add("invite.qrAlt", "Scan to join room {code}", "Imbas untuk sertai meja {code}");
K.joinedCount = add("invite.joined", "{n} joined", "{n} menyertai");
K.shareWhatsapp = add("invite.share", "Share on WhatsApp", "Kongsi di WhatsApp");
K.copyRoomLink = add("invite.copy", "Copy room link", "Salin pautan meja");
K.myShareOfBill = add("invite.myShare", "Select what you had", "Pilih apa yang anda makan");
K.viewTableProgress = add("invite.viewProgress", "View table progress", "Lihat perkembangan meja");
K.retryInvite = add("invite.retry", "Retry invitation", "Cuba jemputan semula");
K.preparingInvite = add("invite.preparing", "Preparing your invitation…", "Menyediakan jemputan anda…");
K.inviteFailed = add("invite.failed", "Couldn't create the invite. Check your internet and try again.", "Jemputan tidak dapat dicipta. Semak internet anda dan cuba lagi.");
K.qrLost = add("invite.qrLost", "Your payment QR could not be shared with the room. Members will see your phone number instead.", "QR pembayaran anda tidak dapat dikongsi dengan meja. Ahli akan melihat nombor telefon anda sebagai gantinya.");
K.linkCopied = add("invite.linkCopied", "Room link copied", "Pautan meja disalin");
K.copyHint = add("invite.copyHint", "Select the room link to copy it.", "Pilih pautan meja untuk menyalinnya.");
K.inviteMessage = add("invite.message", "Join my SplitLah room: {link}", "Sertai meja SplitLah saya: {link}");
K.copiedPaste = add("invite.copiedPaste", "Link copied — paste it in WhatsApp", "Pautan disalin — tampal dalam WhatsApp");

// ---------- Join table ----------
K.joinTitle = add("join.title", "Join the table", "Sertai meja");
K.joinDesc = add("join.desc", "{payer} invited you to split a bill.", "{payer} menjemput anda untuk membahagi bil.");
K.alreadyThere = add("join.already", "You are already at this table.", "Anda sudah berada di meja ini.");
K.closedTable = add("join.closed", "This table is closed or unavailable on this device.", "Meja ini telah ditutup atau tidak tersedia pada peranti ini.");
K.openInApp = add("join.openInApp", "Open in SplitLah", "Buka dalam SplitLah");
K.joinNameLabel = add("join.nameLabel", "Your name", "Nama anda");
K.yourColour = add("join.colourLabel", "Your colour", "Warna anda");
K.joinSubmit = add("join.submit", "Join table", "Sertai meja");
K.enterNameToJoin = add("join.enterName", "Enter your name to join the table.", "Masukkan nama anda untuk menyertai meja.");
K.joinFailed = add("join.failed", "Couldn't join. Check your internet and try again.", "Tidak dapat menyertai. Semak internet anda dan cuba lagi.");
K.colourBlue = add("join.colour.blue", "Blue", "Biru");
K.colourRust = add("join.colour.rust", "Rust", "Riduan");
K.colourTeal = add("join.colour.teal", "Teal", "Toska");
K.colourPurple = add("join.colour.purple", "Purple", "Ungu");
K.colourOchre = add("join.colour.ochre", "Ochre", "Okra");

// ---------- Pick dishes ----------
K.dishesNav = add("dishes.nav", "Pick your dishes", "Pilih juadah anda");
K.dishesTitle = add("dishes.title", "Pick your dishes", "Pilih juadah anda");
K.dishesDesc = add("dishes.desc", "Tap everything you ate or shared.", "Sentuh semua yang anda makan atau kongsi.");
K.claimedOf = add("dishes.claimedOf", "{n} of {total} claimed", "{n} daripada {total} dipilih");
K.joinFirst = add("dishes.joinFirst", "Join the table first so your friends know who you are.", "Sertai meja dahulu agar rakan anda tahu siapa anda.");
K.joinTheTableBtn = add("dishes.joinBtn", "Join the table", "Sertai meja");
K.backToJoin = add("dishes.backJoin", "Back to join", "Kembali ke sertai");
K.untitledTable = add("dishes.untitled", "{payer}’s table", "Meja {payer}");
K.settleTable = add("dishes.settleTable", "Settle the table", "Lunaskan meja");
K.finishPicking = add("dishes.finishPicking", "Done picking", "Selesai memilih");
K.editSelections = add("dishes.editSelections", "Edit selections", "Sunting pilihan");
K.waitingSettle = add("dishes.waiting", "Waiting for {payer} to settle the bill", "Menunggu {payer} melunaskan bil");
K.finishReady = add("dishes.finishReady", "Finish picking when you're ready", "Selesaikan pemilihan apabila sedia");
K.allClaimedMsg = add("dishes.allClaimed", "All dishes are claimed.", "Semua juadah telah dipilih.");
K.dishesDishNeedOwner = add("dishes.dishNeedOwner", "{n} dish hasn't been picked yet.", "{n} juadah masih belum dipilih.");
K.dishesDishesNeedOwner = add("dishes.dishesNeedOwner", "{n} dishes haven't been picked yet.", "{n} juadah masih belum dipilih.");
K.seeMyShare = add("dishes.seeMyShare", "See my share · {amount}", "Lihat bahagian saya · {amount}");
K.backHomeLink = add("dishes.backHome", "Back to home", "Kembali ke utama");
K.leaveTable = add("dishes.leave", "Leave table", "Tinggalkan meja");
K.leaveConfirm = add("dishes.leaveConfirm", "Leave this table? Your dishes will go back to unclaimed.", "Tinggalkan meja ini? Juadah anda akan kembali kepada belum dipilih.");
K.claimFail = add("dishes.claimFail", "Couldn't save that. Check your internet and tap again.", "Tidak dapat disimpan. Semak internet anda dan sentuh semula.");
K.readyFail = add("dishes.readyFail", "Couldn't save that. Check your internet and try again.", "Tidak dapat disimpan. Semak internet anda dan cuba lagi.");
K.leaveFail = add("dishes.leaveFail", "Couldn't leave the table. Try again.", "Tidak dapat meninggalkan meja. Cuba lagi.");
K.noDishes = add("dishes.none", "No dishes yet.", "Tiada juadah lagi.");
K.notClaimedYet = add("dishes.notClaimed", "You haven't claimed any dishes yet.", "Anda belum memilih sebarang juadah.");
K.allClaimedShort = add("dishes.allClaimedShort", "All dishes have been claimed.", "Semua juadah telah dipilih.");
K.you = add("dishes.you", "You", "Anda");
K.youAnd = add("dishes.youAnd", "You + {names}", "Anda + {names}");
K.unclaimed = add("dishes.unclaimed", "Unclaimed", "Belum dipilih");
K.selectAll = add("dishes.selectAll", "Select all", "Pilih semua");
K.deselectAll = add("dishes.deselectAll", "Deselect all", "Nyahpilih semua");

// ---------- Table (payer progress) ----------
K.tableNav = add("table.nav", "Table progress", "Perkembangan meja");
K.settleTitle = add("table.settleTitle", "Settle this table?", "Lunaskan meja ini?");
K.settleConfirmBtn = add("table.confirm", "Confirm and settle", "Sahkan dan lunaskan");
K.settleUnclaimedOne = add("table.settleUnclaimedOne", "1 unpicked dish ({amount}) is not claimed by anyone. You will cover it.", "1 juadah belum dipilih ({amount}) tidak dipilih sesiapa. Anda akan menanggungnya.");
K.settleUnclaimedMany = add("table.settleUnclaimedMany", "{n} unpicked dishes ({amount}) are not claimed by anyone. You will cover them.", "{n} juadah belum dipilih ({amount}) tidak dipilih sesiapa. Anda akan menanggungnya.");
K.payerCovers = add("table.payerCovers", "Covered by the payer", "Ditanggung oleh pembayar");
K.settleReturn = add("table.settleReturn", "To split them instead, go back and let members pick their dishes.", "Untuk membahagi, kembali dan biar ahli memilih juadah mereka.");
K.settleUnfinished = add("table.unfinished", "{n} member(s) are still picking.", "{n} ahli masih memilih.");
K.settle = add("table.settle", "Settle", "Lunas");
K.removeMember = add("table.removeMember", "Remove this person? Their dishes will go back to unclaimed.", "Buang orang ini? Juadahnya akan kembali kepada belum dipilih.");
K.removeBtn = add("table.remove", "Remove", "Buang");

// ---------- Pay / share ----------
K.payTitle = add("pay.title", "Pay {payer}", "Bayar {payer}");
K.payAmount = add("pay.amountLabel", "Amount to transfer", "Jumlah untuk dipindahkan");
K.payQrAlt = add("pay.qrAlt", "{payer}’s payment QR", "QR pembayaran {payer}");
K.askForQr = add("pay.askQr", "Ask {payer} for their payment QR.", "Minta QR pembayaran {payer}.");
K.qrFail = add("pay.qrFail", "The payment QR could not be displayed.", "QR pembayaran tidak dapat dipaparkan.");
K.tryAgain = add("pay.tryAgain", "Try again", "Cuba lagi");
K.orAsk = add("pay.orAsk", "or ask {payer} to send it another way.", "atau minta {payer} menghantarnya dengan cara lain.");
K.saveQr = add("pay.saveQr", "Save payment QR", "Simpan QR pembayaran");
K.qrSaved = add("pay.qrSaved", "QR saved to Photos.", "QR disimpan ke Foto.");
K.qrSaveFail = add("pay.qrSaveFail", "Couldn't save the QR. Allow photo access and try again.", "Tidak dapat menyimpan QR. Benarkan akses foto dan cuba lagi.");
K.phoneNotShared = add("pay.phoneNotShared", "No phone number shared", "Tiada nombor telefon dikongsi");
K.noTransferDue = add("pay.noTransfer", "No transfer due", "Tiada pindahan perlu");
K.transferReported = add("pay.reported", "You've marked this as paid", "Anda telah menanda ini sebagai dibayar");
K.seeSaved = add("pay.seeSaved", "See your saved bill.", "Lihat bil tersimpan anda.");
K.viewDetails = add("pay.viewDetails", "View payment details", "Lihat butiran pembayaran");
K.joinFirstPay = add("pay.joinFirst", "Join the table and pick your dishes first.", "Sertai meja dan pilih juadah anda dahulu.");
K.copied = add("pay.copied", "Copied", "Disalin");
K.copyFailed = add("pay.copyFailed", "Couldn't copy", "Tidak dapat disalin");

// ---------- Shared dialogs / misc ----------
K.ofTotal = add("misc.ofTotal", "{n} of {total}", "{n} daripada {total}");
K.room = add("misc.room", "Room", "Meja");
K.records = add("misc.records", "records", "rekod");
K.record = add("misc.record", "record", "rekod");

// ---------- dishes extras ----------
K.filterDishesAria = add("dishes.filterAria", "Filter dishes", "Tapiskan juadah");
K.mine = add("dishes.mine", "Mine", "Milik saya");
K.yourPortion = add("dishes.yourPortion", "Your portion · Before fees", "Bahagian anda · Sebelum caj");
K.beforeFees = add("dishes.beforeFees", "Before fees", "Sebelum caj");

// ---------- BillHeader back labels ----------
K.backToHome = add("nav.backHome", "Back to home", "Kembali ke utama");
K.backToJoinJoin = add("nav.backJoin", "Back to join", "Kembali ke sertai");
K.backToHistory = add("nav.backHistory", "Back to bill history", "Kembali ke sejarah bil");
K.backToShare = add("nav.backShare", "Back to your share", "Kembali ke bahagian anda");
K.backToReview = add("nav.backReview", "Back to receipt review", "Kembali ke semakan resit");
K.backToManual = add("nav.backManual", "Back to bill amount", "Kembali ke jumlah bil");
K.roomNav = add("nav.room", "Room {code}", "Meja {code}");
K.newBillNav = add("nav.newBill", "New bill", "Bil baru");

// ---------- review / manual / retry extras ----------
K.reviewSelectedPhoto = add("review.selectedPhoto", "Your selected receipt", "Resit pilihan anda");
K.imageSelected = add("review.imageSelected", "Image selected", "Imej dipilih");
K.removePhotoAria = add("review.removePhotoAria", "Remove selected receipt", "Buang resit dipilih");
K.couldNotRead = add("review.couldNotRead", "Couldn't read that photo. Add items below or retake it.", "Foto itu tidak dapat dibaca. Tambah juadah di bawah atau ambil semula.");
K.tryAnotherPhoto = add("review.tryAnother", "Couldn't read that photo. Try another one.", "Foto itu tidak dapat dibaca. Cuba yang lain.");
K.retakeTitle = add("retry.title", "Try another photo", "Cuba foto lain");
K.retakeDesc = add("retry.desc", "We couldn’t read the item prices.", "Harga juadah tidak dapat dibaca.");
K.retakeCaption = add("retry.caption", "Keep the receipt flat and well lit.", "Pastikan resit rata dan tersinar baik.");
K.retakeBtn = add("retry.retake", "Retake photo", "Ambil foto semula");
K.enterManualBtn = add("retry.manual", "Enter manually", "Masuk secara manual");
K.cameraPerm = add("retry.cameraPerm", "Couldn't open the camera. Allow camera access and try again.", "Kamera tidak dapat dibuka. Benarkan akses kamera dan cuba lagi.");
K.chooseReceipt = add("retry.chooseReceipt", "Choose a receipt image to continue.", "Pilih imej resit untuk teruskan.");
K.whatSaw = add("review.whatSaw", "What the phone saw", "Apa yang telefon lihat");
K.onlineUnavailable = add("review.onlineUnavailable", "The online reader was unavailable and this photo is hard to read on-device. Check the lines below — a retake often reads better.", "Pembaca dalam talian tidak tersedia dan foto ini sukar dibaca pada peranti. Semak baris di bawah — mengambil semula sering lebih baik.");
K.noPricedItems = add("review.noPricedItems", "No priced items found. Add the items below or retake the photo.", "Tiada juadah berharga ditemui. Tambah juadah di bawah atau ambil semula.");
K.photoUnreadableFallback = add("review.photoUnreadableFallback", "The photo could not be read. Add the items below or retake the photo.", "Foto tidak dapat dibaca. Tambah juadah di bawah atau ambil semula foto itu.");
K.addItemsBelow = add("review.addBelow", "Add the items below, or retake it.", "Tambah juadah di bawah atau ambil semula.");

// ---------- summary / settle extras ----------
K.summaryNav = add("summary.nav", "Table summary", "Ringkasan meja");
K.summaryTitle = add("summary.title", "Table summary", "Ringkasan meja");
K.settleNow = add("summary.settleNow", "Settle this table", "Lunas meja ini");
K.memberPaid = add("summary.memberPaid", "Paid", "Telah bayar");
K.memberOwes = add("summary.memberOwes", "Owes {amount}", "Berhutang {amount}");
K.totalTitle = add("summary.total", "Total", "Jumlah");
K.settledStamp = add("summary.settled", "Settled", "Selesai");

// ---------- manual ----------
K.manualTitle = add("manual.title", "Enter a bill", "Masukkan bil");
K.manualDescription = add("manual.description", "Description", "Keterangan");
K.manualTotal = add("manual.total", "Total amount (RM)", "Jumlah (RM)");
K.manualDesc = add("manual.desc", "Split one total equally with your group.", "Bahagi satu jumlah sama rata dengan kumpulan anda.");
K.manualInvalid = add("manual.invalid", "Enter the bill total, for example 24.00.", "Masukkan jumlah bil, contohnya 24.00.");

// ---------- table (payer progress) extras ----------
K.tableNavTitle = add("table.navTitle", "Table", "Meja");
K.noTableYet = add("table.noTable", "No table yet", "Belum ada meja");
K.startBillFirstTable = add("table.startFirst", "Start a bill before opening the table.", "Mula bil sebelum membuka meja.");
K.yourTableName = add("table.yourTable", "Your table", "Meja anda");
K.backToSummary = add("table.backSummary", "Back to bill summary", "Kembali ke ringkasan bil");
K.backToInvitation = add("table.backInvite", "Back to the invitation", "Kembali ke jemputan");
K.checkDishes = add("table.checkDishes", "Check who is sharing each dish.", "Semak siapa berkongsi setiap juadah.");
K.readOnlyPayer = add("table.readOnly", "Read-only — only the payer can settle this table.", "Baca sahaja — hanya pembayar boleh melunaskan meja ini.");
K.splitEqually = add("table.splitEqually", "Split equally across the table", "Dibahagi sama rata merentas meja");
K.unclaimedShort = add("table.unclaimed", "Unclaimed", "Belum dipilih");
K.allInSplit = add("table.allInSplit", "All dishes are included in the split.", "Semua juadah disertakan dalam pembahagian.");
K.allClaimedTable = add("table.allClaimed", "All dishes claimed.", "Semua juadah dipilih.");
K.membersTitle = add("table.members", "Members · {n}", "Ahli · {n}");
K.joinedShort = add("table.joined", "Joined", "Menyertai");
K.readyShort = add("table.ready", "Ready", "Sedia");
K.pickingShort = add("table.picking", "Picking", "Memilih");
K.removeMemberBtn = add("table.removeBtn", "Remove", "Buang");
K.removeMemberFail = add("table.removeFail", "Couldn't remove them. Try again.", "Tidak dapat dibuang. Cuba lagi.");
K.settleFail = add("table.settleFail", "Couldn't settle. Try again.", "Tidak dapat melunaskan. Cuba lagi.");
K.settleUnbalanced = add("table.unbalanced", "The bill amounts do not balance. Review the receipt before settling.", "Jumlah bil tidak seimbang. Semak resit sebelum melunaskan.");
K.needFriend = add("table.needFriend", "At least one friend has to join before you can settle.", "Sekurang-kurangnya seorang rakan perlu menyertai sebelum anda boleh melunaskan.");
K.waitingMembers = add("table.waitingMembers", "Waiting for the members list.", "Menunggu senarai ahli.");
K.everyDishOwner = add("table.everyDish", "Every dish has to be picked by someone before you can settle.", "Setiap juadah perlu dipilih oleh seseorang sebelum anda boleh melunaskan.");
K.picker = add("table.picker", "{name}’s table", "Meja {name}");

// ---------- review extras ----------
K.reviewScanNav = add("review.scanNav", "Scan receipt", "Imbas resit");
K.checkEachLine = add("review.checkLine", "Check each line against your receipt.", "Semak setiap baris dengan resit anda.");
K.photoFormat = add("review.photoFormat", "This photo format or size could not be read. Try a JPEG or retake the photo.", "Format atau saiz foto ini tidak dapat dibaca. Cuba JPEG atau ambil semula.");
K.noItemsMsg = add("review.noItemsMsg", "No priced items could be read. Try again with a clearer photo, or add the items manually.", "Tiada juadah berharga dapat dibaca. Cuba foto lebih jelas atau tambah juadah secara manual.");
K.busyMsg = add("review.busyMsg", "The online reader is busy. Wait a minute and try again.", "Pembaca dalam talian sedang sibuk. Tunggu seminit dan cuba lagi.");
K.networkMsg = add("review.networkMsg", "Couldn't reach the scanning service. Check your internet and try again.", "Tidak dapat menghubungi perkhidmatan imbasan. Semak internet anda dan cuba lagi.");
K.serviceMsg = add("review.serviceMsg", "The online reader is temporarily unavailable. Try the scan again or add items below.", "Pembaca dalam talian tidak tersedia buat sementara. Cuba imbas semula atau tambah juadah di bawah.");
K.readingNext = add("review.readingNext", "Reading the lines next.", "Membaca baris seterusnya.");
K.needsIphone = add("review.needsIphone", "Reading photos needs the iPhone app.", "Pembacaan foto memerlukan aplikasi iPhone.");
K.choosePhoto = add("review.choosePhoto", "Choose a photo of the receipt.", "Pilih foto resit.");
K.whoSaw = add("review.whoSaw", "Text found on the receipt", "Teks yang ditemui pada resit");
K.editItem = add("review.editItem", "Edit item", "Sunting juadah");

// ---------- record ----------
K.billRecord = add("record.title", "Bill record", "Rekod bil");
K.noSavedRecord = add("record.none", "No saved record for this bill on this device.", "Tiada rekod tersimpan untuk bil ini pada peranti ini.");

// ---------- paid ----------
K.removeTransferConfirm = add("paid.removeConfirm", "Undo your payment? Only do this if you haven't sent the money yet.", "Batalkan pembayaran anda? Lakukan hanya jika anda belum menghantar wang itu.");
K.payStatusFail = add("paid.statusFail", "Couldn't save that. Check your internet and try again.", "Tidak dapat disimpan. Semak internet anda dan cuba lagi.");
K.backToTable = add("paid.backTable", "Back to the table", "Kembali ke meja");
K.noPaymentRecorded = add("paid.none", "No payment recorded", "Tiada pembayaran direkodkan");
K.returnToShare = add("paid.returnShare", "Return to your share to check the bill.", "Kembali ke bahagian anda untuk menyemak bil.");
K.transferReportedTitle = add("paid.reportedTitle", "Marked as paid", "Ditanda sebagai dibayar");
K.paymentMarked = add("paid.marked", "Marked as paid", "Ditanda sebagai dibayar");

// ---------- share / SavedBillDetails ----------
K.yourShare = add("share.title", "Your share", "Bahagian anda");
K.allTransfers = add("share.allTransfers", "All payments received", "Semua pembayaran diterima");
K.awaitingTransfers = add("share.awaiting", "Waiting for payments", "Menunggu pembayaran");
K.paidUpfrontBy = add("share.paidUpfrontBy", "{name} paid the whole bill", "{name} membayar seluruh bil");
K.paidUpfront = add("share.paidUpfront", "Paid the whole bill", "Membayar seluruh bil");
K.noPaymentReq = add("share.noPayment", "No payment required", "Tiada bayaran perlu");
K.paymentPending = add("share.pending", "Payment pending", "Bayaran menunggu");
K.serviceChargeLabel = add("share.service", "Service charge", "Caj perkhidmatan");
K.sstLabel = add("share.sst", "SST", "SST");
K.roundingLabel = add("share.rounding", "Rounding", "Pembundaran");
K.receiptDiffLabel = add("share.receiptDiff", "Receipt difference", "Perbezaan resit");
K.billBreakdown = add("share.billBreakdown", "Bill breakdown", "Pecahan bil");
K.dishesPrices = add("share.dishesPrices", "Dishes and prices", "Juadah dan harga");
K.splitEquallyShare = add("share.splitEqually", "Split equally", "Dibahagi sama rata");
K.shareBreakdownBtn = add("share.shareBtn", "Share bill breakdown", "Kongsi pecahan bil");
K.closeSaved = add("share.closeSaved", "Close saved bill", "Tutup bil tersimpan");
K.backToTableShare = add("share.backTable", "Back to the table", "Kembali ke meja");
K.joinPickFirst = add("share.joinPickFirst", "Join the table and pick your dishes first.", "Sertai meja dan pilih juadah anda dahulu.");

K.everyonesShare = add("share.everyone", "Everyone’s share", "Bahagian semua orang");
K.yourBreakdown = add("share.yourBreakdown", "Your breakdown", "Pecahan anda");
K.tableTotal = add("share.tableTotal", "Table total", "Jumlah meja");

K.viewSavedBill = add("share.viewSaved", "View saved bill", "Lihat bil tersimpan");
K.savedBillTitle = add("share.savedTitle", "Saved bill", "Bil tersimpan");

// ---------- summary / share extras ----------
K.inviteCopied = add("summary.inviteCopied", "Invite link copied", "Pautan jemputan disalin");
K.reshareHint = add("summary.reshareHint", "Open the invitation from the history to reshare.", "Buka jemputan dari sejarah untuk kongsi semula.");
K.billSummary = add("summary.billSummary", "Bill summary", "Ringkasan bil");
K.noBillStarted = add("summary.noBill", "No bill has been started yet.", "Belum ada bil dimulakan.");
K.equalSplit = add("summary.equalSplit", "Equal split", "Bahagi sama rata");
K.youPaidTable = add("summary.youPaid", "You paid for this table.", "Anda membayar meja ini.");
K.whoOwesAria = add("summary.whoOwes", "Who owes what", "Siapa berhutang apa");
K.youPaidRole = add("summary.youPaidRole", "You paid", "Anda bayar");
K.awaitingTransfer = add("summary.awaitingTransfer", "Not paid yet", "Belum dibayar");
K.billSummaryNav = add("summary.navTitle", "Bill summary", "Ringkasan bil");
K.yourShareTitle = add("share.yourShareTitle", "Your share", "Bahagian anda");
K.estimatedShare = add("share.estimated", "Estimated share", "Anggaran bahagian");
K.ownShare = add("share.ownShare", "Your own share", "Bahagian anda sendiri");
K.youOwe = add("share.youOwe", "You owe {payer}", "Anda berhutang {payer}");
K.howCalculated = add("share.howCalc", "How your share is calculated", "Cara bahagian anda dikira");
K.backYourDishes = add("share.backDishes", "Back to your dishes", "Kembali ke juadah anda");
K.backToInvitationShare = add("share.backInvite", "Back to the invitation", "Kembali ke jemputan");

// ---------- payer page extras ----------
K.openPhotosFail = add("payer.openPhotosFail", "Couldn't open your photos. Allow photo access and try again.", "Foto anda tidak dapat dibuka. Benarkan akses foto dan cuba lagi.");
K.enterNamePayer = add("payer.enterNamePayer", "Enter your name.", "Masukkan nama anda.");
K.payerBackManual = add("payer.backManual", "Back to bill amount", "Kembali ke jumlah bil");
K.payerBackReview = add("payer.backReview", "Back to receipt review", "Kembali ke semakan resit");
K.whoPaidTitle = add("payer.whoPaidTitle", "Who paid?", "Siapa yang bayar?");
K.payerDescFull = add("payer.descFull", "Friends will transfer their share to you.", "Rakan akan memindahkan bahagian mereka kepada anda.");

// ---------- review extras ----------
K.itemValidation = add("review.itemValidation", "Enter a name and a valid price with up to two decimal places.", "Masukkan nama dan harga sah dengan dua tempat perpuluhan.");
K.servingsValidation = add("review.servingsValidation", "Enter 1 to 100 servings.", "Masukkan 1 hingga 100 hidangan.");
K.reviewReceiptTitle = add("review.receiptTitle", "Review receipt", "Semak resit");
K.reviewDesc = add("review.desc", "Check the items before you split.", "Semak juadah sebelum membahagi.");
K.serviceChargeShort = add("review.serviceShort", "Service charge", "Caj perkhidmatan");
K.totalPrice = add("review.totalPrice", "Total price", "Jumlah harga");

// ---------- pay extras ----------
K.payStatusFailShort = add("pay.statusFail", "Couldn't save that. Check your internet and try again.", "Tidak dapat disimpan. Semak internet anda dan cuba lagi.");
K.payNavTitle = add("pay.navTitle", "Pay", "Bayar");
K.copyPhone = add("pay.copyPhone", "Copy phone", "Salin telefon");
K.copyAmount = add("pay.copyAmount", "Copy amount", "Salin jumlah");

// ---------- home extra ----------
K.joinInvalidPaste = add("home.joinInvalidPaste", "That doesn't look like a SplitLah invite link. Check the link and try again.", "Nampaknya ini bukan pautan jemputan SplitLah. Semak pautan dan cuba lagi.");
K.openCameraFail = add("home.openCameraFail", "Couldn't open the camera. Allow camera access and try again.", "Kamera tidak dapat dibuka. Benarkan akses kamera dan cuba lagi.");



K.shareInviteAgain = add("summary.shareInviteAgain", "Share invite link again", "Kongsi pautan jemputan semula");

// ---------- table / summary audit round ----------
K.inviteMore = add("table.inviteMore", "Invite more friends", "Jemput lebih ramai rakan");
K.settleBill = add("table.settleBill", "Settle bill", "Selesaikan bil");
K.membersTitleShort = add("table.membersShort", "Members", "Ahli");
K.nobodyJoined = add("table.nobodyJoined", "Nobody has joined yet.", "Belum sesiapa menyertai.");
K.billTotal = add("table.billTotal", "Bill total", "Jumlah bil");
K.tableSettled = add("table.settledMsg", "Table settled.", "Meja telah dilunaskan.");
K.equalSplitMembersOne = add("table.equalSplitMembersOne", "Equal split · 1 member", "Bahagi sama rata · 1 ahli");
K.equalSplitMembersMany = add("table.equalSplitMembers", "Equal split · {n} members", "Bahagi sama rata · {n} ahli");
K.startBillBtn = add("table.startBill", "Start a bill", "Mula bil");
K.membersAria = add("table.membersAria", "Members", "Ahli");
K.summaryTableTotal = add("summary.tableTotal", "Table total", "Jumlah meja");
K.awaitingUpdates = add("summary.awaitingUpdates", "Waiting for payments", "Menunggu pembayaran");
K.whoOwesTitle = add("summary.whoOwesTitle", "Who owes what", "Siapa berhutang apa");
K.doneBackHome = add("summary.doneBackHome", "Done · Back to home", "Selesai · Kembali ke utama");
K.waitingSettleBill = add("share.waitingSettleBill", "Waiting for {payer} to settle the bill.", "Menunggu {payer} melunaskan bil.");
K.leaveConfirmShort = add("share.leaveConfirm", "Leave this table?", "Tinggalkan meja ini?");
K.leaveFailShort = add("share.leaveFail", "Couldn't leave the table. Try again.", "Tidak dapat meninggalkan meja. Cuba lagi.");
K.selectedReceiptAlt = add("home.selectedReceiptAlt", "Your selected receipt", "Resit pilihan anda");
K.imageSelectedFallback = add("home.imageSelected", "Image selected", "Imej dipilih");

// ---------- receipt original toggle ----------
K.viewOriginalReceipt = add("review.viewOriginal", "View original receipt", "Lihat resit asal");
K.hideOriginalReceipt = add("review.hideOriginal", "Hide original receipt", "Sembunyikan resit asal");
K.originalReceiptAlt = add("review.originalAlt", "Original receipt", "Resit asal");

// ---------- item dialog extras ----------
K.itemNameLabel = add("review.itemNameLabel", "Item name", "Nama juadah");
K.lineTotal = add("review.lineTotal", "Line total (RM)", "Jumlah baris (RM)");
K.removeItemBtn = add("review.removeItem", "Remove item", "Buang juadah");

K.editAria = add("review.editAria", "Edit {name}", "Sunting {name}");
K.receiptItemsAria = add("review.itemsAria", "Receipt items", "Juadah resit");
K.checkWarning = add("review.checkWarning", "Check: {q} × {unit} ≠ {total}", "Semak: {q} × {unit} ≠ {total}");

K.cancelDialog = add("review.cancelDialog", "Cancel", "Batal");

K.allDishesClaimed = add("dishes.allClaimedMsg", "All dishes are claimed.", "Semua juadah telah dipilih.");
K.dishesStillNeedSingular = add("dishes.stillNeedOne", "{n} dish hasn't been picked yet.", "{n} juadah masih belum dipilih.");
K.dishesStillNeedPlural = add("dishes.stillNeedMany", "{n} dishes haven't been picked yet.", "{n} juadah masih belum dipilih.");
K.itemsStillNeedSingular = add("table.itemStillNeedOne", "{n} item hasn't been picked yet.", "{n} juadah masih belum dipilih.");
K.itemsStillNeedPlural = add("table.itemStillNeedMany", "{n} items haven't been picked yet.", "{n} juadah masih belum dipilih.");

// ---------- WeChat save-QR preview ----------
K.qrPreviewHint = add("pay.qrPreviewHint", "Press and hold the QR code to save and pay.", "Tekan lama kod QR untuk simpan dan bayar.");
K.isWeChat = add("pay.isWeChat", "WeChat doesn't support browser downloads. Press and hold the QR, then choose Save Image.", "WeChat tidak menyokong muat turun pelayar. Tekan dan tahan QR, kemudian pilih Simpan Imej.");
K.longPressHint = add("pay.longPressHint", "Press and hold the QR below, then choose Save Image to save it to your photos.", "Tekan dan tahan kod QR di bawah, kemudian pilih Simpan Imej untuk menyimpannya ke foto anda.");
K.openPreview = add("pay.openPreview", "View QR to save", "Lihat QR untuk simpan");
K.closePreview = add("pay.closePreview", "Close", "Tutup");
K.qrPreviewAlt = add("pay.qrPreviewAlt", "Payment QR — press and hold to save", "QR pembayaran — tekan dan tahan untuk simpan");
K.useSystemBrowser = add("pay.useSystemBrowser", "If the menu doesn't appear, open this page in your phone's browser (Safari/Chrome) instead.", "Jika menu tidak muncul, buka halaman ini dalam pelayar telefon anda (Safari/Chrome).");
