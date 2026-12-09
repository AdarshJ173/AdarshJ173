// Builds the profile art: pixel galaxy hero, Cuedex card and section labels.
// Art comes from the same WebGL shaders as the Dailies site (scripts/shaders), rendered at
// half resolution and doubled with nearest-neighbour, then wrapped in SVG with a 5x7 pixel
// font drawn as rects (no web fonts) and a few CSS-animated twinkles.
//
//   PW_DIR=/path/with/node_modules/ node scripts/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const ROOT = new URL("../", import.meta.url);
const OUT = new URL("assets/", ROOT);
mkdirSync(OUT, { recursive: true });
const require = createRequire(process.env.PW_DIR ?? import.meta.url);
const { chromium } = require("playwright");

const C = {
  core: "#FFECE2", peach: "#FFCDC0", pink: "#E99DA2", magenta: "#BC3FDC", purple: "#8737AC",
  violet: "#4B2969", indigo: "#353E9D", mint: "#84C4AA", mintHi: "#A4F6D2", mute: "#8E88A6",
  line: "rgba(255,236,226,0.12)",
};

/* ---------- 5x7 pixel font ---------- */
const G = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110", D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001",
  I: "01110 00100 00100 00100 00100 00100 01110", J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 10001 11001 10101 10011 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110", P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110", V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 10101 01010", X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111",
  0: "01110 10001 10011 10101 11001 10001 01110", 1: "00100 01100 00100 00100 00100 00100 01110",
  2: "01110 10001 00001 00010 00100 01000 11111", 3: "11110 00001 00001 01110 00001 00001 11110",
  4: "00010 00110 01010 10010 11111 00010 00010", 5: "11111 10000 11110 00001 00001 10001 01110",
  6: "00110 01000 10000 11110 10001 10001 01110", 7: "11111 00001 00010 00100 01000 01000 01000",
  8: "01110 10001 10001 01110 10001 10001 01110", 9: "01110 10001 10001 01111 00001 00010 01100",
  " ": "00000 00000 00000 00000 00000 00000 00000", ".": "00000 00000 00000 00000 00000 01100 01100",
  "-": "00000 00000 00000 01110 00000 00000 00000", ">": "01000 00100 00010 00001 00010 00100 01000",
  "/": "00001 00010 00010 00100 01000 01000 10000", ":": "00000 01100 01100 00000 01100 01100 00000",
  "*": "00000 00000 00000 01100 01100 00000 00000",
};
const textWidth = (s, cell) => (s.length * 6 - 1) * cell;
/** Pixel text as merged horizontal runs. */
function pixelText(s, x, y, cell, fill) {
  let out = "";
  [...s.toUpperCase()].forEach((ch, i) => {
    const rows = (G[ch] ?? G[" "]).split(" ");
    rows.forEach((row, r) => {
      for (let c = 0; c < 5; ) {
        if (row[c] !== "1") { c++; continue; }
        const s0 = c;
        while (c < 5 && row[c] === "1") c++;
        out += `<rect x="${x + (i * 6 + s0) * cell}" y="${y + r * cell}" width="${(c - s0) * cell}" height="${cell}"/>`;
      }
    });
  });
  return `<g fill="${fill}">${out}</g>`;
}

/** Dotted four-point sparkle like the site's, pulsing via CSS. */
function sparkle(x, y, cell, color, delay) {
  let r = `<rect x="${x - cell}" y="${y - cell}" width="${cell * 2}" height="${cell * 2}"/>`;
  for (let k = 2; k <= 6; k += 2) {
    r += `<rect x="${x + k * cell - cell / 2}" y="${y - cell / 2}" width="${cell}" height="${cell}"/>`;
    r += `<rect x="${x - k * cell - cell / 2}" y="${y - cell / 2}" width="${cell}" height="${cell}"/>`;
    r += `<rect x="${x - cell / 2}" y="${y + k * cell - cell / 2}" width="${cell}" height="${cell}"/>`;
    r += `<rect x="${x - cell / 2}" y="${y - k * cell - cell / 2}" width="${cell}" height="${cell}"/>`;
  }
  return `<g class="tw" style="animation-delay:${delay}s" fill="${color}">${r}</g>`;
}
const STYLE = `<style>.tw{animation:tw 3.2s steps(4) infinite}@keyframes tw{0%,100%{opacity:1}50%{opacity:.15}}@media (prefers-reduced-motion:reduce){.tw{animation:none}}</style>`;

/* ---------- shader rendering ---------- */
const browser = await chromium
  .launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
  .catch(() => chromium.launch({ executablePath: "/usr/bin/google-chrome-stable", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }));
const page = await browser.newPage();
await page.setContent("<body style='margin:0;background:#000'></body>");

