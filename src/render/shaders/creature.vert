// One quad per thing to paint: a whole body, or a single organ of one. The draw list
// says which; everything else is looked up in the snapshot tables.
layout(location = 0) in uint aDraw;

uniform sampler2D uCreatures;
uniform sampler2D uCells;
// How far the picture has glided from the previous snapshot to the current one.
uniform float uGlide;
uniform vec2 uCentre;
uniform vec2 uHalf;

// Row of the creature; the part being painted, or -1 for the body; and one bit for each
// cell that the body consists of.
flat out ivec3 vId;
flat out vec4 vLook;  // hue, accent hue, pattern, seed
flat out vec4 vState; // fullness, tail beat, chew, pain
flat out vec4 vMood;  // poison, stun, glow, shock
flat out vec4 vPlace; // brightness, flags, radius (scale of the markings, for a body), health
flat out vec3 vLight; // colour of the light that falls on it
// Light, base, deep and ink of both pigments. Looking them up here saves every pixel
// eight texture reads.
flat out uvec4 vSkin;
flat out uvec4 vAccent;
flat out vec4 vExtra; // gaze x, gaze y, tune, age
flat out vec4 vFrame; // heading, direction from the parent cell
flat out vec4 vMore;  // cell number, side (sway, for a leaf), swim, presence
// Sharpness of an edge and width of an ink line, in the units of vAt.
flat out vec2 vPen;
// Offset from the anchor: along the axes of the world, then along those of the part or
// the body. In world units for a body, in radii of its cell for a part.
out vec4 vAt;

// EXTENT, how far each part reaches beyond its cell, and SKIN come from extents.ts.

vec4 creature(int row, int i) {
  int k = row * 8 + i;
  return texelFetch(uCreatures, ivec2(k & 511, k >> 9), 0);
}

vec4 cell(int row, int n, int half_) {
  int k = row * 32 + n * 2 + half_;
  return texelFetch(uCells, ivec2(k & 1023, k >> 10), 0);
}

vec2 place(int row, int n) {
  vec4 a = cell(row, n, 0);
  return mix(a.xy, a.zw, uGlide);
}

uint pack(vec3 colour) {
  uvec3 c = uvec3(clamp(colour, 0.0, 1.0) * 1023.0 + 0.5);
  return c.r | c.g << 10 | c.b << 20;
}

// From afar, black lines would be all one sees. Old age bleaches.
uvec4 paint(float hue, float bleach) {
  vec3 base = pigment(hue, 1.0);
  vec3 deep = pigment(hue, 2.0);
  vec3 ink = mix(deep, pigment(hue, 3.0), smoothstep(7.0, 20.0, uPx));
  base = mix(base, vec3(dot(base, vec3(0.33))), bleach);
  return uvec4(pack(pigment(hue, 0.0)), pack(base), pack(deep), pack(ink));
}

// The smallest box around all flesh, along the axes of the body, and the cells in it.
// Most of a plant is leaves, so its body is just a heart.
int fleshOf(int row, vec2 centre, vec2 heading, out vec2 low, out vec2 high) {
  low = vec2(1e3);
  high = vec2(-1e3);
  int bits = 0;
  vec2 at[MAX_CELLS];
  for (int i = 0; i < MAX_CELLS; i++) {
    vec4 b = cell(row, i, 1);
    at[i] = vec2(0.0);
    if (b.x <= 0.0) continue;
    int packed = int(b.y + 0.5);
    at[i] = unrotate(place(row, i) - centre, heading);
    float r = b.x * SKIN[packed & 15];
    if (r <= 0.0) continue;
    int parent = packed >> 4;
    bits |= 1 << i;
    // Where cells meet, the flesh bulges a little.
    float reach = r * 1.2 + 0.12;
    low = min(low, min(at[i], at[parent]) - reach);
    high = max(high, max(at[i], at[parent]) + reach);
  }
  return bits;
}

