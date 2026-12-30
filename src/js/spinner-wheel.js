/** Classic wheel on a canvas. Every item owns a fixed slice, so landing rotates to that slice. */
function createWheel(host) {
  const TAU = Math.PI * 2;
  const POINTER = -Math.PI / 2;
  const canvas = el("canvas", { "aria-hidden": "true" });
  const pointer = el("div", { class: "wheel-pointer", "aria-hidden": "true" });
  pointer.innerHTML = '<svg viewBox="0 0 40 48"><path d="M20 46 L4 10 A17 17 0 1 1 36 10 Z"/><circle cx="20" cy="17" r="6"/></svg>';
  const root = el("div", { class: "wheel" }, canvas, pointer);
  host.classList.add("is-wheel");
  host.append(root);

  let items = [];
  let p = 0;
  let size = 0;
  let landed = false;
  let lastFlick = 0;

  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function fitText(ctx, text, max) {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
    return t + "…";
  }

  function draw() {
    if (!size) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const n = items.length;
    if (!n) return;

    const slices = [css("--slice-1"), css("--slice-2"), css("--slice-3")];
    const gold = css("--gold");
    const c = size / 2;
    const r = c - 6;
    const seg = TAU / n;
    const rot = POINTER - p * seg;
    const lit = landed ? Math.floor(mod(p, n)) : -1;

    ctx.beginPath();
    ctx.arc(c, c, r + 5, 0, TAU);
    ctx.fillStyle = css("--wheel-ring");
    ctx.fill();

    const font = css("--font-display");
    for (let i = 0; i < n; i++) {
      const a0 = rot + i * seg;
      // Two alternating tones; an odd count gives the last slice a third so no neighbours match.
      const tone = n % 2 === 1 && i === n - 1 ? 2 : i % 2;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, r, a0, a0 + seg);
      ctx.closePath();
      ctx.fillStyle = i === lit ? gold : slices[tone];
      ctx.fill();
      if (n <= 90) {
        ctx.strokeStyle = "rgba(0,0,0,0.25)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      const fs = Math.min(seg * r * 0.55, size * 0.05);
      if (fs >= 9) {
        ctx.save();
        ctx.translate(c, c);
        ctx.rotate(a0 + seg / 2);
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.font = `${fs}px ${font}`;
        ctx.fillStyle = i === lit ? css("--on-gold") : css("--slice-text");
        ctx.fillText(fitText(ctx, items[i].label, r * 0.7), r - 14, 0);
        ctx.restore();
      }
    }

    ctx.beginPath();
    ctx.arc(c, c, r * 0.13, 0, TAU);
    ctx.fillStyle = css("--hub");
    ctx.fill();
    ctx.lineWidth = Math.max(3, size * 0.009);
    ctx.strokeStyle = gold;
    ctx.stroke();
  }

  function resize() {
    const w = root.clientWidth;
    if (!w) return;
    size = w;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * dpr);
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(root);

  return {
    showsTicker: true,
    // One full turn in a little under a second, whatever the item count.
    speed: () => Math.max(8, items.length / 0.9),
    // One lazy turn every 45 seconds while waiting.
    idleSpeed: () => items.length / 45,
    setItems(list) {
      items = list;
      landed = false;
      draw();
    },
    start() {
      landed = false;
    },
    render(np) {
      p = np;
      draw();
    },
    indexAt: (q) => (items.length ? Math.floor(mod(q, items.length)) : -1),
    land(p0, dmin, target) {
      const n = items.length;
      // Stop inside the slice, never on an edge, so nobody can dispute the result.
      const inSlice = target + 0.2 + Math.random() * 0.6;
      return inSlice + Math.ceil((p0 + dmin - inSlice) / n) * n;
    },
    setLanded(on) {
      landed = on;
      draw();
    },
    onTick() {
      const now = performance.now();
      if (prefersReducedMotion() || now - lastFlick < 45) return;
      lastFlick = now;
      pointer.firstElementChild.animate([{ transform: "rotate(-16deg)" }, { transform: "rotate(0deg)" }], { duration: 110, easing: "ease-out" });
    },
    resize,
    destroy() {
      observer.disconnect();
      root.remove();
      host.classList.remove("is-wheel");
    },
  };
}
