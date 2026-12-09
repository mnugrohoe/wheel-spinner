/* Boot: routing, header, quick controls, remote keys. */

const PAGES = ["undian", "hadiah", "peserta", "pemenang", "pengaturan"];
let currentPage = "undian";

function route() {
  const want = location.hash.slice(1);
  currentPage = PAGES.includes(want) ? want : "undian";
  PAGES.forEach((p) => ($("page-" + p).hidden = p !== currentPage));
  document.querySelectorAll(".nav a").forEach((a) => {
    if (a.dataset.page === currentPage) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const titles = { undian: "", hadiah: "Hadiah", peserta: "Peserta", pemenang: "Pemenang", pengaturan: "Pengaturan" };
  document.title = (titles[currentPage] ? titles[currentPage] + " · " : "") + (state.event.name || "Lucky Draw");
  renderAll();
}

function renderHeader() {
  const s = state.settings;
  document.documentElement.dataset.theme = s.theme;
  Sound.configure(s);

  $("brand-name").textContent = state.event.name || "Lucky Draw";
  $("brand-sub").textContent = state.event.subtitle;
  $("brand-sub").hidden = !state.event.subtitle;
  const logo = $("brand-logo");
  logo.hidden = !state.event.logo;
  if (state.event.logo) logo.src = state.event.logo;
  else logo.removeAttribute("src");

  $("q-sound").textContent = s.sound ? "Suara aktif" : "Suara mati";
  $("q-sound").setAttribute("aria-pressed", String(s.sound));
  $("q-theme").textContent = s.theme === "dark" ? "Tema terang" : "Tema gelap";

  $("status-line").textContent = state.participants.length
    ? `${drawPool().length} dari ${state.participants.length} peserta masih ikut undian · ${totalClaimed()} dari ${totalQty()} hadiah diterima`
    : "Belum ada peserta.";
}

function renderAll() {
  renderHeader();
  renderDraw();
  if (currentPage === "hadiah") renderPrizes();
  if (currentPage === "peserta") renderParticipants();
  if (currentPage === "pemenang") renderWinners();
  if (currentPage === "pengaturan") renderSettings();
}

onStateChange(renderAll);
window.addEventListener("hashchange", route);

$("q-sound").addEventListener("click", () => setSetting("sound", !state.settings.sound));
$("q-theme").addEventListener("click", () => {
  setSetting("theme", state.settings.theme === "dark" ? "light" : "dark");
  // The wheel paints theme colors into a canvas, so it must redraw.
  if (draw.spinner) draw.spinner.resize();
});

const fullBtn = $("q-full");
if (!document.documentElement.requestFullscreen) fullBtn.hidden = true;
fullBtn.addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else {
    if (currentPage !== "undian") location.hash = "#undian";
    document.documentElement.requestFullscreen().catch(() => toast("error", "Browser menolak layar penuh. Tekan F11 sebagai gantinya."));
  }
});
document.addEventListener("fullscreenchange", () => {
  fullBtn.textContent = document.fullscreenElement ? "Keluar layar penuh" : "Layar penuh";
});

/* ---------- presentation remote and keyboard ---------- */

const DRAW_KEYS = new Set([" ", "Enter", "ArrowRight", "ArrowDown", "PageDown"]);

document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
  if (currentPage !== "undian" || document.querySelector("dialog[open]")) return;
  const t = e.target;
  if (t.closest("input, textarea, select")) return;
  // Space and Enter on a focused button or link keep their normal meaning.
  const onControl = t.closest("button, a");

  if (DRAW_KEYS.has(e.key)) {
    if ((e.key === " " || e.key === "Enter") && onControl && onControl.id !== "btn-draw") return;
    if (onControl && onControl.id === "btn-draw" && (e.key === " " || e.key === "Enter")) return;
    e.preventDefault();
    if (!$("btn-draw").disabled) onDrawButton();
  } else if (e.key === "ArrowLeft" || e.key === "PageUp" || e.key === "ArrowUp") {
    if (isBusy()) return;
    const next = nextPrizeWithStock(state.activePrizeId, e.key === "ArrowUp" ? 1 : -1);
    if (next) {
      e.preventDefault();
      update((s) => (s.activePrizeId = next.id));
    }
  }
});

/* ---------- start ---------- */

if (!window.XLSX) {
  toast("error", "Pustaka Excel tidak termuat, impor dan ekspor Excel tidak tersedia. Buka file dist/index.html hasil build.");
}
if (migratedFrom) {
  saveState();
  toast("ok", `Data dari versi lama (${state.participants.length} peserta, ${state.prizes.length} hadiah, ${state.winners.length} hasil) sudah dipindahkan.`);
}
route();
