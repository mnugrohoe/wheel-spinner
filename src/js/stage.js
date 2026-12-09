/* The draw page: spinner engine, winner reveal, and the prize list. */

const draw = {
  phase: "idle", // idle | spinning | stopping | landed | reveal
  spinner: null,
  kind: null,
  itemsKey: null,
  items: [],
  groupStage: false,
  activeGroup: null,
  target: -1,
  p: 0,
  v: 0,
  last: 0,
  startedAt: 0,
  stopRequested: false,
  plan: null,
  lastIdx: -1,
  pending: null,
};

const isBusy = () => draw.phase !== "idle";
const groupOf = (p) => p.group || t("stage.noGroup");

/** Group round and participant round stop independently; this is the one for the round on screen. */
const stopModeKey = () => (draw.groupStage ? "stopGroup" : "stopPerson");
const stopMode = () => state.settings[stopModeKey()];

function mountSpinner() {
  const want = state.settings.spinner;
  if (draw.spinner && draw.kind === want) return;
  if (draw.spinner) draw.spinner.destroy();
  const host = $("stage-view");
  draw.spinner = want === "wall" ? createWall(host) : want === "wheel" ? createWheel(host) : createDrum(host);
  draw.kind = want;
  draw.itemsKey = null;
}

function buildItems() {
  const pool = drawPool();
  if (state.settings.groupFirst && !draw.activeGroup) {
    const counts = new Map();
    pool.forEach((p) => counts.set(groupOf(p), (counts.get(groupOf(p)) || 0) + 1));
    const items = [...counts.keys()].sort((a, b) => a.localeCompare(b, LANG)).map((g) => ({
      key: "g:" + g,
      label: g,
      sub: tn("stage.groupCount", counts.get(g)),
      group: g,
    }));
    return { groupStage: true, items };
  }
  const people = draw.activeGroup ? pool.filter((p) => groupOf(p) === draw.activeGroup) : pool;
  return {
    groupStage: false,
    items: people.map((p) => ({ key: p.id, label: p.name, sub: joinMeta(p.code, p.group, p.subGroup), person: p })),
  };
}

/** Why the draw button cannot be pressed right now, with where to fix it. Null when ready. */
function blockReason() {
  if (!state.participants.length) return { text: t("reason.noPeople"), href: "#peserta", link: t("reason.noPeopleLink") };
  if (!state.prizes.length) return { text: t("reason.noPrizes"), href: "#hadiah", link: t("reason.noPrizesLink") };
  if (!state.prizes.some((p) => remainingOf(p) > 0)) return { text: t("reason.allDone"), href: "#pemenang", link: t("reason.allDoneLink") };
  const prize = activePrize();
  if (!prize || remainingOf(prize) === 0) return { text: t("reason.prizeOut") };
  if (!drawPool().length) return { text: t("reason.poolEmpty"), href: "#pengaturan", link: t("reason.poolEmptyLink") };
  return null;
}

function setTicker(item, fallbackTitle, fallbackSub) {
  $("ticker-name").textContent = item ? item.label : fallbackTitle || "";
  $("ticker-sub").textContent = item ? item.sub || "" : fallbackSub || "";
}

