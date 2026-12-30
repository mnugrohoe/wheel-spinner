/*
  Winner confetti in three.js: two cannons, then a short rain. Bundled by esbuild into window.FX.
  World units are CSS pixels on the z = 0 plane, origin at the canvas centre.
*/
import { Color, DoubleSide, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from "three";

const CAMERA_Z = 1400;
const COUNT = 320;
const COLORS = ["#1f23ff", "#f2b33d", "#e8304f", "#0f9f8c", "#8a3fe0", "#ffd400"];
const rand = (a, b) => a + Math.random() * (b - a);

function create() {
  const canvas = document.createElement("canvas");
  canvas.className = "fx";
  canvas.setAttribute("aria-hidden", "true");
  let renderer;
  try {
    // Probe first: three logs a console error when it cannot get a context.
    if (!document.createElement("canvas").getContext("webgl2")) return null;
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (e) {
    return null;
  }

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 10, 5000);
  camera.position.z = CAMERA_Z;
  const mesh = new InstancedMesh(new PlaneGeometry(1, 0.55), new MeshBasicMaterial({ side: DoubleSide }), COUNT);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  const color = new Color();
  for (let i = 0; i < COUNT; i++) mesh.setColorAt(i, color.set(COLORS[i % COLORS.length]));
  scene.add(mesh);

  const pieces = Array.from({ length: COUNT }, () => ({}));
  const dummy = new Object3D();
  let W = 1;
  let H = 1;
  let raf = 0;
  let last = 0;
  let age = 0;

  function resize() {
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = (2 * Math.atan(H / 2 / CAMERA_Z) * 180) / Math.PI;
    camera.updateProjectionMatrix();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    age += dt;
    const drag = Math.pow(0.22, dt);
    let alive = 0;
    pieces.forEach((p, i) => {
      if (p.wait > 0) {
        p.wait -= dt;
        alive++;
      } else if (p.on) {
        p.vx *= drag;
        // Gravity up to a flutter speed, so the pieces float down instead of dropping.
        p.vy = p.vy > 0 ? p.vy * drag - 500 * dt : Math.max(p.vy - 320 * dt, -p.size * 11);
        p.x += (p.vx + Math.sin(age * 3 + i) * 28) * dt;
        p.y += p.vy * dt;
        p.rx += p.spin * dt;
        p.ry += p.spin * 0.6 * dt;
        if (p.y < -H / 2 - 30 && p.vy < 0) p.on = false;
        else alive++;
      }
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, i);
      dummy.scale.setScalar(p.on && p.wait <= 0 ? p.size : 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    raf = alive ? requestAnimationFrame(frame) : 0;
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    renderer.clear();
  }

  return {
    stop,
    /** Fires inside `host`, which must already be visible. */
    win(host) {
      stop();
      if (canvas.parentNode !== host) host.prepend(canvas);
      resize();
      pieces.forEach((p, i) => {
        const cannon = i < COUNT * 0.6;
        const side = i % 2 ? 1 : -1;
        Object.assign(p, {
          on: true,
          wait: cannon ? rand(0, 0.25) : rand(0.4, 3),
          x: cannon ? (side * W) / 2 : rand(-0.5, 0.5) * W,
          y: cannon ? -H / 2 : H / 2 + 30,
          z: rand(-250, 150),
          vx: cannon ? -side * rand(0.1, 0.75) * W : rand(-40, 40),
          vy: cannon ? rand(0.8, 1.9) * H : -rand(90, 220),
          rx: rand(0, 6),
          ry: rand(0, 6),
          spin: rand(2, 9),
          size: rand(10, 20),
        });
      });
      age = 0;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
  };
}

const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
window.FX = reduced ? null : create();
