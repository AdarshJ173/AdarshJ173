precision highp float;
uniform vec2 uRes;
uniform float uTime; // seconds into the loop, 0..LOOP
const float LOOP = 12.0;
const float TAU = 6.2831853;

uniform vec2 uPointer;
uniform vec3 uHole; // center.x, center.y, horizon radius (height units)

const vec3 C_NAVY   = vec3(14.0, 32.0, 59.0) / 255.0;
const vec3 C_INDIGO = vec3(53.0, 62.0, 157.0) / 255.0;
const vec3 C_VIOLET = vec3(75.0, 41.0, 105.0) / 255.0;
const vec3 C_PURPLE = vec3(135.0, 55.0, 172.0) / 255.0;
const vec3 C_MAGENTA= vec3(188.0, 63.0, 220.0) / 255.0;
const vec3 C_PINK   = vec3(233.0, 157.0, 162.0) / 255.0;
const vec3 C_PEACH  = vec3(255.0, 205.0, 192.0) / 255.0;
const vec3 C_CORE   = vec3(255.0, 236.0, 226.0) / 255.0;
const vec3 C_MINT_HI= vec3(164.0, 246.0, 210.0) / 255.0;

const float TILT = 0.07;
const float SQUASH = 0.15;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.07 + 5.3; a *= 0.5; }
  return v;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

// Gas texture: streaky along the orbit, seamless around the circle.
float gas(float rho, float ang) {
  vec2 ring = vec2(cos(ang), sin(ang));
  return fbm(vec2(rho * 6.5, 0.0) + ring * 2.4 + vec2(0.0, rho * 1.3));
}

// Intensity to palette, 9 steps.
vec3 ramp(float v) {
  if (v < 0.17) return C_NAVY;
  if (v < 0.27) return C_VIOLET;
  if (v < 0.37) return C_INDIGO;
  if (v < 0.48) return C_PURPLE;
  if (v < 0.6) return C_MAGENTA;
  if (v < 0.73) return C_PINK;
  if (v < 0.87) return C_PEACH;
  return C_CORE;
}

float sparkle(vec2 px, vec2 at, float len) {
  vec2 ad = abs(px - at);
  float core = step(max(ad.x, ad.y), 1.0);
  float armX = step(ad.y, 0.5) * step(ad.x, len) * (mod(floor(ad.x), 2.0) < 0.5 ? 1.0 : 0.0);
  float armY = step(ad.x, 0.5) * step(ad.y, len) * (mod(floor(ad.y), 2.0) < 0.5 ? 1.0 : 0.0);
  return max(core, max(armX, armY));
}

void main() {
  vec2 px = floor(gl_FragCoord.xy);
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float dith = bayer4(px) - 0.5;
  float t = uTime;
  float L = TAU * uTime / LOOP;
  vec3 col = vec3(0.0);

  // --- sky ---
  vec2 spx = px + floor(uPointer * vec2(-6.0, -3.0));
  float h = hash(floor(spx / 3.0));
  if (h > 0.993 && mod(spx.x, 3.0) == 1.0 && mod(spx.y, 3.0) == 1.0) {
    float tw = 0.5 + 0.5 * sin(L * floor(2.0 + 5.0 * fract(h * 37.0)) + h * 50.0);
    if (tw > 0.3) { float k = fract(h * 91.0); col = k < 0.45 ? C_MAGENTA : (k < 0.8 ? C_PURPLE : C_MINT_HI); }
  }
  float sp = max(sparkle(px, floor(vec2(0.12, 0.7) * uRes), 5.0 + 2.0 * sin(L * 3.0)),
                 sparkle(px, floor(vec2(0.86, 0.3) * uRes), 4.0 + 2.0 * sin(L * 4.0 + 2.0)));
  if (sp > 0.5) col = C_MAGENTA;

  // --- hole frame ---
  vec2 c = uHole.xy + uPointer * vec2(0.01, 0.006);
  float Rs = uHole.z;
  vec2 p = (uv - c) / Rs;
  float r = length(p);

  // disk plane coordinates
  vec2 q = rot(TILT) * p;
  vec2 d = vec2(q.x, q.y / SQUASH);
  float rho = length(d);
  float ang = atan(d.y, d.x) + L * (rho < 2.2 ? 3.0 : (rho < 3.4 ? 2.0 : 1.0)); // inner bands faster
  float profile = smoothstep(1.45, 1.9, rho) * (1.0 - smoothstep(3.2, 6.8, rho)) * pow(2.0 / max(rho, 1.0), 0.9);
  float doppler = 1.0 + 0.5 * (-d.x / max(rho, 0.001));
  float diskI = profile * (0.45 + 0.85 * gas(rho, ang)) * doppler;

  // far disk image, lensed into a halo hugging the horizon (stronger over the top)
  float haloI = 0.0;
  if (r > 1.0) {
    float a2 = atan(p.y, p.x) + L * 2.0;
    float rhoL = 1.5 + (r - 1.06) * 4.2;
    float prof = smoothstep(1.03, 1.12, r) * (1.0 - smoothstep(1.55, 2.35, r));
    float top = 0.35 + 0.65 * smoothstep(-0.7, 0.8, p.y / r);
    float dop = 1.0 + 0.4 * (-p.x / r);
    haloI = prof * (0.45 + 0.8 * gas(rhoL, a2)) * top * dop;
  }

  // photon ring: one thin bright circle just outside the horizon
  float ringI = exp(-pow((r - 1.045) / 0.028, 2.0)) * (0.95 + 0.25 * (-p.x / max(r, 0.001)));

  // faint dithered haze around everything
  float haze = r > 1.0 ? 0.2 * exp(-(r - 1.0) * 0.75) : 0.0;

  float I = 0.0;
  if (r > 1.0) I = max(max(haloI, ringI), haze);
  bool front = q.y < 0.0;
  if (front || r > 1.0) I = max(I, diskI);
  if (front && r < 1.0 && diskI > 0.05) I = diskI;   // near disk crosses in front of the shadow

  float v = I + dith * 0.14;
  if (v > 0.08) col = ramp(v);
  if (r < 1.0 && !(front && diskI > 0.05)) col = vec3(0.0);

  // sparks spiralling in, then gone over the horizon
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float seed = hash(vec2(fi, 7.1));
    float ph = fract(uTime / LOOP * (seed > 0.5 ? 2.0 : 1.0) + seed);
    float sr = mix(6.2, 1.15, pow(ph, 0.8));
    float sa = seed * 40.0 + ph * (9.0 + 5.0 * seed);
    vec2 sd = vec2(cos(sa), sin(sa)) * sr;
    vec2 sq = rot(-TILT) * vec2(sd.x, sd.y * SQUASH);
    bool hidden = sd.y > 0.0 && length(sq) < 1.0;
    vec2 spos = (c + sq * Rs) * uRes.y + 0.5 * uRes;
    vec2 dd = abs(px - floor(spos));
    if (!hidden && max(dd.x, dd.y) < 1.0) col = ph > 0.75 ? C_CORE : C_PEACH;
  }

  gl_FragColor = vec4(col, 1.0);
}
