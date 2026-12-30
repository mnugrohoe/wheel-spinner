/* Persistent state, saved to localStorage on every change. */

const STORE_KEY = "luckydraw_v4";
const LEGACY_KEYS = ["luckydraw_v3", "luckydraw_v2"];
const LOGO_MAX_PX = 480;

const statusLabel = (st) => t("status." + st);

/* Remote and controller bindings. Each action lists the inputs that trigger it: "key:<name>" or "pad:<button>".
   Actions share a context ("stage" while drawing, "reveal" while a winner is on screen); the same input may
   serve different actions in different contexts, like A = draw on the stage and A = accept in the reveal. */
const ACTIONS = {
  draw: ["stage"],
  prevPrize: ["stage"],
  nextPrize: ["stage"],
  prizes: ["stage"],
  hints: ["stage"],
  claim: ["reveal"],
  void: ["reveal"],
  redraw: ["reveal"],
  cancel: ["stage", "reveal"],
};
const DEFAULT_BINDINGS = {
  draw: ["key:Space", "key:Enter", "key:ArrowRight", "key:ArrowDown", "key:PageDown", "pad:0"],
  prevPrize: ["key:ArrowLeft", "key:PageUp", "pad:14"],
  nextPrize: ["key:ArrowUp", "pad:15"],
  prizes: ["key:p", "pad:5"],
  hints: ["key:?", "key:h", "pad:9"],
  claim: ["key:c", "pad:0"],
  void: ["key:v", "pad:3"],
  redraw: ["key:r", "pad:2"],
  cancel: ["key:Escape", "pad:1"],
};
const cloneBindings = (b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.slice()]));

/* Tailwind color families offered in Pengaturan. "classic" is last year's blue on white. */
const ACCENTS = ["classic", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"];
const BASES = ["classic", "slate", "gray", "zinc", "neutral", "stone"];
// Too light for white text on shade 600: these use shade 400 with near-black text.
const BRIGHT_ACCENTS = ["amber", "yellow", "lime"];

/** Publishes the chosen families as --a-* and --b-* variables; "classic" leaves the CSS fallbacks. */
function applyPalette({ accent, base }) {
  const style = document.documentElement.style;
  const set = (name, value) => (value ? style.setProperty(name, value) : style.removeProperty(name));
  const a = accent !== "classic" && ACCENTS.includes(accent) ? accent : null;
  const b = base !== "classic" && BASES.includes(base) ? base : null;
  const color = (family, shade) => family && `var(--color-${family}-${shade})`;
  const bright = BRIGHT_ACCENTS.includes(a);
  set("--a-main", color(a, bright ? 400 : 600));
  set("--a-on", color(a, 0) && (bright ? color(a, 950) : "#ffffff"));
  for (const shade of [100, 200, 300, 400, 500, 800]) set("--a-" + shade, color(a, shade));
  for (const shade of [50, 100, 200, 300, 600, 700, 800, 900, 950]) set("--b-" + shade, color(b, shade));
}

function defaultSettings() {
  return {
    theme: "light",
    // Saves from before the light redesign switch to light once; after that the choice is kept.
    look: 2,
    accent: "classic",
    base: "classic",
    lang: "id",
    spinner: "drum",
    groupFirst: false,
    // How each round stops, independent of each other: the group round and the participant round.
    stopGroup: "auto",
    stopPerson: "auto",
    duration: 6,
    allowRewin: false,
    bindings: cloneBindings(DEFAULT_BINDINGS),
    sound: true,
    volSpin: 60,
    volWin: 80,
  };
}

function emptyState() {
  return {
    version: 4,
    event: { name: "Lucky Draw Doorprize", subtitle: "", logo: null },
    prizes: [],
    participants: [],
    winners: [],
    activePrizeId: null,
    settings: defaultSettings(),
  };
}

function normalizeState(s) {
  const base = emptyState();
  const list = (v) => (Array.isArray(v) ? v : []);
  // Older saves had one stop mode for everything.
  const saved = s.settings || {};
  if (saved.stopMode && !saved.stopPerson) saved.stopPerson = saved.stopGroup = saved.stopMode;
  delete saved.stopMode;
  delete saved.countdown;
  if (s.settings && !saved.look) saved.theme = "light";
  return {
    ...base,
    event: { ...base.event, ...(s.event || {}) },
    prizes: list(s.prizes),
    participants: list(s.participants),
    winners: list(s.winners),
    activePrizeId: s.activePrizeId || null,
    settings: {
      ...base.settings,
      ...(s.settings || {}),
      // Saved bindings override defaults per action, so an action added later still gets its defaults.
      bindings: { ...base.settings.bindings, ...((s.settings && s.settings.bindings) || {}) },
    },
  };
}

/** Converts data saved by the previous LuckyDraw app (v2/v3) into this format. */
function migrateLegacy(old) {
  const s = emptyState();
  const ev = old.event || {};
  s.event = {
    name: ev.name || "Lucky Draw",
    subtitle: ev.subtitle && ev.subtitle !== "Powered by LuckyDraw App" ? ev.subtitle : "",
    logo: ev.logo || null,
  };
  s.prizes = (old.prizes || []).map((p) => ({
    id: p.id || uid(),
    name: String(p.name || "Hadiah"),
    qty: Math.max(1, parseInt(p.qty, 10) || 1),
    icon: p.icon || "",
    desc: p.desc || "",
  }));
  s.participants = (old.participants || []).map((p) => ({
    id: p.id || uid(),
    code: p.pid || "",
    name: String(p.name || ""),
    group: p.group || "",
    subGroup: "",
    excluded: p.status === "void",
  }));
  s.winners = (old.winners || [])
    .filter((w) => w.status === "claimed" || w.status === "pending" || w.status === "voided")
    .map((w) => ({
      id: w.id || uid(),
      participantId: w.participantId,
      code: w.pid || "",
      name: w.name,
      group: w.group || "",
      subGroup: "",
      prizeId: w.prizeId,
      prizeName: w.prizeName,
      prizeIcon: w.prizeIcon || "",
      status: w.status === "voided" ? "void" : "claimed",
      at: new Date(w.timestamp || Date.now()).toISOString(),
    }));
  const o = old.settings || {};
  Object.assign(s.settings, {
    sound: o.sfxEnabled !== false,
    volSpin: o.volSpin ?? 60,
    volWin: o.volWin ?? 80,
    duration: clamp(parseInt(o.spinDuration, 10) || 6, 2, 15),
    allowRewin: !!o.allowRewin,
  });
  if (o.theme === "light" || o.theme === "dark") s.settings.theme = o.theme;
  s.activePrizeId = s.prizes[0] ? s.prizes[0].id : null;
  return s;
}

let migratedFrom = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return normalizeState(JSON.parse(raw));
    for (const key of LEGACY_KEYS) {
      const legacy = localStorage.getItem(key);
      if (legacy) {
        migratedFrom = key;
        return migrateLegacy(JSON.parse(legacy));
      }
    }
  } catch (err) {
    console.error("Saved data could not be read", err);
  }
  return emptyState();
}

