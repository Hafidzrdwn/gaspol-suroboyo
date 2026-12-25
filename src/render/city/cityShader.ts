import { LATERAL_ZERO } from '../../world/roadTraits';
import { CELL_SCALE, LOOK_STEP, RANK_STEP } from './packChunk';
import { PALETTE } from './palette';
import { LOOK, ROAD_HEAD, UNPACK_TRAITS } from './roadShader';

/** Selisih kedalaman antar urutan tumpuk, sekitar empat langkah kedalaman 24 bit. */
const DEPTH_PER_RANK = '5e-7';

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
if (look > 0.5 && look < 1.5) vDetail = vec4(detail.xy / ${CELL_SCALE}.0, detail.w / 65536.0, look);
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
  vec2 bump;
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

// Jendela dari kolom dan lantai. Dari jauh melebur ke warna rata-rata supaya tidak berkedip.
void paintWall(inout CitySurface city, vec2 cells, vec2 blur, float seed) {
  vec2 cell = floor(cells);
  float chance = hash21(cell + floor(seed * 4096.0));
  float mood = hash21(cell + floor(seed * 4096.0) + 71.0);
  bool isGround = cell.y < 0.5;
  vec2 low = isGround ? vec2(0.1, 0.02) : vec2(0.22, 0.3);
  vec2 high = isGround ? vec2(0.9, 0.74) : vec2(0.78, 0.8);
  float isGlass = step(chance, isGround ? 0.45 : 0.86);
  vec3 glass = mix(vec3(0.03, 0.05, 0.065), vec3(0.12, 0.17, 0.2), chance);
  vec3 pane = mix(city.tone * vec3(0.62, 0.6, 0.58), glass, isGlass);
  float sharp = 1.0 - smoothstep(0.3, 0.7, max(blur.x, blur.y));
  float hasWindow = step(0.01, cells.x);
  float mask = insideBox(fract(cells), low, high, blur);
  float isLit = step(mood, 0.4 * uLamps) * isGlass;
  vec3 lamp = mix(vec3(1.0, 0.6, 0.27), vec3(0.72, 0.85, 1.0), step(0.33, mood)) * (0.35 + 0.5 * chance);
  vec3 blended = mix(city.tone, vec3(0.1, 0.13, 0.15), 0.26 * hasWindow);
  city.tone = mix(blended, mix(city.tone, pane, mask), sharp);
  city.glow = mix(vec3(0.07, 0.047, 0.026) * hasWindow * uLamps, lamp * isLit * mask, sharp);
  city.glass = mix(0.24 * hasWindow, isGlass * mask, sharp);
}

${ROAD_HEAD}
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
CitySurface city = CitySurface(vTone, vec3(0.0), 0.0, 0.0, vec2(0.0));
if (vDetail.w > ${LOOK.wall}.5) {
  if (uAsphalt > 0.5) paintGround(city, vDetail.w, place, way, vPlace.y);
} else if (vDetail.w > 0.5) {
  paintWall(city, vDetail.xy, abs(way.dx) + abs(way.dy), vDetail.z);
  city.tone *= 1.0 - 0.42 * uGrounding * (1.0 - smoothstep(0.0, 1.5, vPlace.y));
}
diffuseColor.rgb *= city.tone;
`;

/** Butir permukaan membelokkan cahaya. Hanya untuk bidang datar. */
export const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(city.bump.x, 0.0, city.bump.y, 0.0)).xyz);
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
