import { FACADE_KINDS, FLOOR_M, SEED_STEP, SIDE_STEP } from '../../world/facades';
import { HOME_HEAD } from './homeShader';
import { LITE_WALL } from './liteShader';
import { sampleOf } from './looks';
import { OPENING_HEAD } from './openingShader';
import { LOOK_VECTORS } from './wallLooks';

/** Dinding, atap, dan ornamen. Jendela dihitung per kotak supaya tetap tajam dari dekat. */
export const WALL_HEAD = /* glsl */ `
#define SIDE_STEP ${SIDE_STEP}.0
#define SEED_STEP ${SEED_STEP}.0
#define LOOK_VECTORS ${LOOK_VECTORS}
#define FLOOR_M ${FLOOR_M.toFixed(1)}
uniform vec4 uWallLooks[${FACADE_KINDS.length * LOOK_VECTORS}];

// Bidang tegak atau miring: mendatar di x, ke atas di y, dalam meter.
struct Face {
  Spot spot;
  vec3 along;
  vec3 up;
};

Face faceAt(Spot place, vec3 dx, vec3 dy, vec3 outward) {
  vec3 along = length(outward.xz) < 0.05 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(outward.z, 0.0, -outward.x));
  vec3 up = cross(outward, along);
  mat3 axes = transpose(mat3(along, up, outward));
  return Face(Spot((axes * vPlace).xy, (axes * dx).xy, (axes * dy).xy), along, up);
}

void bulge(inout CitySurface city, Face face, vec4 texel, float strength) {
  vec2 slope = (texel.gb - 0.5) * strength;
  city.bump = face.along * slope.x + face.up * slope.y;
}

// Kusam di bawah lis dan noda hujan yang mengalir turun.
float rainMarks(vec2 at, float grime) {
  float streak = softNoise(vec2(at.x * 2.1, at.y * 0.16));
  float blotch = softNoise(at * 0.33 + 5.0);
  return 1.0 - grime * (0.34 * smoothstep(0.52, 0.9, streak) + 0.16 * blotch);
}

void paintPlaster(inout CitySurface city, Face face, float grime) {
  vec4 coat = ${sampleOf('plaster', 'face.spot')};
  city.tone *= (0.55 + 0.9 * coat.r) * rainMarks(face.spot.at, grime);
  city.gloss = 0.14 * coat.r;
  bulge(city, face, coat, 0.35);
}

void paintRooftile(inout CitySurface city, Face face) {
  vec4 tile = ${sampleOf('rooftile', 'face.spot')};
  float moss = smoothstep(0.42, 0.8, softNoise(face.spot.at * 0.5) * 0.6 + softNoise(face.spot.at * 2.3) * 0.4);
  // Genteng tua: warnanya berbeda tiap keping, pudar, dan menghitam di lekuknya.
  float piece = hash21(floor(face.spot.at / vec2(0.24, 0.3)));
  float grey = dot(city.tone, vec3(0.3, 0.55, 0.15));
  city.tone = mix(city.tone, vec3(1.35, 1.0, 0.78) * grey, 0.45) * mix(1.0, 0.72 + 0.5 * piece, 1.0 - smoothstep(0.1, 0.5, length(face.spot.dx) + length(face.spot.dy)));
  city.tone = mix(city.tone, vec3(0.06, 0.062, 0.045), 0.62 * moss) * (0.25 + 1.25 * tile.r);
  city.gloss = 0.4 * tile.r * (1.0 - moss);
  city.rough = 0.5;
  bulge(city, face, tile, 1.1);
}

void paintMetal(inout CitySurface city, Face face) {
  vec4 sheet = ${sampleOf('metal', 'face.spot')};
  float rust = smoothstep(0.62, 0.9, softNoise(face.spot.at * 0.7 + 3.0) * 0.7 + (1.0 - sheet.a) * 0.5);
  city.tone = mix(city.tone, vec3(0.17, 0.075, 0.035), 0.7 * rust) * (0.45 + 1.1 * sheet.r);
  city.gloss = 0.9 * (1.0 - rust);
  city.rough = 0.36 + 0.3 * rust;
  bulge(city, face, sheet, 0.7);
}

#ifdef LITE
${LITE_WALL}
#else
${OPENING_HEAD}
${HOME_HEAD}
void paintWall(inout CitySurface city, Spot way, Face face, vec3 outward, float style) {
  int first = int(mod(style, SIDE_STEP)) * LOOK_VECTORS;
  float side = mod(floor(style / SIDE_STEP), 4.0);
  float seed = floor(style / SEED_STEP + 0.001);
  vec4 shape = uWallLooks[first + 2];
  vec4 glass = uWallLooks[first + 3];
  vec4 extra = uWallLooks[first + 4];
  // Toko berkaca terang hanya di lantai dasar. Jendela di atasnya kaca biasa.
  vec3 pane = shape.w > 4.5 && way.at.y > 1.0 ? vec3(0.045, 0.06, 0.07) : glass.rgb;
  float shade = hash21(vec2(seed, 3.0));
  city.tone *= mix(vec3(0.84, 0.86, 0.88), vec3(1.05, 1.02, 0.96), shade);
  vec3 bare = city.tone;
  paintPlaster(city, face, extra.x * (0.5 + 0.5 * hash21(vec2(seed, 5.0))));
  // Usia dinding dan peluang daun jendela berbagi satu angka.
  float aged = floor(extra.w + 0.001);
  float shutters = min(1.0, 2.0 * (extra.w - aged));
  if (aged > 0.5) {
    vec2 grain = abs(face.spot.dx) + abs(face.spot.dy);
    weatherHome(city, face.spot.at, grain, way.at.y * FLOOR_M, seed, step(1.5, aged));
  }
  vec2 cells = way.at;
  if (side < 0.5 || cells.x + way.dx.x + way.dy.x == 0.0) return;

  vec2 cell = floor(cells);
  vec2 f = fract(cells);
  float chance = hash21(cell + seed * 1.37);
  float mood = hash21(cell + seed * 1.37 + 71.0);
  bool isGround = cell.y < 0.5;
  // Masjid berjendela lengkung di semua sisinya.
  bool isFront = side > 1.5 || aged > 1.5;
  float use = isGround && isFront ? shape.w : 0.0;
  bool isStore = use > 4.5;
  bool isDoor = use > 3.5 && !isStore && chance > 0.55;
  vec4 box = isGround && isFront ? uWallLooks[first + 1] : uWallLooks[first];
  if (isDoor) box = vec4(0.32, 0.0, 0.68, 0.72);
  if (isGround && !isFront) box.y = max(box.y, 0.34);
  // Menara berjendela penuh di semua sisi, gedung kecil hanya di sebagian.
  float filled = isFront || glass.w > 0.99 ? glass.w : glass.w * 0.62;
  float hasOpening = isGround && isFront ? 1.0 : step(hash21(cell + seed * 2.11 + 19.0), filled);

  vec2 metres = vec2(extra.y, FLOOR_M);
  vec2 blur = abs(way.dx) + abs(way.dy);
  vec2 size = (box.zw - box.xy) * metres;
  float edge = insideBox(f, box.xy, box.zw, blur) * hasOpening;
  if (aged > 1.5) edge *= archMask(f, box, blur);
  float sharp = 1.0 - smoothstep(0.25, 0.6, max(blur.x, blur.y));

  // Titik di kaca yang terlihat menembus bukaan, jadi kedalamannya bergeser sesuai arah pandang.
  vec3 ray = normalize(vPlace - cameraPosition);
  vec2 slide = vec2(dot(ray, face.along), dot(ray, face.up)) / max(-dot(ray, outward), 0.18);
  vec2 back = f + slide * shape.z / metres;
  float isPane = insideBox(back, box.xy, box.zw, blur);
  float facing = dot(uToLight, outward);
  vec2 toSun = vec2(dot(uToLight, face.along), dot(uToLight, face.up)) / max(facing, 0.12);
  float sunlit = mix(0.55, 1.0, insideBox(back + toSun * shape.z / metres, box.xy, box.zw, blur + 0.01) * step(0.0, facing));

  vec2 inside = clamp((back - box.xy) / (box.zw - box.xy), 0.0, 1.0);
  vec2 at = inside * size;
  vec2 fine = blur * metres;
  vec3 paint = mix(vec3(0.2, 0.27, 0.3), mix(vec3(0.32, 0.31, 0.28), vec3(0.08, 0.2, 0.17), step(0.75, shade)), step(0.35, shade));
  Opening opening;
  if (aged > 0.5) {
    vec3 joinery = aged > 1.5 ? vec3(0.3, 0.2, 0.09) : joineryPaint(seed);
    float hasLeaves = step(hash21(vec2(seed, 23.0)), shutters) * step(0.5, use);
    if (isDoor) opening = homeDoor(at, size, fine, joinery);
    else opening = homeWindow(inside, at, size, fine, joinery, hasLeaves, chance);
  } else if (isDoor) opening = doorway(at, size, fine, mood);
  else if (isStore) opening = storeGlass(at, size, fine, glass.rgb, extra.z, chance);
  else if (use > 0.5 && use < 1.5) opening = shopFront(inside, at, fine, chance, paint);
  else if (use > 1.5 && use < 2.5) opening = shopFront(inside, at, fine, chance * 0.55, paint);
  else opening = windowPane(inside, at, size, use > 2.5 && use < 3.5 ? vec2(2.0, 1.0) : shape.xy, fine, pane, chance);

  vec3 jamb = bare * 0.5;
  float sill = insideBox(f, vec2(box.x - 0.03, box.y - 0.045), vec2(box.z + 0.03, box.y), blur) * hasOpening * step(0.05, box.y);
  vec3 wall = mix(city.tone, bare * 1.15, 0.8 * sill);
  vec3 hole = mix(jamb, opening.tone * (isStore ? 1.0 : sunlit), isPane);
  vec3 near = mix(wall, hole, edge);

  // Dari jauh melebur ke warna rata-rata supaya tidak berkedip.
  float cover = (box.z - box.x) * (box.w - box.y) * filled;
  city.tone = mix(mix(city.tone, pane + 0.05, 0.7 * cover), near, sharp);
  city.bump *= 1.0 - edge;
  float isGlass = opening.glass * isPane * edge;
  float isLit = step(mood, (use > 0.5 ? 0.75 : 0.4) * uLamps) * max(opening.glass, step(0.42, chance) * step(0.5, use) * step(use, 1.5));
  vec3 lamp = mix(vec3(1.0, 0.6, 0.27), vec3(0.72, 0.85, 1.0), step(0.33, mood)) * (0.35 + 0.5 * chance);
  vec3 lit = lamp * isLit * (0.55 + 0.45 * inside.y) * (0.45 + 3.0 * opening.tone.g);
  if (isStore) lit = opening.tone * uLamps;
  city.glow = mix(vec3(0.13, 0.087, 0.048) * cover * uLamps, lit * isPane * edge, sharp);
  city.glass = mix(0.6 * cover, isGlass, sharp);
  city.gloss = mix(city.gloss, 1.2, city.glass);
  city.rough = mix(city.rough, 0.16, city.glass);
  // Tiap lembar kaca sedikit miring sendiri, jadi pantulannya tidak menyambung rata.
  city.bump += isGlass * sharp * 0.035 * (face.along * (chance - 0.5) + face.up * (mood - 0.5));
}

#endif
void paintBuilt(inout CitySurface city, float look, Spot place, vec3 dx, vec3 dy, Spot way, vec3 outward, float style) {
  Face face = faceAt(place, dx, dy, outward);
  if (look < 1.5) paintWall(city, way, face, outward, style);
  else if (look < 10.5) paintPlaster(city, face, 0.8);
  else if (look < 11.5) paintRooftile(city, face);
  else paintMetal(city, face);
}
`;
