// Builds the profile art: pixel galaxy hero, Cuedex and Dailies cards, section labels.
//
// The art comes from the Dailies site's WebGL shaders, rewritten in scripts/shaders so every
// motion repeats exactly every LOOP seconds (rotations by whole turns, whole-number twinkle
// frequencies), so the animation is a true loop with no seam or crossfade.
// Each frame is rendered at half resolution, kept in the 13-colour palette, doubled with
// nearest-neighbour and stored as a 4-bit palette PNG. The SVG flips frames with CSS steps.
// Type is a 5x7 pixel font drawn as rects, so there are no web fonts.
//
//   PW_DIR=/path/with/node_modules/ node scripts/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import zlib from "node:zlib";

const ROOT = new URL("../", import.meta.url);
const OUT = new URL("assets/", ROOT);
mkdirSync(OUT, { recursive: true });
const require = createRequire(process.env.PW_DIR ?? import.meta.url);
const { chromium } = require("playwright");

const LOOP = 12; // seconds, must match `const float LOOP` in the shaders
const FPS = Number(process.env.FPS ?? 12);
const N = LOOP * FPS;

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
  "*": "00000 00000 00000 01100 01100 00000 00000", ",": "00000 00000 00000 00000 01100 00100 01000",
  "'": "01100 00100 01000 00000 00000 00000 00000",
};
const textWidth = (s, cell) => (s.length * 6 - 1) * cell;
// Punctuation is drawn narrow (trimmed to its inked columns) so "A.ADARSH" has no gap.
const NARROW = new Set([".", ",", "'", ":"]);
function inked(rows) {
  let a = 5, b = -1;
  for (const row of rows) for (let c = 0; c < 5; c++) if (row[c] === "1") { a = Math.min(a, c); b = Math.max(b, c); }
  return [a, b];
}
/** Pixel text as merged horizontal runs. */
function pixelText(s, x, y, cell, fill) {
  let out = "", col = 0;
  for (const ch of s.toUpperCase()) {
    const rows = (G[ch] ?? G[" "]).split(" ");
    const [a, b] = NARROW.has(ch) ? inked(rows) : [0, 4];
    rows.forEach((row, r) => {
      for (let c = a; c <= b; ) {
        if (row[c] !== "1") { c++; continue; }
        const s0 = c;
        while (c <= b && row[c] === "1") c++;
        out += `<rect x="${x + (col + s0 - a) * cell}" y="${y + r * cell}" width="${(c - s0) * cell}" height="${cell}"/>`;
      }
    });
    col += b - a + 2;
  }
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
const STYLE = `<style>.tw{animation:tw 3s steps(4) infinite}@keyframes tw{0%,100%{opacity:1}50%{opacity:.15}}.f{opacity:0;animation:fr ${LOOP}s step-end infinite}@keyframes fr{0%{opacity:1}${(100 / N).toFixed(4)}%{opacity:0}}@media (prefers-reduced-motion:reduce){.tw,.f{animation:none}}</style>`;

/* ---------- 4-bit palette PNG ---------- */
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}
/** idx: Uint8Array of palette indices (w*h), upscaled `scale`x with nearest-neighbour. */
function png4(idx, w, h, palette, scale = 2) {
  const W = w * scale, H = h * scale, rb = Math.ceil(W / 2);
  const rows = [];
  let prev = Buffer.alloc(rb);
  const score = (b) => { let a = 0; for (const v of b) a += v < 128 ? v : 256 - v; return a; };
  for (let y = 0; y < H; y++) {
    const sy = Math.floor(y / scale), row = Buffer.alloc(rb);
    for (let x = 0; x < W; x++) {
      const v = idx[sy * w + Math.floor(x / scale)];
      row[x >> 1] |= x & 1 ? v : v << 4;
    }
    // pick the filter (none / sub / up) with the smallest signed sum
    const cands = [Buffer.from(row), Buffer.alloc(rb), Buffer.alloc(rb)];
    for (let i = 0; i < rb; i++) { cands[1][i] = (row[i] - (i ? row[i - 1] : 0)) & 255; cands[2][i] = (row[i] - prev[i]) & 255; }
    let best = 0; for (let f = 1; f < 3; f++) if (score(cands[f]) < score(cands[best])) best = f;
    rows.push(Buffer.from([best]), cands[best]);
    prev = row;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 4; ihdr[9] = 3;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("PLTE", Buffer.from(palette.flat())),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}
const uri = (buf) => `data:image/png;base64,${buf.toString("base64")}`;

/* ---------- shader rendering ---------- */
const GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ args: GL }).catch(() => chromium.launch({ executablePath: "/usr/bin/google-chrome-stable", args: GL }));
const page = await browser.newPage();
await page.setContent("<body style='margin:0;background:#000'></body>");

