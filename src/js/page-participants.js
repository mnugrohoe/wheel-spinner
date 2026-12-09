/* Peserta page: searchable list, add/edit, exclude, delete, import and export. */

let editingParticipantId = null;

function renderParticipants() {
  const status = participantStatusMap();
  const counts = { active: 0, won: 0, void: 0, excluded: 0 };
  status.forEach((st) => counts[st]++);
  const total = state.participants.length;
  $("part-stats").innerHTML = "";
  $("part-stats").append(
    el("strong", { text: String(total) }), " ",
    t("part.stats", counts)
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
  $("part-empty").textContent = total ? t("part.noMatch", { q: $("part-search").value.trim() }) : t("part.empty");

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
        el("td", null, el("span", { class: `status status-${st}`, text: statusLabel(st) })),
        el(
          "td",
          null,
          el(
            "div",
            { class: "row-actions" },
            el("button", { type: "button", class: "btn btn-sm", "aria-label": t("common.editAria", { name: p.name }), onclick: () => openParticipantForm(p), text: t("common.edit") }),
            el("button", {
              type: "button",
              class: "btn btn-sm",
              "aria-label": t(p.excluded ? "part.includeAria" : "part.excludeAria", { name: p.name }),
              onclick: () => toggleExcluded(p),
              text: t(p.excluded ? "part.include" : "part.exclude"),
            }),
            el("button", { type: "button", class: "btn btn-sm btn-danger", "aria-label": t("common.deleteAria", { name: p.name }), onclick: () => deleteParticipant(p), text: t("common.delete") })
          )
        )
      )
    );
  });
  body.append(frag);
}

function openParticipantForm(p) {
  editingParticipantId = p ? p.id : null;
  $("ptd-title").textContent = t(p ? "part.f.titleEdit" : "part.f.titleAdd");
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
    ? t("part.err.name")
    : dup
      ? record.code
        ? t("part.err.dupCode", { code: record.code, name: dup.name })
        : t("part.err.dupName", { name: dup.name })
      : null;
  if (error) {
    $("ptd-error").textContent = error;
    $("ptd-error").hidden = false;
    (record.name && record.code ? $("ptd-code") : $("ptd-name")).focus();
    return;
  }
  if (editingParticipantId) {
    update((s) => Object.assign(s.participants.find((p) => p.id === editingParticipantId), record));
    toast("ok", t("toast.updated", { name: record.name }));
  } else {
    addParticipants([record]);
    toast("ok", t("toast.added", { name: record.name }));
  }
  $("part-dialog").close();
});

function toggleExcluded(p) {
  update((s) => {
    const x = s.participants.find((y) => y.id === p.id);
    x.excluded = !x.excluded;
  });
  toast("ok", t(p.excluded ? "part.toastExcluded" : "part.toastIncluded", { name: p.name }));
}

async function deleteParticipant(p) {
  const ok = await confirmDialog({
    title: t("common.deleteTitle", { name: p.name }),
    message: t("part.delMsg"),
    ok: t("part.delOk"),
    danger: true,
  });
  if (!ok) return;
  update((s) => {
    s.participants = s.participants.filter((x) => x.id !== p.id);
  });
  toast("ok", t("toast.deleted", { name: p.name }));
}

$("part-search").addEventListener("input", renderParticipants);
$("part-add").addEventListener("click", () => openParticipantForm(null));
$("part-import").addEventListener("click", () => $("part-file").click());
$("part-template").addEventListener("click", downloadTemplate);
$("part-export").addEventListener("click", () => toast("ok", t("part.exported", { file: exportParticipantsWorkbook(state) })));

$("part-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  toast("info", t("part.reading", { file: file.name }));
  try {
    const { items, blank } = await readParticipantFile(file);
    const { added, duplicates } = addParticipants(items);
    const parts = [t("part.imp.added", { n: added })];
    if (duplicates) parts.push(t("part.imp.dups", { n: duplicates }));
    if (blank) parts.push(t("part.imp.blank", { n: blank }));
    toast("ok", t("imp.done", { file: file.name, parts: parts.join(", ") }));
  } catch (err) {
    toast("error", err instanceof ImportError ? err.message : t("err.readFail", { file: file.name, msg: err.message }));
  }
});
