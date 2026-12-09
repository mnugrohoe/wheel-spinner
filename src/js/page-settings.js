/* Pengaturan page: every control writes straight to state; nothing needs a save button. */

function renderSettings() {
  const s = state.settings;
  const setIfIdle = (id, value) => {
    const input = $(id);
    if (document.activeElement !== input) input.value = value;
  };
  setIfIdle("set-name", state.event.name);
  setIfIdle("set-sub", state.event.subtitle);

  const preview = $("logo-preview");
  preview.textContent = "";
  if (state.event.logo) preview.append(el("img", { src: state.event.logo, alt: "Pratinjau logo", width: "72", height: "72" }));
  else preview.textContent = "Belum ada logo";
  $("logo-remove").hidden = !state.event.logo;

  for (const name of ["spinner", "theme", "stopMode"]) {
    document.querySelectorAll(`input[name="${name}"]`).forEach((r) => (r.checked = r.value === s[name]));
  }
  $("set-group-first").checked = s.groupFirst;
  $("set-countdown").checked = s.countdown;
  $("set-rewin").checked = s.allowRewin;
  $("set-sound").checked = s.sound;
  $("set-duration").value = s.duration;
  $("set-duration-out").textContent = s.duration + " detik";
  $("set-vol-spin").value = s.volSpin;
  $("set-vol-spin-out").textContent = s.volSpin + "%";
  $("set-vol-win").value = s.volWin;
  $("set-vol-win-out").textContent = s.volWin + "%";
  $("set-vol-spin").disabled = $("set-vol-win").disabled = !s.sound;
  $("data-clear-log").disabled = !state.winners.length;
}

const setSetting = (key, value) => update((s) => (s.settings[key] = value));

$("set-name").addEventListener("input", (e) => update((s) => (s.event.name = e.target.value)));
$("set-sub").addEventListener("input", (e) => update((s) => (s.event.subtitle = e.target.value)));
$("set-name").addEventListener("blur", (e) => {
  if (!e.target.value.trim()) update((s) => (s.event.name = "Lucky Draw"));
});

$("settings-form").addEventListener("change", (e) => {
  const t = e.target;
  if (t.type === "radio") setSetting(t.name, t.value);
});
$("set-group-first").addEventListener("change", (e) => setSetting("groupFirst", e.target.checked));
$("set-countdown").addEventListener("change", (e) => setSetting("countdown", e.target.checked));
$("set-rewin").addEventListener("change", (e) => setSetting("allowRewin", e.target.checked));
$("set-sound").addEventListener("change", (e) => setSetting("sound", e.target.checked));
$("set-duration").addEventListener("input", (e) => setSetting("duration", parseInt(e.target.value, 10)));
$("set-vol-spin").addEventListener("input", (e) => setSetting("volSpin", parseInt(e.target.value, 10)));
$("set-vol-win").addEventListener("input", (e) => setSetting("volWin", parseInt(e.target.value, 10)));
$("settings-form").addEventListener("submit", (e) => e.preventDefault());

$("test-spin").addEventListener("click", () => {
  Sound.unlock();
  for (let i = 0; i < 14; i++) setTimeout(() => Sound.tick(), i * (40 + i * 9));
});
$("test-win").addEventListener("click", () => {
  Sound.unlock();
  Sound.fanfare();
  setTimeout(() => Sound.applause(2.5), 300);
});

$("logo-pick").addEventListener("click", () => $("logo-file").click());
$("logo-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const logo = await readLogo(file);
    update((s) => (s.event.logo = logo));
    toast("ok", "Logo dipasang.");
  } catch (err) {
    toast("error", err.message);
  }
});
$("logo-remove").addEventListener("click", () => {
  update((s) => (s.event.logo = null));
  toast("ok", "Logo dihapus.");
});

$("data-backup").addEventListener("click", () => toast("ok", `Cadangan disimpan ke ${backupData()}. Salin file ini bersama index.html.`));
$("data-restore").addEventListener("click", () => $("data-restore-file").click());
$("data-restore-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const next = await readBackup(file);
    const ok = await confirmDialog({
      title: "Pulihkan dari cadangan?",
      message: `Semua data sekarang diganti isi "${file.name}": ${next.participants.length} peserta, ${next.prizes.length} hadiah, ${next.winners.length} hasil undian.`,
      ok: "Ganti dengan cadangan",
      danger: true,
    });
    if (!ok) return;
    replaceState(next);
    toast("ok", "Data dipulihkan dari cadangan.");
  } catch (err) {
    toast("error", err.message);
  }
});

$("data-sample").addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: "Muat data contoh?",
    message: "Peserta, hadiah, dan hasil undian sekarang diganti 240 peserta contoh (Peserta 001 sampai 240) dan 4 hadiah contoh. Cocok untuk gladi.",
    ok: "Ganti dengan data contoh",
    danger: state.participants.length > 0 || state.winners.length > 0,
  });
  if (!ok) return;
  replaceState(sampleState());
  toast("ok", "Data contoh dimuat.");
});

$("data-clear-log").addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: "Hapus semua hasil undian?",
    message: `${state.winners.length} hasil dihapus dan semua peserta kembali ke undian. Peserta dan hadiah tidak berubah. Ekspor hasil dulu bila perlu arsip.`,
    ok: "Hapus hasil undian",
    danger: true,
  });
  if (!ok) return;
  update((s) => (s.winners = []));
  toast("ok", "Hasil undian dihapus.");
});

$("data-reset").addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: "Hapus semua data?",
    message: "Peserta, hadiah, hasil undian, nama acara, dan logo dihapus dari browser ini. Pengaturan tampilan dan suara tetap.",
    ok: "Hapus semua data",
    danger: true,
  });
  if (!ok) return;
  const fresh = emptyState();
  fresh.settings = { ...state.settings };
  replaceState(fresh);
  toast("ok", "Semua data dihapus.");
});
