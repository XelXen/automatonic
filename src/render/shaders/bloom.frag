// Glow, by shrinking and growing the bright parts of the picture.
in vec2 vUv;
out vec4 outColour;
uniform sampler2D uImage;
// Brightness that starts to glow; negative when growing back.
uniform float uThreshold;

vec3 at(vec2 o) { return texture(uImage, vUv + o / vec2(textureSize(uImage, 0))).rgb; }

void main() {
  vec3 c;
  if (uThreshold >= 0.0) {
    c = at(vec2(0.0)) * 4.0 + at(vec2(-1.0, -1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0)) + at(vec2(1.0));
    c /= 8.0;
    if (uThreshold > 0.0) {
      float peak = max(c.r, max(c.g, c.b));
      c *= smoothstep(uThreshold, uThreshold + 0.45, peak);
      c = min(c, vec3(4.0));
    }
  } else {
    c = at(vec2(-1.0, 0.0)) + at(vec2(1.0, 0.0)) + at(vec2(0.0, -1.0)) + at(vec2(0.0, 1.0));
    c += (at(vec2(-0.5, -0.5)) + at(vec2(0.5, -0.5)) + at(vec2(-0.5, 0.5)) + at(vec2(0.5))) * 2.0;
    c /= 12.0;
  }
  outColour = vec4(c, 1.0);
}
