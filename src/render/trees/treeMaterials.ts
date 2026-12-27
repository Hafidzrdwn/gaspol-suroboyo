import {
  type DataTexture,
  DoubleSide,
  type IUniform,
  MeshLambertMaterial,
  type Vector2,
  type Vector3,
} from 'three';
import { SHINE_HEAD, type ShineUniforms } from '../shine';
import { FLAT_CELL_PX, FLAT_COLUMNS, SIDE_VIEWS, VIEWS } from './flattenTree';
import { LEAF_CUTOFF } from './growTrees';

export interface TreeUniforms extends ShineUniforms {
  uTime: IUniform<number>;
  uSway: IUniform<number>;
  uEye: IUniform<Vector3>;
  uToLight: IUniform<Vector3>;
  /** Jarak model penuh dan model sederhana berakhir. */
  uTreeFar: IUniform<Vector2>;
  /** Bayangan daun palsu: jarak mulai terlihat, jarak utuh, dan kepekatannya. */
  uShade: IUniform<Vector3>;
}

export interface FlatUniforms {
  /** Separuh lebar dan tinggi bingkai tiap bentuk, dalam meter. */
  uFrames: IUniform<Vector2[]>;
}

const FADE_FROM = '0.85';
/** Selama peralihan, dua model bergantian piksel, jadi tidak pernah meloncat atau tembus. */
const DITHER = /* glsl */ `
float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (grain >= vShown.x || grain < vShown.y) discard;
`;
/** Daun meneruskan sebagian cahaya matahari dari belakang. */
const SEE_THROUGH = /* glsl */ `
#include <lights_fragment_begin>
#ifdef SUNLIGHT
reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * SUNLIGHT.color
  * throughLeaf(normal, geometryViewDir, SUNLIGHT.direction) * vLeaf;
#endif
`;
/** Debu jalan menempel di daun, paling tebal di tajuk bawah yang dekat kendaraan. */
const DUSTY_LEAF = /* glsl */ `
#include <color_fragment>
float leafDust = vLeaf * (0.05 + 0.2 * smoothstep(5.0, 0.6, cameraPosition.y + vAirRay.y));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.215, 0.15) * (0.35 + 2.4 * diffuseColor.g), leafDust);
`;
const SHARED_VARYINGS = /* glsl */ `
varying vec2 vShown;
varying float vLeaf;
`;

const SWAY = /* glsl */ `
#include <begin_vertex>
float gust = uTime * 1.6 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
transformed.xz += traits.x * uSway * vec2(sin(gust) + 0.4 * sin(gust * 2.7 + position.x), cos(gust * 0.83 + position.z));
float away = distance(instanceMatrix[3].xyz, uEye);
float fullGone = smoothstep(uTreeFar.x * ${FADE_FROM}, uTreeFar.x, away);
float simpleGone = smoothstep(uTreeFar.y * ${FADE_FROM}, uTreeFar.y, away);
vLeaf = traits.y;
`;

