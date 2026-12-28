uniform sampler2D uCells;
uniform float uGlide;

flat in ivec2 vId;
flat in vec4 vLook;
flat in vec4 vState;
flat in vec4 vMood;
flat in vec4 vPlace;
flat in vec4 vExtra;
flat in vec4 vFrame;
flat in vec4 vMore;
in vec2 vAt;
out vec4 outColour;

struct Paint { vec3 light, base, deep, ink; };

// Where the light comes from: over the painter's left shoulder.
const vec3 SUN = vec3(-0.46, 0.62, 0.64);
const vec3 MAW = vec3(0.36, 0.10, 0.17);
const vec3 BONE = vec3(0.985, 0.955, 0.880);

// How much of each cell belongs to the skin. Parts that are painted as limbs leave
// only a stump to hang on, and leaves, thorns and roots nothing at all.
const float SKIN[16] = float[16](
  1.0, 0.0, 0.92, 0.62, 0.58, 0.40, 0.72, 0.42, 1.0, 0.96, 0.0, 0.95, 0.80, 0.98, 0.62, 0.0
);

// Half a pixel and the width of an ink line, in the units of whatever is painted.
float gBlur;
float gInk;

float fill(float d) { return saturate(0.5 - d / (2.0 * gBlur)); }
float stroke(float d, float w) { return fill(abs(d) - w); }

void over(inout vec4 under, vec3 colour, float alpha) {
  under = under * (1.0 - alpha) + vec4(colour * alpha, alpha);
}

Paint paint(float hue) {
  return Paint(pigment(hue, 0.0), pigment(hue, 1.0), pigment(hue, 2.0), pigment(hue, 3.0));
}

// From afar, black lines would be all one sees.
vec3 lineColour(Paint p) { return mix(p.deep, p.ink, smoothstep(7.0, 20.0, uPx)); }

vec4 noiseAt(vec2 p) { return textureLod(uNoise, p, 0.0); }

// Gouache: three flat tones that meet along a dry-brushed line.
vec3 gouache(Paint p, float lit) {
  float soft = mix(0.05, 0.004, uPixel);
  vec3 c = mix(p.deep, p.base, smoothstep(0.34 - soft, 0.34 + soft, lit));
  return mix(c, p.light, smoothstep(0.76 - soft, 0.76 + soft, lit) * 0.85);
}

// ---------------------------------------------------------------- the body itself

