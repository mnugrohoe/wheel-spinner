/* Peserta page: searchable list, add/edit, exclude, delete, import and export. */

let editingParticipantId = null;

function renderParticipants() {
  const status = participantStatusMap();
  const counts = { active: 0, won: 0, void: 0, excluded: 0 };
  status.forEach((st) => counts[st]++);
  const total = state.participants.length;
  $("part-stats").innerHTML = "";
  $("part-stats").append(
    el("strong", { text: String(total) }), " peserta: ",
    `${counts.active} aktif, ${counts.won} menang, ${counts.void} hangus, ${counts.excluded} dikeluarkan.`
  );
  $("part-export").disabled = !total;

  const q = $("part-search").value.trim().toLowerCase();
  const rows = q
    ? state.participants.filter((p) => (p.name + " " + p.code + " " + p.group + " " + p.subGroup).toLowerCase().includes(q))
    : state.participants;

  const body = $("part-tbody");
  body.textContent = "";
  $("part-table").hidden = !rows.length;
  $("part-empty").hidden = rows.length > 0;
  $("part-empty").textContent = total ? `Tidak ada peserta yang cocok dengan "${$("part-search").value.trim()}".` : "Belum ada peserta. Tambah satu per satu, atau impor dari Excel.";

  const position = new Map(state.participants.map((x, i) => [x.id, i + 1]));
  const frag = document.createDocumentFragment();
  rows.forEach((p) => {
    const st = status.get(p.id);
    frag.append(
      el(
        "tr",
        null,
        el("td", { class: "num muted", text: String(position.get(p.id)) }),
        el("td", { text: p.code }),
        el("td", { class: "name-cell", text: p.name }),
        el("td", { text: p.group }),
        el("td", { text: p.subGroup }),
        el("td", null, el("span", { class: `status status-${st}`, text: STATUS_LABEL[st] })),
        el(
          "td",
          null,
          el(
            "div",
            { class: "row-actions" },
            el("button", { type: "button", class: "btn btn-sm", "aria-label": `Ubah ${p.name}`, onclick: () => openParticipantForm(p), text: "Ubah" }),
            el("button", {
              type: "button",
              class: "btn btn-sm",
              "aria-label": `${p.excluded ? "Ikutkan lagi" : "Keluarkan"} ${p.name}`,
              onclick: () => toggleExcluded(p),
              text: p.excluded ? "Ikutkan lagi" : "Keluarkan",
            }),
            el("button", { type: "button", class: "btn btn-sm btn-danger", "aria-label": `Hapus ${p.name}`, onclick: () => deleteParticipant(p), text: "Hapus" })
          )
        )
      )
    );
  });
  body.append(frag);
}

function openParticipantForm(p) {
  editingParticipantId = p ? p.id : null;
  $("ptd-title").textContent = p ? "Ubah peserta" : "Tambah peserta";
  $("ptd-name").value = p ? p.name : "";
  $("ptd-code").value = p ? p.code : "";
  $("ptd-group").value = p ? p.group : "";
  $("ptd-sub").value = p ? p.subGroup : "";
  $("ptd-error").hidden = true;
  $("part-dialog").showModal();
  $("ptd-name").focus();
}

$("part-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const record = {
    name: $("ptd-name").value.trim(),
    code: $("ptd-code").value.trim(),
    group: $("ptd-group").value.trim(),
    subGroup: $("ptd-sub").value.trim(),
  };
  const dup = state.participants.find((p) => p.id !== editingParticipantId && dedupKey(p) === dedupKey(record));
  const error = !record.name
    ? "Nama wajib diisi."
    : dup
      ? record.code
        ? `ID/Nomor ${record.code} sudah dipakai ${dup.name}.`
        : `${dup.name} di grup ini sudah ada. Isi ID/Nomor untuk membedakan.`
      : null;
  if (error) {
    $("ptd-error").textContent = error;
    $("ptd-error").hidden = false;
    (record.name && record.code ? $("ptd-code") : $("ptd-name")).focus();
    return;
  }
  if (editingParticipantId) {
    update((s) => Object.assign(s.participants.find((p) => p.id === editingParticipantId), record));
    toast("ok", `${record.name} diperbarui.`);
  } else {
    addParticipants([record]);
    toast("ok", `${record.name} ditambahkan.`);
  }
  $("part-dialog").close();
});

function toggleExcluded(p) {
  update((s) => {
    const x = s.participants.find((y) => y.id === p.id);
    x.excluded = !x.excluded;
  });
  toast("ok", p.excluded ? `${p.name} dikeluarkan dari undian.` : `${p.name} ikut undian lagi.`);
}

async function deleteParticipant(p) {
  const ok = await confirmDialog({
    title: `Hapus ${p.name}?`,
    message: "Peserta dihapus dari daftar. Hasil undian yang sudah tercatat atas namanya tetap ada.",
    ok: "Hapus peserta",
    danger: true,
  });
  if (!ok) return;
  update((s) => {
    s.participants = s.participants.filter((x) => x.id !== p.id);
  });
  toast("ok", `${p.name} dihapus.`);
}

$("part-search").addEventListener("input", renderParticipants);
$("part-add").addEventListener("click", () => openParticipantForm(null));
$("part-import").addEventListener("click", () => $("part-file").click());
$("part-template").addEventListener("click", downloadTemplate);
$("part-export").addEventListener("click", () => toast("ok", `Daftar peserta diekspor ke ${exportParticipantsWorkbook(state)}.`));

$("part-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  toast("info", `Membaca ${file.name}…`);
  try {
    const { items, blank } = await readParticipantFile(file);
    const { added, duplicates } = addParticipants(items);
    const parts = [`${added} peserta ditambahkan`];
    if (duplicates) parts.push(`${duplicates} sudah ada dan dilewati`);
    if (blank) parts.push(`${blank} baris tanpa nama dilewati`);
    toast("ok", `Impor ${file.name}: ${parts.join(", ")}.`);
  } catch (err) {
    toast("error", err instanceof ImportError ? err.message : `"${file.name}" tidak bisa dibaca: ${err.message}`);
  }
});