function renderDraw() {
  // A prize that ran out or was deleted: move to the next one with stock.
  if (!activePrize() || (remainingOf(activePrize()) === 0 && !isBusy())) {
    const next = nextPrizeWithStock(state.activePrizeId);
    if (next && next.id !== state.activePrizeId) {
      state.activePrizeId = next.id;
      saveState();
    }
  }
  if (!state.settings.groupFirst) draw.activeGroup = null;
  if (draw.activeGroup && !isBusy() && !drawPool().some((p) => groupOf(p) === draw.activeGroup)) draw.activeGroup = null;

  const prize = activePrize();
  const reason = blockReason();

  // Stage heading
  const built = buildItems();
  if (!isBusy()) {
    draw.groupStage = built.groupStage;
    draw.items = built.items;
  }
  $("stage-kicker").textContent = !prize
    ? "Lucky Draw"
    : draw.groupStage
      ? t("stage.kickerGroup")
      : draw.activeGroup
        ? t("stage.kickerIn", { group: draw.activeGroup })
        : t("stage.kickerPrize");
  $("stage-icon").textContent = prize && prize.icon ? prize.icon : "";
  $("stage-prize").textContent = prize ? prize.name : state.event.name || "Lucky Draw";
  $("stage-meta").textContent = prize ? joinMeta(t("stage.left", { left: remainingOf(prize), qty: prize.qty }), prize.desc) : "";

  // Spinner or empty state
  const empty = reason && !isBusy() && !draw.items.length;
  $("stage-empty").hidden = !empty;
  $("stage-view").hidden = empty;
  if (empty) {
    $("stage-empty-text").textContent = reason.text;
    const link = $("stage-empty-link");
    link.hidden = !reason.href;
    if (reason.href) {
      link.href = reason.href;
      link.textContent = reason.link;
    }
  } else {
    mountSpinner();
    const key = draw.kind + "|" + draw.items.map((i) => i.key).join(",");
    if (!isBusy() && key !== draw.itemsKey) {
      draw.itemsKey = key;
      draw.spinner.setItems(draw.items, t(draw.groupStage ? "stage.readyGroup" : "stage.ready"));
    }
  }

  const showTicker = !empty && draw.spinner && draw.spinner.showsTicker;
  $("ticker").hidden = !showTicker;
  if (showTicker && !isBusy()) {
    setTicker(null, t(draw.groupStage ? "stage.readyGroup" : "stage.ready"), tn(draw.groupStage ? "stage.tickerGroups" : "stage.tickerPeople", draw.items.length));
  }

  // Draw button
  const btn = $("btn-draw");
  const labels = {
    idle: t(draw.groupStage ? "draw.group" : "draw.spin"),
    spinning: draw.stopRequested ? t("draw.stopping") : t("draw.stop"),
    stopping: t("draw.stopping"),
    landed: t(draw.groupStage ? "draw.landedGroup" : "draw.landed"),
    reveal: t("draw.spin"),
  };
  btn.textContent = labels[draw.phase];
  btn.dataset.phase = draw.phase;
  btn.disabled = draw.phase === "idle" ? !!reason : draw.phase !== "spinning" || draw.stopRequested;

  let hint = "";
  if (reason && draw.phase === "idle") hint = reason.text;
  else if (draw.phase === "spinning" && stopMode() === "manual" && !draw.stopRequested) hint = t("draw.hintManual");
  $("draw-hint").textContent = hint;
  $("btn-change-group").hidden = !draw.activeGroup || isBusy();

  // The stop-mode toggle edits the round on screen: the group round or the participant round.
  $("mode-seg").setAttribute("aria-label", t(draw.groupStage ? "mode.labelGroup" : "mode.labelPerson"));
  for (const b of $("mode-seg").querySelectorAll("button")) {
    b.setAttribute("aria-pressed", String(b.dataset.mode === stopMode()));
    b.disabled = isBusy();
  }
  renderPrizeList();
}

function renderPrizeList() {
  const list = $("rail-prizes");
  list.textContent = "";
  $("rail-prizes-empty").hidden = state.prizes.length > 0;
  for (const p of state.prizes) {
    const left = remainingOf(p);
    list.append(
      el(
        "li",
        null,
        el(
          "button",
          {
            type: "button",
            class: left === 0 ? "pick is-out" : "pick",
            "aria-pressed": String(p.id === state.activePrizeId),
            disabled: left === 0 || isBusy(),
            onclick: () => update((s) => (s.activePrizeId = p.id)),
          },
          el("span", { class: "pick-icon", "aria-hidden": "true", text: p.icon || "" }),
          el("span", { class: "pick-name", text: p.name }),
          el("span", { class: "pick-count", text: left === 0 ? t("stage.out") : `${left} / ${p.qty}` })
        )
      )
    );
  }
}

/* ---------- spin engine ---------- */

function onDrawButton() {
  if (draw.phase === "idle") startDraw();
  else if (draw.phase === "spinning") {
    draw.stopRequested = true;
    renderDraw();
  }
}

function startDraw() {
  if (draw.phase !== "idle" || blockReason() || !draw.items.length) return;
  Sound.unlock();
  closeOverlays();
  draw.target = randomInt(draw.items.length);
  draw.spinner.start();
  draw.stopRequested = false;
  beginSpin();
}

function beginSpin() {
  draw.phase = "spinning";
  draw.v = 0;
  draw.startedAt = draw.last = performance.now();
  draw.lastIdx = -1;
  renderDraw();
  requestAnimationFrame(frame);
}

function beginStop(now) {
  const decel = prefersReducedMotion() ? 0.9 : 3.4;
  // Ease-out cubic starts at 3x its average speed, so this distance keeps the speed continuous.
  const minDistance = (draw.v * decel) / 3;
  const pf = draw.spinner.land(draw.p, minDistance, draw.target);
  const d = pf - draw.p;
  draw.plan = { p0: draw.p, d, pf, t0: now, D: (3 * d) / draw.v };
  draw.phase = "stopping";
  renderDraw();
}

