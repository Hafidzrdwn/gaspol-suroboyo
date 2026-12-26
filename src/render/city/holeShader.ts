import { sampleOf } from './looks';

/**
 * Lubang dan tambalan. `way` jarak dari pusat, 1 tepat di tepinya. Dasar lubang berkerikil, sisi yang
 * membelakangi cahaya gelap supaya terlihat dalam, dan sebagian berisi air.
 */
export const HOLE_HEAD = /* glsl */ `
void paintPatch(inout CitySurface city, Spot place, vec2 from) {
  vec4 fine = ${sampleOf('asphalt', 'place')};
  float rim = smoothstep(0.86, 0.97, max(abs(from.x), abs(from.y)) + 0.05 * softNoise(place.at * 9.0));
  float sunk = softNoise(place.at * 1.7);
  city.tone *= (0.66 + 0.7 * (fine.r - 0.5) + 0.16 * sunk) * (1.0 - 0.45 * rim);
  city.gloss = 0.45;
  dent(city, fine, 0.6);
}

void paintHole(inout CitySurface city, Spot place, vec2 way) {
  vec2 from = way - vec2(0.0, 1.0);
  if (vRoad.y > 0.5) {
    paintPatch(city, place, from);
    return;
  }
  vec4 fine = ${sampleOf('asphalt', 'place')};
  float ragged = length(from) + 0.26 * (softNoise(place.at * 7.0) - 0.5) + 0.1 * (softNoise(place.at * 23.0) - 0.5);
  float deep = 1.0 - smoothstep(0.62, 0.8, ragged);
  float stones = softNoise(place.at * 34.0) * 0.6 + softNoise(place.at * 71.0) * 0.4;
  vec3 gravel = mix(vec3(0.075, 0.062, 0.05), vec3(0.24, 0.205, 0.165), stones);
  float shaded = smoothstep(0.1, 0.75, dot(from, normalize(vec2(uToLight.x, -uToLight.z) + 0.001)));
  gravel *= mix(1.0, 0.32, shaded);
  float water = step(0.55, vRoad.z) * (1.0 - smoothstep(0.34, 0.46, ragged));
  gravel = mix(gravel, vec3(0.06, 0.055, 0.045), 0.85 * water);
  vec3 crumbs = city.tone * (0.62 + 0.8 * (fine.r - 0.5));
  city.tone = mix(crumbs, gravel, deep);
  city.glass = 0.7 * water;
  city.gloss = 0.2 + water;
  city.rough = mix(0.62, 0.12, water);
  dent(city, fine, 1.0 - 0.9 * water);
}
`;
