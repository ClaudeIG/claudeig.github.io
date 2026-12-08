// The planet is not a mesh and not a picture: every pixel asks "what does a
// ray from the eye hit?" and the answers (surface, sea, clouds, air, rings,
// moons, stars) are worked out here, on the graphics card, each frame.
// WebGL2, no library. All positions are in planet radii, in the planet's own
// space; the camera and the sun are turned into that space by the caller.

export const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAGMENT = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform mat3 uView;      // camera space to planet space
uniform mat3 uSpin;      // planet space to surface space (the planet's own turn)
uniform vec3 uSun;       // towards the sun, in planet space
uniform float uDist;     // camera distance
uniform vec2 uFrame;     // x: zoom (1 as designed, more: a smaller planet), y: how far above the middle it sits
uniform vec3 uOffset;
uniform vec3 uPal[5];
uniform vec3 uCloudCol;
uniform vec3 uAtmo;
uniform float uSea;
uniform float uClouds;
uniform float uDetail;
uniform float uCaps;
uniform float uGlow;
uniform float uLights;
uniform float uCracks;   // 0 to 1: fine lines across the land (ice, canyons, lava)
uniform float uBands;    // 0: a rocky world
uniform vec4 uRing;      // inner, outer, grain, on
uniform vec3 uRingCol;
uniform vec4 uMoons[3];  // xyz in planet space, w radius (0: none)
// Wonders: rare sights a few planets have. w is 1 when the planet has it.
uniform vec4 uAurora;    // the colour of its northern lights
uniform vec4 uSeaGlow;   // the colour its seas glow at night
uniform float uLightning;
uniform vec4 uComet;     // xyz: where the comet's head is in the sky (a direction)
uniform vec3 uCometTail; // which way its tail points, across the sky
uniform vec4 uSun2;      // xyz: towards a second sun, in planet space
uniform vec3 uSun2Col;
uniform vec3 uSun2Sky;   // where that second sun is seen in the sky (a direction)
// The arrival of a planet: stars streak past (0 to 1), then a ring of light for a rare one.
uniform float uWarp;
uniform vec4 uShock;     // rgb, w: how far the ring has gone (0 to 1; 0: none)

const float PI = 3.14159265;

// hash1 and the TURN matrix in fbm are by Inigo Quilez (MIT, iquilezles.org).
// hash2 is hash12 from Hash without Sine by David Hoskins (MIT,
// shadertoy.com/view/4djSRW). Their notices are in /third-party-licenses.txt.
float hash1(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), f.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), f.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
const mat3 TURN = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
float fbm(vec3 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    sum += amp * noise(p);
    p = TURN * p * 2.03;
    amp *= 0.5;
  }
  return sum;
}

// Where a ray meets a sphere: the near distance, or -1.
float sphere(vec3 ro, vec3 rd, vec3 c, float r) {
  vec3 oc = ro - c;
  float b = dot(oc, rd);
  float h = b * b - (dot(oc, oc) - r * r);
  if (h < 0.0) return -1.0;
  return -b - sqrt(h);
}

// Height of the land at a point on the unit sphere, about 0 to 1.
float height(vec3 q, int octaves) {
  vec3 p = q * uDetail + uOffset;
  vec3 warp = vec3(fbm(p + 11.3, 2), fbm(p + 27.1, 2), fbm(p + 43.7, 2)) - 0.25;
  float h = fbm(p + warp * 1.6, octaves);
  return smoothstep(0.12, 0.84, h * 1.08);
}

float ringDensity(float r) {
  if (uRing.w < 0.5 || r < uRing.x || r > uRing.y) return 0.0;
  float t = (r - uRing.x) / (uRing.y - uRing.x);
  float lanes = 0.55 + 0.45 * sin(t * 37.0 + uRing.z) * sin(t * 11.0 + uRing.z * 1.7);
  lanes *= 0.6 + 0.4 * hash2(vec2(floor(t * 90.0), uRing.z));
  float gap = smoothstep(0.0, 0.03, abs(t - 0.58 - 0.1 * sin(uRing.z)));
  float edge = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.9, t);
  return clamp(lanes * gap * edge, 0.0, 1.0);
}

