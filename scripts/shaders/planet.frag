precision highp float;
uniform vec2 uRes;
uniform float uTime; // seconds into the loop, 0..LOOP
const float LOOP = 12.0;
const float TAU = 6.2831853;

uniform vec2 uPointer;
uniform float uLight;
uniform vec3 uPlanet; // center.x, center.y, radius (height units)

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
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

// 6 step ramp from shadow to light, dithered between steps.
vec3 ramp(float v) {
  v = clamp(v, 0.0, 0.999) * 6.0;
  if (v < 1.0) return C_NAVY;
  if (v < 2.0) return C_VIOLET;
  if (v < 3.0) return C_INDIGO;
  if (v < 4.0) return C_PURPLE;
  if (v < 5.0) return C_PINK;
  return C_PEACH;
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
  float LP = TAU * uTime / LOOP;

  vec3 bg = mix(vec3(0.0), vec3(0.957, 0.945, 0.973), uLight);
  vec3 col = bg;

  // --- sky: stars drift opposite the pointer (parallax) ---
  vec2 spx = px + floor(uPointer * vec2(-6.0, -4.0));
  float h = hash(floor(spx / 3.0));
  if (h > 0.994 && mod(spx.x, 3.0) == 1.0 && mod(spx.y, 3.0) == 1.0) {
    float tw = 0.5 + 0.5 * sin(LP * floor(2.0 + 6.0 * fract(h * 37.0)) + h * 60.0);
    if (tw > 0.3) {
      float k = fract(h * 91.0);
      col = mix(k < 0.4 ? C_MAGENTA : (k < 0.75 ? C_PURPLE : C_MINT_HI), mix(C_VIOLET, C_PURPLE, k), uLight);
    }
  }
  float sp = 0.0;
  sp = max(sp, sparkle(px, floor(vec2(0.07, 0.82) * uRes), 5.0 + 2.0 * sin(LP * 3.0)));
  sp = max(sp, sparkle(px, floor(vec2(0.93, 0.12) * uRes), 6.0 + 2.0 * sin(LP * 2.0 + 2.0)));
  sp = max(sp, sparkle(px, floor(vec2(0.55, 0.9) * uRes), 3.0 + 2.0 * sin(LP * 4.0 + 4.0)));
  if (sp > 0.5) col = mix(C_MAGENTA, C_PURPLE, uLight);

  // shooting star: one pass every 11 s along a fixed diagonal, fading trail
  float cyc = mod(t, LOOP);
  if (cyc < 1.4) {
    vec2 a = vec2(-0.1, 0.95) * uRes, b = vec2(0.45, 0.55) * uRes;
    float prog = cyc / 1.4;
    vec2 head = mix(a, b, prog);
    vec2 dirv = normalize(b - a);
    vec2 rel = px - head;
    float along = dot(rel, dirv), across = abs(dot(rel, vec2(-dirv.y, dirv.x)));
    if (along < 0.0 && along > -60.0 && across < 0.8) {
      float fade = 1.0 + along / 60.0;
      if (fade + dith * 0.5 > 0.35) col = fade > 0.7 ? C_CORE : (fade > 0.4 ? C_PEACH : C_PINK);
    }
  }

  // --- planet frame ---
  vec2 c = uPlanet.xy + uPointer * vec2(0.012, 0.01);
  float R = uPlanet.z;
  vec2 p = (uv - c) / R;
  float r = length(p);

  // ring geometry: tilted ellipse in the planet frame
  float ringTilt = -0.32;
  vec2 rp = rot(ringTilt) * p;
  vec2 rq = vec2(rp.x, rp.y / 0.2);
  float rr = length(rq);
  bool far = rp.y > 0.0;                 // upper half of the ellipse is behind the planet
  float ringAng = atan(rq.y, rq.x);
  float ringV = 0.0;
  if (rr > 1.32 && rr < 2.15) {
    float lanes = 0.5 + 0.5 * sin(rr * 46.0);
    float gap = step(abs(rr - 1.74), 0.035);         // a clean division in the ring
    float ra = ringAng - LP * (rr < 1.74 ? 2.0 : 1.0);
    float orbit = noise(vec2(cos(ra), sin(ra)) * 3.0 + vec2(rr * 30.0, 0.0));
    ringV = (1.0 - gap) * (0.45 * lanes + 0.75 * orbit);
  }

  // moon orbit in the ring plane
  float ma = LP + 1.2;
  vec2 mq = vec2(cos(ma), sin(ma)) * 2.55;
  vec2 mp = rot(-ringTilt) * vec2(mq.x, mq.y * 0.2);
  bool moonFar = sin(ma) > 0.0;
  float mR = 0.14;
  float md = length(p - mp) / mR;

  // draw: far ring, far moon
  if (far && ringV + dith * 0.2 > 0.62) {
    col = ringV > 0.92 ? C_PEACH : (ringV > 0.76 ? C_PINK : C_DUST);
  }
  vec3 L = normalize(vec3(-0.62, 0.5, 0.6));
  if (moonFar && md < 1.0) {
    vec3 n = vec3((p - mp) / mR, 0.0); n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
    float lit = dot(n, L) + dith * 0.25;
    col = lit > 0.45 ? C_MINT_HI : (lit > 0.1 ? C_MINT : C_NAVY);
  }

  // planet sphere
  if (r < 1.0) {
    vec3 n = vec3(p, sqrt(1.0 - r * r));
    vec3 nt = vec3(rot(0.32) * n.xy, n.z);          // axial tilt matches the ring
    float lon = atan(nt.x, nt.z) + LP;
    float lat = asin(clamp(nt.y, -1.0, 1.0));
    float bands = sin(lat * 9.0 + fbm(vec2(cos(lon), sin(lon)) * 1.6 + vec2(lat * 3.0, 0.0)) * 3.2);
    float clouds = fbm(vec2(cos(lon), sin(lon)) * 2.2 + vec2(lat * 7.0, 0.0));
    float diff = max(dot(n, L), 0.0);
    float v = diff * 0.95 + bands * 0.09 + (clouds - 0.5) * 0.22 + dith * 0.16;
    col = ramp(v);
    // storm: a small oval that rides the spin
    vec2 st = vec2(mod(lon + 3.14159, 6.28318) - 2.4, lat + 0.42);
    if (length(st * vec2(1.0, 2.4)) < 0.16 && n.z > 0.15) col = diff > 0.35 ? C_PEACH : C_DUST;
    // night side city-like specks: tiny mint lights on the dark limb
    if (diff < 0.05 && hash(px * 0.61) > 0.985) col = C_MINT;
  } else if (r < 1.045) {
    // atmosphere rim, only on the sunlit edge
    float rim = dot(normalize(vec3(p, 0.15)), L);
    if (rim + dith * 0.3 > 0.32) col = rim > 0.6 ? C_MINT_HI : C_MINT;
  }

  // near ring and near moon over the planet
  if (!far && ringV + dith * 0.2 > 0.62) {
    col = ringV > 0.92 ? C_PEACH : (ringV > 0.76 ? C_PINK : C_DUST);
    if (r < 1.0 && ringV < 0.7) col = C_VIOLET;     // ring shadowed against the planet disc
  }
  if (!moonFar && md < 1.0) {
    vec3 n = vec3((p - mp) / mR, 0.0); n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
    float lit = dot(n, L) + dith * 0.25;
    col = lit > 0.45 ? C_MINT_HI : (lit > 0.1 ? C_MINT : C_NAVY);
  }

  gl_FragColor = vec4(col, 1.0);
}
