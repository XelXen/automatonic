in vec2 vAt;
flat in vec4 vLook;
flat in vec2 vAge;
out vec4 outColour;

float gBlur;
float fill(float d) { return saturate(0.5 - d / (2.0 * gBlur)); }

// Rings on the water, one after the other, wobbling a little.
vec4 ripple(float t, vec3 tint) {
  float turn = atan(vAt.y, vAt.x);
  float wobble = 0.012 * sin(turn * 3.0 + vLook.z * 20.0) + 0.009 * sin(turn * 7.0 - vLook.z * 31.0);
  float l = length(vAt) * (1.0 + wobble);
  float out_ = 1.0 - sq(1.0 - t);
  float thick = 0.030 + 0.045 * (1.0 - t);
  float a = 0.0;
  for (int i = 0; i < 3; i++) {
    float r = out_ - float(i) * 0.20;
    if (r <= 0.0) break;
    a = max(a, fill(abs(l - r) - thick * (1.0 - 0.25 * float(i))) * (1.0 - 0.28 * float(i)));
  }
  a *= sq(1.0 - t);
  return vec4(tint, 1.0) * a * 0.75;
}

// A blot of ink that shoots out in fingers and thins.
vec4 burst(float t, vec3 tint) {
  float l = length(vAt);
  float angle = atan(vAt.y, vAt.x);
  float reach = 1.0 - pow(1.0 - t, 3.5);
  float n = textureLod(uNoise, vec2(angle / TAU * 0.16 + vLook.z, vLook.z * 7.0), 0.0).r;
  float fingers = 0.30 + 0.75 * n;
  float d = l - reach * fingers;
  float a = fill(d) * 0.85;
  for (int i = 0; i < 7; i++) {
    float k = float(i) + vLook.z * 31.0;
    vec2 at = turned(hash(k) * TAU) * reach * (0.55 + 0.45 * hash(k + 9.0));
    a = max(a, fill(length(vAt - at) - 0.085 * hash(k + 5.0) * (1.0 - t * 0.6)));
  }
  float rim = smoothstep(-0.12, 0.0, d) * 0.35;
  return vec4(tint * (1.0 - rim), 1.0) * a * pow(1.0 - t, 1.4);
}

// Four-pointed twinkles that drift outwards.
vec4 sparkle(float t, vec3 tint) {
  vec4 c = vec4(0.0);
  for (int i = 0; i < 9; i++) {
    float k = float(i) + vLook.z * 57.0;
    float when = saturate(t * 1.6 - 0.6 * hash(k + 3.0));
    if (when <= 0.0 || when >= 1.0) continue;
    vec2 at = turned(hash(k) * TAU) * (0.20 + 0.65 * sqrt(hash(k + 1.0))) * (0.7 + 0.3 * when);
    vec2 q = abs(vAt - at) / (0.16 * sin(PI * when) + 1e-3);
    float star = sqrt(q.x) + sqrt(q.y) - 1.0;
    c += vec4(mix(tint, vec3(1.0, 1.0, 0.92), 0.65), 1.0) * saturate(0.5 - star * 2.0) * 0.95;
  }
  return min(c, vec4(1.6, 1.6, 1.6, 1.0));
}

// Lightning crawling outwards, redrawn many times a second.
vec4 shock(float t) {
  float l = length(vAt);
  float angle = atan(vAt.y, vAt.x);
  float jolt = floor(uTime * 24.0) + vLook.z * 91.0;
  float a = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = float(i) * 13.0 + jolt;
    float n = textureLod(uNoise, vec2(l * 0.22 + hash(k), hash(k + 2.0)), 0.0).g - 0.5;
    float at = (float(i) + hash(k + 4.0)) / 6.0 * TAU - PI + n * 1.5 * l;
    float away = abs(mod(angle - at + PI, TAU) - PI) * l;
    float reach = 0.55 + 0.45 * hash(k + 7.0);
    a = max(a, fill(away - 0.028 * (1.0 - l / reach)) * step(l, reach));
  }
  float flash = exp(-l * l * 5.0) * sq(1.0 - t);
  vec3 blue = vec3(0.55, 0.88, 1.0);
  float fade = 1.0 - smoothstep(0.35, 1.0, t);
  return vec4(mix(blue, vec3(1.0), 0.6) * 1.5 * a + blue * flash, a * 0.9) * fade;
}

// Crumbs that fly off a bite.
vec4 crumbs(float t, vec3 tint) {
  float a = 0.0;
  float shade = 1.0;
  for (int i = 0; i < 8; i++) {
    float k = float(i) + vLook.z * 77.0;
    float reach = (0.25 + 0.75 * hash(k + 2.0)) * (1.0 - sq(1.0 - t));
    vec2 at = turned(hash(k) * TAU) * reach;
    float d = length(vAt - at) - 0.13 * (0.5 + hash(k + 1.0)) * (1.0 - t);
    if (fill(d) > a) shade = 0.8 + 0.4 * hash(k + 6.0);
    a = max(a, fill(d));
  }
  return vec4(tint * shade, 1.0) * a;
}

// What leaves a body that died in peace: a bubble that rises and thins.
vec4 spirit(float t, vec3 tint) {
  vec2 p = vAt - vec2(0.10 * sin(t * 9.0 + vLook.z * 9.0), -0.55 + 1.15 * t);
  float r = 0.20 + 0.10 * t;
  float d = length(p) - r;
  float rim = fill(abs(d + 0.03) - 0.025);
  float inside = fill(d) * (0.20 + 0.5 * saturate(length(p) / r));
  float dab = fill(length(p - vec2(-0.34, 0.38) * r) - 0.18 * r);
  float fade = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.55, 1.0, t));
  vec3 c = mix(tint, vec3(1.0), 0.55);
  return (vec4(c, 1.0) * max(rim * 0.9, inside * 0.5) + vec4(1.0) * dab * 0.9) * fade;
}

// A chalk circle around whoever is being watched.
vec4 chalk(vec3 tint) {
  float l = length(vAt);
  float angle = atan(vAt.y, vAt.x) + uTime * 0.25;
  float n = textureLod(uNoise, vec2(angle * 0.32, 0.3), 0.0).r - 0.5;
  float px = 1.0 / (uPx * vAge.y);
  float d = abs(l - 0.90 - n * 0.05) - max(1.1 * px, 0.012 + 0.010 * n);
  float dashes = smoothstep(-0.25, 0.05, cos(angle * 8.0));
  float a = fill(d) * dashes * vLook.w;
  return vec4(tint, 1.0) * a;
}

void main() {
  gBlur = mix(0.6, 0.05, uPixel) / (uPx * vAge.y);
  float t = vAge.x;
  vec3 tint = pigment(vLook.y, 1.0);
  vec4 c;
  switch (int(vLook.x)) {
    case 0: c = ripple(t, mix(vec3(1.0, 1.0, 0.96), pigment(vLook.y, 0.0), 0.35)); break;
    case 1: c = burst(t, tint); break;
    case 2: c = sparkle(t, pigment(vLook.y, 0.0)); break;
    case 3: c = shock(t); break;
    case 4: c = crumbs(t, tint); break;
    case 5: c = spirit(t, tint); break;
    default: c = chalk(mix(vec3(0.16, 0.13, 0.25), vec3(1.0, 0.98, 0.90), uNight)); break;
  }
  outColour = almost(c * (vLook.x < 6.0 ? vLook.w : 1.0));
}
