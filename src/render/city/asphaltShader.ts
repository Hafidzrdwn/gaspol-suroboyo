import { LITE_ASPHALT } from './liteShader';
import { sampleOf } from './looks';

/** Aspal dan markanya. Kilapnya mengikuti butir batu, dan jalur ban lebih licin daripada sekitarnya. */
export const ASPHALT_HEAD = /* glsl */ `
// Jalur ban di tiap lajur dan tanah halus di tepi jalan.
float wheelTracks(vec2 way) {
  float laneWidth = 2.0 * halfWidth() / max(vRoad.y, 1.0);
  float inLane = (fract((way.x + halfWidth()) / laneWidth) - 0.5) * laneWidth;
  float track = (abs(inLane) - 0.74) * 2.6;
  return exp(-track * track) * step(0.5, vRoad.y) * vRoad.w;
}

#ifdef LITE
${LITE_ASPHALT}
#else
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
  float track = wheelTracks(way) * (0.4 + blotch);
  shade *= 1.0 - 0.19 * track;
  shade *= 1.0 + patches(way, blur);
  float aged = smoothstep(0.38, 0.7, softNoise(place.at * 0.05 + 13.0)) * (0.55 + 0.45 * vRoad.z);
  shade *= 1.0 - 0.6 * aged * ${sampleOf('cracks', 'broken')}.r;
  float oil = oilDrops(place.at) * (1.0 - smoothstep(0.1, 0.5, blur.x));
  shade *= 1.0 - 0.34 * oil;
  float rim = vRoad.w * step(0.5, vRoad.x) * smoothstep(vRoad.x - 1.0, vRoad.x, abs(way.x));
  shade *= 1.0 - 0.16 * vRoad.w * smoothstep(vRoad.x - 0.22, vRoad.x, abs(way.x));
  city.tone *= shade * mix(vec3(1.04, 1.0, 0.92), vec3(1.1, 1.0, 0.84), vRoad.z * vRoad.w);
  city.tone = mix(city.tone, vec3(0.23, 0.185, 0.13), 0.36 * rim * (0.4 + blotch));
  city.gloss = (0.3 + 0.3 * wear + 0.35 * track + oil) * (0.35 + 1.3 * fine.r) * (1.0 - 0.6 * rim);
  city.rough = 0.62 - 0.1 * track - 0.2 * oil;
  dent(city, fine, 0.5);
}

#endif
// Marka yang aus di jalur ban, sampai aspalnya mengintip.
void paintMarking(inout CitySurface city, Spot place) {
  vec4 fine = ${sampleOf('asphalt', 'place')};
  float worn = smoothstep(0.45, 0.85, softNoise(place.at * 0.8) * 0.7 + (1.0 - fine.r) * 0.5);
  city.tone = mix(city.tone * (0.62 + 0.4 * fine.r), vec3(0.12, 0.12, 0.12), 0.6 * worn);
  city.gloss = 0.5 * (1.0 - 0.5 * worn);
  city.rough = 0.5;
}
`;
