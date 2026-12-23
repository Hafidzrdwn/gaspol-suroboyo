import { type IUniform, MeshLambertMaterial } from 'three';
import { CELL_SCALE, LATERAL_ZERO } from './packChunk';
import { PALETTE } from './palette';

/** 0 mati, 1 menyala. */
export interface CityUniforms {
  uGrounding: IUniform<number>;
  uAsphalt: IUniform<number>;
}

const KIND = { plain: '0.0', wall: '1.0', road: '2.0' } as const;

const VERTEX_HEAD = /* glsl */ `
attribute vec4 detail;
uniform vec3 uPalette[${PALETTE.length}];
varying vec3 vTone;
varying vec3 vPlace;
varying vec4 vDetail;
`;

const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vTone = uPalette[int(detail.z)];
vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
if (detail.w > 0.5) vDetail = vec4(detail.xy / ${CELL_SCALE}.0, detail.w / 65536.0, ${KIND.wall});
else if (detail.z < 0.5 && detail.y > 0.5)
  vDetail = vec4((detail.x - ${LATERAL_ZERO}.0) * 0.01, detail.y * 0.01, 0.0, ${KIND.road});
else vDetail = vec4(0.0, 0.0, 0.0, detail.z < 0.5 ? ${KIND.road} : ${KIND.plain});
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uGrounding;
uniform float uAsphalt;
varying vec3 vTone;
varying vec3 vPlace;
varying vec4 vDetail;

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
vec3 wallTone(vec3 tone, vec2 cells, vec2 blur, float seed) {
  vec2 cell = floor(cells);
  float chance = hash21(cell + floor(seed * 4096.0));
  bool isGround = cell.y < 0.5;
  vec2 low = isGround ? vec2(0.1, 0.02) : vec2(0.22, 0.3);
  vec2 high = isGround ? vec2(0.9, 0.74) : vec2(0.78, 0.8);
  vec3 glass = mix(vec3(0.03, 0.05, 0.065), vec3(0.12, 0.17, 0.2), chance);
  vec3 shutter = tone * vec3(0.62, 0.6, 0.58);
  vec3 pane = chance > (isGround ? 0.45 : 0.86) ? shutter : glass;
  float sharp = 1.0 - smoothstep(0.3, 0.7, max(blur.x, blur.y));
  float hasWindow = step(0.01, cells.x);
  vec3 blended = mix(tone, vec3(0.1, 0.13, 0.15), 0.26 * hasWindow);
  return mix(blended, mix(tone, pane, insideBox(fract(cells), low, high, blur)), sharp);
}

// Tambalan, jalur ban, noda oli, dan butiran.
vec3 asphaltTone(vec3 tone, vec2 place, vec2 lane, float distanceToEye) {
  float near = 1.0 - smoothstep(25.0, 90.0, distanceToEye);
  float shade = 0.92 + 0.16 * softNoise(place * 0.07);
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
  return tone * shade;
}
`;

const FRAGMENT_BODY = /* glsl */ `
#include <color_fragment>
vec2 cellBlur = fwidth(vDetail.xy);
vec3 cityTone = vTone;
if (vDetail.w > 1.5) {
  if (uAsphalt > 0.5) cityTone = asphaltTone(cityTone, vPlace.xz, vDetail.xy, length(vViewPosition));
} else if (vDetail.w > 0.5) {
  cityTone = wallTone(cityTone, vDetail.xy, cellBlur, vDetail.z);
  cityTone *= 1.0 - 0.42 * uGrounding * (1.0 - smoothstep(0.0, 1.5, vPlace.y));
}
diffuseColor.rgb *= cityTone;
`;

/** Satu material untuk seluruh kota: jalan, dinding, atap, air, dan tanah. */
export function createCityMaterial(uniforms: CityUniforms): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uPalette: { value: PALETTE } });
    shader.vertexShader = `${VERTEX_HEAD}${shader.vertexShader.replace('#include <begin_vertex>', VERTEX_BODY)}`;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${FRAGMENT_HEAD}\nvoid main() {`)
      .replace('#include <color_fragment>', FRAGMENT_BODY);
  };
  return material;
}
