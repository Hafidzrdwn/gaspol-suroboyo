import type { IUniform, Vector3 } from 'three';

export interface ShineUniforms {
  /** Arah matahari atau bulan yang sebenarnya. Arah cahayanya sendiri sedikit lebih tinggi. */
  uToShine: IUniform<Vector3>;
  /** Kilap matahari di permukaan. */
  uShine: IUniform<number>;
  /** Tepi terang, dan daun yang menyala dari belakang. */
  uRim: IUniform<number>;
}

/** Dipakai bersama oleh kota, benda jalan, dan pohon. Semua arah di ruang kamera. */
export const SHINE_HEAD = /* glsl */ `
uniform vec3 uToShine;
uniform float uShine;
uniform float uRim;
#if NUM_SUN_LIGHTS > 0
#define SUNLIGHT sunLights[0]
#elif NUM_DIR_LIGHTS > 0
#define SUNLIGHT directionalLights[0]
#endif

// Bercak GGX dengan Fresnel, jadi aspal menyilaukan saat dilihat rendah ke arah matahari.
float sunSpot(vec3 way, vec3 toEye, float rough) {
  vec3 toShine = (viewMatrix * vec4(uToShine, 0.0)).xyz;
  vec3 between = normalize(toShine + toEye);
  float spread = max(rough * rough, 0.004);
  spread *= spread;
  float facing = max(dot(way, between), 0.0);
  float peak = facing * facing * (spread - 1.0) + 1.0;
  float flat5 = pow(1.0 - clamp(dot(toEye, between), 0.0, 1.0), 5.0);
  float lit = smoothstep(0.0, 0.1, dot(way, toShine));
  // Dibatasi, karena bercak yang terlalu kuat membuat butir di tepi bayangan ikut menyala.
  return min(spread / (3.14159 * peak * peak) * (0.04 + 0.96 * flat5) * 0.25, 0.7) * lit * uShine;
}

float rimOf(vec3 way, vec3 toEye) {
  float graze = 1.0 - clamp(dot(way, toEye), 0.0, 1.0);
  return graze * graze * graze * graze * uRim;
}

// Cahaya yang menembus lembar tipis: paling terang saat mataharinya di belakang lembar itu.
vec3 throughLeaf(vec3 way, vec3 toEye, vec3 toLight) {
  float behind = max(0.0, dot(-way, toLight));
  float ahead = max(0.0, dot(-toEye, toLight));
  return vec3(1.1, 1.15, 0.6) * (0.12 + 0.36 * behind + 0.75 * ahead * ahead * ahead * uRim);
}
`;
