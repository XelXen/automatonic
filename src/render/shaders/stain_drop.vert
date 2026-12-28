// Everything that leaves pigment behind, as a capsule from where it was to where it is.
layout(location = 0) in vec4 aPath;
// Hue, radius, amount, raggedness.
layout(location = 1) in vec4 aInk;
out vec2 vAt;
flat out vec4 vPath;
flat out vec4 vInk;

void main() {
  vec2 middle = (aPath.xy + aPath.zw) * 0.5;
  vec2 along = aPath.zw - aPath.xy;
  float len = length(along);
  vec2 u = len > 1e-4 ? along / len : vec2(1.0, 0.0);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 p = middle + u * corner.x * (len * 0.5 + aInk.y) + vec2(-u.y, u.x) * corner.y * aInk.y;
  vAt = p;
  vPath = aPath;
  vInk = aInk;
  gl_Position = vec4(p / uExtent, 0.0, 1.0);
}