vec4 body(Paint skin, Paint marks) {
  float d = 1e3;
  float R = 0.5;
  float health = 1.0;
  vec2 slope = vec2(0.0);
  vec3 cells[16];
  for (int i = 0; i < 16; i++) {
    int k = vId.x * 32 + i * 2;
    vec4 b = texelFetch(uCells, ivec2((k + 1) & 1023, (k + 1) >> 10), 0);
    if (b.x <= 0.0) {
      cells[i] = vec3(0.0);
      continue;
    }
    vec4 a = texelFetch(uCells, ivec2(k & 1023, k >> 10), 0);
    int packed = int(b.y + 0.5);
    float r = b.x * SKIN[packed & 15];
    vec2 at = mix(a.xy, a.zw, uGlide) - vFrame.zw;
    cells[i] = vec3(at, r);
    if (r <= 0.0) continue;
    // Flesh spans from the parent to the cell, a little narrower on the way.
    vec3 parent = cells[packed >> 4];
    vec2 bone = at - parent.xy;
    float along = i == 0 ? 1.0 : saturate(dot(vAt - parent.xy, bone) / max(dot(bone, bone), 1e-4));
    float girth = mix(min(parent.z, r) * 0.86, r, along * along);
    vec2 v = vAt - parent.xy - bone * along;
    float l = length(v);
    float di = l - girth;
    float blend = 0.14 + 0.62 * r;
    float h = saturate(0.5 + 0.5 * (d - di) / blend);
    d = mix(d, di, h) - blend * h * (1.0 - h);
    R = mix(R, girth, h);
    health = mix(health, b.z, h);
    slope = mix(slope, v / max(l, 1e-3), h);
  }

  float line = max(0.048, 0.85 / uPx);
  float alpha = fill(d);
  if (alpha <= 0.0) return vec4(0.0);

  // Treat the blob as a dome and paint the light on it with a slightly shaky hand.
  float t = saturate(1.0 + d / R);
  vec3 n = vec3(slope * t, sqrt(max(0.0, 1.0 - t * t)));
  vec2 inBody = unrotate(vAt, vFrame.xy);
  vec4 brush = noiseAt(inBody * 0.11 + vLook.w * 7.0);
  float lit = dot(n, SUN) * 0.62 + 0.36 + (brush.b - 0.5) * 0.16 + (brush.r - 0.5) * 0.10;

  // Markings, in the body's own frame so that they swim along.
  vec2 m = inBody / max(vPlace.z, 0.3);
  float kind = vLook.z * 4.0;
  float which = floor(kind);
  float strength = smoothstep(0.0, 0.18, fract(kind)) * smoothstep(1.0, 0.85, fract(kind));
  float mark = 0.0;
  if (which == 1.0) {
    vec2 g = m * 3.4 + vLook.w * 9.0;
    vec2 at = floor(g);
    float near = 9.0;
    for (int j = 0; j < 9; j++) {
      vec2 o = at + vec2(j % 3 - 1, j / 3 - 1);
      near = min(near, length(o + 0.2 + 0.6 * hash2(o) - g));
    }
    mark = smoothstep(0.37, 0.31, near);
  } else if (which == 2.0) {
    float wave = sin(m.x * 10.0 + sin(m.y * 4.0 + vLook.w * 9.0) * 0.8 + vLook.w * 6.0);
    mark = smoothstep(0.25, 0.40, wave) * smoothstep(0.08, 0.30, abs(m.y) + 0.12);
  } else if (which == 3.0) {
    mark = smoothstep(0.30, 0.22, abs(m.y) + 0.10 * sin(m.x * 9.0)) * 0.9;
  }
  mark *= strength;

  vec3 c = gouache(skin, lit);
  c = mix(c, gouache(marks, lit), mark * 0.88);
  // Light that bounces back up from the water along the shaded side.
  float bounce = smoothstep(0.55, 0.95, t) * saturate(dot(n.xy, vec2(0.55, -0.80)));
  c = mix(c, mix(skin.base, vec3(0.45, 0.80, 0.86), 0.55), bounce * 0.42);
  // One wet dab of white where the light hits.
  float dab = dot(n, normalize(SUN + vec3(0.0, 0.0, 0.55)));
  c = mix(c, vec3(1.0, 0.985, 0.94), smoothstep(0.955, 0.975, dab + (brush.g - 0.5) * 0.03) * 0.72);
  c *= 1.0 + (brush.g - 0.5) * 0.09;

  // Hunger drains the colour, wounds and blows show at once.
  float grey = dot(c, vec3(0.30, 0.55, 0.15));
  c = mix(mix(vec3(grey), vec3(0.86, 0.84, 0.80), 0.3), c, 0.45 + 0.55 * smoothstep(0.02, 0.28, vState.x));
  c = mix(c, vec3(0.80, 0.26, 0.24), (1.0 - health) * 0.45);
  c = mix(c, vec3(1.0, 0.62, 0.50), vState.w * 0.50);
  c = mix(c, vec3(0.56, 0.80, 0.32), vMood.x * 0.55);

  float outline = smoothstep(-line - gBlur, -line + gBlur, d);
  c = mix(c, skin.ink, outline * 0.92);
  return vec4(c * alpha, alpha);
}

// ------------------------------------------------------------------------- organs
// Each gets `q` in units of its own radius: x points away from the body, y left.

// Half the width of a leaf, from its stalk at 0 to its tip at 1. Shade leaves are
// broad and round, sun leaves slender and pointed.
float leafWidth(float s, float slender) {
  s = clamp(s, 0.0, 1.0);
  return mix(3.02, 2.60, slender) * s * pow(1.0 - s, mix(0.60, 0.92, slender));
}

