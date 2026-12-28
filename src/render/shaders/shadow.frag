in vec2 vAt;
out vec4 outColour;

void main() {
  outColour = vec4(sq(saturate(1.0 - dot(vAt, vAt))) * 0.9);
}
