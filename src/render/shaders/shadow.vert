// A soft disc under every cell, pushed away from the light.
uniform sampler2D uCells;
uniform float uGlide;
uniform vec2 uCentre;
uniform vec2 uHalf;
out vec2 vAt;

void main() {
  int k = gl_InstanceID * 2;
  vec4 a = texelFetch(uCells, ivec2(k & 1023, k >> 10), 0);
  vec4 b = texelFetch(uCells, ivec2((k + 1) & 1023, (k + 1) >> 10), 0);
  float r = b.x > 0.0 && soaked(a.zw) > 0.5 ? b.x * 1.5 + 0.35 : 0.0;
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 p = mix(a.xy, a.zw, uGlide) + vec2(0.55, -0.80) * (0.55 + 0.35 * b.x) + vAt * r;
  gl_Position = vec4((p - uCentre) / uHalf, 0.0, 1.0);
}
