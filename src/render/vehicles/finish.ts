import { MeshLambertMaterial, type MeshLambertMaterialParameters } from 'three';
import { SHINE_HEAD } from '../shine';
import { skyLook } from '../sky/skyMirror';

interface Surface {
  /** 0 cermin, 1 kapur. */
  rough: number;
  /** Bagian cahaya yang terpantul saat dilihat tegak lurus. Di atas setengah berarti logam. */
  mirror: number;
}

/** Warna tetap, atau cat yang bisa diganti pemain dengan pengali terang. */
export type Finish = string | { paint: number; rough?: number } | (Surface & { color: string });

export interface Coat extends Surface {
  color: string;
  /** 0 untuk warna tetap, selain itu pengali terang cat pemain. */
  shade: number;
}

const SMOOTH = 0.04;
const PLASTIC: Surface = { rough: 0.5, mirror: SMOOTH };
const PAINT: Surface = { rough: 0.12, mirror: 0.05 };

export const metal = (color: string): Finish => ({ color, rough: 0.35, mirror: 0.9 });
/** Karet, kain, dan kulit: tidak memantulkan apa pun dengan jelas. */
export const matte = (color: string, rough = 0.92): Finish => ({ color, rough, mirror: 0.02 });
/** Helm dan layar. */
export const glossy = (color: string): Finish => ({ color, rough: 0.1, mirror: 0.05 });

export function coatOf(finish: Finish): Coat {
  if (typeof finish === 'string') return { color: finish, shade: 0, ...PLASTIC };
  if ('paint' in finish) {
    const { paint: shade, rough = PAINT.rough } = finish;
    return { color: '#ffffff', shade, rough, mirror: PAINT.mirror };
  }
  return { ...finish, shade: 0 };
}

const COLOR = /* glsl */ `
#include <emissivemap_fragment>
vec3 albedo = diffuseColor.rgb;
float isMetal = step(0.5, vCoat.y);
diffuseColor.rgb *= 1.0 - 0.75 * isMetal;
`;
/** Fresnel: sedikit memantul dari depan, hampir seperti cermin dari samping. */
const REFLECTION = /* glsl */ `
#include <lights_fragment_begin>
vec3 bounce = (vec4(reflect(-geometryViewDir, normal), 0.0) * viewMatrix).xyz;
float graze = 1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0);
vec3 facing = mix(vec3(vCoat.y), albedo, isMetal);
vec3 fresnel = facing + max(vec3((1.0 - vCoat.x) * (1.0 - vCoat.x)) - facing, 0.0) * pow(graze, 5.0);
vec3 seen = uHasSky > 0.5
  ? textureLod(uSky, bounce, vCoat.x * 6.0).rgb
  : airColor(vec3(bounce.x, max(bounce.y, 0.0), bounce.z)) * mix(0.3, 1.0, smoothstep(-0.05, 0.05, bounce.y));
totalEmissiveRadiance += seen * fresnel;
totalEmissiveRadiance += directLight.color * mix(vec3(smoothstep(0.015, 0.04, vCoat.y)), albedo * 8.0, isMetal)
  * sunSpot(normal, geometryViewDir, max(vCoat.x, 0.16));
`;

/** Satu bahan untuk seluruh kendaraan. Kilapnya dibaca per titik dari atribut `coat`. */
export function coatMaterial(parameters: MeshLambertMaterialParameters = {}): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, ...parameters });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, skyLook);
    shader.vertexShader = `
      attribute vec2 coat;
      varying vec2 vCoat;
      ${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = coat;')}`;
    shader.fragmentShader = `
      uniform samplerCube uSky;
      uniform float uHasSky;
      varying vec2 vCoat;
      ${shader.fragmentShader
        .replace('void main() {', `${SHINE_HEAD}\nvoid main() {`)
        .replace('#include <emissivemap_fragment>', COLOR)
        .replace('#include <lights_fragment_begin>', REFLECTION)}`;
  };
  return material;
}
