import { GANG_STYLE, MAX_HOLD, MAX_TONE } from '../../world/roadTraits';
import { HOLE_HEAD } from './holeShader';
import { LOOK, sampleOf } from './looks';
import { WALK_HEAD } from './walkShader';
import { YARD_HEAD } from './yardShader';

/** Membuka `packTraits`: setengah lebar, jumlah lajur, usia, dan kekuatan ciri jalan. */
export const UNPACK_TRAITS = /* glsl */ `
vRoad = vec4(
  mod(detail.w, 128.0) * 0.1,
  mod(floor(detail.w / 128.0), 8.0),
  mod(floor(detail.w / 1024.0), 8.0) / ${MAX_TONE}.0,
  floor(detail.w / 8192.0) / ${MAX_HOLD}.0
);
`;

export const ROAD_HEAD = /* glsl */ `
uniform sampler2DArray uSurfaces;
varying vec4 vRoad;

// Letak di permukaan beserta perubahannya antar piksel, dihitung sebelum percabangan.
struct Spot {
  vec2 at;
  vec2 dx;
  vec2 dy;
};

Spot turned(Spot spot, float scale) {
  mat2 turn = mat2(0.8, -0.6, 0.6, 0.8) * scale;
  return Spot(turn * spot.at, turn * spot.dx, turn * spot.dy);
}

// Garis yang menipis dari jauh, bukan berkedip.
float seam(float away, float width, float blur) {
  return (1.0 - smoothstep(width * 0.5, width * 0.5 + blur, away)) * width / (width + blur);
}

float toNearest(float value, float every) {
  return abs(fract(value / every + 0.5) - 0.5) * every;
}

void dent(inout CitySurface city, vec4 texel, float strength) {
  city.bump = vec3(texel.g - 0.5, 0.0, texel.b - 0.5) * strength;
}

// Cakram persimpangan tidak punya lebar, jadi pembaginya dijaga supaya tidak nol.
float halfWidth() {
  return max(vRoad.x, 0.5);
}

// Jalur ban di tiap lajur dan tanah halus di tepi jalan.
float wheelTracks(vec2 way) {
  float laneWidth = 2.0 * halfWidth() / max(vRoad.y, 1.0);
  float inLane = (fract((way.x + halfWidth()) / laneWidth) - 0.5) * laneWidth;
  float track = (abs(inLane) - 0.74) * 2.6;
  return exp(-track * track) * step(0.5, vRoad.y) * vRoad.w;
}

// Galian yang ditutup lagi: kotak searah jalan dengan tepi beraspal hitam.
float patches(vec2 way, vec2 blur) {
  float lanes = max(vRoad.y, 1.0);
  vec2 cells = vec2((way.x + halfWidth()) / (2.0 * halfWidth()) * lanes, way.y / 12.0);
  vec2 soft = vec2(blur.x * lanes / (2.0 * halfWidth()), blur.y / 12.0) + 0.0005;
  vec2 id = floor(cells) + floor(vRoad.z * 7.0 + 0.5) * 31.0 + lanes * 7.0;
  float chance = hash21(id);
  vec2 low = vec2(0.08 + 0.3 * hash21(id + 3.0), 0.08 + 0.4 * hash21(id + 5.0));
  vec2 high = low + vec2(0.3 + 0.28 * hash21(id + 7.0), 0.1 + 0.36 * hash21(id + 11.0));
  vec2 rim = vec2(0.012, 0.004);
  float inner = insideBox(fract(cells), low, high, soft);
  float outer = insideBox(fract(cells), low - rim, high + rim, soft);
  float shade = mix(-0.2, 0.1, step(0.62, hash21(id + 13.0)));
  return step(chance, 0.06 + 0.16 * vRoad.z) * vRoad.w * (inner * shade - (outer - inner) * 0.3);
}

float oilDrops(vec2 place) {
  vec2 cell = floor(place / 5.0);
  vec2 spot = vec2(hash21(cell), hash21(cell + 17.0)) * 3.6 + 0.7;
  float size = 0.15 + 0.4 * hash21(cell + 5.0);
  return step(0.82, hash21(cell + 9.0)) * (1.0 - smoothstep(size * 0.3, size, distance(place - cell * 5.0, spot)));
}

void paintAsphalt(inout CitySurface city, Spot place, vec2 way, vec2 blur) {
  vec4 fine = ${sampleOf('asphalt', 'place')};
  Spot far = turned(place, 0.23);
  Spot broken = turned(place, 1.0);
  float wear = softNoise(place.at * 0.07);
  float blotch = softNoise(place.at * 0.6 + 41.0);
  float shade = 1.0 + 0.2 * wear + 0.08 * (blotch - 0.5);
  shade += 0.7 * (fine.r - 0.5) + 0.5 * (${sampleOf('asphalt', 'far')}.r - 0.5);
  shade *= 1.0 + 0.42 * vRoad.w * (vRoad.z - 0.45);
  shade *= 1.0 - 0.19 * wheelTracks(way) * (0.4 + blotch);
  shade *= 1.0 + patches(way, blur);
  float aged = smoothstep(0.38, 0.7, softNoise(place.at * 0.05 + 13.0)) * (0.55 + 0.45 * vRoad.z);
  shade *= 1.0 - 0.6 * aged * ${sampleOf('cracks', 'broken')}.r;
  shade *= 1.0 - 0.34 * oilDrops(place.at) * (1.0 - smoothstep(0.1, 0.5, blur.x));
  float rim = vRoad.w * step(0.5, vRoad.x) * smoothstep(vRoad.x - 1.0, vRoad.x, abs(way.x));
  shade *= 1.0 - 0.16 * vRoad.w * smoothstep(vRoad.x - 0.22, vRoad.x, abs(way.x));
  city.tone *= shade * mix(vec3(1.04, 1.0, 0.92), vec3(1.1, 1.0, 0.84), vRoad.z * vRoad.w);
  city.tone = mix(city.tone, vec3(0.2, 0.165, 0.12), 0.22 * rim * (0.4 + blotch));
  city.gloss = 0.5 + 0.4 * wear;
  dent(city, fine, 0.5);
}

// Gang Peneleh: tutup got beton berderet di tengah, paving kelabu di kiri kanannya, lumut di sela.
void paintDrainLane(inout CitySurface city, Spot place, Spot way, vec2 blur) {
  vec4 brick = ${sampleOf('paving', 'way')};
  vec4 fine = ${sampleOf('concrete', 'place')};
  float across = abs(way.at.x);
  float isSlab = 1.0 - smoothstep(0.46, 0.46 + blur.x, across);
  float cover = hash21(vec2(floor(way.at.y / 1.15), 3.0));
  float joint = max(seam(toNearest(way.at.y, 1.15), 0.045, blur.y), seam(across - 0.46, 0.05, blur.x));
  float damp = softNoise(place.at * 0.6) * 0.6 + softNoise(place.at * 2.6) * 0.4;
  vec3 slab = city.tone * (0.72 + 0.4 * cover) * (0.5 + fine.r);
  vec3 paver = city.tone * vec3(0.8, 0.78, 0.76) * (0.35 + 1.3 * brick.r);
  city.tone = mix(paver, slab, isSlab) * (1.0 - 0.65 * joint);
  float edge = smoothstep(vRoad.x * 0.6, vRoad.x, across);
  city.tone = mix(city.tone, vec3(0.055, 0.066, 0.036), 0.7 * smoothstep(0.5, 0.8, damp + 0.25 * edge));
  city.gloss = 0.25;
  dent(city, mix(brick, fine, isSlab), 0.7);
}

void paintConcrete(inout CitySurface city, Spot place, vec2 way, vec2 blur) {
  vec4 fine = ${sampleOf('concrete', 'place')};
  float slab = hash21(floor(vec2(way.x / 30.0, way.y / 5.0)) + 3.0);
  float joint = max(seam(toNearest(way.y, 5.0), 0.025, blur.y), seam(abs(way.x), 0.02, blur.x));
  float wear = softNoise(place.at * 0.11);
  float shade = 0.86 + 0.24 * wear + (fine.r - 0.5) + 0.1 * vRoad.w * (slab - 0.5);
  city.tone *= shade * (1.0 - 0.6 * joint * step(0.5, vRoad.x)) * (1.0 - 0.1 * wheelTracks(way));
  city.gloss = 0.35;
  dent(city, fine, 0.4);
}

// Maspati: tiap paving dicat merah muda, toska, atau putih, lalu aus oleh ban dan kaki.
void paintGang(inout CitySurface city, vec2 way, vec2 blur) {
  float style = floor(vRoad.z * ${MAX_TONE}.0 + 0.5);
  if (style == ${GANG_STYLE.laced}.0) {
    float lace = max(seam(toNearest(way.x, 1.1), 0.2, blur.x), seam(toNearest(way.y, 1.5), 0.2, blur.y));
    city.tone *= 1.0 - 0.45 * lace;
  }
  if (style != ${GANG_STYLE.painted}.0) return;
  vec2 cell = floor(way / 0.4);
  float pick = hash21(cell + 5.0);
  vec3 coat = pick < 0.36 ? vec3(0.4, 0.13, 0.16) : pick < 0.72 ? vec3(0.17, 0.33, 0.37) : vec3(0.52, 0.5, 0.45);
  float far = smoothstep(0.12, 0.5, max(blur.x, blur.y));
  coat = mix(coat, vec3(0.33, 0.29, 0.31), far);
  float worn = smoothstep(0.35, 0.75, softNoise(way * 1.7) * 0.6 + 0.5 * hash21(cell + 31.0));
  city.tone = mix(coat, city.tone, 0.2 + 0.5 * worn);
}

void paintPaving(inout CitySurface city, vec2 place, Spot way) {
  vec4 brick = ${sampleOf('paving', 'way')};
  float damp = softNoise(place * 0.35);
  paintGang(city, way.at, abs(way.dx) + abs(way.dy));
  city.tone *= (0.35 + 1.3 * brick.r) * (0.88 + 0.24 * softNoise(place * 0.09));
  float side = step(0.5, vRoad.x) * smoothstep(vRoad.x * 0.55, vRoad.x, abs(way.at.x));
  city.tone = mix(city.tone, vec3(0.09, 0.115, 0.055), 0.45 * side * smoothstep(0.45, 0.8, damp));
  city.gloss = 0.2;
  dent(city, brick, 0.8);
}

${WALK_HEAD}
// Cat selang-seling 50 cm. Dari jauh melebur jadi abu-abu.
void paintKerb(inout CitySurface city, Spot way, float height, vec2 blur) {
  Spot face = Spot(vec2(way.at.y, way.at.x + height), way.dx.yx, way.dy.yx);
  vec4 coat = ${sampleOf('kerb', 'face')};
  float soft = max(blur.y, 0.004);
  float black = smoothstep(-soft, soft, toNearest(way.at.y, 1.0) - 0.25);
  vec3 bare = vec3(0.33, 0.31, 0.28);
  vec3 painted = mix(city.tone, vec3(0.018, 0.02, 0.023), black);
  city.tone = mix(city.tone, mix(bare, painted, coat.a), step(0.5, vRoad.y));
  city.tone *= (0.45 + 1.1 * coat.r) * mix(0.72, 1.0, smoothstep(-0.01, 0.07, height));
}

// Marka yang aus di jalur ban, sampai aspalnya mengintip.
void paintMarking(inout CitySurface city, Spot place) {
  vec4 fine = ${sampleOf('asphalt', 'place')};
  float worn = smoothstep(0.45, 0.85, softNoise(place.at * 0.8) * 0.7 + (1.0 - fine.r) * 0.5);
  city.tone = mix(city.tone * (0.62 + 0.4 * fine.r), vec3(0.09, 0.09, 0.092), 0.6 * worn);
  city.gloss = 0.35;
}

${YARD_HEAD}
${HOLE_HEAD}
void paintGround(inout CitySurface city, float look, Spot place, Spot way, float height) {
  vec2 blur = abs(way.dx) + abs(way.dy);
  if (look < ${LOOK.asphalt}.5) paintAsphalt(city, place, way.at, blur);
  else if (look < ${LOOK.concrete}.5) {
    if (vRoad.x > 0.5 && vRoad.x < 1.3) paintDrainLane(city, place, way, blur);
    else paintConcrete(city, place, way.at, blur);
  }
  else if (look < ${LOOK.paving}.5) paintPaving(city, place.at, way);
  else if (look < ${LOOK.tiles}.5) paintTiles(city, place.at, way, ${sampleOf('tiles', 'way')}, blur);
  else if (look < ${LOOK.patterned}.5) paintSlabs(city, place.at, way, ${sampleOf('patterned', 'way')}, blur);
  else if (look < ${LOOK.kerb}.5) paintKerb(city, way, height, blur);
  else if (look < ${LOOK.marking}.5) paintMarking(city, place);
  else if (look < ${LOOK.grass}.5) paintGrass(city, place);
  else if (look < ${LOOK.yard}.5) paintYard(city, place);
  else paintHole(city, place, way.at);
}
`;
