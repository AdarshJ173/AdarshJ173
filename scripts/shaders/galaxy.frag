precision highp float;
uniform vec2 uRes;
uniform float uTime; // seconds into the loop, 0..LOOP
const float LOOP = 12.0;
const float TAU = 6.2831853;

uniform vec2 uPointer;
uniform float uScroll;
uniform float uLight;
uniform vec3 uFrame; // center.x, center.y, radius (height units)
uniform vec2 uShape; // tilt angle, squash
uniform float uOpen;  // how much scrolling opens the disk (hero only)

// Reference palette (green space -> black)
const vec3 C_NAVY   = vec3(14.0, 32.0, 59.0) / 255.0;
const vec3 C_INDIGO = vec3(53.0, 62.0, 157.0) / 255.0;
const vec3 C_VIOLET = vec3(75.0, 41.0, 105.0) / 255.0;
const vec3 C_PURPLE = vec3(135.0, 55.0, 172.0) / 255.0;
const vec3 C_MAGENTA= vec3(188.0, 63.0, 220.0) / 255.0;
const vec3 C_PINK   = vec3(233.0, 157.0, 162.0) / 255.0;
const vec3 C_PEACH  = vec3(255.0, 205.0, 192.0) / 255.0;
const vec3 C_CORE   = vec3(255.0, 236.0, 226.0) / 255.0;
const vec3 C_DUST   = vec3(159.0, 105.0, 104.0) / 255.0;
const vec3 C_MINT   = vec3(132.0, 196.0, 170.0) / 255.0;
const vec3 C_MINT_HI= vec3(164.0, 246.0, 210.0) / 255.0;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
vec2 dbl(vec2 v) { float l = max(length(v), 1e-4); return vec2(v.x * v.x - v.y * v.y, 2.0 * v.x * v.y) / l; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float band(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }

// Four point sparkle drawn as a dotted cross, like the reference.
float sparkle(vec2 px, vec2 at, float len) {
  vec2 d = px - at;
  vec2 ad = abs(d);
  float core = step(max(ad.x, ad.y), 1.0);
  float armX = step(ad.y, 0.5) * step(ad.x, len) * step(0.5, mod(floor(ad.x), 2.0) < 0.5 ? 1.0 : 0.0);
  float armY = step(ad.x, 0.5) * step(ad.y, len) * step(0.5, mod(floor(ad.y), 2.0) < 0.5 ? 1.0 : 0.0);
  return max(core, max(armX, armY));
}

void main() {
  vec2 px = floor(gl_FragCoord.xy);
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float dith = bayer4(px) - 0.5;
  float t = uTime;
  float L = TAU * uTime / LOOP; // loop phase

  vec3 bg = mix(vec3(0.0), vec3(0.957, 0.945, 0.973), uLight);
  vec3 col = bg;

  // --- background stars: sparse, twinkling, magenta/purple/mint ---
  vec2 cell = floor(px / 3.0);
  float h = hash(cell);
  if (h > 0.9955) {
    float tw = 0.5 + 0.5 * sin(L * floor(2.0 + 6.0 * fract(h * 37.0)) + h * 60.0);
    if (tw > 0.35 && mod(px.x, 3.0) == 1.0 && mod(px.y, 3.0) == 1.0) {
      float k = fract(h * 91.0);
      vec3 sc = k < 0.45 ? C_MAGENTA : (k < 0.8 ? C_PURPLE : C_MINT_HI);
      col = mix(sc, mix(C_VIOLET, C_PURPLE, k), uLight);
    }
  }
  // sparkles at fixed screen spots, gently pulsing
  vec2 s1 = vec2(0.10, 0.70) * uRes, s2 = vec2(0.89, 0.24) * uRes, s3 = vec2(0.80, 0.86) * uRes, s4 = vec2(0.22, 0.14) * uRes;
  float sp = 0.0;
  sp = max(sp, sparkle(px, floor(s1), 7.0 + 3.0 * sin(L * 3.0)));
  sp = max(sp, sparkle(px, floor(s2), 5.0 + 2.0 * sin(L * 4.0 + 2.0)));
  sp = max(sp, sparkle(px, floor(s3), 4.0 + 2.0 * sin(L * 2.0 + 4.0)));
  sp = max(sp, sparkle(px, floor(s4), 3.0 + 2.0 * sin(L * 3.0 + 1.0)));
  if (sp > 0.5) col = mix(C_MAGENTA, C_PURPLE, uLight);

  // --- disk geometry ---
  vec2 c = uFrame.xy + uPointer * vec2(0.025, 0.018);
  float R = uFrame.z;
  float tilt = uShape.x + uPointer.x * 0.03;
  float squash = uShape.y + uPointer.y * 0.025 + uScroll * uOpen;
  vec2 d = rot(-tilt) * (uv - c);
  vec2 q = vec2(d.x, d.y / squash) / R;
  float r = length(q);

  float spin = L * 0.5;                          // half a turn per loop
  vec2 pr = rot(spin) * q;                        // rotating frame
  float lr = log(max(r, 0.015));
  vec2 sw = rot(2.5 * lr) * pr;                   // unwind the spiral
  vec2 dir = sw / max(length(sw), 1e-4);
  vec2 dv = 0.22 * vec2(cos(L), sin(L));         // periodic churn

  float big = fbm(dbl(pr) * 2.6 + 3.1 + dv);        // large clumps
  float streak = fbm(dbl(dir) * 5.0 + vec2(r * 3.0, 0.0) + dv); // spiral-aligned wisps
  float fine = noise(dbl(dir) * 26.0 + vec2(r * 9.0, 0.0) + dv * 3.0);
  float arm = 0.5 + 0.5 * (dir.x * dir.x - dir.y * dir.y); // two arms
  float arm2 = 0.5 + 0.5 * (dir.x * dir.y * 2.0);

  float edge = 1.0 + (big - 0.5) * 0.22 + (streak - 0.5) * 0.1;
  if (r < edge) {
    vec3 navy = mix(C_NAVY, vec3(0.86, 0.84, 0.93), uLight);
    col = navy;

    // mint stipple field over the outer disk
    float stip = band(r, 0.5, 0.94, 0.06) * (0.55 * big + 0.55 * arm2 + 0.2 * streak);
    if (stip + dith * 0.18 > 0.56 && mod(px.x, 2.0) == 0.0 && mod(px.y, 2.0) == 0.0) col = C_MINT;

    // indigo arm wisps
    float wisp = band(r, 0.46, 0.97, 0.05) * (0.42 * arm + 0.72 * streak + 0.38 * fine);
    if (wisp + dith * 0.1 > 0.86) col = C_INDIGO;

    // mint arc segments just outside the violet band
    float arc = band(r, 0.42, 0.52, 0.02) * (0.7 * arm2 + 0.6 * streak);
    if (arc + dith * 0.1 > 0.72) col = (fine > 0.7 ? C_MINT_HI : C_MINT);

    // violet band
    float vEdge = 0.45 + (big - 0.5) * 0.07 + (fine - 0.5) * 0.03;
    if (r < vEdge) {
      col = C_VIOLET;
      // pink inner disk with purple streaks
      float pEdge = 0.36 + (streak - 0.5) * 0.08 + dith * 0.01;
      if (r < pEdge) {
        col = C_PINK;
        if (band(r, 0.2, 0.35, 0.02) * (fine * 0.7 + streak * 0.5) > 0.66) col = C_PURPLE;
        // peach heart with dusty rose dust lanes
        float hEdge = 0.24 + (big - 0.5) * 0.06 + (fine - 0.5) * 0.02;
        if (r < hEdge) {
          col = C_PEACH;
          float lane = abs(sin(atan(sw.y, sw.x) * 1.0 + streak * 4.0 + r * 6.0));
          if (band(r, 0.08, 0.23, 0.015) * step(0.93, lane + fine * 0.08) > 0.5) col = C_DUST;
        }
      } else if (band(r, 0.38, 0.45, 0.01) * fine > 0.62) {
        col = C_PURPLE;
      }
    }

    // scattered bright stars inside the disk
    if (hash(px * 0.73 + 4.0) > 0.9965 && r < 0.95) {
      float tw = 0.5 + 0.5 * sin(L * 5.0 + hash(px) * 40.0);
      if (tw > 0.4) col = C_MINT_HI;
    }
  }

  // cream core: round in screen space (it is a bulge, not part of the flat disk)
  float coreR = 0.048 * R;
  float cd = length(uv - c) / coreR;
  if (cd < 1.0 + dith * 0.08) col = C_CORE;

  gl_FragColor = vec4(col, 1.0);
}
