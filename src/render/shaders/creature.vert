// One quad per thing to paint: a whole body, or a single organ of one. The draw list
// says which; everything else is looked up in the snapshot tables.
layout(location = 0) in uint aDraw;

uniform sampler2D uCreatures;
uniform sampler2D uCells;
// How far the picture has glided from the previous snapshot to the current one.
uniform float uGlide;
uniform vec2 uCentre;
uniform vec2 uHalf;

// Row of the creature, and the part being painted, or -1 for the body.
flat out ivec2 vId;
flat out vec4 vLook;  // hue, accent hue, pattern, seed
flat out vec4 vState; // fullness, tail beat, chew, pain
flat out vec4 vMood;  // poison, stun, glow, shock
flat out vec4 vPlace; // brightness, flags, radius, health
flat out vec4 vExtra; // gaze x, gaze y, tune, age
flat out vec4 vFrame; // heading, direction from the parent cell
flat out vec3 vMore;  // cell number, side, swim
out vec2 vAt;         // offset from the anchor in world units

// How far each part's drawing extends beyond its cell, in radii, in its own frame:
// back, front, sideways.
const vec3 EXTENT[16] = vec3[16](
  vec3(1.3, 1.3, 1.3), // heart
  vec3(1.2, 1.9, 1.3), // leaf
  vec3(1.1, 1.8, 1.4), // mouth
  vec3(1.2, 2.1, 1.7), // jaw
  vec3(1.2, 3.3, 1.9), // tail
  vec3(1.1, 2.5, 2.2), // fin
  vec3(1.4, 1.4, 1.4), // eye
  vec3(1.1, 5.2, 2.6), // feeler
  vec3(1.2, 1.2, 1.2), // pouch
  vec3(1.4, 1.4, 1.4), // shell
  vec3(0.9, 2.8, 2.1), // thorn
  vec3(1.3, 1.3, 1.3), // venom
  vec3(4.2, 4.2, 4.2), // lamp
  vec3(1.7, 1.7, 1.7), // volt
  vec3(1.1, 2.1, 1.6), // grip
  vec3(1.0, 4.0, 3.0)  // root
);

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
  vMore = vec3(float(n), 1.0, t3.y);

  vec4 field = textureLod(uFieldA, latticeUv(centre), 0.0);
  float bright = brightness(field);

  vec2 anchor = centre;
  vec2 low;
  vec2 high;
  vec2 outward = heading;
  if (n == 16) {
    float size = t6.x + 0.45 + 2.0 / uPx;
    vId = ivec2(row, -1);
    vPlace = vec4(bright, t7.z, t6.x, 1.0);
    low = vec2(-size);
    high = vec2(size);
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
    vId = ivec2(row, part);
    vPlace = vec4(bright, t7.z, b.x, b.z);
    vec3 e = EXTENT[part] * b.x + 1.5 / uPx;
    low = vec2(-e.x, -e.z);
    high = vec2(e.y, e.z);
    // Specks nobody could make out are not worth a quad.
    if (b.x * uPx < 0.45) high = low;
  }
  // A body has no parent, but needs to know where its own middle is.
  vFrame = vec4(heading, n == 16 ? centre : outward);

  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = rotate(mix(low, high, corner), n == 16 ? vec2(1.0, 0.0) : outward);
  gl_Position = vec4((anchor + vAt - uCentre) / uHalf, 0.0, 1.0);
}
