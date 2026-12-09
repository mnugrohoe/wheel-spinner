/* Persistent state, saved to localStorage on every change. */

const STORE_KEY = "luckydraw_v4";
const LEGACY_KEYS = ["luckydraw_v3", "luckydraw_v2"];
const LOGO_MAX_PX = 480;

const STATUS_LABEL = { active: "Aktif", won: "Menang", void: "Hangus", excluded: "Dikeluarkan" };

function defaultSettings() {
  return {
    theme: document.documentElement.dataset.theme === "light" ? "light" : "dark",
    spinner: "drum",
    groupFirst: false,
    stopMode: "auto",
    duration: 6,
    countdown: true,
    allowRewin: false,
    sound: true,
    volSpin: 60,
    volWin: 80,
  };
}

function emptyState() {
  return {
    version: 4,
    event: { name: "Lucky Draw", subtitle: "", logo: null },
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
  return {
    ...base,
    event: { ...base.event, ...(s.event || {}) },
    prizes: list(s.prizes),
    participants: list(s.participants),
    winners: list(s.winners),
    activePrizeId: s.activePrizeId || null,
    settings: { ...base.settings, ...(s.settings || {}) },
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
    countdown: o.countdown !== false,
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
    console.error("Data tersimpan tidak bisa dibaca", err);
  }
  return emptyState();
}

let state = loadState();
const listeners = new Set();

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    return true;
  } catch {
    toast("error", "Penyimpanan browser penuh. Hapus logo atau cadangkan data, lalu coba lagi. Perubahan terakhir belum tersimpan.");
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
    if (!file.type.startsWith("image/")) return reject(new ImportError(`"${file.name}" bukan gambar.`));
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
      reject(new ImportError(`"${file.name}" tidak bisa dibuka sebagai gambar.`));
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
    throw new ImportError(`"${file.name}" bukan file cadangan yang valid.`);
  }
  if (parsed && parsed.app === "lucky-draw" && parsed.data) return normalizeState(parsed.data);
  // A raw localStorage dump from the old app also works.
  if (parsed && Array.isArray(parsed.participants) && Array.isArray(parsed.prizes)) {
    return parsed.version === 4 ? normalizeState(parsed) : migrateLegacy(parsed);
  }
  throw new ImportError(`"${file.name}" bukan file cadangan Lucky Draw.`);
}

function replaceState(next) {
  const theme = state.settings.theme;
  state = next;
  if (!state.settings.theme) state.settings.theme = theme;
  saveState();
  listeners.forEach((l) => l());
}

/** Clearly labelled sample data for rehearsals: "Peserta 001" in "Grup A", never realistic people. */
function sampleState() {
  const s = emptyState();
  s.settings = { ...state.settings };
  s.event = { ...state.event };
  const groups = ["Grup A", "Grup B", "Grup C", "Grup D", "Grup E", "Grup F"];
  for (let i = 1; i <= 240; i++) {
    const n = String(i).padStart(3, "0");
    s.participants.push({ id: uid(), code: "C-" + n, name: "Peserta " + n, group: groups[(i - 1) % groups.length], subGroup: "", excluded: false });
  }
  s.prizes = [
    { id: uid(), name: "Hadiah Contoh 1", qty: 10, icon: "", desc: "" },
    { id: uid(), name: "Hadiah Contoh 2", qty: 5, icon: "", desc: "" },
    { id: uid(), name: "Hadiah Contoh 3", qty: 3, icon: "", desc: "" },
    { id: uid(), name: "Hadiah Utama Contoh", qty: 1, icon: "", desc: "" },
  ];
  s.activePrizeId = s.prizes[0].id;
  return s;
}
