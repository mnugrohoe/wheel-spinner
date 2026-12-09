/* Import and export: Excel (.xlsx/.xls), CSV and JSON. Uses the inlined SheetJS build. */

class ImportError extends Error {}

const normKey = (v) => String(v ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
const cleanCell = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

// Header spellings accepted on import, compared after normKey(): "ID/Nomor", "id_nomor" and "IDNOMOR" all match.
// Indonesian and English headers both work, whatever language the app is showing.
const COLUMNS = {
  code: ["idnomor", "idnumber", "id", "nomor", "number", "nopeserta", "nomorpeserta", "idpeserta", "participantid", "nik", "nip", "npk", "kode", "code", "employeeid"],
  name: ["nama", "name", "namalengkap", "namapeserta", "peserta", "fullname", "participant"],
  group: ["grup", "group", "divisigrup", "divisi", "division", "departemen", "department", "dept", "bagian", "lokasi", "loc", "location", "site", "area"],
  subGroup: ["subgrup", "subgroup", "sublokasi", "subloc", "sublocation", "unit", "seksi", "section"],
  prize: ["hadiah", "namahadiah", "prize", "prizename", "doorprize", "nama", "name", "item"],
  qty: ["jumlah", "qty", "jml", "stok", "kuota", "quantity", "total", "jumlahpemenang"],
  icon: ["ikon", "icon", "emoji"],
  desc: ["keterangan", "deskripsi", "description", "desc", "catatan", "notes", "note"],
};

function headersOf(rows) {
  const set = new Set();
  rows.forEach((row) => Object.keys(row).forEach((k) => set.add(k)));
  return [...set].filter((h) => !h.startsWith("__EMPTY"));
}

function findColumn(headers, accepted) {
  for (const key of accepted) {
    const hit = headers.find((h) => normKey(h) === key);
    if (hit) return hit;
  }
  return null;
}

function missingColumn(what, sheet, headers, hint) {
  const found = headers.length ? headers.join(", ") : t("err.noHeaders");
  return new ImportError(t("err.missingCol", { what, sheet, found, hint }));
}

/** Reads a user-picked file into a SheetJS workbook. */
async function readWorkbook(file) {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!["xlsx", "xls", "csv"].includes(ext)) {
    throw new ImportError(t("err.notSheet", { file: file.name }));
  }
  if (!window.XLSX) throw new ImportError(t("err.noXlsx"));
  const buf = await file.arrayBuffer();
  try {
    // Read CSV as UTF-8 so accented names survive; Excel files carry their own encoding.
    return XLSX.read(buf, { type: "array", codepage: 65001 });
  } catch {
    throw new ImportError(t("err.unreadable", { file: file.name }));
  }
}

function sheetRows(wb, hints) {
  const name = wb.SheetNames.find((s) => hints.some((h) => normKey(s).includes(h))) || wb.SheetNames[0];
  if (!name) throw new ImportError(t("err.noSheets"));
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "", raw: false });
  return { name, rows };
}

/** Rows → participants. Returns plain records without ids; the store assigns ids and skips duplicates. */
function parseParticipantRows(rows, sheet) {
  if (!rows.length) throw new ImportError(t("err.sheetEmpty", { sheet }));
  const headers = headersOf(rows);
  const nameCol = findColumn(headers, COLUMNS.name);
  if (!nameCol) throw missingColumn(t("err.what.name"), sheet, headers, `"${t("col.name")}"`);
  const codeCol = findColumn(headers, COLUMNS.code);
  const groupCol = findColumn(headers, COLUMNS.group);
  const subCol = findColumn(headers, COLUMNS.subGroup);
  const items = [];
  let blank = 0;
  for (const row of rows) {
    const name = cleanCell(row[nameCol]);
    if (!name) {
      blank++;
      continue;
    }
    items.push({
      name,
      code: codeCol ? cleanCell(row[codeCol]) : "",
      group: groupCol ? cleanCell(row[groupCol]) : "",
      subGroup: subCol ? cleanCell(row[subCol]) : "",
    });
  }
  if (!items.length) throw new ImportError(t("err.noNames", { col: nameCol }));
  return { items, blank };
}

function parsePrizeRows(rows, sheet) {
  if (!rows.length) throw new ImportError(t("err.sheetEmpty", { sheet }));
  const headers = headersOf(rows);
  const nameCol = findColumn(headers, COLUMNS.prize);
  if (!nameCol) throw missingColumn(t("err.what.prize"), sheet, headers, `"${t("col.prize")}"`);
  const qtyCol = findColumn(headers, COLUMNS.qty);
  const iconCol = findColumn(headers, COLUMNS.icon);
  const descCol = findColumn(headers, COLUMNS.desc);
  return normalizePrizeList(
    rows.map((row) => ({
      name: cleanCell(row[nameCol]),
      qty: qtyCol ? row[qtyCol] : 1,
      icon: iconCol ? cleanCell(row[iconCol]) : "",
      desc: descCol ? cleanCell(row[descCol]) : "",
    })),
    t("err.sheetSource", { sheet })
  );
}

