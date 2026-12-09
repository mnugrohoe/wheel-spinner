/* Hadiah page: list, add/edit, reorder, delete, import and export. */

let editingPrizeId = null;

function renderPrizes() {
  const body = $("prize-tbody");
  body.textContent = "";
  const has = state.prizes.length > 0;
  $("prize-table").hidden = !has;
  $("prize-empty").hidden = has;
  $("prize-export").disabled = !has;

  state.prizes.forEach((p, i) => {
    const given = claimedCount(p.id);
    body.append(
      el(
        "tr",
        null,
        el("td", { class: "icon-cell", "aria-hidden": "true", text: p.icon || "" }),
        el("td", { class: "name-cell", text: p.name }),
        el("td", { class: "num", text: String(p.qty) }),
        el("td", { class: "num", text: String(given) }),
        el("td", { class: "muted", text: p.desc || "" }),
        el(
          "td",
          null,
          el(
            "div",
            { class: "row-actions" },
            el("button", { type: "button", class: "btn btn-sm", "aria-label": t("prize.up", { name: p.name }), disabled: i === 0, onclick: () => movePrize(i, -1), text: "▲" }),
            el("button", { type: "button", class: "btn btn-sm", "aria-label": t("prize.down", { name: p.name }), disabled: i === state.prizes.length - 1, onclick: () => movePrize(i, 1), text: "▼" }),
            el("button", { type: "button", class: "btn btn-sm", "aria-label": t("common.editAria", { name: p.name }), onclick: () => openPrizeForm(p), text: t("common.edit") }),
            el("button", { type: "button", class: "btn btn-sm btn-danger", "aria-label": t("common.deleteAria", { name: p.name }), onclick: () => deletePrize(p), text: t("common.delete") })
          )
        )
      )
    );
  });
}

function movePrize(i, dir) {
  update((s) => {
    const [item] = s.prizes.splice(i, 1);
    s.prizes.splice(i + dir, 0, item);
  });
}

function openPrizeForm(prize) {
  editingPrizeId = prize ? prize.id : null;
  $("pd-title").textContent = t(prize ? "prize.f.titleEdit" : "prize.f.titleAdd");
  $("pd-name").value = prize ? prize.name : "";
  $("pd-qty").value = prize ? prize.qty : 1;
  $("pd-icon").value = prize ? prize.icon : "";
  $("pd-desc").value = prize ? prize.desc : "";
  $("pd-error").hidden = true;
  $("prize-dialog").showModal();
  $("pd-name").focus();
}

$("prize-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("pd-name").value.trim();
  const qty = parseInt($("pd-qty").value, 10);
  const error = !name ? t("prize.err.name") : !(qty >= 1) ? t("prize.err.qty") : null;
  const dup = state.prizes.find((p) => p.name.toLowerCase() === name.toLowerCase() && p.id !== editingPrizeId);
  if (error || dup) {
    $("pd-error").textContent = error || t("prize.err.dup", { name: dup.name });
    $("pd-error").hidden = false;
    (error && !name ? $("pd-name") : dup ? $("pd-name") : $("pd-qty")).focus();
    return;
  }
  const icon = $("pd-icon").value.trim();
  const desc = $("pd-desc").value.trim();
  const given = editingPrizeId ? claimedCount(editingPrizeId) : 0;
  update((s) => {
    if (editingPrizeId) Object.assign(s.prizes.find((p) => p.id === editingPrizeId), { name, qty, icon, desc });
    else {
      const id = uid();
      s.prizes.push({ id, name, qty, icon, desc });
      if (!s.activePrizeId) s.activePrizeId = id;
    }
  });
  $("prize-dialog").close();
  toast("ok", t(editingPrizeId ? "toast.updated" : "toast.added", { name }));
  if (given > qty) toast("info", t("prize.warnLess", { name, given, qty }));
});

async function deletePrize(p) {
  const given = state.winners.filter((w) => w.prizeId === p.id).length;
  const ok = await confirmDialog({
    title: t("common.deleteTitle", { name: p.name }),
    message: given ? t("prize.delKeep", { n: given }) : t("prize.delNever"),
    ok: t("prize.delOk"),
    danger: true,
  });
  if (!ok) return;
  update((s) => {
    s.prizes = s.prizes.filter((x) => x.id !== p.id);
  });
  toast("ok", t("toast.deleted", { name: p.name }));
}

$("prize-add").addEventListener("click", () => openPrizeForm(null));
$("prize-import").addEventListener("click", () => $("prize-file").click());
$("prize-template").addEventListener("click", downloadTemplate);
$("prize-export").addEventListener("click", () => toast("ok", t("prize.exported", { file: exportPrizesWorkbook(state) })));

$("prize-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const { items, skipped } = await readPrizeFile(file);
    const { added, updated } = mergePrizes(items);
    const parts = [t("prize.imp.added", { n: added })];
    if (updated) parts.push(t("prize.imp.updated", { n: updated }));
    if (skipped) parts.push(t("prize.imp.skipped", { n: skipped }));
    toast("ok", t("imp.done", { file: file.name, parts: parts.join(", ") }));
  } catch (err) {
    toast("error", err instanceof ImportError ? err.message : t("err.readFail", { file: file.name, msg: err.message }));
  }
});