/** Render `frames` steps of one loop at half resolution. Returns top-down RGB frames as base64. */
async function renderFrames(frag, w, h, uniforms, frames) {
  return page.evaluate(
    ({ frag, w, h, uniforms, frames, LOOP }) => {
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
      gl.uniform2f(u("uPointer"), 0, 0);
      gl.uniform1f(u("uScroll"), 0);
      gl.uniform1f(u("uLight"), 0);
      for (const [k, v] of Object.entries(uniforms)) gl[`uniform${v.length}f`](u(k), ...v);
      const px = new Uint8Array(c.width * c.height * 4);
      const out = [];
      for (let i = 0; i < frames; i++) {
        gl.uniform1f(u("uTime"), (i / frames) * LOOP);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let bin = "";
        for (let y = c.height - 1; y >= 0; y--) // flip to top-down
          for (let x = 0; x < c.width; x++) { const s = (y * c.width + x) * 4; bin += String.fromCharCode(px[s], px[s + 1], px[s + 2]); }
        out.push(btoa(bin));
      }
      return out;
    },
    { frag, w, h, uniforms, frames, LOOP },
  );
}

/** Palette-index the RGB frames (the shaders only emit palette colours). */
function indexFrames(b64frames, hw, hh) {
  const map = new Map(), palette = [];
  const idx = b64frames.map((s) => {
    const b = Buffer.from(s, "base64"), a = new Uint8Array(hw * hh);
    for (let i = 0; i < hw * hh; i++) {
      const k = (b[i * 3] << 16) | (b[i * 3 + 1] << 8) | b[i * 3 + 2];
      if (!map.has(k)) { map.set(k, palette.length); palette.push([b[i * 3], b[i * 3 + 1], b[i * 3 + 2]]); }
      a[i] = map.get(k);
    }
    return a;
  });
  if (palette.length > 16) throw new Error(`palette has ${palette.length} colours, expected at most 16`);
  const crop = (i, x0, cw, y0 = 0, ch = hh) => {
    const a = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) a.set(idx[i].subarray((y0 + y) * hw + x0, (y0 + y) * hw + x0 + cw), y * cw);
    return a;
  };
  return { palette, idx, crop };
}

const frag = (n, top = 0) => readFileSync(new URL(`scripts/shaders/${n}.frag`, ROOT), "utf8")
  // keep the shader's own sparkles on the art side (and optionally the top band), clear of the type
  .replace(/if \(sp > 0\.5\)/, `if (sp > 0.5 && px.x > uRes.x * 0.5 && px.y > uRes.y * ${top.toFixed(2)})`);
