import { sampleOf } from './looks';

/**
 * Versi Rendah: satu contoh tekstur per piksel, tanpa retak, tambalan, isi toko, dan pantulan.
 * Dipilih lewat `#ifdef LITE`, jadi bagian mahalnya tidak ikut disusun sama sekali.
 */
export const LITE_ASPHALT = /* glsl */ `
void paintAsphalt(inout CitySurface city, Spot place, vec2 way, vec2 blur) {
  vec4 fine = ${sampleOf('asphalt', 'place')};
  float wear = softNoise(place.at * 0.07);
  float shade = (1.0 + 0.2 * wear + 0.9 * (fine.r - 0.5)) * (1.0 + 0.42 * vRoad.w * (vRoad.z - 0.45));
  shade *= 1.0 - 0.14 * wheelTracks(way);
  shade *= 1.0 - 0.16 * vRoad.w * smoothstep(vRoad.x - 0.22, vRoad.x, abs(way.x));
  city.tone *= shade * mix(vec3(1.04, 1.0, 0.92), vec3(1.1, 1.0, 0.84), vRoad.z * vRoad.w);
}
`;

export const LITE_YARD = /* glsl */ `
void paintGrass(inout CitySurface city, Spot place) {
  vec4 fine = ${sampleOf('asphalt', 'place')};
  float bare = smoothstep(0.45, 0.75, softNoise(place.at * 0.06) * 0.6 + softNoise(place.at * 0.5 + 7.0) * 0.4);
  city.tone = mix(city.tone * vec3(0.72, 0.54, 0.5), vec3(0.21, 0.165, 0.11), 0.7 * bare) * (0.5 + fine.r);
}

void paintYard(inout CitySurface city, Spot place) {
  vec4 slab = ${sampleOf('concrete', 'place')};
  float stain = softNoise(place.at * 0.13 + 31.0);
  float lot = hash21(floor(turned(place, 1.0).at / 23.0) + 7.0);
  vec3 tone = lot < 0.55 ? vec3(0.3, 0.285, 0.255) : lot < 0.8 ? vec3(0.27, 0.24, 0.215) : vec3(0.29, 0.19, 0.15);
  city.tone = tone * (0.45 + 1.1 * slab.r) * (0.78 + 0.4 * stain);
}
`;

/** Jendela tetap ada, tapi hanya bingkai, kaca, dan lampunya. */
export const LITE_WALL = /* glsl */ `
// Pintu lipat ruko: oranye, biru, hijau, atau abu-abu.
vec3 liteGate(float chance) {
  float pick = fract(chance * 23.0);
  if (pick < 0.5) return vec3(0.46, 0.13, 0.03);
  if (pick < 0.72) return vec3(0.05, 0.15, 0.33);
  return pick < 0.88 ? vec3(0.04, 0.2, 0.13) : vec3(0.36, 0.35, 0.32);
}

void paintWall(inout CitySurface city, Spot way, Face face, vec3 outward, float style) {
  int first = int(mod(style, SIDE_STEP)) * LOOK_VECTORS;
  float side = mod(floor(style / SIDE_STEP), 4.0);
  float seed = floor(style / SEED_STEP + 0.001);
  vec4 shape = uWallLooks[first + 2];
  vec4 glass = uWallLooks[first + 3];
  vec4 extra = uWallLooks[first + 4];
  city.tone *= mix(vec3(0.84, 0.86, 0.88), vec3(1.05, 1.02, 0.96), hash21(vec2(seed, 3.0)));
  paintPlaster(city, face, 0.75 * extra.x);
  if (side < 0.5 || way.at.x + way.dx.x + way.dy.x == 0.0) return;

  vec2 cell = floor(way.at);
  float chance = hash21(cell + seed * 1.37);
  float mood = hash21(cell + seed * 1.37 + 71.0);
  bool isFront = side > 1.5;
  bool isStreet = cell.y < 0.5 && isFront;
  vec4 box = isStreet ? uWallLooks[first + 1] : uWallLooks[first];
  if (cell.y < 0.5 && !isFront) box.y = max(box.y, 0.34);
  float filled = isFront || glass.w > 0.99 ? glass.w : glass.w * 0.62;
  float hasOpening = isStreet ? 1.0 : step(hash21(cell + seed * 2.11 + 19.0), filled);
  vec2 blur = abs(way.dx) + abs(way.dy);
  vec2 metres = vec2(extra.y, FLOOR_M);
  vec2 size = (box.zw - box.xy) * metres;
  vec2 at = (fract(way.at) - box.xy) * metres;
  vec2 fine = blur * metres;
  float edge = insideBox(fract(way.at), box.xy, box.zw, blur) * hasOpening;
  float sharp = 1.0 - smoothstep(0.25, 0.6, max(blur.x, blur.y));

  bool isShop = isStreet && shape.w > 0.5 && shape.w < 2.5;
  bool isStore = isStreet && shape.w > 4.5;
  bool isGate = isShop && chance < 0.44;
  vec3 pane = shape.w > 4.5 && cell.y > 0.5 ? vec3(0.045, 0.06, 0.07) : glass.rgb;
  vec3 fill = pane * (0.7 + 0.6 * chance);
  float frame = 0.0;
  if (isGate) {
    float fold = abs(fract(at.x / 0.13) - 0.5) * 2.0;
    fill = liteGate(chance) * mix(0.5 + 0.65 * fold, 0.82, smoothstep(0.03, 0.12, fine.x));
  } else if (isShop) fill = vec3(0.19, 0.15, 0.1) * (0.45 + 0.55 * at.y / size.y);
  else if (isStore) fill = glass.rgb * 0.75;
  else {
    vec2 sheet = size / shape.xy;
    frame = max(seam(toNearest(at.x, sheet.x), 0.07, fine.x), seam(toNearest(at.y, sheet.y), 0.07, fine.y));
    fill = mix(fill, vec3(0.42, 0.42, 0.4), frame);
  }

  float cover = (box.z - box.x) * (box.w - box.y) * filled;
  city.tone = mix(mix(city.tone, pane + 0.05, 0.7 * cover), mix(city.tone, fill, edge), sharp);
  float isLit = isGate ? 0.0 : step(mood, (isStreet ? 0.75 : 0.4) * uLamps) * (1.0 - frame);
  vec3 lamp = mix(vec3(1.0, 0.6, 0.27), vec3(0.72, 0.85, 1.0), step(0.33, mood)) * (0.35 + 0.5 * chance);
  vec3 lit = isStore ? fill * uLamps : lamp * isLit * (0.45 + 3.0 * fill.g) * 0.8;
  city.glow = mix(vec3(0.13, 0.087, 0.048) * cover * uLamps, lit * edge, sharp);
}
`;