let state = loadState();
setLang(state.settings.lang);
const listeners = new Set();

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    return true;
  } catch {
    toast("error", t("err.storageFull"));
    return false;
  }
}

function onStateChange(fn) {
  listeners.add(fn);
}

/** The single way to change state: mutate inside fn, then everything saves and re-renders. */
function update(fn) {
  fn(state);
  saveState();
  listeners.forEach((l) => l());
}

/* ---------- selectors ---------- */

function claimedCount(prizeId) {
  let n = 0;
  for (const w of state.winners) if (w.status === "claimed" && w.prizeId === prizeId) n++;
  return n;
}

const remainingOf = (prize) => Math.max(0, prize.qty - claimedCount(prize.id));
const activePrize = () => state.prizes.find((p) => p.id === state.activePrizeId) || null;
const totalQty = () => state.prizes.reduce((sum, p) => sum + p.qty, 0);
const totalClaimed = () => state.winners.filter((w) => w.status === "claimed").length;

/** id → active | won | void | excluded */
function participantStatusMap() {
  const map = new Map();
  for (const p of state.participants) map.set(p.id, p.excluded ? "excluded" : "active");
  for (const w of state.winners) {
    const cur = map.get(w.participantId);
    if (!cur || cur === "excluded") continue;
    if (w.status === "void") map.set(w.participantId, "void");
    else if (cur === "active") map.set(w.participantId, "won");
  }
  return map;
}

/** Who can still be drawn. Forfeited and excluded people never return; past winners only with re-win on. */
function drawPool() {
  const status = participantStatusMap();
  return state.participants.filter((p) => {
    const st = status.get(p.id);
    return st === "active" || (st === "won" && state.settings.allowRewin);
  });
}

function nextPrizeWithStock(fromId, dir = 1) {
  const list = state.prizes;
  if (!list.length) return null;
  const start = list.findIndex((p) => p.id === fromId);
  for (let i = 1; i <= list.length; i++) {
    const p = list[mod(start + dir * i, list.length)];
    if (remainingOf(p) > 0) return p;
  }
  return null;
}