vec4 leaf(vec2 q, Paint a, Paint b) {
  float seed = vLook.w * 40.0 + vMore.x * 3.7;
  float s = (q.x + 1.15) / 2.85;
  q.y += (sin(uTime * 0.9 + seed) * 0.10 + sin(uTime * 2.1 + seed * 2.0) * 0.03) * s * s * 2.0;
  float girth = mix(1.04, 0.70, vExtra.z);
  float width = leafWidth(s, vExtra.z);
  // Dividing by the slope keeps the outline equally thick around the tip.
  float slant = (leafWidth(s + 0.01, vExtra.z) - leafWidth(s - 0.01, vExtra.z)) / 0.057;
  float d = (abs(q.y) - width) / sqrt(1.0 + slant * slant);
  d = max(d, abs(s - 0.5) * 2.85 - 1.425);
  // Bites come out of the margin and grow as the leaf is eaten.
  float gone = 1.0 - vPlace.w;
  if (gone > 0.02) {
    for (int i = 0; i < 4; i++) {
      float at = hash(seed + float(i) * 1.7);
      vec2 mouthful = vec2(mix(-0.2, 1.6, at), (i % 2 == 0 ? 1.0 : -1.0) * girth * 0.86);
      d = max(d, gone * (0.95 + 0.4 * at) - length(q - mouthful));
    }
  }
  float alpha = fill(d);
  if (alpha <= 0.0) return vec4(0.0);

  vec4 brush = noiseAt(q * 0.07 + seed);
  float half_ = q.y * sign(vFrame.z * SUN.y - vFrame.w * SUN.x);
  float lit = 0.44 + 0.34 * s + 0.16 * smoothstep(-0.06, 0.06, half_) + (brush.b - 0.5) * 0.22;
  vec3 c = gouache(a, lit);
  // The second pigment blushes the tip, or the throat, as inherited.
  float blush = vLook.z < 0.5 ? smoothstep(0.66, 1.0, s) : smoothstep(0.52, 0.18, s);
  c = mix(c, gouache(b, lit), blush * 0.75);
  float vein = abs(fract((q.x - abs(q.y) * 0.85) * 1.9 + 0.2) - 0.5);
  float fine = smoothstep(9.0, 26.0, uPx * vPlace.z);
  c = mix(c, a.light, smoothstep(0.10, 0.03, vein) * smoothstep(0.10, 0.4, s) * 0.32 * fine);
  c = mix(c, a.light, fill(abs(q.y) - 0.045 * (1.15 - s)) * 0.60 * smoothstep(3.0, 8.0, uPx * vPlace.z));
  c *= 1.0 - 0.30 * smoothstep(0.34, 0.08, s);
  c = mix(c, mix(a.ink, a.deep, 0.35), smoothstep(-gInk - gBlur, -gInk + gBlur, d) * 0.85);
  return vec4(c * alpha, alpha);
}

vec4 tail(vec2 q, Paint a, Paint b) {
  float s = (q.x + 1.0) / 4.1;
  float swing = 0.22 + 0.78 * vMore.z;
  q.y -= sin(vState.y * TAU - s * 4.6 - 1.6) * 0.95 * s * swing;
  float fan = smoothstep(0.42, 1.0, s);
  float width = mix(0.60, 0.20, smoothstep(0.0, 0.52, s)) + 1.15 * fan * fan;
  float fork = 1.0 - 0.24 * (1.0 - abs(q.y) / max(width, 0.01));
  float d = max(abs(q.y) - width, (s - fork) * 3.2) * 0.80;
  d = max(d, -s * 4.0);
  float alpha = fill(d);
  if (alpha <= 0.0) return vec4(0.0);
  float brush = noiseAt(q * 0.06 + vLook.w).b;
  float lit = 0.62 - 0.22 * sign(q.y) * abs(q.y) / max(width, 0.01) + (brush - 0.5) * 0.25;
  vec3 c = mix(gouache(a, lit), gouache(b, lit), fan * 0.85);
  float ray = abs(fract(q.y / max(width, 0.05) * 3.0 + 0.5) - 0.5);
  c = mix(c, b.deep, smoothstep(0.11, 0.04, ray) * fan * 0.40);
  c = mix(c, a.ink, smoothstep(-gInk - gBlur, -gInk + gBlur, d) * 0.85);
  return vec4(c, 1.0) * alpha * mix(1.0, 0.90, fan);
}

