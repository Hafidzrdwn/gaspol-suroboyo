import { BAMBOO_AT, BAMBOO_BASE_M } from '../../world/monuments';
import { LATERAL_ZERO } from '../../world/roadTraits';
import { ATLAS } from '../../world/signArt';
import { SHINE_HEAD } from '../shine';
import { SIGN_HEAD } from '../signs/signShader';
import { BANK_HEAD } from './bankShader';
import { GLASS_HEAD } from './glassShader';
import { HEAT_HEAD, MIRAGE } from './heatShader';
import { LOOK } from './looks';
import { CELL_SCALE, LOOK_STEP, RANK_STEP } from './packChunk';
import { PALETTE } from './palette';
import { TEXEL_STEP } from './partSheet';
import { ROAD_HEAD, UNPACK_TRAITS } from './roadShader';
import { WALL_HEAD } from './wallShader';

/**
 * Selisih kedalaman antar urutan tumpuk. GPU membulatkan sudut segitiga ke 1/256 piksel, dan di jalan
 * yang dilihat dari ketinggian mata itu menggeser kedalaman sampai 5e-6.
 */
export const DEPTH_PER_RANK = '6e-6';

export const VERTEX_HEAD = /* glsl */ `
attribute vec4 detail;
uniform vec3 uPalette[${PALETTE.length}];
varying vec3 vTone;
varying vec3 vPlace;
varying vec4 vDetail;
varying vec4 vRoad;
`;

export const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
float look = mod(floor(detail.z / ${LOOK_STEP}.0), ${RANK_STEP / LOOK_STEP}.0);
vTone = uPalette[int(mod(detail.z, ${LOOK_STEP}.0))];
vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
if (look > 0.5 && look < 1.5) vDetail = vec4(detail.xy / ${CELL_SCALE}.0, detail.w, look);
else if (look > ${LOOK.yard}.5 && look < ${LOOK.sign}.5) vDetail = vec4(detail.xy / vec2(${ATLAS.width * TEXEL_STEP}.0, ${ATLAS.height * TEXEL_STEP}.0), detail.w * 0.01, look);
else vDetail = vec4((detail.x - ${LATERAL_ZERO}.0) * 0.01, detail.y * 0.01, 0.0, look);
${UNPACK_TRAITS}
`;

/** Permukaan jalan yang saling menindih diurutkan lewat kedalaman, bukan ketinggian. */
export const VERTEX_DEPTH = /* glsl */ `
#include <project_vertex>
gl_Position.z -= floor(detail.z / ${RANK_STEP}.0) * ${DEPTH_PER_RANK} * gl_Position.w;
`;

const [FLOOD_X, FLOOD_Y] = BAMBOO_AT;

export const FRAGMENT_HEAD = /* glsl */ `
#define FLOOD_AT vec2(${FLOOD_X.toFixed(1)}, ${(-FLOOD_Y).toFixed(1)})
#define FLOOD_M ${BAMBOO_BASE_M.toFixed(1)}
uniform float uGrounding;
uniform float uAsphalt;
uniform float uSheen;
uniform float uLamps;
uniform vec3 uToLight;
varying vec3 vTone;
varying vec3 vPlace;
varying vec4 vDetail;

// Diisi saat warna dihitung, dipakai saat pantulan dan pendar ditambahkan.
struct CitySurface {
  vec3 tone;
  vec3 glow;
  float glass;
  float gloss;
  float rough;
  vec3 bump;
};

float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float softNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), f.x),
    mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

// Sorot kuning dari bawah ke batang Bambu Runcing, paling terang di dekat alasnya.
vec3 floodlit(vec3 tone, vec3 outward) {
  float near = 1.0 - smoothstep(FLOOD_M * 0.9, FLOOD_M, distance(vPlace.xz, FLOOD_AT));
  float up = smoothstep(0.2, 1.2, vPlace.y) * (0.4 + 0.75 * exp(-0.09 * vPlace.y));
  // Batang yang saling membelakangi sorot tetap terpisah oleh bayangannya.
  float facing = 0.3 + 0.7 * max(0.0, dot(outward.xz, normalize(vPlace.xz - FLOOD_AT + 1e-3)));
  return tone * vec3(1.0, 0.7, 0.28) * near * up * facing * uLamps * 2.4;
}