function frame(now) {
  const dt = Math.min(0.05, (now - draw.last) / 1000);
  draw.last = now;

  if (draw.phase === "spinning") {
    const reduced = prefersReducedMotion();
    const top = draw.spinner.speed();
    const ramp = reduced ? 1 : Math.min(1, (now - draw.startedAt) / 500);
    draw.v = top * (0.15 + 0.85 * ramp);
    draw.p += draw.v * dt;
    const elapsed = (now - draw.startedAt) / 1000;
    const duration = reduced ? Math.min(state.settings.duration, 1.2) : state.settings.duration;
    const auto = stopMode() === "auto";
    if ((auto && elapsed >= duration) || (draw.stopRequested && elapsed >= (auto ? Math.min(1.2, duration) : duration))) {
      beginStop(now);
    }
  } else if (draw.phase === "stopping") {
    const pl = draw.plan;
    const t = Math.min(1, (now - pl.t0) / (pl.D * 1000));
    draw.p = pl.p0 + pl.d * (1 - Math.pow(1 - t, 3));
    if (t >= 1) {
      draw.p = pl.pf;
      draw.spinner.render(draw.p);
      landed();
      return;
    }
  }

  draw.spinner.render(draw.p);
  const idx = draw.spinner.indexAt(draw.p);
  if (idx !== draw.lastIdx) {
    draw.lastIdx = idx;
    Sound.tick();
    if (draw.spinner.onTick) draw.spinner.onTick();
    if (draw.spinner.showsTicker) setTicker(draw.items[idx]);
  }
  requestAnimationFrame(frame);
}

function landed() {
  draw.phase = "landed";
  draw.spinner.setLanded(true);
  const item = draw.items[draw.target];
  if (draw.spinner.showsTicker) setTicker(item);
  renderDraw();

  if (draw.groupStage) {
    Sound.chime();
    // Leave the group lit long enough for the room to read it, then load its names.
    setTimeout(() => {
      draw.activeGroup = item.group;
      draw.phase = "idle";
      draw.spinner.setLanded(false);
      renderDraw();
      $("btn-draw").focus();
    }, 1500);
    return;
  }
  setTimeout(() => openReveal(item.person, activePrize()), 450);
}

/* ---------- reveal ---------- */

const revealDialog = $("reveal");
const fireConfetti = window.confetti ? confetti.create($("confetti"), { resize: true, disableForReducedMotion: true }) : null;

function celebrate() {
  if (!fireConfetti) return;
  const colors = ["#f2b33d", "#ffd77a", "#f5efe3", "#c98a10"];
  // Small screens get fewer pieces so the name stays readable.
  const scale = Math.min(1, window.innerWidth / 1200);
  fireConfetti({ particleCount: Math.round(60 + 110 * scale), spread: 95, startVelocity: 55, origin: { x: 0.5, y: 0.55 }, colors });
  const end = Date.now() + 1900;
  (function sides() {
    const count = scale < 0.6 ? 2 : 5;
    fireConfetti({ particleCount: count, angle: 60, spread: 60, origin: { x: 0, y: 0.8 }, colors });
    fireConfetti({ particleCount: count, angle: 120, spread: 60, origin: { x: 1, y: 0.8 }, colors });
    if (Date.now() < end && revealDialog.open) requestAnimationFrame(sides);
  })();
}

function openReveal(person, prize) {
  draw.phase = "reveal";
  draw.pending = { person, prize };
  $("rv-name").textContent = person.name;
  $("rv-meta").textContent = joinMeta(person.code, person.group, person.subGroup);
  $("rv-prize").textContent = (prize.icon ? prize.icon + " " : "") + prize.name;
  renderDraw();
  revealDialog.showModal();
  celebrate();
  Sound.fanfare();
  setTimeout(() => revealDialog.open && Sound.applause(), 300);
}

function closeReveal() {
  draw.pending = null;
  if (revealDialog.open) revealDialog.close();
  if (fireConfetti) fireConfetti.reset();
  draw.phase = "idle";
  draw.spinner.setLanded(false);
  renderDraw();
  $("btn-draw").focus();
}

function claimPending() {
  const pend = draw.pending;
  if (!pend) return;
  recordWinner(pend.person, pend.prize, "claimed");
  let msg = t("toast.claimed", { name: pend.person.name, prize: pend.prize.name });
  if (remainingOf(pend.prize) === 0) {
    const next = nextPrizeWithStock(pend.prize.id);
    if (next) {
      update((s) => (s.activePrizeId = next.id));
      msg += " " + t("toast.prizeOutNext", { prize: pend.prize.name, next: next.name });
    } else msg += " " + t("toast.allClaimed");
  }
  if (state.settings.groupFirst) draw.activeGroup = null;
  toast("ok", msg);
  closeReveal();
}

function voidPending() {
  const pend = draw.pending;
  if (!pend) return;
  recordWinner(pend.person, pend.prize, "void");
  toast("ok", t("toast.void", { name: pend.person.name, prize: pend.prize.name }));
  closeReveal();
}

function redrawPending() {
  if (!draw.pending) return;
  closeReveal();
  setTimeout(startDraw, 250);
}

$("btn-draw").addEventListener("click", onDrawButton);
$("btn-change-group").addEventListener("click", () => {
  draw.activeGroup = null;
  renderDraw();
});
$("rv-claim").addEventListener("click", claimPending);
$("rv-void").addEventListener("click", voidPending);
$("rv-redraw").addEventListener("click", redrawPending);
$("rv-cancel").addEventListener("click", closeReveal);
revealDialog.addEventListener("cancel", (e) => {
  e.preventDefault();
  closeReveal();
});

new ResizeObserver(() => draw.spinner && draw.spinner.resize()).observe($("stage-view"));