const svg = (w, h, body, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" role="img" aria-label="${title}"><title>${title}</title>${STYLE}${body}</svg>\n`;
const frameBox = (id, w, h) => `<defs><clipPath id="${id}"><rect width="${w}" height="${h}" rx="20"/></clipPath></defs>`;
const border = (w, h) => `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="20" fill="none" stroke="${C.line}"/>`;

/** Animated art: the full first frame underneath, looping frames over the art box [artX, W] x [0, artH]. */
async function animatedArt(shader, W, H, uniforms, artX, artH = H, top = 0) {
  const hw = W / 2, hh = H / 2, x0 = artX / 2, cw = hw - x0, ch = artH / 2;
  const { palette, idx, crop } = indexFrames(await renderFrames(frag(shader, top), W, H, uniforms, N), hw, hh);
  let out = `<image href="${uri(png4(idx[0], hw, hh, palette))}" width="${W}" height="${H}"/>`;
  for (let i = 0; i < N; i++) {
    out += `<image class="f" style="animation-delay:${((i / N) * LOOP).toFixed(4)}s" href="${uri(png4(crop(i, x0, cw, 0, ch), cw, ch, palette))}" x="${artX}" width="${cw * 2}" height="${artH}"/>`;
  }
  return out;
}

/* ---------- hero ---------- */
// The quote, broken by hand into left-aligned lines that only ever get longer.
const QUOTE = [
  "I TEND TO",
  "LOSE MYSELF AT",
  "WORK. I JUST FEEL",
  "LIKE I'M IN FLOW AND",
  "LOSE A SENSE OF TIME.",
  "MY WORK MAKES A DIFFERENCE",
  "IN THE WORLD. I FEEL MY WORK",
  "ALLOWS ME TO SHOW THE REAL ME.",
];
{
  const W = 1200, H = 790;
  // galaxy sits top right, beside the name; only that band animates
  const art = await animatedArt("galaxy", W, H, { uFrame: [0.36, 0.28, 0.3], uShape: [0.26, 0.38], uOpen: [0] }, 560, 340, 0.55);
  const name1 = pixelText("A.ADARSH", 64, 56, 9, C.core);
  const name2 = pixelText("JAGANNATH", 64, 137, 9, C.core);
  const role = pixelText("AI/ML SYSTEMS ENGINEER", 66, 226, 4, C.pink);
  const quote = QUOTE.map((l, i) => pixelText(l, 64, 300 + i * 56, 6, C.core)).join("");
  const body = `${frameBox("h", W, H)}<g clip-path="url(#h)"><rect width="${W}" height="${H}" fill="#000"/>${art}${name1}${name2}${role}${quote}${sparkle(560, 44, 2, C.purple, 2.2)}${sparkle(1110, 360, 3, C.mintHi, 1.1)}</g>${border(W, H)}`;
  writeFileSync(new URL("hero.svg", OUT), svg(W, H, body, `A. Adarsh Jagannath, AI/ML systems engineer. ${QUOTE.join(" ").replace(/\s+/g, " ")}`));
}

/* ---------- product cards ---------- */
async function card(file, title, lines, url, shader, uniforms, alt) {
  const W = 1200, H = 360;
  const art = await animatedArt(shader, W, H, uniforms, 560);
  let y = 214, text = "";
  for (const l of lines) { text += pixelText(l, 66, y, 4, C.pink); y += 36; }
  if (url) text += pixelText(url, 66, y + 10, 4, C.mintHi);
  const body = `${frameBox("c", W, H)}<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="#000"/>${art}${pixelText(title, 64, 92, 14, C.core)}${text}${sparkle(520, 60, 3, C.magenta, 0.6)}</g>${border(W, H)}`;
  writeFileSync(new URL(`${file}.svg`, OUT), svg(W, H, body, alt));
}
await card("cuedex", "CUEDEX", ["YOUTUBE CHANNELS AS LIVE", "MEMORY FOR AI AGENTS"], "CUEDEX.DEV >", "blackhole", { uHole: [0.92, 0.0, 0.12] }, "Cuedex: YouTube channels as live memory for AI agents. cuedex.dev");
await card("dailies", "DAILIES", ["CREATOR AS A BRAND", "YOUR STORY, EVERYWHERE"], null, "planet", { uPlanet: [1.0, 0.02, 0.2] }, "Dailies: creator as a brand");

/* ---------- section labels ---------- */
for (const [file, label, color] of [["label-building", "NOW BUILDING", C.mintHi], ["label-shipped", "ALSO SHIPPED", C.pink], ["label-stack", "TOOLS", C.peach]]) {
  const cell = 4, W = 760, H = 56;
  const dot = `<rect class="tw" x="4" y="${(H - 3 * cell) / 2 - 2}" width="${3 * cell}" height="${3 * cell}" fill="${color}"/>`;
  const t = pixelText(label, 4 + 6 * cell, (H - 7 * cell) / 2, cell, C.core);
  const rule = `<g fill="${C.violet}">${Array.from({ length: Math.floor((W - textWidth(label, cell) - 64) / 12) }, (_, i) => `<rect x="${textWidth(label, cell) + 4 + 6 * cell + 24 + i * 12}" y="${H / 2 - 1}" width="4" height="4"/>`).join("")}</g>`;
  writeFileSync(new URL(`${file}.svg`, OUT), svg(W, H, dot + t + rule, label.toLowerCase()));
}

await browser.close();
console.log("built", { LOOP, FPS, frames: N });
