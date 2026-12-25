import { MAX_HOLD, MAX_TONE } from '../../world/roadTraits';
import { SURFACE_TILE_M, type SurfaceLayer } from '../textures/surfacePixels';

/** Cara tiap titik kota digambar. Yang punya tekstur diberi nomor sesuai urutan lapisannya. */
export const LOOK = {
  plain: 0,
  wall: 1,
  asphalt: 2,
  concrete: 3,
  paving: 4,
  tiles: 5,
  patterned: 6,
  kerb: 7,
  marking: 8,
  grass: 9,
} as const;

const sampleOf = (layer: SurfaceLayer, at: string) => {
  const tile = SURFACE_TILE_M[layer].toFixed(1);
  const n = Object.keys(SURFACE_TILE_M).indexOf(layer).toFixed(1);
  return `textureGrad(uSurfaces, vec3(${at}.at / ${tile}, ${n}), ${at}.dx / ${tile}, ${at}.dy / ${tile})`;
};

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
  city.bump = (texel.gb - 0.5) * strength;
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

void paintPaving(inout CitySurface city, vec2 place, Spot way) {
  vec4 brick = ${sampleOf('paving', 'way')};
  float damp = softNoise(place * 0.35);
  city.tone *= (0.35 + 1.3 * brick.r) * (0.88 + 0.24 * softNoise(place * 0.09));
  float side = step(0.5, vRoad.x) * smoothstep(vRoad.x * 0.55, vRoad.x, abs(way.at.x));
  city.tone = mix(city.tone, vec3(0.09, 0.115, 0.055), 0.45 * side * smoothstep(0.45, 0.8, damp));
  city.gloss = 0.2;
  dent(city, brick, 0.8);
}

// Ubin trotoar, dengan jalur pemandu kuning di jalan yang lebar.
void paintTiles(inout CitySurface city, vec2 place, Spot way, vec4 tile, vec2 blur) {
  float stain = softNoise(place * 0.4 + 9.0);
  float guide = step(2.5, vRoad.y) * insideBox(vec2(way.at.x, 0.5), vec2(0.6, 0.0), vec2(0.9, 1.0), vec2(blur.x, 0.01));
  city.tone = mix(city.tone, vec3(0.65, 0.36, 0.045), guide * 0.85);
  city.tone *= (0.4 + 1.2 * tile.r) * (0.82 + 0.3 * stain);
  dent(city, tile, 0.6);
}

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

// Rumput pusat kota: menguning, gundul di beberapa tempat, dan berbutir di dekat kamera.
void paintGrass(inout CitySurface city, Spot place) {
  Spot near = turned(place, 1.7);
  vec4 fine = ${sampleOf('asphalt', 'near')};
  float broad = softNoise(place.at * 0.06);
  float clump = softNoise(place.at * 0.5 + 7.0);
  float sharp = 1.0 - smoothstep(0.1, 0.6, max(length(place.dx), length(place.dy)));
  float tuft = mix(0.5, softNoise(place.at * 3.1 + 23.0), sharp);
  float bare = smoothstep(0.5, 0.78, 0.55 * broad + 0.35 * clump + 0.2 * tuft);
  vec3 blades = city.tone * mix(vec3(0.5, 0.42, 0.42), vec3(0.95, 0.66, 0.6), 0.55 * tuft + 0.45 * broad);
  city.tone = mix(blades, vec3(0.21, 0.165, 0.11), 0.7 * bare) * (0.5 + fine.r);
  dent(city, fine, 0.9);
}

void paintGround(inout CitySurface city, float look, Spot place, Spot way, float height) {
  vec2 blur = abs(way.dx) + abs(way.dy);
  if (look < ${LOOK.asphalt}.5) paintAsphalt(city, place, way.at, blur);
  else if (look < ${LOOK.concrete}.5) paintConcrete(city, place, way.at, blur);
  else if (look < ${LOOK.paving}.5) paintPaving(city, place.at, way);
  else if (look < ${LOOK.tiles}.5) paintTiles(city, place.at, way, ${sampleOf('tiles', 'way')}, blur);
  else if (look < ${LOOK.patterned}.5) paintTiles(city, place.at, way, ${sampleOf('patterned', 'way')}, blur);
  else if (look < ${LOOK.kerb}.5) paintKerb(city, way, height, blur);
  else if (look < ${LOOK.marking}.5) paintMarking(city, place);
  else paintGrass(city, place);
}
`;
