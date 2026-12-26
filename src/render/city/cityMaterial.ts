import {
  type DataArrayTexture,
  type IUniform,
  MeshLambertMaterial,
  ShaderChunk,
  type Texture,
  type Vector3,
} from 'three';
import type { ShineUniforms } from '../shine';
import {
  FRAGMENT_COLOR,
  FRAGMENT_GLOW,
  FRAGMENT_HEAD,
  FRAGMENT_NORMAL,
  FRAGMENT_SHINE,
  VERTEX_BODY,
  VERTEX_DEPTH,
  VERTEX_HEAD,
} from './cityShader';
import { PALETTE } from './palette';
import { wallLookUniform } from './wallLooks';

/** Sakelar bernilai 0 atau 1. */
export interface CityUniforms extends ShineUniforms {
  uGrounding: IUniform<number>;
  uAsphalt: IUniform<number>;
  uSheen: IUniform<number>;
  uLamps: IUniform<number>;
  uToLight: IUniform<Vector3>;
  uSurfaces: IUniform<DataArrayTexture>;
  uSigns: IUniform<Texture>;
  uTime: IUniform<number>;
}

const SHADOW_SHARE = 'directionalLightShadow.shadowIntensity';
const FADED_LIGHTS = ShaderChunk.lights_fragment_begin.replace(
  SHADOW_SHARE,
  `${SHADOW_SHARE} * shadowFade(vDirectionalShadowCoord[ i ])`,
);

/** Satu material untuk seluruh kota: jalan, dinding, atap, air, dan tanah. */
export function createCityMaterial(uniforms: CityUniforms): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uPalette: { value: PALETTE },
      uWallLooks: { value: wallLookUniform() },
    });
    shader.vertexShader = `${VERTEX_HEAD}${shader.vertexShader
      .replace('#include <begin_vertex>', VERTEX_BODY)
      .replace('#include <project_vertex>', VERTEX_DEPTH)}`;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${FRAGMENT_HEAD}\nvoid main() {`)
      .replace('#include <color_fragment>', FRAGMENT_COLOR)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
      .replace('#include <emissivemap_fragment>', FRAGMENT_GLOW)
      .replace('#include <lights_fragment_begin>', `${FADED_LIGHTS}\n${FRAGMENT_SHINE}`);
  };
  return material;
}