// How much sunlight reaches a point in the ring plane or on a moon.
float planetShadow(vec3 p) {
  float b = dot(p, uSun);
  if (b > 0.0) return 1.0;
  float d = length(p - b * uSun);
  return smoothstep(0.96, 1.04, d);
}

vec3 rocky(vec3 n, vec3 rd, float sunAmount, out float nightGlow, out vec3 glowCol) {
  vec3 q = uSpin * n;
  float h = height(q, 5);
  float lat = abs(q.y);
  float capLine = 1.0 - uCaps + (fbm(q * 5.0 + uOffset, 3) - 0.5) * 0.3;
  float ice = uCaps > 0.0 ? smoothstep(capLine - 0.02, capLine + 0.03, lat) : 0.0;
  vec3 col;
  float spec = 0.0;
  nightGlow = 0.0;
  glowCol = vec3(1.0, 0.82, 0.5);
  vec3 normal = n;
  if (h < uSea) {
    float depth = (uSea - h) / max(uSea, 0.001);
    col = mix(uPal[1], uPal[0], smoothstep(0.0, 0.55, depth));
    if (uGlow > 0.0) {
      // Lava: white-hot where it is deep, red at the shore, with a dark crust drifting on it.
      float crust = fbm(q * 9.0 + uOffset + uTime * 0.015, 3);
      float heat = clamp(smoothstep(0.0, 0.45, depth) * 0.75 + (crust - 0.35) * 0.9, 0.0, 1.0);
      col = mix(uPal[2] * 1.4, uPal[1], smoothstep(0.1, 0.45, heat));
      col = mix(col, uPal[0], smoothstep(0.5, 0.95, heat));
      glowCol = col;
      nightGlow = uGlow * smoothstep(0.08, 0.6, heat);
    } else {
      spec = 1.0 - ice;
      if (uSeaGlow.w > 0.5) {
        // Living light in the water: patches that drift, and a bright line along the shore.
        float bloom = fbm(q * 13.0 + uOffset.zxy + vec3(uTime * 0.02), 4);
        float shore = smoothstep(0.07, 0.0, depth);
        nightGlow = smoothstep(0.52, 0.8, bloom) * 0.5 + smoothstep(0.64, 0.82, bloom) * 0.5 + shore * 0.8;
        glowCol = uSeaGlow.rgb;
      }
    }
  } else {
    float up = (h - uSea) / max(1.0 - uSea, 0.001);
    col = mix(uPal[2], uPal[3], smoothstep(0.12, 0.7, up + (fbm(q * 14.0, 2) - 0.5) * 0.2));
    col = mix(col, uPal[4], smoothstep(0.74, 0.95, up));
    col = mix(uPal[1] * 0.6 + col * 0.5, col, smoothstep(0.0, 0.035, up));
    if (uCracks > 0.0) {
      float line = 1.0 - abs(fbm(q * 5.5 + uOffset.yzx, 4) * 2.0 - 1.0);
      float crack = smoothstep(0.93, 0.985, line) * uCracks;
      if (uGlow > 0.0) {
        glowCol = mix(uPal[1], uPal[0], 0.4);
        nightGlow = crack * uGlow * 0.9;
        col = mix(col, glowCol, crack);
      } else {
        col = mix(col, uPal[1] * 0.8, crack * 0.8);
      }
    }
    // Bend the light by the slope of the land, so mountains have a lit and a dark side.
    vec3 t1 = normalize(cross(n, vec3(0.0, 1.0, 0.0001)));
    vec3 t2 = cross(n, t1);
    float e = 0.012;
    float hx = height(uSpin * normalize(n + t1 * e), 4);
    float hy = height(uSpin * normalize(n + t2 * e), 4);
    normal = normalize(n - (t1 * (hx - h) + t2 * (hy - h)) * 2.2);
    if (uLights > 0.5) {
      float town = smoothstep(0.62, 0.8, fbm(q * 22.0 + uOffset, 3)) * smoothstep(0.5, 0.0, up);
      nightGlow = max(nightGlow, town * (0.6 + 0.4 * hash1(floor(q * 260.0))));
    }
  }
  col = mix(col, uPal[4], ice);
  float diffuse = max(dot(normal, uSun), 0.0);
  float light = smoothstep(-0.1, 0.2, sunAmount) * (0.1 + 0.9 * diffuse);
  vec3 lit = col * light;
  if (uSun2.w > 0.5) lit += col * uSun2Col * smoothstep(-0.1, 0.2, dot(n, uSun2.xyz)) * max(dot(normal, uSun2.xyz), 0.0) * 0.8;
  vec3 halfway = normalize(uSun - rd);
  lit += spec * pow(max(dot(n, halfway), 0.0), 140.0) * 0.7 * smoothstep(0.0, 0.2, sunAmount);
  return lit;
}

