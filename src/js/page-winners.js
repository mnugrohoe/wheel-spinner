/* Pemenang page: results grouped by prize in stage order, with undo and Excel export. */

function renderWinners() {
  const log = $("win-log");
  log.textContent = "";
  const has = state.winners.length > 0;
  $("win-empty").hidden = has;
  $("win-export").disabled = !has && !state.participants.length;
  const voided = state.winners.length - totalClaimed();
  $("win-stats").textContent = has
    ? t("win.stats", { claimed: totalClaimed(), qty: totalQty() }) + (voided ? " " + t("win.statsVoid", { n: voided }) : "")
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
            el("p", { class: "log-meta" }, joinMeta(w.code, w.group, w.subGroup), w.status === "void" ? el("span", { class: "status status-void", text: " " + t("status.void") }) : null)
          ),
          el("span", { class: "log-time", text: formatTime(w.at) }),
          el("button", { type: "button", class: "btn btn-sm", "aria-label": t("win.undoAria", { name: w.name }), onclick: () => undoWinner(w), text: t("win.undo") })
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
          el("span", { class: "count", text: prize ? t("win.count", { claimed, qty: prize.qty }) : t("win.countGone", { claimed }) })
        ),
        list
      )
    );
  }
}

async function undoWinner(w) {
  const ok = await confirmDialog({
    title: t("win.undoTitle", { name: w.name }),
    message: t(w.status === "claimed" ? "win.undoClaimed" : "win.undoVoid", { name: w.name, prize: w.prizeName }),
    ok: t("win.undoOk"),
  });
  if (!ok) return;
  update((s) => {
    s.winners = s.winners.filter((x) => x.id !== w.id);
  });
  toast("ok", t("win.undone", { name: w.name }));
}

$("win-export").addEventListener("click", () => toast("ok", t("win.exported", { file: exportResultsWorkbook(state) })));