vec4 fin(vec2 q, Paint a, Paint b) {
  float flap = sin(vState.y * TAU + vMore.y * 0.6 + float(vId.x)) * (0.12 + 0.26 * vMore.z);
  vec2 v = q + vec2(0.9, 0.0);
  float l = length(v);
  float angle = atan(v.y, v.x) + (flap - 0.30) * vMore.y;
  float scallop = 0.10 * cos(angle * 15.0);
  float d = max(l - 3.15 * (1.0 - 0.42 * sq(angle / 0.78)) + scallop, (abs(angle) - 0.74) * l);
  float alpha = fill(d * 0.8);
  if (alpha <= 0.0) return vec4(0.0);
  float ray = abs(fract(angle * 4.8 + 0.5) - 0.5);
  float out_ = saturate(l / 3.1);
  vec3 c = mix(a.base, b.light, smoothstep(0.25, 1.0, out_));
  c = mix(c, a.deep, smoothstep(0.10, 0.03, ray) * 0.42);
  c = mix(c, a.ink, smoothstep(-gInk - gBlur, -gInk + gBlur, d * 0.8) * 0.8);
  return vec4(c, 1.0) * alpha * mix(1.0, 0.74, smoothstep(0.35, 1.0, out_));
}

vec4 eye(vec2 at, Paint skin, Paint iris) {
  vec4 c = vec4(0.0);
  float l = length(at);
  float seed = vLook.w * 17.0 + 3.0;
  over(c, skin.ink, fill(l - 1.20));
  over(c, mix(vec3(1.0, 0.99, 0.95), vec3(0.78, 0.84, 0.93), smoothstep(0.1, 1.0, dot(at, vec2(0.5, -0.8)))),
    fill(l - 1.20 + gInk * 1.9));
  // Look at whatever caught its eye, or wander a little.
  vec2 idle = vec2(sin(uTime * 0.7 + seed), cos(uTime * 0.53 + seed * 2.0)) * 0.16 + vFrame.xy * 0.16;
  vec2 gaze = mix(idle, vExtra.xy / max(length(vExtra.xy), 0.35), smoothstep(0.02, 0.25, length(vExtra.xy)));
  gaze *= 0.40;
  float dark = 1.0 - saturate(vPlace.x);
  over(c, iris.deep, fill(length(at - gaze) - 0.68) * fill(l - 1.08));
  over(c, iris.base, fill(length(at - gaze + vec2(0.0, 0.08)) - 0.56) * fill(l - 1.05));
  over(c, vec3(0.09, 0.07, 0.14), fill(length(at - gaze * 1.12) - mix(0.36, 0.48, dark)));
  over(c, vec3(1.0), fill(length(at - gaze * 0.75 - vec2(-0.26, 0.30)) - 0.19));
  over(c, vec3(1.0), fill(length(at - gaze * 0.9 - vec2(0.22, -0.24)) - 0.08) * 0.7);

  // Lids. Everybody blinks, the hungry droop, and hunters frown.
  vec2 inBody = unrotate(at, vFrame.xy);
  float beat = uTime * 0.23 + seed;
  float when = hash(floor(beat) + seed);
  float blink = smoothstep(0.045, 0.0, abs(fract(beat) - 0.1 - 0.8 * when));
  float droop = mix(1.35, 0.25, smoothstep(0.22, 0.04, vState.x));
  float lid = mix(droop, -1.4, max(blink, vMood.y * 0.6));
  float covered = lid - at.y;
  if (int(vPlace.y) % 2 == 1) {
    vec2 brow = normalize(vec2(0.80, -vMore.y * 0.60));
    covered = min(covered, 0.60 - dot(inBody, brow));
  }
  float opening = fill(l - 1.20 + gInk * 1.9);
  over(c, skin.base, fill(covered) * opening);
  over(c, skin.ink, stroke(covered, gInk * 0.8) * opening);
  over(c, skin.ink, stroke(l - 1.20 + gInk, gInk));
  return c;
}

