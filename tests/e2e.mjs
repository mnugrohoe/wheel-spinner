// End-to-end click-through of dist/index.html in the locally installed Chrome or Edge.
//   pnpm test                    build, then run every check
//   CHROME_PATH=... pnpm test    use a specific browser binary
//   SHOTS=1 pnpm test            also save screenshots to tests/shots/
import puppeteer from "puppeteer-core";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const url = pathToFileURL(join(root, "dist", "index.html")).href;
const work = join(tmpdir(), "lucky-draw-e2e");
const downloads = join(work, "downloads");
const shotsDir = join(root, "tests", "shots");
rmSync(work, { recursive: true, force: true });
mkdirSync(downloads, { recursive: true });
if (process.env.SHOTS) mkdirSync(shotsDir, { recursive: true });

const browserPath =
  process.env.CHROME_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find(existsSync);
if (!browserPath) {
  console.error("Chrome or Edge not found. Set CHROME_PATH.");
  process.exit(1);
}

const fixture = (name, text) => {
  const p = join(work, name);
  writeFileSync(p, text);
  return p;
};
const badCsv = fixture("bad.csv", "foo,bar\n1,2\n");
const peopleCsv = fixture("people.csv", "ID/Nomor,Nama,Divisi,Sub Grup\nX-1,Ani,Keuangan,HO\nX-2,Budi,Keuangan,HO\nX-3,Budi,Gudang,\n,Citra,Gudang,\n,,Gudang,\nX-1,Ani Lagi,Keuangan,\n");
const prizesCsv = fixture("prizes.csv", "Hadiah,Jumlah,Ikon\nSepeda,1,\nKipas,2,\nKipas,1,\nPayung,0,\n");
const legacyPrizes = fixture("hadiah_lama.json", JSON.stringify([{ name: "Voucher", qty: 3, icon: "" }]));

let failures = 0;
let total = 0;
function check(cond, msg) {
  total++;
  console.log((cond ? "PASS " : "FAIL ") + msg);
  if (!cond) failures++;
}

const browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--disable-gpu"] });
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(e.message));
const cdp = await page.createCDPSession();
await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (sel) => page.$eval(sel, (e) => e.textContent.trim());
const isOpen = (id) => page.$eval("#" + id, (d) => d.open);
const shot = (name) => process.env.SHOTS && page.screenshot({ path: join(shotsDir, name + ".png") });
const go = async (hash) => {
  await page.evaluate((h) => (location.hash = h), hash);
  await wait(80);
};
const confirmOk = async () => {
  await page.waitForFunction(() => document.getElementById("confirm-dialog").open);
  await page.click("#cf-ok");
  await wait(80);
};
const waitReveal = () => page.waitForFunction(() => document.getElementById("reveal").open, { timeout: 20000 });
const setRange = (id, v) =>
  page.evaluate(
    (id, v) => {
      const r = document.getElementById(id);
      r.value = v;
      r.dispatchEvent(new Event("input", { bubbles: true }));
    },
    id,
    v
  );
const pick = async (sel, file) => {
  const [chooser] = await Promise.all([page.waitForFileChooser(), page.click(sel)]);
  await chooser.accept([file]);
  await wait(400);
};
const winnerStates = () => page.evaluate(() => JSON.parse(localStorage.getItem("luckydraw_v4")).winners.map((w) => w.status));
const lastToast = () => page.$$eval(".toast p", (n) => (n.length ? n[n.length - 1].textContent : ""));

