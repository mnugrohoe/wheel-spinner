/* Remote, keyboard and gamepad input, plus the stage overlays (prize list, key hints, menu). */

/* ---------- binding names ---------- */

const PAD_NAMES = { 0: "A", 1: "B", 2: "X", 3: "Y", 4: "LB", 5: "RB", 6: "LT", 7: "RT", 8: "Back", 9: "Start", 10: "L3", 11: "R3", 12: "D-Up", 13: "D-Down", 14: "D-Left", 15: "D-Right", 16: "Home" };
const KEY_SYMBOLS = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Escape: "Esc", PageUp: "Page Up", PageDown: "Page Down" };

/** Stable name for a key press: letters lowercase, the space bar spelled out. */
function keyName(e) {
  if (e.key === " ") return "Space";
  return e.key.length === 1 ? e.key.toLowerCase() : e.key;
}

function bindingLabel(binding) {
  const at = binding.indexOf(":");
  const kind = binding.slice(0, at);
  const value = binding.slice(at + 1);
  if (kind === "pad") return `${t("pad.name")} ${PAD_NAMES[value] ?? "#" + value}`;
  if (value === "Space") return t("key.space");
  if (KEY_SYMBOLS[value]) return KEY_SYMBOLS[value];
  return value.length === 1 ? value.toUpperCase() : value;
}

const bindingsFor = (action) => (state.settings.bindings && state.settings.bindings[action]) || [];

/* ---------- running actions ---------- */

function currentContext() {
  if ($("reveal").open) return "reveal";
  if (document.querySelector("dialog[open]")) return null;
  return currentPage === "undian" ? "stage" : null;
}

function stepPrize(dir) {
  if (isBusy()) return;
  const next = nextPrizeWithStock(state.activePrizeId, dir);
  if (next) update((s) => (s.activePrizeId = next.id));
}

const RUN = {
  draw: () => {
    if (!$("btn-draw").disabled) onDrawButton();
  },
  prevPrize: () => stepPrize(-1),
  nextPrize: () => stepPrize(1),
  mode: () => {
    if (!isBusy()) setSetting(stopModeKey(), stopMode() === "auto" ? "manual" : "auto");
  },
  prizes: () => toggleOverlay("drawer"),
  hints: () => toggleOverlay("hints"),
  claim: () => claimPending(),
  void: () => voidPending(),
  redraw: () => redrawPending(),
  cancel: () => (currentContext() === "reveal" ? closeReveal() : closeOverlays()),
};

/** Runs whatever the current screen has bound to this input. Returns true when something ran. */
function perform(binding) {
  const ctx = currentContext();
  if (!ctx) return false;
  const action = Object.keys(ACTIONS).find((a) => ACTIONS[a].includes(ctx) && bindingsFor(a).includes(binding));
  if (!action) return false;
  RUN[action]();
  return true;
}

/* ---------- binding editor (used by Pengaturan) ---------- */

let capture = null; // { action } while waiting for the next key or controller button

function startCapture(action) {
  capture = { action };
  renderSettings();
}
function stopCapture() {
  capture = null;
  renderSettings();
}

function addBinding(action, binding) {
  let movedFrom = null;
  update((s) => {
    const all = s.settings.bindings;
    for (const other of Object.keys(ACTIONS)) {
      if (other === action || !ACTIONS[other].some((c) => ACTIONS[action].includes(c))) continue;
      const i = all[other].indexOf(binding);
      if (i >= 0) {
        all[other].splice(i, 1);
        movedFrom = other;
      }
    }
    if (!all[action].includes(binding)) all[action].push(binding);
  });
  const vars = { input: bindingLabel(binding), action: t("action." + action), from: movedFrom ? t("action." + movedFrom) : "" };
  toast("ok", t(movedFrom ? "bind.moved" : "bind.added", vars));
}

function removeBinding(action, binding) {
  update((s) => (s.settings.bindings[action] = s.settings.bindings[action].filter((b) => b !== binding)));
}

function resetBindings() {
  update((s) => (s.settings.bindings = cloneBindings(DEFAULT_BINDINGS)));
}

function captured(binding) {
  const { action } = capture;
  capture = null;
  addBinding(action, binding);
}

// Runs before everything else (capture phase) so a key being bound never also triggers its action.
document.addEventListener(
  "keydown",
  (e) => {
    if (!capture) return;
    if (["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab"].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === "Escape") stopCapture();
    else captured("key:" + keyName(e));
  },
  true
);

/* ---------- keyboard and presentation remote ---------- */

let lastInput = "pointer";
document.addEventListener("pointerdown", () => (lastInput = "pointer"), true);

