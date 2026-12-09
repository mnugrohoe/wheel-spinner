/* Import and export: Excel (.xlsx/.xls), CSV and JSON. Uses the inlined SheetJS build. */

class ImportError extends Error {}

const normKey = (v) => String(v ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
const cleanCell = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

// Header spellings accepted on import, compared after normKey(): "ID/Nomor", "id_nomor" and "IDNOMOR" all match.
const COLUMNS = {
  code: ["idnomor", "id", "nomor", "nopeserta", "nomorpeserta", "idpeserta", "nik", "nip", "npk", "kode", "code", "employeeid"],
  name: ["nama", "name", "namalengkap", "namapeserta", "peserta", "fullname", "participant"],
  group: ["grup", "group", "divisigrup", "divisi", "division", "departemen", "department", "dept", "bagian", "lokasi", "loc", "location", "site", "area"],
  subGroup: ["subgrup", "subgroup", "sublokasi", "subloc", "sublocation", "unit", "seksi", "section"],
  prize: ["hadiah", "namahadiah", "prize", "doorprize", "nama", "name", "item"],
  qty: ["jumlah", "qty", "jml", "stok", "kuota", "quantity", "total", "jumlahpemenang"],
  icon: ["ikon", "icon", "emoji"],
  desc: ["keterangan", "deskripsi", "description", "desc", "catatan"],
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
  const found = headers.length ? headers.join(", ") : "tidak ada";
  return new ImportError(`Kolom ${what} tidak ditemukan di sheet "${sheet}". Kolom yang ada: ${found}. Beri judul kolom ${hint}.`);
}

/** Reads a user-picked file into a SheetJS workbook. */
async function readWorkbook(file) {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!["xlsx", "xls", "csv"].includes(ext)) {
    throw new ImportError(`"${file.name}" bukan file Excel atau CSV. Pakai .xlsx, .xls, atau .csv.`);
  }
  if (!window.XLSX) throw new ImportError("Pustaka Excel tidak termuat. Pakai file dist/index.html hasil build.");
  const buf = await file.arrayBuffer();
  try {
    // Read CSV as UTF-8 so accented names survive; Excel files carry their own encoding.
    return XLSX.read(buf, { type: "array", codepage: 65001 });
  } catch {
    throw new ImportError(`"${file.name}" tidak bisa dibaca. File mungkin rusak atau dikunci kata sandi.`);
  }
}

function sheetRows(wb, hints) {
  const name = wb.SheetNames.find((s) => hints.some((h) => normKey(s).includes(h))) || wb.SheetNames[0];
  if (!name) throw new ImportError("File tidak berisi sheet apa pun.");
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "", raw: false });
  return { name, rows };
}

/** Rows → participants. Returns plain records without ids; the store assigns ids and skips duplicates. */
function parseParticipantRows(rows, sheet) {
  if (!rows.length) throw new ImportError(`Sheet "${sheet}" kosong.`);
  const headers = headersOf(rows);
  const nameCol = findColumn(headers, COLUMNS.name);
  if (!nameCol) throw missingColumn("nama", sheet, headers, `"Nama"`);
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
  if (!items.length) throw new ImportError(`Tidak ada nama di kolom "${nameCol}".`);
  return { items, blank };
}

function parsePrizeRows(rows, sheet) {
  if (!rows.length) throw new ImportError(`Sheet "${sheet}" kosong.`);
  const headers = headersOf(rows);
  const nameCol = findColumn(headers, COLUMNS.prize);
  if (!nameCol) throw missingColumn("hadiah", sheet, headers, `"Hadiah"`);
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
    `sheet "${sheet}"`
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
  if (!items.length) throw new ImportError(`Tidak ada hadiah dengan jumlah di atas 0 di ${source}.`);
  return { items, skipped };
}

async function readPrizeFile(file) {
  if (file.name.toLowerCase().endsWith(".json")) {
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new ImportError(`"${file.name}" bukan JSON yang valid.`);
    }
    // Accepts a bare array (old app export), { prizes: [...] }, or a full backup.
    const list = Array.isArray(data) ? data : data.prizes || (data.data && data.data.prizes);
    if (!Array.isArray(list)) throw new ImportError(`"${file.name}" tidak berisi daftar hadiah.`);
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

const PARTICIPANT_HEADER = ["ID/Nomor", "Nama", "Grup", "Sub Grup"];
const participantRow = (p) => ({ "ID/Nomor": p.code, Nama: p.name, Grup: p.group, "Sub Grup": p.subGroup });

function exportResultsWorkbook(s) {
  const wb = XLSX.utils.book_new();
  const order = new Map(s.prizes.map((p, i) => [p.id, i]));
  const sorted = s.winners.slice().sort((a, b) => (order.get(a.prizeId) ?? 1e9) - (order.get(b.prizeId) ?? 1e9) || a.at.localeCompare(b.at));

  XLSX.utils.book_append_sheet(
    wb,
    sheetFrom(
      sorted.map((w, i) => ({
        No: i + 1,
        "ID/Nomor": w.code,
        Nama: w.name,
        Grup: w.group,
        "Sub Grup": w.subGroup,
        Hadiah: w.prizeName,
        Status: w.status === "claimed" ? "Diterima" : "Hangus",
        Waktu: formatTime(w.at),
      })),
      ["No", "ID/Nomor", "Nama", "Grup", "Sub Grup", "Hadiah", "Status", "Waktu"]
    ),
    "Pemenang"
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheetFrom(
      s.prizes.map((p) => {
        const given = claimedCount(p.id);
        return { Hadiah: p.name, Jumlah: p.qty, Diterima: given, Sisa: Math.max(0, p.qty - given) };
      }),
      ["Hadiah", "Jumlah", "Diterima", "Sisa"]
    ),
    "Rekap Hadiah"
  );

  // Same headers the importer reads, so this sheet can be the participant list for a next round.
  const pool = drawPool();
  XLSX.utils.book_append_sheet(wb, sheetFrom(pool.map(participantRow), PARTICIPANT_HEADER), "Belum Menang");

  const filename = `hasil-undian_${fileStamp()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function exportParticipantsWorkbook(s) {
  const wb = XLSX.utils.book_new();
  const status = participantStatusMap();
  const rows = s.participants.map((p) => ({ ...participantRow(p), Status: STATUS_LABEL[status.get(p.id)] }));
  XLSX.utils.book_append_sheet(wb, sheetFrom(rows, [...PARTICIPANT_HEADER, "Status"]), "Peserta");
  const filename = `peserta_${fileStamp()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function exportPrizesWorkbook(s) {
  const wb = XLSX.utils.book_new();
  const rows = s.prizes.map((p) => ({ Hadiah: p.name, Jumlah: p.qty, Ikon: p.icon, Keterangan: p.desc }));
  XLSX.utils.book_append_sheet(wb, sheetFrom(rows, ["Hadiah", "Jumlah", "Ikon", "Keterangan"]), "Hadiah");
  const filename = `hadiah_${fileStamp()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function downloadTemplate() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([PARTICIPANT_HEADER]), "Peserta");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Hadiah", "Jumlah", "Ikon", "Keterangan"]]), "Hadiah");
  XLSX.writeFile(wb, "template-lucky-draw.xlsx");
}
