import { CELL_SCALE, LATERAL_ZERO } from './packChunk';
import { PALETTE } from './palette';

const KIND = { plain: '0.0', wall: '1.0', road: '2.0' } as const;

export const VERTEX_HEAD = /* glsl */ `
attribute vec4 detail;
uniform vec3 uPalette[${PALETTE.length}];
varying vec3 vTone;
varying vec3 vPlace;
varying vec4 vDetail;
`;

export const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vTone = uPalette[int(detail.z)];
vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
if (detail.w > 0.5) vDetail = vec4(detail.xy / ${CELL_SCALE}.0, detail.w / 65536.0, ${KIND.wall});
else if (detail.z < 0.5 && detail.y > 0.5)
  vDetail = vec4((detail.x - ${LATERAL_ZERO}.0) * 0.01, detail.y * 0.01, 0.0, ${KIND.road});
else vDetail = vec4(0.0, 0.0, 0.0, detail.z < 0.5 ? ${KIND.road} : ${KIND.plain});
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

// Tambalan, jalur ban, noda oli, dan butiran.
void paintAsphalt(inout CitySurface city, vec2 place, vec2 lane, float distanceToEye) {
  float near = 1.0 - smoothstep(25.0, 90.0, distanceToEye);
  float wear = softNoise(place * 0.07);
  float shade = 0.92 + 0.16 * wear;
  shade *= 1.0 - 0.13 * smoothstep(0.7, 0.73, softNoise(place * 0.19 + 41.0));
  if (lane.y > 1.5) {
    float lanes = max(1.0, floor(lane.y / 1.6 + 0.5));
    float inLane = (fract((lane.x + lane.y) / (2.0 * lane.y) * lanes) - 0.5) * (2.0 * lane.y / lanes);
    float track = exp(-pow((abs(inLane) - 0.72) * 4.2, 2.0));
    shade *= 1.0 - 0.09 * track * near * (0.5 + softNoise(place * 0.31));
  }
  vec2 spotCell = floor(place / 5.0);
  vec2 spot = vec2(hash21(spotCell), hash21(spotCell + 17.0)) * 3.6 + 0.7;
  float size = 0.15 + 0.4 * hash21(spotCell + 5.0);
  float oil = step(0.82, hash21(spotCell + 9.0));
  shade *= 1.0 - 0.3 * oil * near * (1.0 - smoothstep(size * 0.4, size, distance(place - spotCell * 5.0, spot)));
  shade *= 1.0 + 0.16 * (hash21(floor(place * 22.0)) - 0.5) * (1.0 - smoothstep(6.0, 28.0, distanceToEye));
  city.tone *= shade;
  city.gloss = 0.6 + 0.4 * wear;
}

// Tepi luar peta bayangan memudar, jadi batasnya tidak terlihat bergeser bersama pemain.
float shadowFade(vec4 coord) {
  vec2 fromCenter = abs(coord.xy * 2.0 - 1.0);
  return 1.0 - smoothstep(0.75, 0.97, max(fromCenter.x, fromCenter.y));
}
`;

export const FRAGMENT_COLOR = /* glsl */ `
#include <color_fragment>
vec2 cellBlur = fwidth(vDetail.xy);
CitySurface city = CitySurface(vTone, vec3(0.0), 0.0, 0.0);
if (vDetail.w > 1.5) {
  city.gloss = 0.8;
  if (uAsphalt > 0.5) paintAsphalt(city, vPlace.xz, vDetail.xy, length(vViewPosition));
} else if (vDetail.w > 0.5) {
  paintWall(city, vDetail.xy, cellBlur, vDetail.z);
  city.tone *= 1.0 - 0.42 * uGrounding * (1.0 - smoothstep(0.0, 1.5, vPlace.y));
}
diffuseColor.rgb *= city.tone;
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
