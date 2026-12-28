in vec2 vAt;
flat in vec4 vKind;
flat in vec2 vLight;
out vec4 outColour;

void main() {
  float l = length(vAt);
  float angle = atan(vAt.y, vAt.x);
  float blur = mix(0.7, 0.05, uPixel) / vKind.w;
  float detail = smoothstep(3.5, 8.0, vKind.w);
  vec4 c = vec4(0.0);
  if (vKind.y > 0.5) {
    // A torn scrap, still tinted by whoever it was.
    float seed = vKind.z * 30.0;
    float edge = 0.98 + 0.13 * sin(angle * 3.0 + seed) + 0.08 * sin(angle * 7.0 + seed) + 0.04 * sin(angle * 13.0);
    float a = saturate(0.5 - (l - edge) / (2.0 * blur));
    vec3 meat = mix(vec3(0.92, 0.46, 0.44), pigment(vKind.z, 1.0), 0.30);
    // Marbled, with a rind in the colour of its former owner.
    float grain = sin(vAt.x * 6.0 + sin(vAt.y * 4.0 + seed) * 1.6 + seed);
    vec3 col = mix(meat, vec3(1.0, 0.86, 0.80), smoothstep(0.55, 0.85, grain) * detail * 0.75);
    col = mix(col, pigment(vKind.z, 2.0), smoothstep(edge - 0.36, edge - 0.30, l) * 0.8);
    col = mix(col, pigment(vKind.z, 3.0), smoothstep(edge - 0.16, edge - 0.08, l) * detail * 0.8);
    c = vec4(col * ambience(vLight.x), 1.0) * a;
  } else {
    // Glassy little skeletons: beads, stars, crescents and triplets.
    float look = fract(vKind.z * 5.0);
    float shape;
    if (look < 0.34) shape = l - 0.92;
    else if (look < 0.62) shape = l - 0.72 - 0.42 * cos(angle * 5.0);
    else if (look < 0.82) shape = max(l - 1.05, 0.62 - length(vAt - vec2(0.62, 0.0)));
    else {
      float third = TAU / 3.0;
      float turn = (floor(angle / third) + 0.5) * third;
      shape = length(vAt - turned(turn) * 0.62) - 0.52;
    }
    shape = mix(l - 0.85, shape, detail);
    vec3 gold = mix(vec3(1.0, 0.84, 0.34), vec3(0.80, 0.92, 0.44), fract(vKind.z * 11.0));
    vec3 glass = mix(gold, vec3(0.42, 0.86, 0.78), uNight * 0.8);
    float body = saturate(0.5 - shape / (2.0 * blur));
    // Bright along the rim and see-through in the middle, like all things made of glass.
    float rim = smoothstep(-0.36, -0.10, shape);
    vec3 col = mix(glass, vec3(1.0, 0.995, 0.92), rim * mix(0.55, 0.30, uNight));
    float nucleus = smoothstep(0.30, 0.20, l) * detail;
    col = mix(col, glass * vec3(0.72, 0.62, 0.42), nucleus * 0.8);
    float alpha = mix(1.0, mix(0.50, 1.0, max(rim, nucleus)), detail);
    c = vec4(col * mix(ambience(vLight.x), vec3(1.0), 0.35 + 0.5 * uNight), 1.0) * body * alpha;
    c += vec4(glass * exp(-l * l * 1.3) * mix(0.16, 0.26, uNight), 0.0);
  }
  outColour = almost(c * vLight.y);
}
