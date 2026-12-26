import { WATER_LEVEL_M } from '../../sim/basin';
import { layerOf } from './looks';

/** Tanggul, pilar, dan kolong jembatan: berlumut di dekat air, basah di garisnya, dan diterpa kaustik. */
export const BANK_HEAD = /* glsl */ `
uniform float uCaustics;

void paintBank(inout CitySurface city, vec3 outward) {
  float above = vPlace.y - (${WATER_LEVEL_M.toFixed(1)});
  vec2 along = normalize(vec2(outward.z, -outward.x) + 1e-4);
  vec2 at = abs(outward.y) > 0.7 ? vPlace.xz : vec2(dot(vPlace.xz, along), vPlace.y);
  float ragged = softNoise(at * vec2(1.7, 0.6));
  float algae = 1.0 - smoothstep(0.1, 0.45 + 1.1 * ragged, above);
  float wet = 1.0 - smoothstep(0.03, 0.12 + 0.2 * ragged, above);
  city.tone = mix(city.tone, vec3(0.05, 0.062, 0.028), 0.72 * algae) * (1.0 - 0.45 * wet);
  city.gloss = max(city.gloss, 0.9 * wet);
  city.rough = mix(city.rough, 0.3, wet);
#ifndef LITE
  if (uCaustics <= 0.0) return;
  float far = log2(1.0 + 0.15 * length(vViewPosition));
  float web = min(
    textureLod(uSurfaces, vec3(at / 4.3 + uTime * vec2(0.021, 0.013), ${layerOf('ripples')}), far).r,
    textureLod(uSurfaces, vec3(at.yx / 3.1 - uTime * vec2(0.017, 0.024), ${layerOf('ripples')}), far).r
  );
  // Cahayanya datang dari bawah, jadi kolong jembatan paling terang dan memudar ke atas.
  float reach = exp(-1.1 * max(above, 0.0)) * (0.6 - 0.9 * outward.y);
  city.glow += city.tone * uAir[2].rgb * (smoothstep(0.12, 0.75, web) * reach * uCaustics * 2.4);
#endif
}
`;
