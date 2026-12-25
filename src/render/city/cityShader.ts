import { LATERAL_ZERO } from '../../world/roadTraits';
import { ATLAS } from '../../world/signArt';
import { SIGN_HEAD } from '../signs/signShader';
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

export const FRAGMENT_HEAD = /* glsl */ `
uniform float uGrounding;
uniform float uAsphalt;
uniform float uSheen;
uniform float uLamps;
uniform vec3 uSkyTop;
uniform vec3 uSkyBottom;
uniform vec3 uLight;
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

float insideBox(vec2 f, vec2 low, vec2 high, vec2 blur) {
  vec2 edge = smoothstep(low - blur, low + blur, f) * (1.0 - smoothstep(high - blur, high + blur, f));
  return edge.x * edge.y;
}

${ROAD_HEAD}
${WALL_HEAD}
${SIGN_HEAD}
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
CitySurface city = CitySurface(vTone, vec3(0.0), 0.0, 0.0, vec3(0.0));
vec3 placeDx = dFdx(vPlace);
vec3 placeDy = dFdy(vPlace);
bool isBuilt = vDetail.w > ${LOOK.grass}.5 && vDetail.w < ${LOOK.metal}.5;
isBuilt = isBuilt || (vDetail.w > 0.5 && vDetail.w < ${LOOK.wall}.5);
if (vDetail.w > ${LOOK.yard}.5 && vDetail.w < ${LOOK.sign}.5) {
  paintSign(city, way, vPlace, vDetail.z);
} else if (isBuilt) {
  vec3 outward = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
  paintBuilt(city, vDetail.w, place, placeDx, placeDy, way, outward, floor(vDetail.z + 0.5));
  city.tone *= 1.0 - 0.42 * uGrounding * (1.0 - smoothstep(0.0, 1.5, vPlace.y));
} else if (vDetail.w > 0.5 && uAsphalt > 0.5) {
  paintGround(city, vDetail.w, place, way, vPlace.y);
}
diffuseColor.rgb *= city.tone;
`;

/** Butir permukaan membelokkan cahaya. */
export const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(city.bump, 0.0)).xyz);
`;

// Pantulan memakai warna langit di arah pantul, tanpa menggambar ulang dunia.
export const FRAGMENT_GLOW = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += city.glow;
if (uSheen > 0.5 && city.glass + city.gloss > 0.0) {
  vec3 toEye = normalize(vViewPosition);
  float graze = 1.0 - clamp(dot(normal, toEye), 0.0, 1.0);
  vec3 bounce = (vec4(reflect(-toEye, normal), 0.0) * viewMatrix).xyz;
  vec3 seen = mix(uSkyBottom, uSkyTop, clamp(bounce.y * 1.6, 0.0, 1.0));
  seen += uLight * pow(max(dot(bounce, uToLight), 0.0), 24.0);
  float share = city.glass * (0.1 + 0.6 * pow(graze, 3.0)) + city.gloss * 0.22 * pow(graze, 6.0);
  totalEmissiveRadiance += seen * share;
}
`;
