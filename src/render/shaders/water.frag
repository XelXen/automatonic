// The watercolour wash that is the world. All of it is soft, so it is painted at a
// lower resolution; paper.frag puts it on paper. Alpha tells how deep the water is.
in vec2 vUv;
in vec2 vWorld;
out vec4 outColour;

// Absorbance left behind by creatures, in world space.
uniform sampler2D uStains;
// Soft shadows on the floor, in screen space.
uniform sampler2D uShadows;
uniform vec2 uCentre;
uniform float uCold;

vec3 wash(float bright) {
  // Five pigments from the unlit depths to the sunlit middle.
  vec3 abyss = mix(vec3(0.150, 0.330, 0.490), vec3(0.055, 0.075, 0.225), uNight);
  vec3 deep = mix(vec3(0.215, 0.475, 0.590), vec3(0.080, 0.130, 0.330), uNight);
  vec3 middle = mix(vec3(0.430, 0.725, 0.725), vec3(0.120, 0.265, 0.470), uNight);
  vec3 shallow = mix(vec3(0.730, 0.885, 0.795), vec3(0.200, 0.440, 0.590), uNight);
  vec3 sunny = mix(vec3(0.965, 0.945, 0.785), vec3(0.420, 0.660, 0.730), uNight);
  vec3 c = mix(abyss, deep, smoothstep(0.0, 0.10, bright));
  c = mix(c, middle, smoothstep(0.06, 0.34, bright));
  c = mix(c, shallow, smoothstep(0.26, 0.66, bright));
  return mix(c, sunny, smoothstep(0.58, 1.08, bright));
}

// Light folded by the surface. The usual trick: repeatedly bend a point by its own
// sines and see where neighbours bunch up.
float caustics(vec2 p, float t) {
  vec2 q = p;
  float c = 0.0;
  for (int n = 0; n < 3; n++) {
    float s = t * (1.0 - 2.6 / float(n + 1));
    q = p + vec2(cos(s - q.x) + sin(s + q.y), sin(s - q.y) + cos(s + q.x));
    c += 1.0 / length(vec2(p.x / (sin(q.x + s) / 0.0055), p.y / (cos(q.y + s) / 0.0055)));
  }
  return pow(saturate(1.18 - pow(c / 3.0, 1.35)), 7.0);
}

void main() {
  vec2 p = vWorld;
  vec4 clouds = texture(uNoise, p * 0.0125);
  vec4 fine = texture(uNoise, p * 0.047 + clouds.rg * 0.05);

  // A brush never leaves a perfectly even edge.
  vec4 a = smoothField(uFieldA, p);
  float depth = -a.x + (fine.r - 0.5) * 0.9;
  // The world soaks into the paper when it begins.
  float reach = uIntro * (uExtent * 1.05);
  float fingers = min(1.0, reach * 0.05);
  depth = min(depth, reach - length(p) + ((clouds.r - 0.5) * 18.0 + (fine.r - 0.5) * 5.0) * fingers);

  // Dry land. The last few pixels before it count as wet, because they get blended.
  if (depth < -3.0 / uPx) {
    outColour = vec4(vec3(0.0), packDepth(depth));
    return;
  }

  vec4 b = texture(uFieldB, latticeUv(p));
  float bright = brightness(a);

  // Currents carry the wash along: two copies drift and take turns starting over.
  vec2 flow = b.xy;
  float cycle = uTime * 0.11;
  vec2 turns = fract(vec2(cycle, cycle + 0.5));
  vec4 drift0 = texture(uNoise, (p - flow * turns.x * 7.0) * 0.021);
  vec4 drift1 = texture(uNoise, (p - flow * turns.y * 7.0) * 0.021 + 0.5);
  float drift = mix(drift0.r, drift1.r, abs(turns.x * 2.0 - 1.0));

  // Uneven washes, back-runs with their crinkled rims, pigment settling in the paper.
  float blot = (clouds.r - 0.5) * 0.14 + (drift - 0.5) * 0.16;
  vec3 c = wash(max(bright + blot * (0.35 + bright), 0.0));
  float run = clouds.r * 2.0 + drift * 0.7 + fine.r * 0.18;
  float rim = abs(fract(run) - 0.5);
  c *= 1.0 - 0.085 * smoothstep(max(0.045, fwidth(run)), 0.0, rim);
  c = mix(c, c * vec3(0.90, 1.03, 0.90), saturate(a.w * 0.45 - 0.35) * 0.5);

  // The floor: soft pebbles that slide a little against the surface.
  vec2 floorAt = (p + (uCentre - p) * 0.05) * 0.055;
  float stones = texture(uNoise, floorAt * 0.9).r * 0.6 + texture(uNoise, floorAt * 2.3).r * 0.4;
  c *= 1.0 - 0.085 * smoothstep(0.52, 0.62, stones) * smoothstep(0.5, 6.0, depth);

  // What creatures left behind stains the wash. Two colours mix like paint, by
  // absorbing light, and dry with a darker rim.
  vec2 at = latticeUv(p + (vec2(fine.r, fine.b) - 0.5) * 1.6);
  vec3 stain = texture(uStains, at).rgb;
  // Many pigments on top of each other turn to mud. Leave out most of the grey.
  stain -= 0.65 * min(stain.r, min(stain.g, stain.b));
  vec2 e = vec2(1.1 / uExtent, 0.0);
  float ridge = length(vec2(
    dot(texture(uStains, at + e.xy).rgb - texture(uStains, at - e.xy).rgb, vec3(0.33)),
    dot(texture(uStains, at + e.yx).rgb - texture(uStains, at - e.yx).rgb, vec3(0.33))
  ));
  float soak = 1.0 + 0.35 * (fine.r - 0.5);
  vec3 dyed = c * exp(-stain * soak * (1.0 + smoothstep(0.05, 0.30, ridge) * 0.35));
  // At night the same pigments shine instead.
  vec3 shine = (1.0 - exp(-max(vec3(dot(stain, vec3(0.45))) - stain * 0.6, 0.0) * 1.6)) * 0.34;
  c = mix(dyed, c * 0.92 + shine, uNight * 0.75);

  // Shade under leaves and bodies.
  c *= 1.0 - 0.16 * saturate(b.z) * (1.0 - 0.5 * uNight);
  float shadow = texture(uShadows, vUv).r;
  c *= mix(vec3(1.0), mix(vec3(0.56, 0.68, 0.80), vec3(0.50, 0.55, 0.80), uNight), shadow * 0.75);

  // Dancing light where the sun comes in.
  float sunlit = smoothstep(0.25, 0.95, bright) * (1.0 - 0.45 * uNight);
  if (sunlit > 0.0) {
    float net = caustics(mod(p * 0.20 + drift * 0.8, TAU) - 100.0, uTime * 0.34);
    c += vec3(1.0, 0.97, 0.82) * smoothstep(0.10, 0.75, net) * sunlit * 0.13;
  }
  // Lamps tint the water around them.
  c += mix(vec3(0.34, 0.30, 0.12), vec3(0.42, 0.36, 0.20), uNight) * sq(saturate(a.z)) * 0.9;

  // Winter frosts the shallows.
  float ice = uCold * smoothstep(7.0, 0.0, depth - 5.0 * clouds.g * uCold);
  c = mix(c, mix(vec3(0.90, 0.95, 0.98), vec3(0.45, 0.55, 0.80), uNight), ice * 0.7);

  outColour = vec4(c, packDepth(depth));
}