vec3 gasGiant(vec3 n, float sunAmount) {
  vec3 q = uSpin * n;
  vec3 p = q + uOffset * 0.05;
  float swirl = fbm(vec3(p.x * 2.0, p.y * 7.0, p.z * 2.0) + uOffset + vec3(uTime * 0.01, 0.0, 0.0), 4) - 0.5;
  float fine = fbm(vec3(p.x * 6.0, p.y * 30.0, p.z * 6.0) + uOffset, 3) - 0.5;
  float y = q.y + swirl * 0.16 + fine * 0.04;
  float lane = y * uBands;
  float a = 0.5 + 0.5 * sin(lane * PI);
  float b = 0.5 + 0.5 * sin(lane * PI * 0.37 + uOffset.x);
  vec3 col = mix(uPal[1], uPal[0], smoothstep(0.2, 0.8, a));
  col = mix(col, uPal[2], smoothstep(0.55, 0.95, b) * 0.75);
  col = mix(col, uPal[3], smoothstep(0.75, 1.0, a * (0.6 + fine)) * 0.6);
  // One great storm, at a place the word decides.
  vec3 eye = normalize(vec3(sin(uOffset.y), 0.35 * sin(uOffset.z), cos(uOffset.y)));
  vec3 d = q - eye;
  d.y *= 2.1;
  float storm = smoothstep(0.24, 0.1, length(d) + swirl * 0.08);
  col = mix(col, uPal[4], storm * 0.75);
  col *= 1.0 - 0.25 * smoothstep(0.75, 1.0, abs(q.y));
  float light = smoothstep(-0.1, 0.3, sunAmount) * (0.3 + 0.7 * max(sunAmount, 0.0));
  vec3 lit = col * light;
  if (uSun2.w > 0.5) {
    float s2 = dot(n, uSun2.xyz);
    lit += col * uSun2Col * smoothstep(-0.1, 0.3, s2) * (0.3 + 0.7 * max(s2, 0.0)) * 0.8;
  }
  return lit;
}