/* ---------- mutations used by several pages ---------- */

const dedupKey = (p) => (p.code ? "c:" + p.code.toLowerCase() : "n:" + p.name.toLowerCase() + "|" + (p.group || "").toLowerCase());

/** Adds participants, skipping anyone already in the list or repeated in the import. */
function addParticipants(records) {
  const seen = new Set(state.participants.map(dedupKey));
  let added = 0;
  let duplicates = 0;
  update((s) => {
    for (const r of records) {
      const key = dedupKey(r);
      if (seen.has(key)) {
        duplicates++;
        continue;
      }
      seen.add(key);
      s.participants.push({ id: uid(), code: r.code || "", name: r.name, group: r.group || "", subGroup: r.subGroup || "", excluded: false });
      added++;
    }
  });
  return { added, duplicates };
}

/** Adds new prizes and updates ones whose name already exists. */
function mergePrizes(items) {
  let added = 0;
  let updated = 0;
  update((s) => {
    for (const item of items) {
      const existing = s.prizes.find((p) => p.name.toLowerCase() === item.name.toLowerCase());
      if (existing) {
        existing.qty = item.qty;
        if (item.icon) existing.icon = item.icon;
        if (item.desc) existing.desc = item.desc;
        updated++;
      } else {
        s.prizes.push({ id: uid(), name: item.name, qty: item.qty, icon: item.icon || "", desc: item.desc || "" });
        added++;
      }
    }
    if (!s.prizes.some((p) => p.id === s.activePrizeId)) s.activePrizeId = s.prizes[0] ? s.prizes[0].id : null;
  });
  return { added, updated };
}

function recordWinner(person, prize, status) {
  update((s) => {
    s.winners.push({
      id: uid(),
      participantId: person.id,
      code: person.code,
      name: person.name,
      group: person.group,
      subGroup: person.subGroup,
      prizeId: prize.id,
      prizeName: prize.name,
      prizeIcon: prize.icon,
      status,
      at: new Date().toISOString(),
    });
  });
}

/** Downscales an uploaded logo so it fits comfortably in localStorage. */
function readLogo(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new ImportError(t("err.notImage", { file: file.name })));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, LOGO_MAX_PX / Math.max(img.naturalWidth || LOGO_MAX_PX, img.naturalHeight || LOGO_MAX_PX));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((img.naturalWidth || LOGO_MAX_PX) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || LOGO_MAX_PX) * scale));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ImportError(t("err.imageOpen", { file: file.name })));
    };
    img.src = url;
  });
}

function backupData() {
  const payload = { app: "lucky-draw", version: 4, exportedAt: new Date().toISOString(), data: state };
  const filename = `lucky-draw-cadangan_${fileStamp()}.json`;
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), filename);
  return filename;
}

async function readBackup(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new ImportError(t("err.backupInvalid", { file: file.name }));
  }
  if (parsed && parsed.app === "lucky-draw" && parsed.data) return normalizeState(parsed.data);
  // A raw localStorage dump from the old app also works.
  if (parsed && Array.isArray(parsed.participants) && Array.isArray(parsed.prizes)) {
    return parsed.version === 4 ? normalizeState(parsed) : migrateLegacy(parsed);
  }
  throw new ImportError(t("err.backupNotOurs", { file: file.name }));
}

function replaceState(next) {
  const theme = state.settings.theme;
  state = next;
  if (!state.settings.theme) state.settings.theme = theme;
  setLang(state.settings.lang);
  saveState();
  listeners.forEach((l) => l());
}

/** Clearly labelled sample data for rehearsals: "Peserta 001" in "Grup A", never realistic people. */
function sampleState() {
  const s = emptyState();
  s.settings = { ...state.settings };
  s.event = { ...state.event };
  const groups = ["A", "B", "C", "D", "E", "F"].map((g) => t("sample.group") + " " + g);
  for (let i = 1; i <= 240; i++) {
    const n = String(i).padStart(3, "0");
    s.participants.push({ id: uid(), code: "C-" + n, name: t("sample.person") + " " + n, group: groups[(i - 1) % groups.length], subGroup: "", excluded: false });
  }
  s.prizes = [
    { id: uid(), name: t("sample.prize") + " 1", qty: 10, icon: "", desc: "" },
    { id: uid(), name: t("sample.prize") + " 2", qty: 5, icon: "", desc: "" },
    { id: uid(), name: t("sample.prize") + " 3", qty: 3, icon: "", desc: "" },
    { id: uid(), name: t("sample.grand"), qty: 1, icon: "", desc: "" },
  ];
  s.activePrizeId = s.prizes[0].id;
  return s;
}