vec4 heart(vec2 q, vec2 at, Paint a, Paint b) {
  float l = length(q);
  if ((int(vPlace.y) & 2) != 0) {
    // The heart of a plant is the disc of a flower, set with seeds in two spirals.
    vec4 c = vec4(0.0);
    float edge = 0.98 + 0.05 * cos(atan(q.y, q.x) * 9.0 + vLook.w * 6.0);
    over(c, b.ink, fill(l - edge));
    float lit = 0.55 + 0.30 * dot(at, SUN.xy);
    over(c, gouache(b, lit), fill(l - edge + gInk * 1.6));
    float angle = atan(q.y, q.x);
    float spiral = log(l + 0.05) * 5.2;
    float seeds = sin(8.0 * angle + 2.0 * spiral) * sin(13.0 * angle - 1.6 * spiral);
    float visible = smoothstep(6.0, 16.0, uPx * vPlace.z) * smoothstep(0.98, 0.80, l);
    over(c, b.light, smoothstep(0.10, 0.45, seeds) * visible * 0.85);
    over(c, b.deep, smoothstep(0.42, 0.10, l) * 0.55);
    return c;
  }
  // The heart of an animal shines through the skin, brighter the better it is fed.
  float rate = 1.1 + 1.6 * vState.w + 0.5 * vMore.z;
  float beat = fract(uTime * rate + vLook.w * 9.0);
  float pulse = exp(-beat * 5.0) + 0.6 * exp(-sq((beat - 0.28) * 9.0));
  float glow = exp(-l * l * 3.2) * (0.35 + 0.40 * pulse) * smoothstep(0.02, 0.5, vState.x);
  vec3 warm = mix(vec3(1.0, 0.80, 0.42), b.light, 0.35);
  return vec4(warm * glow * mix(0.36, 1.10, uNight), 0.0);
}

vec4 mouth(vec2 q, Paint a, Paint b) {
  vec4 c = vec4(0.0);
  float beak = step(0.5, vExtra.z);
  float gape = 0.28 + 0.10 * sin(uTime * 2.4 + vLook.w * 20.0) + 0.50 * vState.z * (0.5 + 0.5 * sin(uTime * 22.0));
  if (beak < 1.0) {
    // A sieve: soft lips around a hole, fringed with hairs that beat food inwards.
    float angle = atan(q.y, q.x);
    float hairs = cos(angle * 13.0 + sin(uTime * 4.0 + angle * 3.0) * 0.7);
    float l = length(q);
    float taper = mix(0.25, 0.85, saturate((l - 0.9) / 0.65));
    float fringe = fill(abs(l - 1.18) - 0.36) * smoothstep(taper, taper + 0.12, hairs) * smoothstep(1.35, 1.10, abs(angle));
    over(c, a.deep, fringe * (1.0 - beak));
    float lips = length(q - vec2(0.18, 0.0)) - 0.88;
    over(c, a.ink, fill(lips) * (1.0 - beak));
    over(c, mix(b.base, b.light, smoothstep(-0.4, 0.6, dot(q, vFrame.zw * mat2(SUN.xy, SUN.yx)))),
      fill(lips + gInk * 1.7) * (1.0 - beak));
    float hole = length((q - vec2(0.34, 0.0)) / vec2(0.34 + gape * 0.55, 0.52 + gape * 0.18)) - 1.0;
    over(c, MAW, fill(hole * 0.42) * (1.0 - beak));
  }
  if (beak > 0.0) {
    // A beak: two horny plates, round at the hinge and hooked at the tip.
    for (int i = 0; i < 2; i++) {
      float side = i == 0 ? 1.0 : -1.0;
      vec2 v = rotate(q + vec2(0.45, 0.0), turned(-side * gape * 0.50));
      v.y *= side;
      float along = saturate(v.x / 1.95);
      float d = length(v - vec2(1.95 * along, 0.0)) - mix(0.88, 0.05, along * along);
      d = max(d, 0.02 - v.y);
      over(c, vec3(0.36, 0.17, 0.12), fill(d));
      vec3 horn = mix(vec3(0.90, 0.52, 0.22), vec3(1.0, 0.79, 0.40), smoothstep(-0.12, -0.20, d));
      horn = mix(horn, vec3(1.0, 0.95, 0.76), smoothstep(1.0, 0.7, length((v - vec2(0.45, 0.46)) / vec2(0.62, 0.14))));
      horn = mix(horn, vec3(0.45, 0.20, 0.14), smoothstep(0.75, 0.55, length((v - vec2(0.42, 0.24)) / vec2(0.16, 0.08))));
      over(c, horn, fill(d + gInk * 1.6));
    }
  }
  return c;
}

