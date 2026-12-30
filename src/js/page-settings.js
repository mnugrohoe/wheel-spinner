/* Pengaturan page: every control writes straight to state; nothing needs a save button. */

/* One round color dot per family; the chosen family's name is written under the row. */
for (const [name, families, shade] of [["accent", ACCENTS, 500], ["base", BASES, 500]]) {
  const classic = name === "accent" ? "#1f23ff" : "#e6e6e6";
  $(name + "-swatches").append(
    ...families.map((family) => {
      const input = el("input", { type: "radio", name, value: family, "aria-label": family });
      const dot = el("span", { class: "swatch-dot", "aria-hidden": "true" });
      dot.style.background = family === "classic" ? classic : `var(--color-${family}-${shade})`;
      return el("label", { class: "swatch", title: family }, input, dot);
    }),
    el("span", { class: "swatch-name", id: name + "-name" })
  );
}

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
  if (state.event.logo) preview.append(el("img", { src: state.event.logo, alt: t("set.logoPreviewAlt"), width: "72", height: "72" }));
  else preview.textContent = t("set.noLogo");
  $("logo-remove").hidden = !state.event.logo;

  for (const name of ["spinner", "theme", "lang", "stopPerson", "stopGroup", "accent", "base"]) {
    document.querySelectorAll(`input[name="${name}"]`).forEach((r) => (r.checked = r.value === s[name]));
  }
  for (const name of ["accent", "base"]) $(name + "-name").textContent = s[name];
  $("set-group-first").checked = s.groupFirst;
  // The group round only exists with "draw group first", so its stop mode is off otherwise.
  $("stop-group-fs").disabled = !s.groupFirst;
  $("stop-group-note").hidden = s.groupFirst;
  $("set-rewin").checked = s.allowRewin;
  $("set-sound").checked = s.sound;
  $("set-duration").value = s.duration;
  $("set-duration-out").textContent = t("set.seconds", { n: s.duration });
  $("set-vol-spin").value = s.volSpin;
  $("set-vol-spin-out").textContent = s.volSpin + "%";
  $("set-vol-win").value = s.volWin;
  $("set-vol-win-out").textContent = s.volWin + "%";
  $("set-vol-spin").disabled = $("set-vol-win").disabled = !s.sound;
  $("data-clear-log").disabled = !state.winners.length;
  renderBindings();
}

function renderBindings() {
  const pads = connectedPads();
  $("pad-status").textContent = pads.length ? t("pad.status", { name: padShortName(pads[0].id) }) : t("pad.none");
  const list = $("bind-list");
  // Do not rebuild the list while someone is typing a binding into it from the keyboard focus.
  list.textContent = "";
  for (const action of Object.keys(ACTIONS)) {
    const waiting = capture && capture.action === action;
    const chips = bindingsFor(action).map((b) =>
      el("button", { type: "button", class: "chip", "aria-label": t("bind.remove", { input: bindingLabel(b), action: t("action." + action) }), onclick: () => removeBinding(action, b), text: bindingLabel(b) + " ×" })
    );
    list.append(
      el(
        "li",
        { class: "bind-row" },
        el("span", { class: "bind-name", text: t("action." + action) }),
        el("span", { class: "bind-chips" }, chips.length ? chips : el("span", { class: "muted", text: t("bind.none") })),
        el("button", { type: "button", class: "btn btn-sm", "aria-label": t("bind.addAria", { action: t("action." + action) }), onclick: () => (waiting ? stopCapture() : startCapture(action)), text: waiting ? t("bind.press") : t("bind.add") })
      )
    );
  }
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
$("bind-reset").addEventListener("click", () => {
  resetBindings();
  toast("ok", t("bind.resetDone"));
});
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
    toast("ok", t("set.logoSet"));
  } catch (err) {
    toast("error", err.message);
  }
});
$("logo-remove").addEventListener("click", () => {
  update((s) => (s.event.logo = null));
  toast("ok", t("set.logoGone"));
});

$("data-backup").addEventListener("click", () => toast("ok", t("set.backedUp", { file: backupData() })));
$("data-restore").addEventListener("click", () => $("data-restore-file").click());
$("data-restore-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const next = await readBackup(file);
    const ok = await confirmDialog({
      title: t("set.restoreTitle"),
      message: t("set.restoreMsg", { file: file.name, people: next.participants.length, prizes: next.prizes.length, results: next.winners.length }),
      ok: t("set.restoreOk"),
      danger: true,
    });
    if (!ok) return;
    replaceState(next);
    toast("ok", t("set.restored"));
  } catch (err) {
    toast("error", err.message);
  }
});

$("data-sample").addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: t("set.sampleTitle"),
    message: t("set.sampleMsg"),
    ok: t("set.sampleOk"),
    danger: state.participants.length > 0 || state.winners.length > 0,
  });
  if (!ok) return;
  replaceState(sampleState());
  toast("ok", t("set.sampleDone"));
});

$("data-clear-log").addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: t("set.clearTitle"),
    message: t("set.clearMsg", { n: state.winners.length }),
    ok: t("set.clearOk"),
    danger: true,
  });
  if (!ok) return;
  update((s) => (s.winners = []));
  toast("ok", t("set.cleared"));
});

$("data-reset").addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: t("set.resetTitle"),
    message: t("set.resetMsg"),
    ok: t("set.resetOk"),
    danger: true,
  });
  if (!ok) return;
  const fresh = emptyState();
  fresh.settings = { ...state.settings };
  replaceState(fresh);
  toast("ok", t("set.resetDone"));
});
