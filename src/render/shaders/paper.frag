// Paper, and the wash that has soaked into it. Everything about them that is sharp
// happens here: the grain, the shores, and the pigment that dries along them.
in vec2 vUv;
in vec2 vWorld;
out vec4 outColour;

// The wash and how deep it is, painted small by water.frag.
uniform sampler2D uWash;
// Absorbance left behind by creatures, in world space.
uniform sampler2D uStains;

// Noise whose apparent size stays the same at every zoom, but which stays glued to
// the world: two neighbouring octaves cross-fade as the camera moves in.
vec4 pinned(vec2 p, float size) {
  float level = log2(uPx * size);
  float whole = floor(level);
  float scale = exp2(whole) / 256.0;
  vec4 a = texture(uNoise, p * scale);
  vec4 b = texture(uNoise, p * scale * 2.0 + 0.37);
  return mix(a, b, level - whole);
}

vec3 paper(vec4 grain, vec4 clouds) {
  // Halfway between cream and indigo lies grey, so evenings go by way of rose. The title
  // bar of the app does the same with `paperAt` in palette.ts.
  vec3 sheet = mix(vec3(0.962, 0.928, 0.862), vec3(0.690, 0.560, 0.640), smoothstep(0.0, 0.5, uNight));
  sheet = mix(sheet, vec3(0.098, 0.106, 0.212), smoothstep(0.42, 1.0, uNight));
  return sheet * (1.0 + (grain.a - 0.5) * 0.075 + (clouds.r - 0.5) * 0.035);
}

void main() {
  vec2 p = vWorld;
  vec4 wash = texture(uWash, vUv);
  vec4 grain = pinned(p, 1.0);
  vec4 clouds = texture(uNoise, p * 0.0125);
  float depth = unpackDepth(wash.a) + (grain.g - 0.5) * 2.6 / uPx;

  vec3 sheet = paper(grain, clouds);
  float aa = 0.75 / uPx;
  float wet = smoothstep(-aa, aa, depth);

  // Damp paper around the drop, and the faint stain where water once stood.
  float halo = exp(min(depth, 0.0) * 0.55);
  sheet *= mix(vec3(1.0), mix(vec3(0.80, 0.90, 0.90), vec3(0.75, 0.82, 1.15), uNight), halo * 0.55);
  float tideMark = smoothstep(0.35, 0.0, abs(-depth - 2.6 - clouds.g * 2.0));
  sheet *= 1.0 - tideMark * 0.05;

  if (wet <= 0.0) {
    outColour = vec4(sheet, 1.0);
    return;
  }

  // Pigment settles in the hollows of the paper, most where there is much of it.
  vec3 c = wash.rgb;
  float density = 1.0 - 0.6 * smoothstep(0.20, mix(0.92, 0.62, uNight), dot(c, vec3(0.30, 0.55, 0.15)));
  vec3 stain = texture(uStains, latticeUv(p)).rgb;
  stain -= 0.65 * min(stain.r, min(stain.g, stain.b));
  c *= exp(stain * (0.5 - grain.g) * 0.5 * (1.0 - 0.75 * uNight));
  c *= 1.0 + (grain.g - 0.5) * 0.15 * density + (grain.a - 0.5) * 0.055;

  // It also gathers along the edge of a wash and dries there.
  float edge = exp(-depth * 1.5) * 0.42 + exp(-sq((depth - 0.18) * 5.0)) * 0.30;
  c *= mix(vec3(1.0), mix(vec3(0.34, 0.55, 0.66), vec3(0.45, 0.55, 0.95), uNight), edge);
  float inner = exp(-sq((depth - 1.7 - clouds.g * 1.2) * 1.8));
  c *= 1.0 - inner * 0.06;

  outColour = vec4(mix(sheet, c, wet), 1.0);
}
