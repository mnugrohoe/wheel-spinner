/** Name wall: every name on screen at once, a highlight hops between them and slows onto the winner. */
function createWall(host) {
  const root = el("div", { class: "wall is-idle" });
  host.append(root);

  let items = [];
  let cells = [];
  let order = [];
  let override = new Map();
  let hit = -1;
  let idle = true;

  const seq = (i) => (override.has(i) ? override.get(i) : order[mod(i, order.length)]);

  // Pick the largest font at which every name still fits the stage without scrolling.
  function fit() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    const n = items.length;
    if (!n || !w) return;
    let size = 26;
    let cols = 1;
    for (; size > 9; size--) {
      cols = Math.max(1, Math.floor((w + 4) / (size * 8 + 4)));
      if (Math.ceil(n / cols) * (size * 2 + 6) <= h) break;
    }
    root.style.fontSize = size + "px";
    root.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
  }

  function setHit(i) {
    if (i === hit) return;
    if (cells[hit]) cells[hit].classList.remove("is-hit", "is-landed");
    hit = i;
    if (cells[hit]) cells[hit].classList.add("is-hit");
  }

  return {
    showsTicker: true,
    speed: () => 14,
    setItems(list) {
      items = list;
      root.textContent = "";
      cells = list.map((it) => el("div", { class: "wall-cell", title: it.sub ? `${it.label} (${it.sub})` : it.label }, it.label));
      root.append(...cells);
      cells.forEach((c, i) => (c.style.animationDelay = -((i % 40) * 0.12) + "s"));
      root.classList.add("is-idle");
      order = shuffle(list.map((_, i) => i));
      override = new Map();
      hit = -1;
      idle = true;
      fit();
    },
    start() {
      idle = false;
      root.classList.remove("is-idle");
      override.clear();
    },
    render(p) {
      if (!idle && items.length) setHit(seq(Math.floor(p)));
    },
    indexAt: (p) => (items.length ? seq(Math.floor(p)) : -1),
    land(p0, dmin, target) {
      const stopAt = Math.floor(p0 + dmin) + 1;
      override.set(stopAt, target);
      return stopAt + 0.5;
    },
    setLanded(on) {
      if (cells[hit]) cells[hit].classList.toggle("is-landed", on && !prefersReducedMotion());
      if (!on) {
        setHit(-1);
        root.classList.add("is-idle");
      }
    },
    resize: fit,
    destroy: () => root.remove(),
  };
}