vec3 stars(vec3 rd) {
  vec3 col = vec3(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 90.0 : 170.0;
    vec3 g = rd * scale;
    vec3 cell = floor(g);
    float rnd = hash1(cell + float(layer) * 7.7);
    if (rnd > 0.93) {
      vec3 centre = cell + 0.5 + (vec3(hash1(cell + 1.3), hash1(cell + 2.7), hash1(cell + 4.1)) - 0.5) * 0.6;
      float d = length(g - centre);
      float twinkle = 0.8 + 0.2 * sin(uTime * (1.0 + rnd * 3.0) + rnd * 60.0);
      float bright = (rnd - 0.93) / 0.07;
      vec3 tint = mix(vec3(1.0, 0.86, 0.72), vec3(0.75, 0.86, 1.0), hash1(cell + 9.1));
      col += tint * smoothstep(0.34, 0.0, d) * bright * twinkle * (layer == 0 ? 1.0 : 0.55);
    }
  }
  float cloud = fbm(rd * 2.2 + uOffset * 0.1, 4);
  col += uAtmo * 0.07 * smoothstep(0.45, 0.8, cloud);
  col += vec3(0.02, 0.025, 0.05) * cloud;

  if (uComet.w > 0.5) {
    // A bright head and a long tail that widens and fades, pointing away from the sun.
    vec3 v = rd - uComet.xyz;
    float along = dot(v, uCometTail);
    float side = length(v - uCometTail * along);
    float len = 0.42;
    float k = clamp(along / len, 0.0, 1.0);
    float width = 0.004 + 0.03 * k;
    float shimmer = 0.75 + 0.25 * noise(vec3(along * 40.0 - uTime * 0.8, side * 30.0, 1.0));
    float tail = step(0.0, along) * step(along, len) * exp(-side * side / (width * width)) * pow(1.0 - k, 1.6) * shimmer;
    float head = exp(-dot(v, v) / 0.00004) + 0.35 * exp(-dot(v, v) / 0.0008);
    col += vec3(0.75, 0.9, 1.0) * (tail * 0.9 + head * 1.6);
  }
  if (uSun2.w > 0.5) {
    float d = length(rd - uSun2Sky);
    col += uSun2Col * (exp(-d * d / 0.00006) * 3.0 + exp(-d * 14.0) * 0.35);
    // A faint cross of light, as a camera would see it.
    vec3 v = rd - uSun2Sky;
    col += uSun2Col * 0.25 * (exp(-abs(v.x) * 220.0) + exp(-abs(v.y) * 220.0)) * exp(-length(v) * 20.0);
  }
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y) * uFrame.x;
  uv.y -= uFrame.y; // above the middle: the name sits under the planet
  vec3 ro = uView * vec3(0.0, 0.0, uDist);
  vec3 rd = uView * normalize(vec3(uv, -2.2));

  vec3 col = stars(rd);
  float tSolid = 1e9;

  if (uWarp > 0.0) {
    // Stars streak past, out from the middle, as the planet comes in.
    float r = length(uv);
    float a = atan(uv.y, uv.x) / (2.0 * PI) + 0.5;
    float lanes = 150.0;
    float lane = floor(a * lanes);
    float h = hash2(vec2(lane, 3.1));
    float across = abs(fract(a * lanes) - 0.5) * r * 2.0 * PI / lanes;
    float head = fract(h * 13.0 + uTime * (0.5 + h)) * 1.8;
    float len = 0.08 + 0.5 * uWarp;
    float streak = smoothstep(head - len, head, r) * step(r, head) * smoothstep(0.0025, 0.0, across) * step(0.45, h);
    col += mix(vec3(0.7, 0.82, 1.0), uAtmo, 0.35) * streak * uWarp * smoothstep(0.02, 0.2, r) * 1.4;
  }

  // The planet.
  float tp = sphere(ro, rd, vec3(0.0), 1.0);
  if (tp > 0.0) {
    tSolid = tp;
    vec3 n = ro + rd * tp;
    float sunAmount = dot(n, uSun);
    float nightGlow = 0.0;
    vec3 glowCol = vec3(0.0);
    vec3 surface = uBands > 0.5 ? gasGiant(n, sunAmount) : rocky(n, rd, sunAmount, nightGlow, glowCol);
    float day = smoothstep(-0.12, 0.25, sunAmount);

    if (uClouds > 0.0) {
      vec3 q = uSpin * n;
      vec3 cp = q * 2.6 + uOffset.zxy + vec3(uTime * 0.012, 0.0, uTime * 0.007);
      float cover = fbm(cp + (fbm(cp * 2.0, 2) - 0.25) * 0.9, 5);
      float cloud = smoothstep(0.8 - uClouds * 0.25, 1.0 - uClouds * 0.25, cover * 1.25);
      // Their shadow falls a little to the side away from the sun.
      vec3 sq = uSpin * normalize(n + uSun * 0.035);
      vec3 sp = sq * 2.6 + uOffset.zxy + vec3(uTime * 0.012, 0.0, uTime * 0.007);
      float shade = smoothstep(0.8 - uClouds * 0.25, 1.0 - uClouds * 0.25, fbm(sp + (fbm(sp * 2.0, 2) - 0.25) * 0.9, 4) * 1.25);
      surface *= 1.0 - 0.35 * shade * (1.0 - cloud);
      nightGlow *= 1.0 - cloud * 0.85;
      surface = mix(surface, uCloudCol * (0.08 + 0.92 * day * (0.45 + 0.55 * max(sunAmount, 0.0))), cloud * 0.92);
    }

    if (uLightning > 0.5) {
      // Flashes in the clouds: a few cells light up for a moment, then fade.
      vec3 q = uSpin * n;
      vec2 g = vec2(atan(q.z, q.x) * 5.0, q.y * 9.0);
      vec2 cell = floor(g);
      float seed = hash2(cell);
      float beat = uTime * 2.2 + seed * 9.0;
      float flash = step(0.9, hash2(cell + floor(beat) * 1.37));
      float fade = pow(1.0 - fract(beat), 3.0);
      float blob = smoothstep(0.5, 0.05, length(fract(g) - 0.5));
      surface += vec3(0.78, 0.86, 1.0) * flash * fade * blob * (0.3 + 1.3 * (1.0 - day));
    }
    if (uAurora.w > 0.5) {
      // Curtains of light around both poles, waving; brightest on the night side.
      vec3 q = uSpin * n;
      float lat = abs(q.y);
      float lon = atan(q.z, q.x);
      float band = smoothstep(0.68, 0.79, lat) * smoothstep(0.96, 0.84, lat);
      float wave = noise(vec3(lon * 3.0, lat * 7.0, uTime * 0.3));
      float curtain = pow(0.5 + 0.5 * sin(lon * 24.0 + wave * 7.0 + uTime * 0.5), 2.0);
      surface += uAurora.rgb * band * (0.3 + 0.7 * curtain) * (0.45 + 0.55 * wave) * (0.35 + 1.5 * (1.0 - day));
    }

    // The ring's shadow on the ground.
    if (uRing.w > 0.5 && abs(uSun.y) > 0.001) {
      float ts = -n.y / uSun.y;
      if (ts > 0.0) surface *= 1.0 - 0.6 * ringDensity(length(n + uSun * ts));
    }

    // What shines by itself: towns only at night, lava always.
    surface += nightGlow * glowCol * (uGlow > 0.0 ? 0.55 + 0.6 * (1.0 - day) : 1.0 - day);

    // Air: brighter towards the edge of the disc, on the sunlit side.
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.6);
    surface += uAtmo * rim * (0.12 + 0.95 * smoothstep(-0.25, 0.5, sunAmount));
    if (uSun2.w > 0.5) surface += uSun2Col * rim * 0.9 * smoothstep(-0.25, 0.5, dot(n, uSun2.xyz));
    col = surface;
  } else {
    // The glow of the air just outside the disc.
    float b = dot(ro, rd);
    float closest = sqrt(max(dot(ro, ro) - b * b, 0.0));
    vec3 near = normalize(ro - b * rd);
    float halo = exp(-(closest - 1.0) * 26.0) * (0.1 + 0.9 * smoothstep(-0.35, 0.45, dot(near, uSun)));
    if (b < 0.0) col += uAtmo * halo * 0.85;
    if (b < 0.0 && uAurora.w > 0.5) {
      // Seen at the edge of the disc, northern lights stand up off the ground like a crown.
      vec3 q = uSpin * near;
      float lat = abs(q.y);
      float lon = atan(q.z, q.x);
      float band = smoothstep(0.62, 0.78, lat) * smoothstep(0.98, 0.84, lat);
      float rise = smoothstep(1.0, 1.012, closest) * exp(-(closest - 1.0) * 14.0);
      float curtain = pow(0.5 + 0.5 * sin(lon * 24.0 + noise(vec3(lon * 3.0, lat * 7.0, uTime * 0.3)) * 7.0 + uTime * 0.5), 2.0);
      col += uAurora.rgb * band * rise * (0.4 + 0.6 * curtain) * 1.3;
    }
    if (b < 0.0 && uSun2.w > 0.5) col += uSun2Col * exp(-(closest - 1.0) * 26.0) * 0.8 * smoothstep(-0.35, 0.45, dot(near, uSun2.xyz));
  }

  // The moons.
  for (int i = 0; i < 3; i++) {
    vec4 m = uMoons[i];
    if (m.w <= 0.0) continue;
    float tm = sphere(ro, rd, m.xyz, m.w);
    if (tm > 0.0 && tm < tSolid) {
      tSolid = tm;
      vec3 p = ro + rd * tm;
      vec3 n = (p - m.xyz) / m.w;
      float rock = fbm(n * 3.5 + float(i) * 13.0 + uOffset, 4);
      float craters = smoothstep(0.5, 0.56, fbm(n * 7.0 + float(i) * 5.0, 3));
      vec3 grey = mix(vec3(0.42, 0.4, 0.38), vec3(0.78, 0.76, 0.72), rock) * (1.0 - 0.25 * craters);
      grey = mix(grey, uPal[3], 0.12);
      float light = max(dot(n, uSun), 0.0) * planetShadow(m.xyz);
      col = grey * (0.03 + light) + uAtmo * 0.04 * max(dot(n, normalize(-m.xyz)), 0.0);
      if (uSun2.w > 0.5) col += grey * uSun2Col * max(dot(n, uSun2.xyz), 0.0) * 0.7;
    }
  }

  // The rings: in front of whatever is further away than they are.
  if (uRing.w > 0.5 && abs(rd.y) > 0.0001) {
    float tr = -ro.y / rd.y;
    if (tr > 0.0 && tr < tSolid) {
      vec3 p = ro + rd * tr;
      float density = ringDensity(length(p));
      if (density > 0.0) {
        float lit = planetShadow(p);
        float through = 0.55 + 0.45 * abs(uSun.y);
        vec3 ringCol = uRingCol * (0.75 + 0.5 * hash2(vec2(floor(length(p) * 60.0), uRing.z)));
        col = mix(col, ringCol * (0.04 + lit * through), density * 0.88);
      }
    }
  }

  if (uShock.w > 0.0 && uShock.w < 1.0) {
    // A ring of light that runs out from the planet when it is a rare one.
    float s = uShock.w;
    float edge = 2.2 / sqrt(max(uDist * uDist - 1.0, 0.01));
    float r = length(uv);
    float at = edge * (1.04 + 2.4 * s);
    float wide = 0.008 + 0.05 * s;
    col += uShock.rgb * exp(-pow((r - at) / wide, 2.0)) * pow(1.0 - s, 1.5) * 1.6;
    col += uShock.rgb * 0.25 * pow(1.0 - s, 3.0) * smoothstep(edge * 3.0, edge, r);
  }

  // To the screen: a soft shoulder, gamma, a faint vignette and grain against banding.
  col = col / (1.0 + col * 0.25);
  col = pow(max(col, 0.0), vec3(0.4545));
  vec2 v = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - dot(v, v) * 0.5;
  col += (hash2(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  outColor = vec4(col, 1.0);
}
`;