void main() {
  int code = int(aDraw);
  int row = code >> 5;
  int n = code & 31;

  vec4 t0 = creature(row, 0);
  vec4 t1 = creature(row, 1);
  vec4 look = creature(row, 2);
  vec4 t3 = creature(row, 3);
  vec4 t4 = creature(row, 4);
  vec4 t5 = creature(row, 5);
  vec4 t6 = creature(row, 6);
  vec4 t7 = creature(row, 7);

  vec2 centre = mix(t0.xy, t0.zw, uGlide);
  vec2 heading = normalize(mix(t1.xy, t1.zw, uGlide) + vec2(1e-5, 0.0));

  vLook = vec4(look.x, fract(look.x + look.y), look.z, look.w);
  vState = vec4(t3.x, mix(t3.z, t3.w, uGlide), t4.y, t4.x);
  vMood = vec4(t4.z, t4.w, t5.z, t5.w);
  vExtra = vec4(t5.xy, 0.5, t7.w);
  vMore = vec4(float(n), 1.0, t3.y, soaked(centre));

  vec4 field = textureLod(uFieldA, latticeUv(centre), 0.0);
  float bright = brightness(field);
  vLight = ambience(bright + t5.z * 0.4);
  float bleach = smoothstep(0.75, 1.25, t7.w) * 0.35;
  vSkin = paint(vLook.x, bleach);
  vAccent = paint(vLook.y, 0.0);

  vec2 anchor = centre;
  vec2 low;
  vec2 high;
  vec2 outward = heading;
  if (n == 16) {
    int flesh = fleshOf(row, centre, heading, low, high);
    // Markings fit the flanks, or a slim body would be nothing but markings.
    float flank = max(-low.y, high.y);
    vId = ivec3(row, -1, flesh);
    vPlace = vec4(bright, t7.z, max(flank * 1.4, 0.3), 1.0);
    low -= 2.0 / uPx;
    high += 2.0 / uPx;
  } else {
    vec4 b = cell(row, n, 1);
    int packed = int(b.y + 0.5);
    int part = packed & 15;
    int parent = packed >> 4;
    anchor = place(row, n);
    vec2 d = anchor - place(row, parent);
    if (n > 0 && dot(d, d) > 1e-6) outward = normalize(d);
    // Eyes and other round things keep to the body's own frame.
    if (part == 0 || part == 6 || part == 12) outward = heading;
    float side = sign(unrotate(anchor - centre, heading).y + 1e-4);
    vMore.y = side;
    vExtra.z = b.w;
    vId = ivec3(row, part, 0);
    vPlace = vec4(bright, t7.z, b.x, b.z);
    vec3 extent = EXTENT[part];
    if (part == 1) {
      // Leaves are what most pixels go to, so they get no more room than they need.
      extent.z = mix(1.24, 0.90, b.w);
      float seed = look.w * 40.0 + float(n) * 3.7;
      vMore.y = sin(uTime * 0.9 + seed) * 0.20 + sin(uTime * 2.1 + seed * 2.0) * 0.06;
    }
    vec3 e = extent * b.x + 1.5 / uPx;
    low = vec2(-e.x, -e.z);
    high = vec2(e.y, e.z);
    // Specks nobody could make out are not worth a quad.
    if (b.x * uPx < 0.45) high = low;
  }
  // A body has no parent, but needs to know where its own middle is.
  vFrame = vec4(heading, n == 16 ? centre : outward);

  vec2 corner = mix(low, high, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  vec2 offset = rotate(corner, outward);
  gl_Position = vec4((anchor + offset - uCentre) / uHalf, 0.0, 1.0);

  // Dividing is slow, and pixels would have to do it over and over.
  float unit = n == 16 ? 1.0 : 1.0 / vPlace.z;
  vAt = vec4(offset, corner) * unit;
  float line = n == 16 ? max(0.048, 0.85 / uPx) : max(0.042, 0.62 / uPx);
  vPen = vec2(uPx / (unit * mix(1.0, 0.04, uPixel)), line * unit);
}
