in vec2 vAt;
flat in vec4 vPath;
flat in vec4 vInk;
out vec4 outColour;

void main() {
  vec2 pa = vAt - vPath.xy;
  vec2 ba = vPath.zw - vPath.xy;
  float h = saturate(dot(pa, ba) / max(dot(ba, ba), 1e-5));
  float d = length(pa - ba * h) / vInk.y;
  // Bursts have fingers.
  float ragged = textureLod(uNoise, vAt * 0.06 + vInk.x, 0.0).r - 0.5;
  d += ragged * vInk.w;
  vec3 absorb = 1.0 - pigment(vInk.x, 1.0);
  outColour = vec4(absorb * sq(saturate(1.0 - d * d)) * vInk.z, 1.0);
}
