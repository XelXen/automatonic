// Plankton and scraps of meat.
layout(location = 0) in vec4 aPath;
// Energy, meat or not, hue, nothing.
layout(location = 1) in vec4 aKind;
uniform float uGlide;
uniform vec2 uCentre;
uniform vec2 uHalf;
out vec2 vAt;
flat out vec4 vKind;
flat out vec2 vLight;

void main() {
  vec2 p = mix(aPath.xy, aPath.zw, uGlide);
  float r = aKind.y > 0.5 ? 0.24 + 0.19 * sqrt(aKind.x) : 0.10 + 0.14 * sqrt(aKind.x);
  float shown = max(r, 1.5 / uPx);
  // Too small to see properly: keep it a pixel wide and make it fainter instead.
  vLight = vec2(brightness(textureLod(uFieldA, latticeUv(p), 0.0)), (sq(r / shown) * 0.75 + 0.25) * soaked(p));
  float size = shown * 1.9;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float spin = aKind.z * 40.0 + uTime * (0.25 + 0.3 * fract(aKind.z * 7.0));
  vAt = rotate(corner * 1.9, turned(spin));
  vKind = vec4(aKind.xyz, shown * uPx);
  gl_Position = vec4((p + corner * size - uCentre) / uHalf, 0.0, 1.0);
}
