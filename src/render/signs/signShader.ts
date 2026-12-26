/** Papan dan spanduk: gambar dari lembar bersama, sedikit kusam, menyala di malam hari. */
export const SIGN_HEAD = /* glsl */ `
uniform sampler2D uSigns;

void paintSign(inout CitySurface city, Spot way, vec3 place, float glow) {
  vec3 paint = textureGrad(uSigns, way.at, way.dx, way.dy).rgb;
  float dust = softNoise(vec2(place.x + place.z, place.y) * vec2(1.3, 0.5));
  city.tone = paint * (0.8 + 0.2 * dust);
  city.glow = paint * glow * uLamps;
  city.gloss = 0.5;
  city.rough = 0.42;
}
`;
