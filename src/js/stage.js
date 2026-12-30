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
  if (empty) delete $("page-undian").dataset.kind;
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
    // Set before the names are laid out: the wheel and the name wall sit in their own column.
    $("page-undian").dataset.kind = draw.kind;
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
  renderPrizeList();
  startIdle();
  $("page-undian").dataset.phase = draw.phase;
  $("stage-counts").textContent = t("stage.counts", { total: state.participants.length, pool: drawPool().length, won: totalClaimed() });
}

/* ---------- idle motion: the spinner drifts while it waits ---------- */

let idleFrame = 0;
let idleLast = 0;

const canIdle = () =>
  draw.phase === "idle" && currentPage === "undian" && draw.spinner && draw.spinner.idleSpeed && draw.items.length > 1 && !$("stage-view").hidden && !prefersReducedMotion();

/** Silent and unhurried. It moves draw.p itself, so a spin picks up exactly where the drift left off. */
function idleStep(now) {
  if (!canIdle()) {
    idleFrame = 0;
    return;
  }
  draw.p += draw.spinner.idleSpeed() * Math.min(0.05, (now - idleLast) / 1000);
  idleLast = now;
  draw.spinner.render(draw.p);
  idleFrame = requestAnimationFrame(idleStep);
}

function startIdle() {
  if (idleFrame || !canIdle()) return;
  idleLast = performance.now();
  idleFrame = requestAnimationFrame(idleStep);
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

/*
  Slow-down before the stop. Speed falls with the distance left, so every name takes about 1.3x
  longer to pass than the one before it (a Fibonacci-like stretch) until it creeps into place.
*/
const STOP_SECONDS = 5.5;
const CRAWL = 26; // full spin speed / speed of the very last step

function beginStop(now) {
  const seconds = prefersReducedMotion() ? 0.9 : STOP_SECONDS;
  const end = draw.v / CRAWL;
  const rate = (1 - 1 / CRAWL) / (end * seconds);
  const slow = Math.log(CRAWL) / rate; // distance covered while slowing down
  const pf = draw.spinner.land(draw.p, slow, draw.target);
  // Any distance beyond that (a wheel finishing its turn) is covered at full speed first.
  const cruise = (pf - draw.p - slow) / draw.v;
  draw.plan = { p0: draw.p, v: draw.v, pf, end, rate, cruise, seconds, t0: now };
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
    const elapsed = (now - pl.t0) / 1000;
    const slowing = elapsed - pl.cruise;
    if (slowing >= pl.seconds) {
      draw.p = pl.pf;
      draw.spinner.render(draw.p);
      landed();
      return;
    }
    draw.p = slowing < 0 ? pl.p0 + pl.v * elapsed : pl.pf + Math.log(1 / CRAWL + pl.rate * pl.end * slowing) / pl.rate;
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
function openReveal(person, prize) {
  draw.phase = "reveal";
  draw.pending = { person, prize };
  $("rv-name").textContent = person.name;
  $("rv-meta").textContent = joinMeta(person.code, person.group, person.subGroup);
  $("rv-prize").textContent = (prize.icon ? prize.icon + " " : "") + prize.name;
  renderDraw();
  revealDialog.showModal();
  if (window.FX) FX.win(revealDialog);
  Sound.fanfare();
  setTimeout(() => revealDialog.open && Sound.applause(), 300);
}

function closeReveal() {
  draw.pending = null;
  if (window.FX) FX.stop();
  if (revealDialog.open) revealDialog.close();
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