/** Shared by Excel and JSON prize import: trims, parses quantities, merges repeated names. */
function normalizePrizeList(list, source) {
  const byName = new Map();
  let skipped = 0;
  for (const raw of list) {
    const name = cleanCell(raw && raw.name);
    let qty = parseInt(String(raw && raw.qty != null ? raw.qty : 1).replace(/[^\d]/g, ""), 10);
    if (isNaN(qty)) qty = 1;
    if (!name || qty < 1) {
      skipped++;
      continue;
    }
    const key = name.toLowerCase();
    const existing = byName.get(key);
    if (existing) existing.qty += qty;
    else byName.set(key, { name, qty, icon: cleanCell(raw.icon).slice(0, 8), desc: cleanCell(raw.desc) });
  }
  const items = [...byName.values()];
  if (!items.length) throw new ImportError(t("err.noPrizes", { source }));
  return { items, skipped };
}

async function readPrizeFile(file) {
  if (file.name.toLowerCase().endsWith(".json")) {
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new ImportError(t("err.badJson", { file: file.name }));
    }
    // Accepts a bare array (old app export), { prizes: [...] }, or a full backup.
    const list = Array.isArray(data) ? data : data.prizes || (data.data && data.data.prizes);
    if (!Array.isArray(list)) throw new ImportError(t("err.noPrizeList", { file: file.name }));
    return normalizePrizeList(list, `"${file.name}"`);
  }
  const wb = await readWorkbook(file);
  const { name, rows } = sheetRows(wb, ["hadiah", "prize", "doorprize"]);
  return parsePrizeRows(rows, name);
}

async function readParticipantFile(file) {
  const wb = await readWorkbook(file);
  const { name, rows } = sheetRows(wb, ["peserta", "penerima", "participant"]);
  return parseParticipantRows(rows, name);
}

/* ---------- export ---------- */

function sheetFrom(rows, header) {
  const ws = XLSX.utils.json_to_sheet(rows, { header });
  ws["!cols"] = header.map((h) => {
    const longest = rows.reduce((m, r) => Math.max(m, String(r[h] ?? "").length), h.length);
    return { wch: Math.min(50, longest + 2) };
  });
  return ws;
}

// Exported headers follow the app language; the importer reads both languages back.
const participantHeader = () => [t("col.code"), t("col.name"), t("col.group"), t("col.sub")];
const participantRow = (p) => ({ [t("col.code")]: p.code, [t("col.name")]: p.name, [t("col.group")]: p.group, [t("col.sub")]: p.subGroup });
const prizeHeader = () => [t("col.prize"), t("col.qty"), t("col.icon"), t("col.desc")];

function exportResultsWorkbook(s) {
  const wb = XLSX.utils.book_new();
  const order = new Map(s.prizes.map((p, i) => [p.id, i]));
  const sorted = s.winners.slice().sort((a, b) => (order.get(a.prizeId) ?? 1e9) - (order.get(b.prizeId) ?? 1e9) || a.at.localeCompare(b.at));

  const cols = ["col.no", "col.code", "col.name", "col.group", "col.sub", "col.prize", "col.status", "col.time"].map((k) => t(k));
  XLSX.utils.book_append_sheet(
    wb,
    sheetFrom(
      sorted.map((w, i) => {
        const vals = [i + 1, w.code, w.name, w.group, w.subGroup, w.prizeName, w.status === "claimed" ? t("status.claimed") : t("status.void"), formatTime(w.at)];
        return Object.fromEntries(cols.map((c, j) => [c, vals[j]]));
      }),
      cols
    ),
    t("sheet.winners")
  );

  const sumCols = [t("col.prize"), t("col.qty"), t("col.given"), t("col.left")];
  XLSX.utils.book_append_sheet(
    wb,
    sheetFrom(
      s.prizes.map((p) => {
        const given = claimedCount(p.id);
        return { [sumCols[0]]: p.name, [sumCols[1]]: p.qty, [sumCols[2]]: given, [sumCols[3]]: Math.max(0, p.qty - given) };
      }),
      sumCols
    ),
    t("sheet.summary")
  );

  // Same headers the importer reads, so this sheet can be the participant list for a next round.
  const pool = drawPool();
  XLSX.utils.book_append_sheet(wb, sheetFrom(pool.map(participantRow), participantHeader()), t("sheet.remaining"));

  const filename = `${t("file.results")}_${fileStamp()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function exportParticipantsWorkbook(s) {
  const wb = XLSX.utils.book_new();
  const status = participantStatusMap();
  const statusCol = t("col.status");
  const rows = s.participants.map((p) => ({ ...participantRow(p), [statusCol]: statusLabel(status.get(p.id)) }));
  XLSX.utils.book_append_sheet(wb, sheetFrom(rows, [...participantHeader(), statusCol]), t("sheet.participants"));
  const filename = `${t("file.participants")}_${fileStamp()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function exportPrizesWorkbook(s) {
  const wb = XLSX.utils.book_new();
  const h = prizeHeader();
  const rows = s.prizes.map((p) => ({ [h[0]]: p.name, [h[1]]: p.qty, [h[2]]: p.icon, [h[3]]: p.desc }));
  XLSX.utils.book_append_sheet(wb, sheetFrom(rows, h), t("sheet.prizes"));
  const filename = `${t("file.prizes")}_${fileStamp()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function downloadTemplate() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([participantHeader()]), t("sheet.participants"));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([prizeHeader()]), t("sheet.prizes"));
  XLSX.writeFile(wb, "template-lucky-draw.xlsx");
}