vec4 jaw(vec2 q, Paint a, Paint b) {
  vec4 c = vec4(0.0);
  float idle = 0.20 + 0.16 * sin(uTime * 1.7 + vLook.w * 30.0);
  float gape = idle + vState.z * 0.55 * (0.5 + 0.5 * sin(uTime * 19.0));
  float crush = vExtra.z;
  over(c, MAW, fill(length((q - vec2(0.15, 0.0)) / vec2(1.0, 0.75)) - 1.0));
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? 1.0 : -1.0;
    vec2 v = rotate(q + vec2(0.75, 0.0), turned(-side * gape));
    v.y *= side;
    // Teeth first, so that the gum covers their roots.
    float pitch = mix(3.1, 1.9, crush);
    float saw = 1.0 - abs(fract(v.x * pitch) * 2.0 - 1.0);
    float tooth = mix(saw, smoothstep(0.1, 0.5, saw), crush);
    float reach = mix(0.42, 0.26, crush) * smoothstep(2.55, 1.6, v.x);
    float d = max(max(-(v.y - 0.12) - tooth * reach, v.y - 0.3), max(0.85 - v.x, v.x - 2.35));
    over(c, a.ink, fill((d - gInk * 1.2) * 0.8));
    over(c, BONE, fill(d * 0.8));
    float lobe = length((v - vec2(0.85, 0.12)) / vec2(1.62, 0.98)) - 1.0;
    lobe = max(lobe * 0.95, 0.12 - v.y);
    over(c, a.ink, fill(lobe));
    float lit = 0.60 + 0.30 * dot(rotate(vec2(0.0, side), vFrame.zw), SUN.xy) + 0.25 * (v.y - 0.4);
    over(c, gouache(a, lit), fill(lobe + gInk * 1.8));
  }
  return c;
}

vec4 feeler(vec2 q, Paint a, Paint b) {
  // The keener the nose, the longer the stalk it sits on.
  float end = mix(2.2, 4.1, vExtra.z);
  float s = saturate((q.x + 0.8) / (end + 0.9));
  float bend = sin(uTime * 2.2 + vLook.w * 30.0 + vMore.y * 0.8 - s * 2.0) * 0.55 + vMore.y * 0.5;
  q.y -= bend * s * s * 2.0;
  vec4 c = vec4(0.0);
  float stalk = max(abs(q.y) - mix(0.34, 0.13, s), max(-0.8 - q.x, q.x - end + 0.1));
  over(c, a.ink, fill(stalk - gInk));
  over(c, a.base, fill(stalk));
  float tip = length(q - vec2(end, 0.0)) - 0.62;
  over(c, a.ink, fill(tip - gInk));
  over(c, mix(b.base, b.light, smoothstep(0.0, 0.5, 0.1 - tip + q.y * 0.2)), fill(tip));
  return c;
}

vec4 pouch(vec2 q, vec2 at, Paint a) {
  float l = length(q);
  vec4 c = vec4(0.0);
  over(c, a.light, fill(l - 0.94) * 0.42);
  // Honey: as much of it as there are savings.
  float level = 0.86 * sqrt(vState.x);
  float wobble = 0.05 * sin(atan(q.y, q.x) * 4.0 + uTime * 1.6);
  over(c, vec3(0.80, 0.38, 0.10), fill(l - level + wobble));
  over(c, vec3(0.99, 0.72, 0.22), fill(length(at - vec2(-0.05, 0.07)) - level * 0.86 + wobble));
  over(c, vec3(1.0, 0.90, 0.58), fill(length(at - vec2(-0.20, 0.26)) - level * 0.34));
  over(c, a.ink, stroke(l - 0.94, gInk) * 0.8);
  over(c, vec3(1.0), fill(length((at - vec2(-0.40, 0.46)) / vec2(1.0, 0.7)) - 0.17) * 0.85);
  return c;
}

