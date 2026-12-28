// The water remembers: stains drift with the current, spread, and slowly fade.
in vec2 vUv;
out vec4 outColour;

uniform sampler2D uStains;
// Simulated seconds since the last time.
uniform float uStep;

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uExtent;
  float shore = textureLod(uFieldA, vUv, 0.0).x;
  vec2 flow = textureLod(uFieldB, vUv, 0.0).xy;
  vec2 from = latticeUv(p - flow * uStep);
  vec2 e = vec2(1.0, 0.0) / vec2(textureSize(uStains, 0));
  vec3 c = texture(uStains, from).rgb;
  vec3 around = texture(uStains, from + e.xy).rgb + texture(uStains, from - e.xy).rgb
    + texture(uStains, from + e.yx).rgb + texture(uStains, from - e.yx).rgb;
  c = mix(c, around * 0.25, 1.0 - exp(-uStep * 1.6));
  c *= exp(-uStep / 16.0) * smoothstep(0.6, -0.6, shore);
  outColour = vec4(c, 1.0);
}
