const $ = (id) => document.getElementById(id);

/** Small element builder: el("li", { class: "x", text: "hi", onclick: fn }, child, ...). */
function el(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (key === "dataset") Object.assign(node.dataset, value);
      else if (typeof value === "boolean") node[key] = value;
      else node.setAttribute(key, value);
    }
  }
  for (const child of children.flat()) {
    if (child != null && child !== false) node.append(child);
  }
  return node;
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const mod = (a, b) => ((a % b) + b) % b;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const joinMeta = (...parts) => parts.filter(Boolean).join(" · ");
const prefersReducedMotion = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Uniform random integer in [0, n) from the browser's crypto source. */
function randomInt(n) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fileStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

function formatTime(iso) {
  return new Date(iso).toLocaleString(LANG === "en" ? "en-GB" : "id-ID", { dateStyle: "medium", timeStyle: "short" });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- toasts ---------- */

function toast(kind, text) {
  const close = el("button", { type: "button", class: "toast-close", "aria-label": t("toast.close"), text: "×" });
  const body = el("p", null, kind === "error" ? el("strong", { text: t("toast.error") + " " }) : null, text);
  const node = el("div", { class: "toast", dataset: { kind } }, body, close);
  close.addEventListener("click", () => node.remove());
  const box = $("toasts");
  box.append(node);
  while (box.children.length > 4) box.firstElementChild.remove();
  // Errors stay until dismissed so nobody misses them mid-ceremony.
  if (kind !== "error") setTimeout(() => node.remove(), 6000);
}

/* ---------- dialogs ---------- */

// Every form dialog closes from its [data-close] buttons; Escape is native to <dialog>.
document.querySelectorAll("dialog [data-close]").forEach((btn) => {
  btn.addEventListener("click", () => btn.closest("dialog").close("cancel"));
});

function confirmDialog({ title, message, ok = t("common.continue"), danger = false }) {
  const dialog = $("confirm-dialog");
  $("cf-title").textContent = title;
  $("cf-msg").textContent = message;
  const okBtn = $("cf-ok");
  okBtn.textContent = ok;
  okBtn.className = danger ? "btn btn-danger" : "btn btn-primary";
  return new Promise((resolve) => {
    const form = $("confirm-form");
    const onSubmit = (e) => {
      e.preventDefault();
      dialog.close("ok");
    };
    form.addEventListener("submit", onSubmit);
    dialog.addEventListener(
      "close",
      () => {
        form.removeEventListener("submit", onSubmit);
        resolve(dialog.returnValue === "ok");
      },
      { once: true }
    );
    dialog.returnValue = "";
    dialog.showModal();
    okBtn.focus();
  });
}
