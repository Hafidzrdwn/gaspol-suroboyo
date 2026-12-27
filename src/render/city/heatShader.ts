import { LOOK } from './looks';

/** Terlihat mulai jarak ini. Lebih dekat, sudut pandangnya terlalu curam untuk dibelokkan udara panas. */
const FROM_M = 52;
const FULL_M = 120;
/** Dari kamera setinggi ini ke atas, aspal tidak pernah cukup landai. */
const HIGHEST_EYE_M = 7;

/**
 * Fatamorgana dan debu. Udara panas di atas aspal membelokkan langit rendah ke mata, jadi jalan di kejauhan
 * terlihat seperti tergenang air yang bergoyang.
 */
export const HEAT_HEAD = /* glsl */ `
uniform float uHeat;

float mirageAt(vec3 place) {
  vec2 ray = place.xz - cameraPosition.xz;
  float away = length(ray);
  vec2 aside = vec2(-ray.y, ray.x) / away;
  // Genangannya melebar melintang jalan, putus-putus, dan merayap pelan.
  float sheet = softNoise(vec2(dot(place.xz, aside) * 0.16, away * 0.055 - uTime * 0.16));
  float ripple = softNoise(vec2(dot(place.xz, aside) * 0.9 + uTime * 0.7, away * 0.22 + uTime * 1.9));
  float reach = away + 46.0 * (sheet - 0.5) + 13.0 * (ripple - 0.5);
  float low = 1.0 - smoothstep(${(HIGHEST_EYE_M / 2).toFixed(1)}, ${HIGHEST_EYE_M.toFixed(1)}, cameraPosition.y);
  return uHeat * low * smoothstep(${FROM_M.toFixed(1)}, ${FULL_M.toFixed(1)}, reach) * (0.55 + 0.45 * sheet);
}

// Debu yang mengendap di kaki dinding, tebal di sudutnya dan tidak rata.
vec3 dustyFoot(vec3 tone, vec2 at, float height) {
#ifdef LITE
  float ragged = 0.5;
#else
  float ragged = softNoise(at * 1.4);
#endif
  float soil = 1.0 - smoothstep(0.0, 0.35 + 0.75 * ragged, height);
  return mix(tone, vec3(0.31, 0.25, 0.175) * (0.35 + dot(tone, vec3(0.6))), 0.5 * soil);
}
`;

export const MIRAGE = /* glsl */ `
if (uHeat > 0.0 && ((vDetail.w > ${LOOK.asphalt}.0 - 0.5 && vDetail.w < ${LOOK.concrete}.5) || abs(vDetail.w - ${LOOK.marking}.0) < 0.5)) {
  float sheet = mirageAt(vPlace);
  vec3 look = normalize(vPlace - cameraPosition);
  diffuseColor.rgb *= 1.0 - sheet;
  totalEmissiveRadiance = mix(totalEmissiveRadiance, airColor(normalize(vec3(look.x, 0.1, look.z))), sheet);
}
`;