vec4 shell(vec2 q, vec2 at, Paint a, Paint b) {
  float l = length(q);
  float rim = 1.16 + 0.05 * cos(atan(q.y, q.x) * 8.0);
  vec4 c = vec4(0.0);
  over(c, a.ink, fill(l - rim));
  // Ridges fan out from the hinge, growth rings cross them.
  vec2 h = q + vec2(1.05, 0.0);
  float rings = fract(length(h) * 1.75);
  float ribs = cos(atan(h.y, h.x) * 11.0);
  float lit = 0.50 + 0.42 * dot(at, SUN.xy) + 0.13 * ribs + 0.12 * (1.0 - l);
  Paint p = Paint(mix(b.light, BONE, 0.35), mix(b.base, a.base, 0.35), mix(b.deep, a.deep, 0.35), a.ink);
  vec3 col = gouache(p, lit);
  col = mix(col, p.deep, smoothstep(0.80, 0.98, rings) * 0.65);
  over(c, col, fill(l - rim + gInk * 2.2));
  over(c, vec3(1.0, 0.99, 0.95), fill(length((at - vec2(-0.36, 0.46)) / vec2(1.25, 0.65)) - 0.24) * 0.80);
  return c;
}

vec4 thorn(vec2 q, Paint a) {
  vec4 c = vec4(0.0);
  for (int i = 0; i < 3; i++) {
    float k = float(i == 2 ? 0 : i * 2 - 1);
    vec2 v = unrotate(q + vec2(0.5, 0.0), turned(k * 0.62));
    float len = k == 0.0 ? 3.0 : 2.45;
    float s = v.x / len;
    float d = max(abs(v.y) - 0.42 * (1.0 - s), -v.x) * 0.9;
    over(c, a.ink, fill(d - gInk));
    vec3 horn = mix(a.deep, BONE, smoothstep(0.30, 0.72, s));
    over(c, mix(horn, horn * 0.78, smoothstep(-0.02, 0.02, -v.y * sign(vFrame.z))), fill(d));
  }
  return c;
}

vec4 venom(vec2 q, Paint a, Paint b) {
  float l = length(q);
  vec4 c = vec4(0.0);
  float pulse = 0.5 + 0.5 * sin(uTime * 2.6 + vLook.w * 20.0);
  over(c, vec3(0.13, 0.10, 0.20), fill(l - 1.06));
  vec3 warn = mix(vec3(0.99, 0.84, 0.22), vec3(0.36, 0.95, 0.88), step(0.5, fract(vLook.y * 2.0 + 0.2)));
  over(c, warn, stroke(l - 0.74, 0.15 + 0.05 * pulse));
  over(c, warn, fill(l - 0.26 - 0.08 * pulse));
  return c;
}

vec4 lamp(vec2 q, vec2 at, Paint a, Paint b) {
  float l = length(q);
  float on = vMood.z;
  float flicker = 0.92 + 0.08 * sin(uTime * 3.1 + vLook.w * 30.0);
  vec3 shine = mix(vec3(1.0, 0.93, 0.62), b.light, 0.40);
  vec4 c = vec4(shine * exp(-l * 1.15) * on * 1.25 * flicker * smoothstep(4.1, 2.4, l), 0.0);
  over(c, a.ink, fill(l - 1.0));
  vec3 glass = mix(b.base, shine, saturate(on * 1.2 + 0.2));
  over(c, mix(glass * 0.86, glass, smoothstep(0.95, 0.60, l)), fill(l - 1.0 + gInk * 1.8));
  over(c, vec3(1.0, 0.99, 0.93) * (1.0 + 0.5 * on), smoothstep(0.62, 0.10, l) * (0.25 + 0.75 * on));
  over(c, vec3(1.0), fill(length((at - vec2(-0.38, 0.46)) / vec2(1.2, 0.7)) - 0.20) * 0.8);
  return c;
}

vec4 volt(vec2 q, Paint a) {
  float l = length(q);
  vec4 c = vec4(0.0);
  over(c, a.ink, fill(l - 1.0));
  over(c, vec3(0.16, 0.17, 0.36), fill(l - 1.0 + gInk * 1.4));
  // A little bolt, folded twice.
  vec2 v = vec2(q.x, q.y * (abs(q.x) < 0.22 ? -1.0 : 1.0));
  float bolt = abs(v.y - (abs(q.x) < 0.22 ? -q.x * 1.6 : q.x * 0.55)) - 0.17 * (1.1 - abs(q.x));
  bolt = max(bolt, abs(q.x) - 0.80);
  float hum = 0.75 + 0.25 * sin(uTime * 31.0 + vLook.w * 50.0) * sin(uTime * 7.3);
  over(c, mix(vec3(0.55, 0.93, 1.0), vec3(1.0, 0.98, 0.72), 0.45) * (hum + vMood.w * 1.2), fill(bolt * 0.8));
  c.rgb += vec3(0.35, 0.75, 1.0) * exp(-l * 1.6) * (0.10 + vMood.w * 1.6);
  return c;
}