try {
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());

  // ---------- legacy migration ----------
  await page.evaluate(() =>
    localStorage.setItem(
      "luckydraw_v2",
      JSON.stringify({
        event: { name: "Acara Lama", subtitle: "Powered by LuckyDraw App" },
        prizes: [{ id: "p1", name: "Kulkas", icon: "", qty: 2 }],
        participants: [{ id: "a", pid: "E1", name: "Dewi", group: "HR", status: "won" }, { id: "b", pid: "E2", name: "Eko", group: "HR", status: "active" }],
        winners: [{ id: "w", participantId: "a", name: "Dewi", prizeId: "p1", prizeName: "Kulkas", status: "claimed", timestamp: 1 }],
        settings: { sfxEnabled: true },
      })
    )
  );
  await page.reload();
  await wait(300);
  check((await text("#brand-name")) === "Acara Lama", "old v2 data migrates: event name");
  check((await text("#stage-meta")).startsWith("Sisa 1 dari 2"), "old v2 data migrates: claimed winner counted");
  check((await lastToast()).includes("versi lama"), "migration toast shown");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await wait(300);

  // ---------- empty state ----------
  check((await text("#stage-empty-text")) === "Belum ada peserta.", "empty state explains what is missing");
  check((await page.$eval("#stage-empty-link", (a) => a.getAttribute("href"))) === "#peserta", "empty state links to Peserta");
  check(await page.$eval("#btn-draw", (b) => b.disabled), "draw button disabled with no data");
  await shot("01-empty");

  // ---------- sample data + fast settings ----------
  await go("#pengaturan");
  await page.click("#data-sample");
  await confirmOk();
  check((await text("#status-line")).startsWith("240 dari 240"), "sample data loads 240 participants");
  await setRange("set-duration", 2);
  check((await text("#set-duration-out")) === "2 detik", "duration slider updates");
  await go("#undian");
  check((await text("#stage-prize")) === "Hadiah Contoh 1", "first prize active");
  await shot("02-drum-idle");

  // ---------- drum: claim ----------
  await page.click("#btn-draw");
  await wait(500);
  check((await text("#btn-draw")) === "Stop", "button turns into Stop while spinning");
  check((await page.$$(".pick.is-out")).length === 0, "rail does not strike prizes while spinning");
  await shot("03-drum-spinning");
  await waitReveal();
  await wait(900);
  await shot("04-reveal");
  check(await page.$eval("#reveal", (d) => getComputedStyle(d).overflow === "hidden" && d.querySelector(".reveal-body").scrollHeight <= d.querySelector(".reveal-body").clientHeight + 1), "winner screen does not scroll");
  check((await page.$("#reveal > canvas.fx")) !== null, "winner confetti plays in the reveal");
  const first = await text("#rv-name");
  check(first.startsWith("Peserta "), "drum lands on a participant: " + first);
  check(await page.evaluate(() => document.activeElement.id === "rv-claim"), "Terima has focus in reveal");
  await page.keyboard.press("c");
  await wait(150);
  check(!(await isOpen("reveal")), "C claims and closes reveal");
  check((await text("#stage-meta")).startsWith("Sisa 9 dari 10"), "claim uses one prize");
  check((await winnerStates()).join() === "claimed", "claim records one result");

  // ---------- void ----------
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("Space");
  await waitReveal();
  await page.keyboard.press("v");
  await wait(150);
  check((await text("#stage-meta")).startsWith("Sisa 9 dari 10"), "V forfeits without using the prize");
  check((await winnerStates()).join() === "claimed,void", "forfeit recorded as void");

  // ---------- redraw + escape ----------
  await page.keyboard.press("PageDown");
  await waitReveal();
  await page.keyboard.press("r");
  const respun = await page.waitForFunction(() => document.getElementById("btn-draw").dataset.phase === "spinning", { timeout: 2000 }).then(() => true, () => false);
  check(respun, "R closes reveal and spins again at once");
  await waitReveal();
  await page.keyboard.press("Escape");
  await wait(150);
  check(!(await isOpen("reveal")) && (await winnerStates()).length === 2, "Esc records nothing");
  check((await text("#status-line")).startsWith("238 dari 240"), "pool excludes winner and forfeit");

  // ---------- manual stop ----------
  await go("#pengaturan");
  check(await page.$eval("#stop-group-fs", (f) => f.disabled), "group stop mode is disabled while group-first is off");
  await page.click('input[name="stopPerson"][value="manual"]');
  await go("#undian");
  await page.click("#btn-draw");
  await wait(3200);
  check((await page.$eval("#btn-draw", (b) => b.dataset.phase)) === "spinning", "manual mode keeps spinning past the duration");
  await page.click("#btn-draw");
  await waitReveal();
  check(true, "manual Stop lands and reveals");
  await page.click("#rv-cancel");
  await go("#pengaturan");
  await page.click('input[name="stopPerson"][value="auto"]');

  // ---------- wall ----------
  await page.click('input[name="spinner"][value="wall"]');
  await go("#undian");
  check((await page.$$(".wall-cell")).length === 238, "wall shows every name in the pool");
  check(!(await page.$eval(".wall", (w) => w.scrollHeight > w.clientHeight + 2)), "wall fits all names without scrolling");
  await page.click("#btn-draw");
  await wait(900);
  await shot("05-wall-spinning");
  check(await page.evaluate(() => document.getElementById("btn-draw").getBoundingClientRect().right <= document.getElementById("stage-view").getBoundingClientRect().left), "name wall sits in its own column");
  check((await page.$$(".wall-cell.is-hit")).length === 1, "wall highlights one name at a time");
  await waitReveal();
  const wallWinner = await text("#rv-name");
  await page.keyboard.press("Escape");
  await wait(100);
  check(wallWinner.startsWith("Peserta "), "wall lands on a participant");

  // ---------- wheel + group first ----------
  await go("#pengaturan");
  await page.click('input[name="spinner"][value="wheel"]');
  await page.click("#set-group-first");
  await go("#undian");
  check((await text("#btn-draw")) === "Putar grup", "group-first starts with a group spin");
  await page.click("#btn-draw");
  await page.waitForFunction(() => document.getElementById("btn-draw").textContent === "Grup terpilih", { timeout: 20000 });
  check(await page.$eval("#btn-draw", (b) => b.disabled), "landed group shows its own label, not a ready button");
  await page.waitForFunction(() => document.getElementById("btn-draw").textContent === "Putar", { timeout: 5000 });
  const kicker = await text("#stage-kicker");
  check(kicker.startsWith("Mengundi di Grup "), "group lands, then names of that group: " + kicker);
  check(!(await page.$eval("#btn-change-group", (b) => b.hidden)), "Ganti grup visible");
  await shot("06-wheel-group");
  const beside = () => page.evaluate(() => {
    const view = document.getElementById("stage-view").getBoundingClientRect();
    const btn = document.getElementById("btn-draw").getBoundingClientRect();
    return btn.right <= view.left && view.bottom <= innerHeight + 1 && btn.bottom <= innerHeight;
  });
  check(await beside(), "wheel sits in its own column beside the button");
  await page.click("#btn-draw");
  await waitReveal();
  const g = kicker.replace("Mengundi di ", "");
  check((await text("#rv-meta")).includes(g), "winner belongs to the chosen group");
  await page.click("#rv-claim");
  await wait(150);
  check((await text("#btn-draw")) === "Putar grup", "after claim, next round starts with a group again");
  await go("#pengaturan");
  await page.click("#set-group-first");
  await page.click('input[name="spinner"][value="drum"]');
  await go("#undian");

  // ---------- prize keys ----------
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("ArrowUp");
  check((await text("#stage-prize")) === "Hadiah Contoh 2", "ArrowUp moves to next prize");
  await page.keyboard.press("ArrowLeft");
  check((await text("#stage-prize")) === "Hadiah Contoh 1", "ArrowLeft moves back");

  // ---------- no countdown ----------
  await go("#undian");
  await page.click("#btn-draw");
  await wait(150);
  check((await page.$eval("#btn-draw", (b) => b.dataset.phase)) === "spinning", "draw starts spinning at once, no countdown");
  await waitReveal();
  await page.keyboard.press("Escape");

  // ---------- stage controls ----------
  check(await page.evaluate(() => { const r = document.getElementById("page-undian").getBoundingClientRect(); return Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight; }), "stage fills the whole viewport");
  check(await page.$eval("#prize-drawer", (d) => d.inert), "prize list starts collapsed");
  await page.click("#btn-prizes");
  check(!(await page.$eval("#prize-drawer", (d) => d.inert)), "Hadiah button opens the prize overlay");
  await page.click("#rail-prizes li:nth-child(2) .pick");
  check((await text("#stage-prize")) === "Hadiah Contoh 2", "picking a prize in the overlay switches the stage");
  await page.click("#drawer-close");
  check(await page.$eval("#prize-drawer", (d) => d.inert), "overlay closes");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("p");
  check(!(await page.$eval("#prize-drawer", (d) => d.inert)), "P key toggles the prize overlay");
  await page.keyboard.press("Escape");
  check(await page.$eval("#prize-drawer", (d) => d.inert), "Esc closes the overlay");
  await page.click("#btn-hints");
  check(!(await page.$eval("#hint-panel", (d) => d.hidden)) && (await text("#hint-body")).includes("Spasi"), "? button shows the key hints");
  await page.keyboard.press("Escape");

  // stop modes live in settings only, one per round
  const stopSettings = () => page.evaluate(() => { const st = JSON.parse(localStorage.getItem("luckydraw_v4")).settings; return st.stopGroup + "/" + st.stopPerson; });
  check((await page.$("#mode-seg")) === null, "no stop-mode toggle on the stage");
  await go("#pengaturan");
  await page.click("#set-group-first");
  check(!(await page.$eval("#stop-group-fs", (f) => f.disabled)), "group stop mode enables with group-first");
  await page.click('input[name="stopGroup"][value="manual"]');
  check((await stopSettings()) === "manual/auto", "group and participant modes are separate settings");
  await page.click('input[name="stopGroup"][value="auto"]');
  await page.click("#set-group-first");

  // ---------- idle motion ----------
  await go("#undian");
  const rows = () => page.$$eval(".drum-row", (r) => r.map((x) => x.style.transform + x.textContent).join("|"));
  check((await text(".drum-ready")) === "Siap diundi", "idle reel shows the ready label");
  const before1 = await rows();
  await wait(600);
  check(before1 !== (await rows()), "names keep drifting while idle");
  await page.click("#btn-draw");
  check(!(await page.$eval(".drum", (d) => d.classList.contains("is-idle"))), "the label leaves when the spin starts");
  await waitReveal();
  await page.keyboard.press("Escape");
  await wait(150);
  check(await page.$eval(".drum", (d) => d.classList.contains("is-idle")), "the label returns after a cancelled result");

  // ---------- bind a custom key and a gamepad ----------
  await go("#pengaturan");
  await page.click(".bind-row .btn");
  await page.keyboard.press("x");
  await wait(100);
  check((await text(".bind-row .bind-chips")).includes("X"), "a pressed key is bound to the action");
  await go("#undian");
  await page.keyboard.press("x");
  await wait(200);
  check((await page.$eval("#btn-draw", (b) => b.dataset.phase)) === "spinning", "the new key draws");
  await waitReveal();
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    window.__pad = { index: 0, connected: true, id: "Test Pad (STANDARD)", buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    navigator.getGamepads = () => [window.__pad];
    const ev = new Event("gamepadconnected");
    ev.gamepad = window.__pad;
    window.dispatchEvent(ev);
  });
  await page.evaluate(() => (window.__pad.buttons[0].pressed = true));
  await wait(300);
  check((await page.$eval("#btn-draw", (b) => b.dataset.phase)) === "spinning", "gamepad A starts the draw");
  await page.evaluate(() => (window.__pad.buttons[0].pressed = false));
  await waitReveal();
  await page.evaluate(() => (window.__pad.buttons[1].pressed = true));
  await wait(300);
  check(!(await isOpen("reveal")), "gamepad B cancels the reveal");
  await page.evaluate(() => (window.__pad.buttons[1].pressed = false));

  // ---------- peserta ----------
  await go("#peserta");
  await page.type("#part-search", "Peserta 007");
  check((await page.$$("#part-tbody tr")).length === 1, "search filters the table");
  await page.$eval("#part-search", (i) => (i.value = ""));
  await page.type("#part-search", "zzz");
  check((await text("#part-empty")).includes("zzz"), "search empty state names the query");
  await page.$eval("#part-search", (i) => {
    i.value = "";
    i.dispatchEvent(new Event("input"));
  });
  await page.click("#part-add");
  await page.type("#ptd-name", "Fajar");
  await page.type("#ptd-code", "C-001");
  await page.click('#part-form button[type="submit"]');
  check((await text("#ptd-error")).includes("C-001"), "duplicate ID is refused with a reason");
  await page.$eval("#ptd-code", (i) => (i.value = "F-1"));
  await page.click('#part-form button[type="submit"]');
  await wait(100);
  check(!(await isOpen("part-dialog")) && (await text("#part-stats")).startsWith("241"), "manual add works");
  await pick("#part-import", badCsv);
  check((await lastToast()).includes("Kolom nama tidak ditemukan"), "bad import explains the missing column");
  await pick("#part-import", peopleCsv);
  const imp = await lastToast();
  check(imp.includes("4 peserta ditambahkan") && imp.includes("1 sudah ada") && imp.includes("1 baris tanpa nama"), "import adds, dedups by ID, skips blanks: " + imp);
  check((await text("#part-stats")).startsWith("245"), "two people both named Budi are both kept");
  await page.type("#part-search", "Ani");
  await (await page.$('#part-tbody button[aria-label="Keluarkan Ani"]')).click();
  await wait(100);
  check((await text("#part-stats")).includes("1 dikeluarkan"), "exclude marks the participant");
  await page.click("#part-export");

  // ---------- hadiah ----------
  await go("#hadiah");
  await page.click("#prize-add");
  await page.type("#pd-name", "Televisi");
  await page.$eval("#pd-qty", (i) => (i.value = "2"));
  await page.click('#prize-form button[type="submit"]');
  await wait(100);
  check((await page.$$("#prize-tbody tr")).length === 5, "prize added");
  await pick("#prize-import", prizesCsv);
  const pimp = await lastToast();
  check(pimp.includes("2 hadiah baru") && pimp.includes("1 baris"), "prize import merges repeated rows and skips 0: " + pimp);
  const rowsNow = await page.$$eval("#prize-tbody tr", (rows) => rows.map((r) => r.children[1].textContent + "=" + r.children[2].textContent));
  check(rowsNow.includes("Kipas=3"), "Kipas rows merged to 3");
  await pick("#prize-import", legacyPrizes);
  check((await lastToast()).includes("1 hadiah baru"), "old app JSON prize export imports");
  const before = await page.$$eval("#prize-tbody tr td.name-cell", (c) => c.map((x) => x.textContent));
  await page.click(`#prize-tbody button[aria-label="Naikkan ${before[1]}"]`);
  const after = await page.$$eval("#prize-tbody tr td.name-cell", (c) => c.map((x) => x.textContent));
  check(after[0] === before[1], "prize reorder works");
  await page.click("#prize-export");

  // ---------- pemenang ----------
  await go("#pemenang");
  const items = (await page.$$(".log-item")).length;
  check(items >= 3, `winner log lists results (${items})`);
  await page.click(".log-item .btn");
  await confirmOk();
  check((await page.$$(".log-item")).length === items - 1, "undo removes a result");
  await page.click("#win-export");

  // ---------- template, backup, restore ----------
  await go("#hadiah");
  await page.click("#prize-template");
  await go("#pengaturan");
  await page.click("#data-backup");
  await wait(1500);
  const files = readdirSync(downloads);
  for (const prefix of ["hasil-undian_", "peserta_", "hadiah_", "template-lucky-draw", "lucky-draw-cadangan_"]) {
    check(files.some((f) => f.startsWith(prefix)), "download created: " + prefix);
  }
  const backup = files.find((f) => f.startsWith("lucky-draw-cadangan_"));
  await page.click("#data-clear-log");
  await confirmOk();
  check((await text("#status-line")).includes(" 0 dari "), "clear log empties results");
  await pick("#data-restore", join(downloads, backup));
  await confirmOk();
  check(!(await text("#status-line")).includes(" 0 dari "), "restore brings results back");

  // ---------- event name, theme, persistence ----------
  await page.$eval("#set-name", (i) => (i.value = ""));
  await page.type("#set-name", "Gathering 2026");
  check((await text("#brand-name")) === "Gathering 2026", "event name updates header live");
  await page.click('.quick [data-act="theme"]');
  check((await page.evaluate(() => document.documentElement.dataset.theme)) === "dark", "theme toggles to dark");
  await page.reload();
  await wait(300);
  check(
    (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark" && (await text("#brand-name")) === "Gathering 2026",
    "theme and data survive reload"
  );
  await go("#undian");
  await shot("07-light-drum");
  await page.click("#btn-draw");
  await waitReveal();
  await wait(900);
  await shot("08-light-reveal");
  await page.keyboard.press("Escape");
  await go("#pengaturan");
  await shot("09-light-settings");

  // ---------- color theme ----------
  await go("#pengaturan");
  const buttonColor = () => page.$eval("#btn-draw", (b) => getComputedStyle(b).backgroundColor);
  await go("#undian");
  const classic = await buttonColor();
  await go("#pengaturan");
  await page.click('input[name="accent"][value="teal"]');
  await page.click('input[name="base"][value="stone"]');
  await go("#undian");
  await wait(250);
  check((await buttonColor()) !== classic, "main color changes the draw button: " + (await buttonColor()));
  await page.reload();
  await wait(300);
  check((await page.evaluate(() => document.documentElement.style.getPropertyValue("--b-100"))).includes("stone"), "color theme survives reload");
  await go("#pengaturan");
  await shot("11-theme-settings");
  await go("#undian");
  await shot("12-theme-stage");

  // ---------- keyboard ----------
  await go("#undian");
  await page.focus("#btn-menu");
  const order = [];
  for (let i = 0; i < 1; i++) {
    await page.keyboard.press("Tab");
    order.push(await page.evaluate(() => document.activeElement.id));
  }
  check(order.join() === "btn-draw", "Tab goes from the menu straight to the draw button: " + order.join());

  // ---------- language ----------
  await go("#pengaturan");
  await page.click('input[name="lang"][value="en"]');
  check((await text('.nav a[data-page="hadiah"]')) === "Prizes" && (await page.evaluate(() => document.documentElement.lang)) === "en", "English UI applies at once");
  await go("#undian");
  check((await text("#btn-draw")) === "Draw", "stage speaks English");
  await go("#pengaturan");
  await page.click('input[name="lang"][value="id"]');
  check((await text('.nav a[data-page="hadiah"]')) === "Hadiah", "back to Indonesian");

  // ---------- mobile ----------
  for (const theme of ["light", "dark"]) {
    await page.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });
    for (const hash of ["#undian", "#hadiah", "#peserta", "#pemenang", "#pengaturan"]) {
      await go(hash);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll("button, a, input")]
          .filter((b) => b.offsetParent && !b.closest(".table-wrap") && !["radio", "checkbox", "range"].includes(b.type) && b.getBoundingClientRect().height < 44)
          .map((b) => b.id || b.textContent.trim())
      );
      check(over <= 0 && small.length === 0, `mobile ${theme} ${hash}: no overflow, tap targets >= 44px ${JSON.stringify(small)}`);
    }
    await go("#undian");
    await shot(`10-mobile-${theme}`);
    if (theme === "light") {
      await go("#pengaturan");
      await page.click('.quick [data-act="theme"]');
    }
  }

  check(errors.length === 0, "no console errors " + JSON.stringify(errors));
} catch (err) {
  check(false, "test run crashed: " + err.message);
}

// Chrome on Windows sometimes ignores close(); do not let that hang the run.
await Promise.race([browser.close(), wait(3000)]);
browser.process()?.kill();
console.log(`\n${total - failures}/${total} passed`);
process.exit(failures ? 1 : 0);
