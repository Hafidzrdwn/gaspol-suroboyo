import { SURFACE_TILE_M, type SurfaceLayer } from '../textures/surfacePixels';

/** Cara tiap titik kota digambar. Yang punya tekstur diberi nomor sesuai urutan lapisannya. */
export const LOOK = {
  plain: 0,
  wall: 1,
  asphalt: 2,
  concrete: 3,
  paving: 4,
  tiles: 5,
  patterned: 6,
  kerb: 7,
  marking: 8,
  grass: 9,
  plaster: 10,
  rooftile: 11,
  metal: 12,
  yard: 13,
  sign: 14,
  hole: 15,
} as const;

export const layerOf = (layer: SurfaceLayer) => Object.keys(SURFACE_TILE_M).indexOf(layer).toFixed(1);

export const sampleOf = (layer: SurfaceLayer, at: string) => {
  const tile = SURFACE_TILE_M[layer].toFixed(1);
  const n = layerOf(layer);
  return `textureGrad(uSurfaces, vec3(${at}.at / ${tile}, ${n}), ${at}.dx / ${tile}, ${at}.dy / ${tile})`;
};
