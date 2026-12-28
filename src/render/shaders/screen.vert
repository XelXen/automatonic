// A triangle that covers everything.
uniform vec2 uCentre;
uniform vec2 uHalf;
out vec2 vUv;
out vec2 vWorld;

void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = corner * 0.5 + 0.5;
  vWorld = uCentre + corner * uHalf;
  gl_Position = vec4(corner, 0.0, 1.0);
}
