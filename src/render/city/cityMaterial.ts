import {
  type DataArrayTexture,
  type IUniform,
  MeshLambertMaterial,
  ShaderChunk,
  ShaderMaterial,
  type Texture,
  type Vector3,
} from 'three';
import type { ShineUniforms } from '../shine';
import {
  DEPTH_PER_RANK,
  FRAGMENT_COLOR,
  FRAGMENT_GLOW,
  FRAGMENT_HEAD,
  FRAGMENT_NORMAL,
  FRAGMENT_SHINE,
  VERTEX_BODY,
  VERTEX_DEPTH,
  VERTEX_HEAD,
} from './cityShader';
import { RANK_STEP } from './packChunk';
import { PALETTE } from './palette';
import { wallLookUniform } from './wallLooks';

/** Sakelar bernilai 0 atau 1. */
export interface CityUniforms extends ShineUniforms {
  uGrounding: IUniform<number>;
  uAsphalt: IUniform<number>;
  uSheen: IUniform<number>;
  /** Kuatnya jaring cahaya di tanggul dan kolong jembatan. */
  uCaustics: IUniform<number>;
  uLamps: IUniform<number>;
  /** Kuatnya fatamorgana, 0 saat tidak terik. */
  uHeat: IUniform<number>;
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

const DEPTH_ONLY = /* glsl */ `
attribute vec4 detail;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  // Setengah urutan lebih jauh, jadi permukaan yang sama tetap lolos dan yang di bawahnya tidak.
  gl_Position.z -= (floor(detail.z / ${RANK_STEP}.0) - 0.5) * ${DEPTH_PER_RANK} * gl_Position.w;
}
`;

/** Mengisi kedalaman kota lebih dulu, supaya warna mahal hanya dihitung untuk piksel yang terlihat. */
export const createDepthMaterial = () =>
  new ShaderMaterial({
    vertexShader: DEPTH_ONLY,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
    colorWrite: false,
    // Pembulatan dua shader sedikit berbeda. Tanpa ini tanah landai di dekat kamera kadang hilang.
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

/** Dinding dan aspal versi murah. Shader disusun ulang hanya kalau pilihannya berubah. */
export function setLite(material: MeshLambertMaterial, isLite: boolean): void {
  const defines = isLite ? { LITE: '' } : {};
  if ('LITE' in (material.defines ?? {}) === isLite) return;
  material.defines = defines;
  material.needsUpdate = true;
}

/** Satu material untuk seluruh kota: jalan, dinding, atap, tanggul, dan tanah. */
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
