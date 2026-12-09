/* Pemenang page: results grouped by prize in stage order, with undo and Excel export. */

function renderWinners() {
  const log = $("win-log");
  log.textContent = "";
  const has = state.winners.length > 0;
  $("win-empty").hidden = has;
  $("win-export").disabled = !has && !state.participants.length;
  const voided = state.winners.length - totalClaimed();
  $("win-stats").textContent = has
    ? `${totalClaimed()} dari ${totalQty()} hadiah sudah diterima` + (voided ? `, ${voided} hangus.` : ".")
    : "";

  const byPrize = new Map();
  for (const w of state.winners) {
    if (!byPrize.has(w.prizeId)) byPrize.set(w.prizeId, []);
    byPrize.get(w.prizeId).push(w);
  }
  const order = state.prizes.map((p) => p.id).filter((id) => byPrize.has(id));
  // Results for prizes deleted since keep their own group at the end.
  for (const id of byPrize.keys()) if (!order.includes(id)) order.push(id);

  for (const id of order) {
    const entries = byPrize.get(id);
    const prize = state.prizes.find((p) => p.id === id);
    const title = prize ? prize.name : entries[0].prizeName;
    const icon = prize ? prize.icon : entries[0].prizeIcon;
    const claimed = entries.filter((w) => w.status === "claimed").length;
    const list = el("ol", { class: "log-list" });
    entries.forEach((w, i) => {
      list.append(
        el(
          "li",
          { class: "log-item" + (w.status === "void" ? " is-void" : "") },
          el("span", { class: "log-rank", text: String(i + 1) }),
          el(
            "div",
            null,
            el("p", { class: "log-name", text: w.name }),
            el("p", { class: "log-meta" }, joinMeta(w.code, w.group, w.subGroup), w.status === "void" ? el("span", { class: "status status-void", text: " Hangus" }) : null)
          ),
          el("span", { class: "log-time", text: formatTime(w.at) }),
          el("button", { type: "button", class: "btn btn-sm", "aria-label": `Batalkan hasil ${w.name}`, onclick: () => undoWinner(w), text: "Batalkan" })
        )
      );
    });
    log.append(
      el(
        "section",
        { class: "log-group", "aria-label": title },
        el(
          "div",
          { class: "log-head" },
          el("h3", null, icon ? icon + " " : "", title),
          el("span", { class: "count", text: prize ? `${claimed} / ${prize.qty} diterima` : `${claimed} diterima (hadiah sudah dihapus)` })
        ),
        list
      )
    );
  }
}

async function undoWinner(w) {
  const ok = await confirmDialog({
    title: `Batalkan hasil ${w.name}?`,
    message:
      w.status === "claimed"
        ? `${w.name} kembali ke undian dan satu ${w.prizeName} kembali tersedia.`
        : `Status hangus dihapus dan ${w.name} kembali ke undian.`,
    ok: "Batalkan hasil",
  });
  if (!ok) return;
  update((s) => {
    s.winners = s.winners.filter((x) => x.id !== w.id);
  });
  toast("ok", `Hasil ${w.name} dibatalkan.`);
}

$("win-export").addEventListener("click", () => toast("ok", `Hasil diekspor ke ${exportResultsWorkbook(state)}.`));
