import { FACADE_KINDS, FLOOR_M, SEED_STEP, SIDE_STEP } from '../../world/facades';
import { sampleOf } from './looks';
import { LOOK_VECTORS } from './wallLooks';

/** Dinding, atap, dan ornamen. Jendela dihitung per kotak supaya tetap tajam dari dekat. */
export const WALL_HEAD = /* glsl */ `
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
  bulge(city, face, coat, 0.35);
}

void paintRooftile(inout CitySurface city, Face face) {
  vec4 tile = ${sampleOf('rooftile', 'face.spot')};
  float moss = smoothstep(0.5, 0.85, softNoise(face.spot.at * 0.5) * 0.6 + softNoise(face.spot.at * 2.3) * 0.4);
  city.tone = mix(city.tone, vec3(0.07, 0.075, 0.05), 0.55 * moss) * (0.3 + 1.4 * tile.r);
  bulge(city, face, tile, 1.1);
}

void paintMetal(inout CitySurface city, Face face) {
  vec4 sheet = ${sampleOf('metal', 'face.spot')};
  float rust = smoothstep(0.62, 0.9, softNoise(face.spot.at * 0.7 + 3.0) * 0.7 + (1.0 - sheet.a) * 0.5);
  city.tone = mix(city.tone, vec3(0.17, 0.075, 0.035), 0.7 * rust) * (0.45 + 1.1 * sheet.r);
  city.gloss = 0.5 * (1.0 - rust);
  bulge(city, face, sheet, 0.7);
}

struct Opening {
  float glass;
  vec3 tone;
};

// Garis tipis pembagi kaca, dalam meter.
float mullions(vec2 at, vec2 size, vec2 panes, vec2 blur) {
  vec2 step2 = size / panes;
  float across = seam(toNearest(at.x, step2.x), 0.07, blur.x);
  return max(across, seam(toNearest(at.y, step2.y), 0.07, blur.y));
}

// Pintu lipat besi khas ruko Jawa: bilah tegak bercat oranye, biru, atau hijau, dan rangka silangnya.
vec3 foldingGate(vec2 at, vec2 blur, float chance) {
  float pick = fract(chance * 23.0);
  vec3 coat = mix(vec3(0.46, 0.13, 0.03), vec3(0.05, 0.15, 0.33), step(0.5, pick));
  coat = mix(coat, vec3(0.04, 0.2, 0.13), step(0.72, pick));
  coat = mix(coat, vec3(0.36, 0.35, 0.32), step(0.88, pick));
  float fold = abs(fract(at.x / 0.13) - 0.5) * 2.0;
  float shade = mix(0.5 + 0.65 * fold, 0.82, smoothstep(0.03, 0.12, blur.x));
  float rail = seam(toNearest(at.y - 0.12, 1.05), 0.05, blur.y);
  float grime = 0.75 + 0.35 * softNoise(vec2(at.x * 1.6, at.y * 0.7) + chance * 50.0);
  float rust = smoothstep(0.62, 0.85, softNoise(at * vec2(2.4, 1.1) + chance * 90.0)) * (1.0 - smoothstep(0.1, 1.3, at.y));
  return mix(coat, vec3(0.16, 0.07, 0.03), 0.7 * rust) * shade * grime * (1.0 - 0.45 * rail);
}

// Pintu lipat, rolling door, etalase, atau toko terbuka. Tiap kotak punya nasib sendiri.
Opening shopFront(vec2 inside, vec2 at, vec2 blur, float chance, vec3 paint) {
  float slat = 0.75 + 0.35 * smoothstep(0.02, 0.07, toNearest(at.y, 0.11) + blur.y);
  if (chance < 0.34) return Opening(0.0, foldingGate(at, blur, chance));
  if (chance < 0.44) return Opening(0.0, paint * slat);
  float shelf = 0.5 + 0.5 * hash21(floor(vec2(at.x * 2.2, at.y * 1.6)) + floor(chance * 97.0));
  vec3 goods = mix(vec3(0.09, 0.07, 0.055), vec3(0.26, 0.2, 0.13), shelf) * (0.45 + 0.55 * inside.y);
  float isOpen = step(0.8, chance);
  float rolled = step(0.86, inside.y);
  return Opening(0.75 * (1.0 - isOpen) * (1.0 - rolled), mix(goods, paint * slat, rolled));
}

Opening doorway(vec2 at, vec2 size, vec2 blur, float chance) {
  vec3 wood = mix(vec3(0.12, 0.055, 0.025), vec3(0.09, 0.13, 0.1), step(0.6, chance));
  float panel = mullions(at, size, vec2(2.0, 3.0), blur);
  return Opening(0.0, wood * (1.0 - 0.45 * panel));
}

Opening windowPane(vec2 inside, vec2 at, vec2 size, vec2 panes, vec2 blur, vec3 glass, float chance) {
  vec3 curtain = mix(vec3(0.3, 0.27, 0.22), vec3(0.16, 0.2, 0.22), fract(chance * 7.0));
  float drawn = step(0.55, chance) * step(fract(chance * 13.0), abs(inside.x - 0.5) * 2.4);
  vec3 tone = mix(glass * (0.7 + 0.6 * chance), curtain, 0.55 * drawn);
  float bars = mullions(at, size, panes, blur);
  return Opening(1.0 - bars, mix(tone, vec3(0.42, 0.42, 0.4), bars));
}

void paintWall(inout CitySurface city, Spot way, Face face, vec3 outward, float style) {
  int first = int(mod(style, ${SIDE_STEP}.0)) * ${LOOK_VECTORS};
  float side = mod(floor(style / ${SIDE_STEP}.0), 4.0);
  float seed = floor(style / ${SEED_STEP}.0 + 0.001);
  vec4 shape = uWallLooks[first + 2];
  vec4 glass = uWallLooks[first + 3];
  vec4 extra = uWallLooks[first + 4];
  float shade = hash21(vec2(seed, 3.0));
  city.tone *= mix(vec3(0.84, 0.86, 0.88), vec3(1.05, 1.02, 0.96), shade);
  vec3 bare = city.tone;
  paintPlaster(city, face, extra.x * (0.5 + 0.5 * hash21(vec2(seed, 5.0))));
  vec2 cells = way.at;
  if (side < 0.5 || cells.x + way.dx.x + way.dy.x == 0.0) return;

  vec2 cell = floor(cells);
  vec2 f = fract(cells);
  float chance = hash21(cell + seed * 1.37);
  float mood = hash21(cell + seed * 1.37 + 71.0);
  bool isGround = cell.y < 0.5;
  bool isFront = side > 1.5;
  float use = isGround && isFront ? shape.w : 0.0;
  bool isDoor = use > 3.5 && chance > 0.55;
  vec4 box = isGround && isFront ? uWallLooks[first + 1] : uWallLooks[first];
  if (isDoor) box = vec4(0.32, 0.0, 0.68, 0.72);
  if (isGround && !isFront) box.y = max(box.y, 0.34);
  float filled = isFront ? glass.w : glass.w * 0.62;
  float hasOpening = isGround && isFront ? 1.0 : step(hash21(cell + seed * 2.11 + 19.0), filled);

  vec2 metres = vec2(extra.z, ${FLOOR_M.toFixed(1)});
  vec2 blur = abs(way.dx) + abs(way.dy);
  vec2 size = (box.zw - box.xy) * metres;
  float edge = insideBox(f, box.xy, box.zw, blur) * hasOpening;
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
  if (isDoor) opening = doorway(at, size, fine, mood);
  else if (use > 0.5 && use < 1.5) opening = shopFront(inside, at, fine, chance, paint);
  else if (use > 1.5 && use < 2.5) opening = shopFront(inside, at, fine, chance * 0.55, paint);
  else opening = windowPane(inside, at, size, use > 2.5 && use < 3.5 ? vec2(2.0, 1.0) : shape.xy, fine, glass.rgb, chance);

  vec3 jamb = bare * 0.5;
  float sill = insideBox(f, vec2(box.x - 0.03, box.y - 0.045), vec2(box.z + 0.03, box.y), blur) * hasOpening * step(0.05, box.y);
  float wing = 0.5 * (box.z - box.x);
  float leaf = insideBox(f, vec2(box.x - wing, box.y), vec2(box.z + wing, box.w), blur) * (1.0 - edge) * extra.y * step(0.5, cell.y) * hasOpening;
  float louvre = 0.7 + 0.45 * smoothstep(0.02, 0.05, toNearest(f.y * metres.y, 0.12) + fine.y);
  vec3 wall = mix(city.tone, bare * 1.15, 0.8 * sill);
  wall = mix(wall, mix(vec3(0.05, 0.13, 0.1), vec3(0.13, 0.07, 0.04), step(0.6, shade)) * louvre, leaf);
  vec3 hole = mix(jamb, opening.tone * sunlit, isPane);
  vec3 near = mix(wall, hole, edge);

  // Dari jauh melebur ke warna rata-rata supaya tidak berkedip.
  float cover = (box.z - box.x) * (box.w - box.y) * filled;
  city.tone = mix(mix(city.tone, glass.rgb + 0.05, 0.7 * cover), near, sharp);
  city.bump *= 1.0 - edge;
  float isGlass = opening.glass * isPane * edge;
  float isLit = step(mood, (use > 0.5 ? 0.75 : 0.4) * uLamps) * max(opening.glass, step(0.42, chance) * step(0.5, use) * step(use, 1.5));
  vec3 lamp = mix(vec3(1.0, 0.6, 0.27), vec3(0.72, 0.85, 1.0), step(0.33, mood)) * (0.35 + 0.5 * chance);
  city.glow = mix(vec3(0.13, 0.087, 0.048) * cover * uLamps, lamp * isLit * isPane * edge * (0.55 + 0.45 * inside.y) * (0.45 + 3.0 * opening.tone.g), sharp);
  city.glass = mix(0.6 * cover, isGlass, sharp);
}

void paintBuilt(inout CitySurface city, float look, Spot place, vec3 dx, vec3 dy, Spot way, vec3 outward, float style) {
  Face face = faceAt(place, dx, dy, outward);
  if (look < 1.5) paintWall(city, way, face, outward, style);
  else if (look < 10.5) paintPlaster(city, face, 0.8);
  else if (look < 11.5) paintRooftile(city, face);
  else paintMetal(city, face);
}
`;
