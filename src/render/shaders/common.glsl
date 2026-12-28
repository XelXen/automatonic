#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

const float TAU = 6.2831853;
const float PI = 3.1415927;
const float LATTICE = 96.0;

// Fields on the lattice. A: shore distance, light, glow, nutrient.
// B: flow x, flow y, leaf cover, plankton scent.
uniform sampler2D uFieldA;
uniform sampler2D uFieldB;
uniform sampler2D uPigments;
uniform sampler2D uNoise;

uniform float uTime;
// Half the width of the lattice in world units.
uniform float uExtent;
// Pixels per world unit in whatever is being drawn into.
uniform float uPx;
// 0 by day, 1 at night.
uniform float uNight;
// Turns lattice light into painted light: 1 at the brightest spot by day.
uniform float uSunGain;
// 1 for the pixel art look.
uniform float uPixel;
// How far the drop has soaked into the paper, 0 to 1.
uniform float uIntro;

float sq(float x) { return x * x; }
float saturate(float x) { return clamp(x, 0.0, 1.0); }

// Intel's integrated graphics get up to four times slower when a draw call mixes fully
// opaque pixels with others. Nobody can see the difference.
vec4 almost(vec4 c) { return vec4(c.rgb, min(c.a, 0.998)); }

vec2 rotate(vec2 v, vec2 heading) {
  return vec2(v.x * heading.x - v.y * heading.y, v.x * heading.y + v.y * heading.x);
}
vec2 unrotate(vec2 v, vec2 heading) {
  return vec2(v.x * heading.x + v.y * heading.y, v.y * heading.x - v.x * heading.y);
}
vec2 turned(float angle) { return vec2(cos(angle), sin(angle)); }

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

// Four tones per hue: 0 light, 1 base, 2 deep, 3 ink.
vec3 pigment(float hue, float tone) {
  return textureLod(uPigments, vec2(hue, (tone + 0.5) / 4.0), 0.0).rgb;
}

// Whether the water has reached a point yet.
float soaked(vec2 p) { return smoothstep(1.0, 5.0, uIntro * uExtent * 1.05 - length(p) * 0.985); }

// Any depth as a number from 0 to 1, most precise around the shore at 0.5.
float packDepth(float d) { return d / (1.0 + abs(d)) * 0.5 + 0.5; }
float unpackDepth(float x) {
  float d = x * 2.0 - 1.0;
  return d / max(1.0 - abs(d), 1e-3);
}

vec2 latticeUv(vec2 p) { return p / uExtent * 0.5 + 0.5; }

// Cubic B-spline lookup in four taps. The lattice is coarse; this hides it.
vec4 smoothField(sampler2D field, vec2 p) {
  vec2 st = latticeUv(p) * LATTICE - 0.5;
  vec2 i = floor(st);
  vec2 f = st - i;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 a = (i - 0.5 + w1 / g0) / LATTICE;
  vec2 b = (i + 1.5 + w3 / g1) / LATTICE;
  return mix(
    mix(textureLod(field, vec2(b.x, b.y), 0.0), textureLod(field, vec2(a.x, b.y), 0.0), g0.x),
    mix(textureLod(field, vec2(b.x, a.y), 0.0), textureLod(field, vec2(a.x, a.y), 0.0), g0.x),
    g0.y
  );
}

// Brightness of the painted light at a point, 0 to a little over 1.
float brightness(vec4 fieldA) {
  return fieldA.y * uSunGain + fieldA.z;
}

// Colour of the light that falls on things. Shadows are never black, they are blue.
vec3 ambience(float bright) {
  vec3 dark = mix(vec3(0.60, 0.72, 0.88), vec3(0.42, 0.48, 0.86), uNight);
  vec3 lit = mix(vec3(1.06, 1.03, 0.98), vec3(0.82, 0.88, 1.06), uNight);
  return mix(dark, lit, smoothstep(0.0, 0.75, bright));
}
