/* Boot: routing, header, quick controls. Input handling lives in controls.js. */

const PAGES = ["undian", "hadiah", "peserta", "pemenang", "pengaturan"];
const PAGE_TITLE_KEY = { hadiah: "nav.prizes", peserta: "nav.participants", pemenang: "nav.winners", pengaturan: "nav.settings" };
let currentPage = "undian";

function route() {
  const want = location.hash.slice(1);
  currentPage = PAGES.includes(want) ? want : "undian";
  PAGES.forEach((p) => ($("page-" + p).hidden = p !== currentPage));
  // The draw page is a full-screen stage; every other page keeps the regular header.
  document.documentElement.classList.toggle("is-stage", currentPage === "undian");
  if (currentPage !== "undian") closeOverlays();
  document.querySelectorAll(".nav a").forEach((a) => {
    if (a.dataset.page === currentPage) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  renderAll();
}

let appliedLang = null;
let appliedPalette = null;

function renderHeader() {
  const s = state.settings;
  document.documentElement.dataset.theme = s.theme;
  if (appliedLang !== s.lang) {
    setLang(s.lang);
    applyI18n();
    // Group names and spinner labels are language-bound, so the round starts fresh.
    draw.activeGroup = null;
    draw.itemsKey = null;
    appliedLang = s.lang;
  }
  Sound.configure(s);
  const palette = s.accent + "|" + s.base;
  if (appliedPalette !== palette) {
    applyPalette(s);
    appliedPalette = palette;
    // The wheel paints into a canvas, so it must redraw with the new colors.
    if (draw.spinner) draw.spinner.resize();
  }

  const name = state.event.name || "Lucky Draw";
  $("brand-name").textContent = name;
  $("stage-brand-name").textContent = name;
  $("brand-sub").textContent = state.event.subtitle;
  $("brand-sub").hidden = !state.event.subtitle;
  for (const id of ["brand-logo", "stage-logo"]) {
    const logo = $(id);
    logo.hidden = !state.event.logo;
    if (state.event.logo) logo.src = state.event.logo;
    else logo.removeAttribute("src");
  }
  document.title = (PAGE_TITLE_KEY[currentPage] ? t(PAGE_TITLE_KEY[currentPage]) + " · " : "") + name;

  document.querySelectorAll('[data-act="sound"]').forEach((b) => {
    b.textContent = s.sound ? t("sound.on") : t("sound.off");
    b.setAttribute("aria-pressed", String(s.sound));
  });
  document.querySelectorAll('[data-act="theme"]').forEach((b) => (b.textContent = s.theme === "dark" ? t("theme.toLight") : t("theme.toDark")));
  document.querySelectorAll('[data-act="lang"]').forEach((b) => {
    b.textContent = t("lang.toggle");
    b.lang = s.lang === "id" ? "en" : "id";
  });
  document.querySelectorAll('[data-act="full"]').forEach((b) => (b.textContent = document.fullscreenElement ? t("full.exit") : t("full.enter")));

  $("status-line").textContent = state.participants.length
    ? t("status.line", { pool: drawPool().length, total: state.participants.length, claimed: totalClaimed(), qty: totalQty() })
    : t("status.none");
}

function renderAll() {
  renderHeader();
  renderDraw();
  renderControlsUi();
  if (currentPage === "hadiah") renderPrizes();
  if (currentPage === "peserta") renderParticipants();
  if (currentPage === "pemenang") renderWinners();
  if (currentPage === "pengaturan") renderSettings();
}

onStateChange(renderAll);
window.addEventListener("hashchange", route);

const ACT = {
  sound: () => setSetting("sound", !state.settings.sound),
  theme: () => {
    setSetting("theme", state.settings.theme === "dark" ? "light" : "dark");
    // The wheel paints theme colors into a canvas, so it must redraw.
    if (draw.spinner) draw.spinner.resize();
  },
  lang: () => setSetting("lang", state.settings.lang === "id" ? "en" : "id"),
  full: () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else {
      if (currentPage !== "undian") location.hash = "#undian";
      document.documentElement.requestFullscreen().catch(() => toast("error", t("err.fullscreen")));
    }
  },
};

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  ACT[b.dataset.act]();
  // After a mouse click, keep the keyboard free for the draw keys.
  if (e.detail) b.blur();
});

if (!document.documentElement.requestFullscreen) document.querySelectorAll('[data-act="full"]').forEach((b) => (b.hidden = true));
document.addEventListener("fullscreenchange", renderHeader);

/* ---------- start ---------- */

if (!window.XLSX) toast("error", t("err.noXlsx"));
if (migratedFrom) {
  saveState();
  toast("ok", t("toast.migrated", { people: state.participants.length, prizes: state.prizes.length, results: state.winners.length }));
}
route();
