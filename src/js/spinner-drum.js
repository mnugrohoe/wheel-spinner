/*
  Spinner interface (drum, wall and wheel all implement it):
    setItems(items, idleText)  new list; shows the idle state until start()
    start()                    leave idle, ready to spin
    render(p)                  draw position p, measured in items
    indexAt(p)                 which item sits under the marker at p
    land(p0, dmin, target)     final position >= p0 + dmin that puts item `target` under the marker
    setLanded(on)              highlight the landed item
    speed()                    full spin speed in items per second
    showsTicker                true if the big name line under the stage should follow the spin
*/

/** Vertical drum: names roll past a gold band; the centre row is the pick. Readable at any list size. */
function createDrum(host) {
  const VISIBLE = 7;
  const ROWS = VISIBLE + 2;
  const track = el("div", { class: "drum-track" });
  const win = el("div", { class: "drum-window" }, track);
  const root = el("div", { class: "drum" }, win, el("div", { class: "drum-band", "aria-hidden": "true" }));
  const rows = Array.from({ length: ROWS }, () => {
    const name = el("span", { class: "drum-name" });
    const sub = el("span", { class: "drum-sub" });
    const row = el("div", { class: "drum-row" }, name, sub);
    track.append(row);
    return { row, name, sub };
  });
  host.append(root);

  let items = [];
  let order = [];
  let override = new Map();
  let idle = true;
  let idleText = "";
  let landed = false;
  let lastP = 0;

  // The visible sequence is a shuffled loop of the list; land() swaps the winner in at the stopping row.
  const seq = (i) => (override.has(i) ? override.get(i) : order[mod(i, order.length)]);

  function setText(r, name, sub) {
    if (r.name.textContent !== name) r.name.textContent = name;
    if (r.sub.textContent !== sub) r.sub.textContent = sub;
  }

  function render(p) {
    lastP = p;
    const h = win.clientHeight;
    const rowH = h / VISIBLE;
    const base = Math.round(p);
    const half = Math.floor(ROWS / 2);
    rows.forEach((r, k) => {
      const i = base - half + k;
      const offset = i - p;
      r.row.style.transform = `translateY(${h / 2 - rowH / 2 + offset * rowH}px)`;
      const centre = i === base;
      r.row.classList.toggle("is-center", centre);
      r.row.classList.toggle("is-landed", landed && centre);
      r.row.classList.toggle("is-idle", idle && centre);
      if (idle || !items.length) setText(r, idle && centre ? idleText : "", "");
      else {
        const it = items[seq(i)];
        setText(r, it.label, it.sub || "");
      }
    });
  }

  return {
    showsTicker: false,
    speed: () => 18,
    setItems(list, text) {
      items = list;
      order = shuffle(list.map((_, i) => i));
      override = new Map();
      idle = true;
      idleText = text;
      landed = false;
      render(lastP);
    },
    start() {
      idle = false;
      landed = false;
      override.clear();
    },
    render,
    indexAt: (p) => (items.length ? seq(Math.round(p)) : -1),
    land(p0, dmin, target) {
      const stopAt = Math.ceil(p0 + dmin);
      override.set(stopAt, target);
      return stopAt;
    },
    setLanded(on) {
      landed = on;
      render(lastP);
    },
    resize: () => render(lastP),
    destroy: () => root.remove(),
  };
}
