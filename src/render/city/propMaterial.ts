import { type IUniform, MeshLambertMaterial } from 'three';
import { SHINE_HEAD, type ShineUniforms } from '../shine';
import type { LampUniforms } from './lampGlow';

export interface PropUniforms extends ShineUniforms, LampUniforms {
  uTime: IUniform<number>;
  uSway: IUniform<number>;
}

/** Tiang bengkok di ketinggian ini. Bagian di bawahnya tetap tegak. */
export const KINK_M = 0.4;
/** Lampu yang redup menitipkan sisanya di angka matriks yang terlalu kecil untuk mengubah letaknya. */
export const DIMMED_FLAG = 1e-7;
export const LAMP_LEVEL = '(1.0 - clamp(instanceMatrix[1].w * 1e7, 0.0, 1.0))';

const SWAY = /* glsl */ `
#include <begin_vertex>
vec3 upright = normalize(vec3(instanceMatrix[0].y, instanceMatrix[1].y, instanceMatrix[2].y));
float bent = step(5e-8, instanceMatrix[0].w);
transformed += bent * (upright - vec3(0.0, 1.0, 0.0)) * min(transformed.y - ${KINK_M}, 0.0);
vGlow = traits.y * ${LAMP_LEVEL};
vThin = traits.z;
float gust = uTime * 1.6 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
transformed.xz += traits.x * uSway * vec2(sin(gust) + 0.4 * sin(gust * 2.7), cos(gust * 0.83));
`;
const GLOW = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vGlow * uLamps;
`;
/** Cat dan besi mengilap di tepinya. Daun dan kelopak tidak mengilap, tapi ditembus cahaya. */
const SHINE = /* glsl */ `
#include <lights_fragment_begin>
vec3 bounce = (vec4(reflect(-geometryViewDir, normal), 0.0) * viewMatrix).xyz;
float solid = 1.0 - vThin;
totalEmissiveRadiance += airColor(vec3(bounce.x, max(bounce.y, 0.0), bounce.z)) * solid * 0.3 * rimOf(normal, geometryViewDir);
totalEmissiveRadiance += directLight.color * solid * 0.55 * sunSpot(normal, geometryViewDir, 0.42);
#ifdef SUNLIGHT
reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * mix(directLight.color, SUNLIGHT.color, 0.35)
  * throughLeaf(normal, geometryViewDir, SUNLIGHT.direction) * vThin;
#endif
`;

/** `traits`: jarak goyang (m), terang di malam hari, dan setipis apa lembarnya (0 padat, 1 kelopak). */
export function createPropMaterial(uniforms: PropUniforms): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      attribute vec3 traits;
      uniform float uTime;
      uniform float uSway;
      varying float vGlow;
      varying float vThin;
      ${shader.vertexShader.replace('#include <begin_vertex>', SWAY)}`;
    shader.fragmentShader = `
      uniform float uLamps;
      varying float vGlow;
      varying float vThin;
      ${shader.fragmentShader
        .replace('void main() {', `${SHINE_HEAD}\nvoid main() {`)
        .replace('#include <emissivemap_fragment>', GLOW)
        .replace('#include <lights_fragment_begin>', SHINE)}`;
  };
  return material;
}
