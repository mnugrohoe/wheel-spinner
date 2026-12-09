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
            el("button", { type: "button", class: "btn btn-sm", "aria-label": `Naikkan ${p.name}`, disabled: i === 0, onclick: () => movePrize(i, -1), text: "▲" }),
            el("button", { type: "button", class: "btn btn-sm", "aria-label": `Turunkan ${p.name}`, disabled: i === state.prizes.length - 1, onclick: () => movePrize(i, 1), text: "▼" }),
            el("button", { type: "button", class: "btn btn-sm", "aria-label": `Ubah ${p.name}`, onclick: () => openPrizeForm(p), text: "Ubah" }),
            el("button", { type: "button", class: "btn btn-sm btn-danger", "aria-label": `Hapus ${p.name}`, onclick: () => deletePrize(p), text: "Hapus" })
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
  $("pd-title").textContent = prize ? "Ubah hadiah" : "Tambah hadiah";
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
  const error = !name ? "Nama hadiah wajib diisi." : !(qty >= 1) ? "Jumlah pemenang minimal 1." : null;
  const dup = state.prizes.find((p) => p.name.toLowerCase() === name.toLowerCase() && p.id !== editingPrizeId);
  if (error || dup) {
    $("pd-error").textContent = error || `Hadiah "${dup.name}" sudah ada. Ubah jumlahnya saja.`;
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
  toast("ok", editingPrizeId ? `${name} diperbarui.` : `${name} ditambahkan.`);
  if (given > qty) toast("info", `${name} sudah diterima ${given} orang, lebih dari jumlah baru (${qty}). Hasil yang ada tidak dihapus.`);
});

async function deletePrize(p) {
  const given = state.winners.filter((w) => w.prizeId === p.id).length;
  const ok = await confirmDialog({
    title: `Hapus ${p.name}?`,
    message: given
      ? `${given} hasil undian untuk hadiah ini tetap tercatat di halaman Pemenang.`
      : "Hadiah ini belum pernah diundi.",
    ok: "Hapus hadiah",
    danger: true,
  });
  if (!ok) return;
  update((s) => {
    s.prizes = s.prizes.filter((x) => x.id !== p.id);
  });
  toast("ok", `${p.name} dihapus.`);
}

$("prize-add").addEventListener("click", () => openPrizeForm(null));
$("prize-import").addEventListener("click", () => $("prize-file").click());
$("prize-template").addEventListener("click", downloadTemplate);
$("prize-export").addEventListener("click", () => toast("ok", `Daftar hadiah diekspor ke ${exportPrizesWorkbook(state)}.`));

$("prize-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const { items, skipped } = await readPrizeFile(file);
    const { added, updated } = mergePrizes(items);
    const parts = [`${added} hadiah baru`];
    if (updated) parts.push(`${updated} diperbarui`);
    if (skipped) parts.push(`${skipped} baris kosong atau berjumlah 0 dilewati`);
    toast("ok", `Impor ${file.name}: ${parts.join(", ")}.`);
  } catch (err) {
    toast("error", err instanceof ImportError ? err.message : `"${file.name}" tidak bisa dibaca: ${err.message}`);
  }
});