vec4 grip(vec2 q, Paint a, Paint b) {
  vec4 c = vec4(0.0);
  float close_ = 0.12 * sin(uTime * 2.0 + vLook.w * 12.0);
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? 1.0 : -1.0;
    vec2 v = vec2(q.x - 0.55, q.y * side - 0.36 - close_);
    float hook = abs(length(v) - 0.78) - 0.21 * smoothstep(-1.5, 0.9, -v.x + v.y);
    hook = max(hook, -v.y - 0.42 - 0.3 * v.x);
    over(c, a.ink, fill(hook - gInk));
    over(c, mix(a.deep, b.light, smoothstep(0.0, 0.9, v.x)), fill(hook));
  }
  float sucker = length(q - vec2(0.35, 0.0)) - 0.62;
  over(c, a.ink, fill(sucker));
  over(c, b.base, fill(sucker + gInk * 1.6));
  over(c, MAW, fill(sucker + 0.36));
  return c;
}

vec4 root(vec2 q, Paint a) {
  vec4 c = vec4(0.0);
  vec3 bark = mix(a.deep, vec3(0.47, 0.33, 0.27), 0.55);
  for (int i = 0; i < 5; i++) {
    float k = float(i) - 2.0;
    vec2 v = unrotate(q + vec2(0.7, 0.0), turned(k * 0.40));
    float len = 4.1 - 0.45 * abs(k);
    float s = saturate(v.x / len);
    v.y += (0.26 * sin(v.x * 1.9 + k * 2.0 + vLook.w * 20.0) + 0.10 * sin(v.x * 5.0 + k)) * s;
    float d = max(abs(v.y) - mix(0.30, 0.05, s), max(-v.x, v.x - len));
    over(c, a.ink, fill(d - gInk * 0.8) * 0.9);
    over(c, bark, fill(d));
  }
  return c;
}

void main() {
  Paint a = paint(vLook.x);
  Paint b = paint(vLook.y);
  a.ink = lineColour(a);
  b.ink = lineColour(b);
  // Old age bleaches, youth is fresh.
  a.base = mix(a.base, vec3(dot(a.base, vec3(0.33))), smoothstep(0.75, 1.25, vExtra.w) * 0.35);

  vec4 c;
  if (vId.y < 0) {
    gBlur = mix(0.5, 0.02, uPixel) / uPx;
    c = body(a, b);
  } else {
    float r = vPlace.z;
    gBlur = mix(0.5, 0.02, uPixel) / (uPx * r);
    gInk = max(0.042, 0.62 / uPx) / r;
    vec2 at = vAt / r;
    vec2 q = unrotate(at, vFrame.zw);
    switch (vId.y) {
      case 0: c = heart(q, at, a, b); break;
      case 1: c = leaf(q, a, b); break;
      case 2: c = mouth(q, a, b); break;
      case 3: c = jaw(q, a, b); break;
      case 4: c = tail(q, a, b); break;
      case 5: c = fin(q, a, b); break;
      case 6: c = eye(at, a, b); break;
      case 7: c = feeler(q, a, b); break;
      case 8: c = pouch(q, at, a); break;
      case 9: c = shell(q, at, a, b); break;
      case 10: c = thorn(q, a); break;
      case 11: c = venom(q, a, b); break;
      case 12: c = lamp(q, at, a, b); break;
      case 13: c = volt(q, a); break;
      case 14: c = grip(q, a, b); break;
      default: c = root(q, a); break;
    }
  }
  if (c.a + c.r + c.g + c.b <= 0.003) discard;
  // Light from the water, which lamps and hearts do not depend on.
  float own = vId.y == 12 || vId.y == 13 || (vId.y == 0 && c.a < 0.01) ? 1.0 : 0.0;
  c.rgb *= mix(ambience(vPlace.x + vMood.z * 0.4), vec3(1.0), own * 0.8);
  outColour = c * vMore.w;
}
