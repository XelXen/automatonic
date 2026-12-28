// Things that happen and are gone a moment later.
// x, y, size, age from 0 to 1.
layout(location = 0) in vec4 aPlace;
// Kind, hue, seed, strength.
layout(location = 1) in vec4 aLook;
uniform vec2 uCentre;
uniform vec2 uHalf;
out vec2 vAt;
flat out vec4 vLook;
flat out vec2 vAge;

void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float size = aPlace.z + 2.0 / uPx;
  vAt = corner * size / aPlace.z;
  vLook = aLook;
  vAge = vec2(aPlace.w, aPlace.z);
  gl_Position = vec4((aPlace.xy + corner * size - uCentre) / uHalf, 0.0, 1.0);
}