float insideBox(vec2 f, vec2 low, vec2 high, vec2 blur) {
  vec2 edge = smoothstep(low - blur, low + blur, f) * (1.0 - smoothstep(high - blur, high + blur, f));
  return edge.x * edge.y;
}

${ROAD_HEAD}
${WALL_HEAD}
${SIGN_HEAD}
${SHINE_HEAD}
${GLASS_HEAD}
${BANK_HEAD}
${HEAT_HEAD}
// Tepi luar peta bayangan memudar, jadi batasnya tidak terlihat bergeser bersama pemain.
float shadowFade(vec4 coord) {
  vec2 fromCenter = abs(coord.xy * 2.0 - 1.0);
  return 1.0 - smoothstep(0.75, 0.97, max(fromCenter.x, fromCenter.y));
}
`;

export const FRAGMENT_COLOR = /* glsl */ `
#include <color_fragment>
Spot place = Spot(vPlace.xz, dFdx(vPlace.xz), dFdy(vPlace.xz));
Spot way = Spot(vDetail.xy, dFdx(vDetail.xy), dFdy(vDetail.xy));
CitySurface city = CitySurface(vTone, vec3(0.0), 0.0, 0.0, 0.65, vec3(0.0));
vec3 placeDx = dFdx(vPlace);
vec3 placeDy = dFdy(vPlace);
bool isBuilt = vDetail.w > ${LOOK.grass}.5 && vDetail.w < ${LOOK.metal}.5;
isBuilt = isBuilt || (vDetail.w > 0.5 && vDetail.w < ${LOOK.wall}.5);
if (vDetail.w > ${LOOK.yard}.5 && vDetail.w < ${LOOK.sign}.5) {
  paintSign(city, way, vPlace, vDetail.z);
} else if (isBuilt) {
  vec3 outward = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
  paintBuilt(city, vDetail.w, place, placeDx, placeDy, way, outward, floor(vDetail.z + 0.5));
  if (vPlace.y < 1.2 && abs(outward.y) < 0.5) city.tone = dustyFoot(city.tone, place.at, vPlace.y);
  city.tone *= 1.0 - 0.42 * uGrounding * (1.0 - smoothstep(0.0, 1.5, vPlace.y));
  if (vPlace.y < -0.2) paintBank(city, outward);
} else if (vDetail.w > 0.5 && uAsphalt > 0.5) {
  paintGround(city, vDetail.w, place, way, vPlace.y);
}
if (uLamps > 0.0) city.glow += floodlit(city.tone, normalize((vec4(vNormal, 0.0) * viewMatrix).xyz));
diffuseColor.rgb *= city.tone;
`;

/** Butir permukaan membelokkan cahaya. */
export const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
#ifndef LITE
normal = normalize(normal + (viewMatrix * vec4(city.bump, 0.0)).xyz);
#endif
`;

// Pantulan memakai warna langit di arah pantul, tanpa menggambar ulang dunia.
export const FRAGMENT_GLOW = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += city.glow;
${MIRAGE}
#ifndef LITE
if (uSheen > 0.5 && city.glass + city.gloss > 0.0) {
  vec3 toEye = normalize(vViewPosition);
  float graze = 1.0 - clamp(dot(normal, toEye), 0.0, 1.0);
  vec3 bounce = (vec4(reflect(-toEye, normal), 0.0) * viewMatrix).xyz;
  if (city.glass > 0.0)
    totalEmissiveRadiance += seenInGlass(bounce) * city.glass * (0.1 + 0.62 * pow(graze, 3.0));
  float sheen = min(city.gloss, 1.0) * (1.0 - city.glass) * 0.2 * pow(graze, 6.0);
  totalEmissiveRadiance += airColor(vec3(bounce.x, max(bounce.y, 0.0), bounce.z)) * sheen;
}
#endif
`;

/** Disisipkan setelah cahaya dihitung, saat `directLight` berisi matahari yang sudah dibayangi. */
export const FRAGMENT_SHINE = /* glsl */ `
#ifndef LITE
if (uShine > 0.5 && city.gloss > 0.0)
  totalEmissiveRadiance += directLight.color * city.gloss * sunSpot(normal, geometryViewDir, city.rough);
#endif
`;
