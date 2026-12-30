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

/** Reel: names roll through a lit frame; the centre row is the pick. Readable at any list size. */
function createDrum(host) {
  const ROWS = 7; // five on screen plus one entering and one leaving
  const track = el("div", { class: "drum-track" });
  const win = el("div", { class: "drum-window" }, track);
  // While waiting, the band carries a fixed label and the names roll past behind it.
  const label = el("span", { class: "drum-ready" });
  const root = el("div", { class: "drum is-idle" }, win, el("div", { class: "drum-band", "aria-hidden": "true" }, label), el("div", { class: "drum-bulbs", "aria-hidden": "true" }),
    // Pipe elbows over the corners, so the bulbs run into them and come out on the next side.
    el("div", { class: "drum-joints", "aria-hidden": "true" }, el("i"), el("i"), el("i"), el("i")));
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
    // A short window shows three rows, so the names never pile on top of each other.
    const visible = h < 250 ? 3 : 5;
    root.style.setProperty("--rows", visible);
    const rowH = h / visible;
    const base = Math.round(p);
    const half = Math.floor(ROWS / 2);
    rows.forEach((r, k) => {
      const i = base - half + k;
      const offset = i - p;
      r.row.style.transform = `translateY(${h / 2 - rowH / 2 + offset * rowH}px)`;
      const centre = i === base;
      r.row.classList.toggle("is-center", centre);
      r.row.classList.toggle("is-landed", landed && centre);
      if (!items.length) setText(r, "", "");
      else {
        const it = items[seq(i)];
        setText(r, it.label, it.sub || "");
      }
    });
  }

  function setIdle(on) {
    idle = on;
    root.classList.toggle("is-idle", on);
  }

  return {
    showsTicker: false,
    speed: () => 18,
    idleSpeed: () => 0.7,
    setItems(list, text) {
      items = list;
      order = shuffle(list.map((_, i) => i));
      override = new Map();
      label.textContent = text;
      setIdle(true);
      landed = false;
      render(lastP);
    },
    start() {
      setIdle(false);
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
      // Turning the highlight off means the stage is waiting again, also after a cancelled result.
      if (!on) setIdle(true);
      render(lastP);
    },
    resize: () => render(lastP),
    destroy: () => root.remove(),
  };
}
