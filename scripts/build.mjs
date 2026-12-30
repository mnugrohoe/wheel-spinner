// Builds dist/index.html: one file with every style, script, font and library inlined,
// so it opens from a flash drive with a double-click and needs no server or internet.
//   pnpm build        build once
//   pnpm dev          rebuild whenever src/ or assets/ changes
import { existsSync, mkdirSync, readFileSync, statSync, watch, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildSync } from "esbuild";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

// Load order matters: later files use functions declared by earlier ones.
const CSS = ["base.css", "layout.css", "stage.css", "pages.css", "dialogs.css"];
const JS = [
  "util.js",
  "i18n.js",
  "sheets.js",
  "sound.js",
  "store.js",
  "spinner-drum.js",
  "spinner-wall.js",
  "spinner-wheel.js",
  "stage.js",
  "controls.js",
  "page-prizes.js",
  "page-participants.js",
  "page-winners.js",
  "page-settings.js",
  "app.js",
];
const LIBS = ["node_modules/xlsx/dist/xlsx.full.min.js"];

// Inlined code must not close the <script> tag it sits in.
const safeScript = (code) => code.replace(/<\/script/gi, "<\\/script");

function fontUrls(css) {
  return css.replace(/url\("@font\/([\w.-]+)"\)/g, (_, file) => {
    const data = readFileSync(join(root, "assets/fonts", file)).toString("base64");
    return `url("data:font/woff2;base64,${data}")`;
  });
}

/** The --color-* variables of Tailwind's palette, so the theme picker matches tailwindcss.com/docs/colors. */
function tailwindColors() {
  const vars = read("node_modules/tailwindcss/theme.css").match(/--color-[a-z]+-\d+:[^;]+;/g);
  if (!vars) throw new Error("No colors found in tailwindcss/theme.css: run pnpm install");
  return `:root {\n  ${vars.join("\n  ")}\n}\n`;
}

function build() {
  const started = Date.now();
  const css = tailwindColors() + fontUrls(CSS.map((f) => `/* ${f} */\n` + read(`src/css/${f}`)).join("\n"));
  const app = JS.map((f) => `/* ---- ${f} ---- */\n` + read(`src/js/${f}`)).join("\n");
  const libs = LIBS.map((p) => {
    if (!existsSync(join(root, p))) throw new Error(`${p} missing: run pnpm install`);
    return safeScript(read(p));
  });

  // three.js ships as ES modules only, so the effects layer is bundled into one classic script.
  const fx = buildSync({ entryPoints: [join(root, "src/fx/fx.js")], bundle: true, minify: true, format: "iife", write: false, legalComments: "inline" });
  libs.push(safeScript(fx.outputFiles[0].text));

  const parts = {
    "/*@CSS*/": css,
    "/*@LIBS*/": libs.join("\n;\n"),
    "/*@APP*/": safeScript(`(function () {\n"use strict";\n${app}\n})();`),
  };

  let html = read("src/index.html");
  for (const [marker, content] of Object.entries(parts)) {
    if (!html.includes(marker)) throw new Error(`Marker ${marker} missing from src/index.html`);
    html = html.split(marker).join(content);
  }

  mkdirSync(join(root, "dist"), { recursive: true });
  const out = join(root, "dist", "index.html");
  writeFileSync(out, html);
  console.log(`dist/index.html  ${(statSync(out).size / 1024).toFixed(0)} KB  (${Date.now() - started} ms)`);
}

build();

if (process.argv.includes("--watch")) {
  let timer = null;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        build();
      } catch (err) {
        console.error(err.message);
      }
    }, 120);
  };
  watch(join(root, "src"), { recursive: true }, rebuild);
  watch(join(root, "assets"), { recursive: true }, rebuild);
  console.log("Watching src/ and assets/. Open dist/index.html and refresh after each change.");
}