/** Model tiga dimensi. Rona per pohon hanya mengenai daunnya. */
export function createTreeMaterial(
  uniforms: TreeUniforms,
  map: DataTexture,
  detail: 'full' | 'simple',
): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    map,
    alphaTest: LEAF_CUTOFF,
    side: DoubleSide,
    vertexColors: true,
  });
  const shown = detail === 'full' ? 'vec2(1.0, fullGone)' : 'vec2(fullGone, simpleGone)';
  material.customProgramCacheKey = () => `tree-${detail}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      attribute vec2 traits;
      uniform float uTime;
      uniform float uSway;
      uniform vec3 uEye;
      uniform vec2 uTreeFar;
      ${SHARED_VARYINGS}
      ${shader.vertexShader
        .replace(
          '#include <color_vertex>',
          '#include <color_vertex>\nvColor.rgb = mix(color, vColor.rgb, traits.y);',
        )
        .replace('#include <begin_vertex>', `${SWAY}\nvShown = ${shown};`)}`;
    // Lembar daun memakai arah tajuknya, jadi sisi belakangnya tidak dibalik.
    shader.fragmentShader = `${SHARED_VARYINGS}${shader.fragmentShader
      .replace('void main() {', `${SHINE_HEAD}\nvoid main() {`)
      .replace('#include <alphatest_fragment>', `${DITHER}\n#include <alphatest_fragment>`)
      .replace('#include <color_fragment>', DUSTY_LEAF)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(vNormal);')
      .replace('#include <lights_fragment_begin>', SEE_THROUGH)}`;
  };
  return material;
}

/** `place`: x dan z dunia, arah, skala. `look`: rona daun dan nomor bentuk. */
export const FLAT_HEAD = /* glsl */ `
attribute vec4 place;
attribute vec4 look;
uniform vec3 uEye;
uniform vec2 uTreeFar;
`;
export const cellUv = (view: string, spot: string, rows: number) => `
float cell = look.w * ${VIEWS}.0 + ${view};
vec2 corner = vec2(mod(cell, ${FLAT_COLUMNS}.0), floor(cell / ${FLAT_COLUMNS}.0));
vec2 cellSpot = (corner + clamp(${spot}, ${(1 / FLAT_CELL_PX).toFixed(4)}, ${(1 - 1 / FLAT_CELL_PX).toFixed(4)}))
  / vec2(${FLAT_COLUMNS}.0, ${rows}.0);
`;

const FLAT_FACING = (rows: number) => /* glsl */ `
vec3 root = vec3(place.x, 0.0, place.y);
vec2 toEye = normalize(uEye.xz - place.xy + 1e-4);
vec2 turned = vec2(
  cos(place.z) * toEye.x - sin(place.z) * toEye.y,
  sin(place.z) * toEye.x + cos(place.z) * toEye.y
);
float view = mod(floor(atan(turned.y, turned.x) / 1.5707963 + 0.5), ${SIDE_VIEWS}.0);
vec3 right = vec3(toEye.y, 0.0, -toEye.x);
vec3 objectNormal = normalize(
  vec3(toEye.x, 0.0, toEye.y) * 0.5 + right * position.x * 0.8 + vec3(0.0, position.y * 1.5 - 0.5, 0.0)
);
${cellUv('view', 'vec2(position.x * 0.5 + 0.5, position.y)', rows)}
vMapUv = cellSpot;
`;
const FLAT_BODY = /* glsl */ `
float come = smoothstep(uTreeFar.y * ${FADE_FROM}, uTreeFar.y, distance(root, uEye));
vec2 frame = uFrames[int(look.w)] * place.w * step(1e-4, come);
vec3 transformed = root + right * position.x * frame.x + vec3(0.0, position.y * frame.y, 0.0);
vShown = vec2(come, 0.0);
vLeaf = 1.0;
vTint = look.rgb;
`;

/** Gambar datar yang selalu menghadap pemain, dari empat sisi model penuhnya. */
export function createFlatMaterial(
  uniforms: TreeUniforms & FlatUniforms,
  map: DataTexture,
): MeshLambertMaterial {
  const rows = map.image.height / FLAT_CELL_PX;
  const material = new MeshLambertMaterial({ map, alphaTest: LEAF_CUTOFF });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      ${FLAT_HEAD}
      uniform vec2 uFrames[${uniforms.uFrames.value.length}];
      varying vec3 vTint;
      ${SHARED_VARYINGS}
      ${shader.vertexShader
        .replace('#include <beginnormal_vertex>', FLAT_FACING(rows))
        .replace('#include <begin_vertex>', FLAT_BODY)}`;
    shader.fragmentShader = `
      varying vec3 vTint;
      ${SHARED_VARYINGS}
      ${shader.fragmentShader
        .replace('void main() {', `${SHINE_HEAD}\nvoid main() {`)
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTint;')
        .replace('#include <color_fragment>', DUSTY_LEAF)
        .replace('#include <alphatest_fragment>', `${DITHER}\n#include <alphatest_fragment>`)
        .replace('#include <lights_fragment_begin>', SEE_THROUGH)}`;
  };
  return material;
}