document.addEventListener("keydown", (e) => {
  lastInput = "key";
  if (capture || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
  const target = e.target;
  if (target.closest("input, textarea, select")) return;
  const key = keyName(e);
  // Space and Enter on a focused button or link keep their normal meaning.
  if ((key === "Space" || key === "Enter") && target.closest("button, a, summary")) return;
  if (perform("key:" + key)) e.preventDefault();
});

/* ---------- gamepad ---------- */

const padHeld = new Map();
let padLoop = 0;

const padShortName = (id) => String(id).split(" (")[0].trim() || "Gamepad";
const connectedPads = () => [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((p) => p && p.connected);

function pollPads() {
  const pads = connectedPads();
  for (const pad of pads) {
    pad.buttons.forEach((b, i) => {
      const id = pad.index + ":" + i;
      if (b.pressed && !padHeld.get(id)) {
        lastInput = "pad";
        if (capture) captured("pad:" + i);
        else perform("pad:" + i);
      }
      padHeld.set(id, b.pressed);
    });
  }
  padLoop = pads.length ? requestAnimationFrame(pollPads) : 0;
}

window.addEventListener("gamepadconnected", (e) => {
  // The button that woke the pad up is still down; remember it so it does not fire an action.
  e.gamepad.buttons.forEach((b, i) => padHeld.set(e.gamepad.index + ":" + i, b.pressed));
  toast("ok", t("pad.connected", { name: padShortName(e.gamepad.id) }));
  if (!padLoop) padLoop = requestAnimationFrame(pollPads);
  if (currentPage === "pengaturan") renderSettings();
});
window.addEventListener("gamepaddisconnected", () => {
  toast("info", t("pad.disconnected"));
  if (currentPage === "pengaturan") renderSettings();
});

/* ---------- stage overlays ---------- */

const OVERLAYS = {
  drawer: { node: "prize-drawer", button: "btn-prizes" },
  hints: { node: "hint-panel", button: "btn-hints" },
  menu: { node: "stage-menu", button: "btn-menu" },
};

function isOverlayOpen(name) {
  const node = $(OVERLAYS[name].node);
  return name === "drawer" ? !node.inert : !node.hidden;
}

function setOverlay(name, open) {
  const { node: nodeId, button } = OVERLAYS[name];
  const node = $(nodeId);
  if (open === isOverlayOpen(name)) return;
  if (open) for (const other of Object.keys(OVERLAYS)) if (other !== name) setOverlay(other, false);
  const hadFocus = node.contains(document.activeElement);
  if (name === "drawer") {
    node.inert = !open;
    node.classList.toggle("is-open", open);
  } else node.hidden = !open;
  $(button).setAttribute("aria-expanded", String(open));
  if (open && lastInput !== "pointer") {
    // Keyboard and controller users land on something useful; pointer users keep their focus.
    const first = node.querySelector('.pick[aria-pressed="true"]:not(:disabled), button:not(:disabled), a[href]');
    if (first) first.focus();
  }
  if (!open && hadFocus) {
    if (lastInput === "key") $(button).focus();
    else document.activeElement.blur();
  }
}

const toggleOverlay = (name) => setOverlay(name, !isOverlayOpen(name));

function closeOverlays() {
  for (const name of Object.keys(OVERLAYS)) setOverlay(name, false);
}

for (const [name, { button }] of Object.entries(OVERLAYS)) {
  $(button).addEventListener("click", (e) => {
    toggleOverlay(name);
    // After a mouse click, hand the keyboard back to the draw keys instead of the toolbar button.
    if (e.detail) e.currentTarget.blur();
  });
}
$("drawer-close").addEventListener("click", () => setOverlay("drawer", false));

// A click anywhere else puts the overlays away.
document.addEventListener("pointerdown", (e) => {
  for (const [name, { node, button }] of Object.entries(OVERLAYS)) {
    if (isOverlayOpen(name) && !$(node).contains(e.target) && !$(button).contains(e.target)) setOverlay(name, false);
  }
});
// Picking a page or a setting in the menu ends the menu.
$("stage-menu").addEventListener("click", (e) => {
  if (e.target.closest("a")) setOverlay("menu", false);
});

for (const b of $("mode-seg").querySelectorAll("button")) {
  b.addEventListener("click", (e) => {
    setSetting(stopModeKey(), b.dataset.mode);
    if (e.detail) b.blur();
  });
}

/* ---------- hints and key caps, built from the live bindings ---------- */

function renderControlsUi() {
  const body = $("hint-body");
  body.textContent = "";
  for (const [ctx, titleKey] of [["stage", "hints.stage"], ["reveal", "hints.reveal"]]) {
    body.append(el("h3", { class: "hint-h", text: t(titleKey) }));
    const list = el("dl", { class: "hint-list" });
    for (const action of Object.keys(ACTIONS).filter((a) => ACTIONS[a].includes(ctx))) {
      const chips = bindingsFor(action).map((b) => el("kbd", { text: bindingLabel(b) }));
      list.append(el("dt", { text: t("action." + action) }), el("dd", null, chips.length ? chips : el("span", { class: "muted", text: t("bind.none") })));
    }
    body.append(list);
  }
  document.querySelectorAll("[data-kbd]").forEach((kbd) => {
    const all = bindingsFor(kbd.dataset.kbd);
    const first = all.find((b) => b.startsWith("key:")) || all[0];
    kbd.textContent = first ? bindingLabel(first) : "";
    kbd.hidden = !first;
  });
}