/** Render a fragment shader at w/2 x h/2 and return a w x h PNG data URI with hard pixel edges. */
async function shade(frag, w, h, uniforms, time) {
  return page.evaluate(
    ({ frag, w, h, uniforms, time }) => {
      const c = document.createElement("canvas");
      c.width = w / 2; c.height = h / 2;
      const gl = c.getContext("webgl", { preserveDrawingBuffer: true, antialias: false });
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag));
      gl.linkProgram(p); gl.useProgram(p);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const u = (n) => gl.getUniformLocation(p, n);
      gl.viewport(0, 0, c.width, c.height);
      gl.uniform2f(u("uRes"), c.width, c.height);
      gl.uniform1f(u("uTime"), time);
      gl.uniform2f(u("uPointer"), 0, 0);
      gl.uniform1f(u("uScroll"), 0);
      gl.uniform1f(u("uLight"), 0);
      for (const [k, v] of Object.entries(uniforms)) gl[`uniform${v.length}f`](u(k), ...v);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const big = document.createElement("canvas");
      big.width = w; big.height = h;
      const ctx = big.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(c, 0, 0, w, h);
      return big.toDataURL("image/png");
    },
    { frag, w, h, uniforms, time },
  );
}
// Same shaders as the site, except the built-in sparkles stay on the art side (right half), clear of the type.
const frag = (n) => readFileSync(new URL(`scripts/shaders/${n}.frag`, ROOT), "utf8").replace(/if \(sp > 0\.5\)/, "if (sp > 0.5 && px.x > uRes.x * 0.5)");
const svg = (w, h, body, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" role="img" aria-label="${title}"><title>${title}</title>${STYLE}${body}</svg>\n`;
const clip = (id, w, h) => `<defs><clipPath id="${id}"><rect width="${w}" height="${h}" rx="20"/></clipPath></defs>`;

/* ---------- hero ---------- */
{
  const W = 1200, H = 420;
  const art = await shade(frag("galaxy"), W, H, { uFrame: [0.7, -0.04, 0.6], uShape: [0.26, 0.38], uOpen: [0] }, 40);
  const name1 = pixelText("ADARSH", 64, 128, 10, C.core);
  const name2 = pixelText("JAGANNATH", 64, 218, 10, C.core);
  const role = pixelText("AI AGENT INFRASTRUCTURE", 66, 318, 4, C.pink);
  const body = `${clip("h", W, H)}<g clip-path="url(#h)"><rect width="${W}" height="${H}" fill="#000"/><image href="${art}" width="${W}" height="${H}" style="image-rendering:pixelated"/>${name1}${name2}${role}${sparkle(1110, 70, 3, C.magenta, 0)}${sparkle(640, 372, 3, C.mintHi, 1.1)}${sparkle(470, 56, 2, C.purple, 2.2)}</g><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="20" fill="none" stroke="${C.line}"/>`;
  writeFileSync(new URL("hero.svg", OUT), svg(W, H, body, "Adarsh Jagannath, AI agent infrastructure"));
}

/* ---------- Cuedex card ---------- */
{
  const W = 1200, H = 360;
  const art = await shade(frag("blackhole"), W, H, { uHole: [0.92, 0.0, 0.12] }, 26);
  const title = pixelText("CUEDEX", 64, 92, 14, C.core);
  const tag1 = pixelText("YOUTUBE CHANNELS AS LIVE", 66, 214, 4, C.pink);
  const tag2 = pixelText("MEMORY FOR AI AGENTS", 66, 250, 4, C.pink);
  const url = pixelText("CUEDEX.DEV >", 66, 296, 4, C.mintHi);
  const body = `${clip("c", W, H)}<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="#000"/><image href="${art}" width="${W}" height="${H}" style="image-rendering:pixelated"/>${title}${tag1}${tag2}${url}${sparkle(520, 60, 3, C.magenta, 0.6)}</g><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="20" fill="none" stroke="${C.line}"/>`;
  writeFileSync(new URL("cuedex.svg", OUT), svg(W, H, body, "Cuedex: YouTube channels as live memory for AI agents. cuedex.dev"));
}

/* ---------- section labels ---------- */
for (const [file, label, color] of [["label-building", "NOW BUILDING", C.mintHi], ["label-shipped", "ALSO SHIPPED", C.pink], ["label-stack", "TOOLS", C.peach]]) {
  const cell = 4, W = 760, H = 56;
  const dot = `<rect class="tw" x="4" y="${(H - 3 * cell) / 2 - 2}" width="${3 * cell}" height="${3 * cell}" fill="${color}"/>`;
  const t = pixelText(label, 4 + 6 * cell, (H - 7 * cell) / 2, cell, C.core);
  const rule = `<g fill="${C.violet}">${Array.from({ length: Math.floor((W - textWidth(label, cell) - 64) / 12) }, (_, i) => `<rect x="${textWidth(label, cell) + 4 + 6 * cell + 24 + i * 12}" y="${H / 2 - 1}" width="4" height="4"/>`).join("")}</g>`;
  writeFileSync(new URL(`${file}.svg`, OUT), svg(W, H, dot + t + rule, label.toLowerCase()));
}

await browser.close();
console.log("built");
