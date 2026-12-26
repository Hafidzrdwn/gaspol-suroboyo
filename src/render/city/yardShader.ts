import { LITE_YARD } from './liteShader';
import { sampleOf } from './looks';

/** Rumput dan halaman di antara gedung. */
export const YARD_HEAD = /* glsl */ `
#ifdef LITE
${LITE_YARD}
#else
// Rumput pusat kota: menguning, gundul di beberapa tempat, dan berbutir di dekat kamera.
void paintGrass(inout CitySurface city, Spot place) {
  Spot near = turned(place, 1.7);
  vec4 fine = ${sampleOf('asphalt', 'near')};
  float broad = softNoise(place.at * 0.06);
  float clump = softNoise(place.at * 0.5 + 7.0);
  float sharp = 1.0 - smoothstep(0.1, 0.6, max(length(place.dx), length(place.dy)));
  float tuft = mix(0.5, softNoise(place.at * 3.1 + 23.0), sharp);
  float bare = smoothstep(0.5, 0.78, 0.55 * broad + 0.35 * clump + 0.2 * tuft);
  vec3 blades = city.tone * mix(vec3(0.5, 0.42, 0.42), vec3(0.95, 0.66, 0.6), 0.55 * tuft + 0.45 * broad);
  city.tone = mix(blades, vec3(0.21, 0.165, 0.11), 0.7 * bare) * (0.5 + fine.r);
  dent(city, fine, 0.9);
}

// Halaman pusat kota: semen dan paving kusam, dengan sela tanah dan rumput liar.
void paintYard(inout CitySurface city, Spot place) {
  float lot = hash21(floor(turned(place, 1.0).at / 23.0) + 7.0);
  vec4 slab = ${sampleOf('concrete', 'place')};
  vec4 brick = ${sampleOf('paving', 'place')};
  float isBrick = step(0.55, lot);
  vec4 cover = mix(slab, brick, isBrick);
  vec3 tone = mix(vec3(0.3, 0.285, 0.255), mix(vec3(0.27, 0.24, 0.215), vec3(0.29, 0.19, 0.15), step(0.8, lot)), isBrick);
  float stain = softNoise(place.at * 0.13 + 31.0);
  tone *= (0.45 + 1.1 * cover.r) * (0.78 + 0.4 * stain);
  float wild = smoothstep(0.6, 0.74, softNoise(place.at * 0.045 + 3.0) * 0.72 + softNoise(place.at * 0.9) * 0.28);
  paintGrass(city, place);
  city.tone = mix(tone, city.tone, wild);
  city.gloss = 0.28 * cover.r * (1.0 - wild);
  city.bump = mix(vec3(cover.g - 0.5, 0.0, cover.b - 0.5) * 0.6, city.bump, wild);
}
#endif
`;
