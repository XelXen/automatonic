// The last step: glow, the shade of the desk lamp, and for the pixel look a palette.
in vec2 vUv;
out vec4 outColour;
uniform sampler2D uScene;
uniform sampler2D uBloom;
// Screen pixels per art pixel.
uniform float uZoom;

const float BAYER[16] = float[16](
  0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0
);

vec3 shoulder(vec3 c) {
  vec3 over_ = max(c - 0.86, 0.0);
  return min(c, 0.86) + (1.0 - exp(-over_ / 0.16)) * 0.14;
}

void main() {
  ivec2 art = ivec2(gl_FragCoord.xy / uZoom);
  vec3 c = uPixel > 0.5 ? texelFetch(uScene, art, 0).rgb : texture(uScene, vUv).rgb;
  c += texture(uBloom, vUv).rgb * mix(0.35, 0.80, uNight);
  c = shoulder(c);

  vec2 d = (vUv - vec2(0.44, 0.56)) * vec2(1.0, 0.92);
  float shade = smoothstep(0.30, 0.95, length(d));
  c *= mix(vec3(1.0), mix(vec3(0.80, 0.72, 0.66), vec3(0.45, 0.42, 0.62), uNight), shade * 0.75);

  if (uPixel > 0.5) {
    // A few steps of brightness, dithered where they meet. The tint stays as it is,
    // because dithering that as well turns quiet paper into coloured noise.
    ivec2 at = art & 3;
    float dither = (BAYER[at.x + at.y * 4] + 0.5) / 16.0 - 0.5;
    float bright = max(dot(c, vec3(0.30, 0.55, 0.15)), 1e-3);
    float step_ = floor(bright * 14.0 + 0.5 + dither * 0.8) / 14.0;
    c = mix(vec3(step_), c * step_ / bright, 1.12);
  } else {
    // Hides the steps between neighbouring shades.
    c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 200.0;
  }
  outColour = vec4(c, 1.0);
}
