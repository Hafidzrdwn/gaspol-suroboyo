import { type IUniform, type Texture, Vector2, Vector3 } from 'three';
import type { Quality } from '../quality';
import { createBlankSigns } from '../signs/signTexture';
import type { Daylight } from '../sky/daylight';
import type { TreeUniforms } from '../trees/treeMaterials';
import type { CityUniforms } from './cityMaterial';
import type { PropUniforms } from './propMaterial';

export type SceneUniforms = CityUniforms & PropUniforms & TreeUniforms;
type Shared = Pick<SceneUniforms, 'uSurfaces' | 'uTime' | 'uToLight' | 'uToShine'>;
/** Cahaya matahari sekuat ini sudah memberi kaustik penuh. */
const FULL_CAUSTICS = 2.5;
/** Bayangan daun palsu mulai di tempat bayangan sungguhan memudar. */
const REAL_SHADE_M = { city: [60, 78], cascade: [120, 146] } as const;
const LEAF_SHADE = 0.8;

export const castsShadow = ({ shadow }: Quality) => shadow === 'city' || shadow === 'cascade';

/** Dibaca bersama oleh kota, benda jalan, dan pohon. */
export const createSceneUniforms = (shared: Shared): SceneUniforms => ({
  ...shared,
  uGrounding: { value: 1 },
  uAsphalt: { value: 1 },
  uSheen: { value: 1 },
  uCaustics: { value: 0 },
  uLamps: { value: 0 },
  uHeat: { value: 0 },
  uSigns: { value: createBlankSigns() } as IUniform<Texture>,
  uSway: { value: 1 },
  uFogFar: { value: 1 },
  uHalos: { value: 1 },
  uEye: { value: new Vector3() },
  uTreeFar: { value: new Vector2(1, 2) },
  uShade: { value: new Vector3() },
  uShine: { value: 1 },
  uRim: { value: 1 },
});

/** Menyalin sakelar efek dan cahaya frame ini. */
export function refreshSceneUniforms(
  uniforms: SceneUniforms,
  { effects, lamps, sun, toLight, heat }: Daylight,
  quality: Quality,
  hasSurfaces: boolean,
): void {
  const direct = sun.intensity * Math.max(0, toLight.y);
  uniforms.uGrounding.value = Number(effects.grounding);
  uniforms.uAsphalt.value = Number(effects.asphalt && hasSurfaces);
  uniforms.uSheen.value = Number(effects.sheen && quality.sheen);
  uniforms.uCaustics.value =
    effects.caustics && hasSurfaces ? Math.min(1, direct / FULL_CAUSTICS) * (1 - lamps) : 0;
  uniforms.uHeat.value = effects.heat ? heat * Math.min(1, direct / FULL_CAUSTICS) * (1 - lamps) : 0;
  uniforms.uShine.value = Number(effects.gloss && quality.sheen);
  uniforms.uRim.value = Number(effects.rim);
  uniforms.uHalos.value = Number(effects.halos);
  uniforms.uSway.value = Number(effects.sway && quality.sway);
  uniforms.uLamps.value = lamps;
}

/** Pekatnya mengikuti bagian cahaya matahari yang memang tertahan daun. */
export function refreshLeafShade(
  { uShade }: SceneUniforms,
  { effects, sun, sky, toLight }: Daylight,
  { shadow }: Quality,
): void {
  const direct = sun.intensity * Math.max(0, toLight.y);
  const share = effects.leafShade ? (LEAF_SHADE * direct) / (direct + sky.intensity) : 0;
  const isReal = effects.shadow && (shadow === 'city' || shadow === 'cascade');
  const [from, to] = isReal ? REAL_SHADE_M[shadow] : [-2, -1];
  uShade.value.set(from, to, share);
}
