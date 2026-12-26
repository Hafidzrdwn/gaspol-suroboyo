import { MAX_TONE, WALK_STYLE } from '../../world/roadTraits';

/** Susunan ubin trotoar. `way.x` jarak dari kerb dan `way.y` jarak memanjang, dalam meter. */
export const WALK_HEAD = /* glsl */ `
// Pemuda: ubin bata dengan pita krem, medali batik di tiap persilangan, dan tutup got di antaranya.
void layBands(inout CitySurface city, vec2 way, vec2 blur) {
  vec2 cell = vec2(way.x - 1.5, toNearest(way.y, 6.0));
  float band = max(insideBox(cell, vec2(-0.2, -1.0), vec2(0.2, 9.0), blur), insideBox(cell, vec2(-9.0), vec2(9.0, 0.2), blur));
  city.tone = mix(city.tone, vec3(0.62, 0.55, 0.43), band * 0.9);
  vec2 medal = vec2(cell.x, toNearest(way.y, 12.0));
  float plate = insideBox(medal, vec2(-0.6), vec2(0.6), blur);
  float ring = abs(medal.x) + abs(medal.y);
  float petals = seam(toNearest(ring + 0.05 * sin(atan(medal.y, medal.x) * 8.0), 0.3), 0.13, blur.x);
  city.tone = mix(city.tone, mix(vec3(0.5, 0.48, 0.43), vec3(0.085, 0.083, 0.08), petals), plate);
  vec2 lid = vec2(way.x - 2.45, toNearest(way.y + 3.0, 12.0));
  city.tone = mix(city.tone, vec3(0.07, 0.064, 0.06), insideBox(lid, vec2(-0.36), vec2(0.36), blur));
}

// Balai Kota: bilah gelap seperti tuts piano di tepi jalan, lalu ubin gelap yang tersebar berselang-seling.
void layPiano(inout CitySurface city, vec2 way, vec2 blur) {
  vec3 dark = vec3(0.1, 0.1, 0.105);
  float n = floor(way.y / 0.4);
  float key = hash21(vec2(n, 3.0));
  float reach = 0.5 + 1.1 * hash21(vec2(n, 7.0));
  float strip = insideBox(vec2(fract(way.y / 0.4), way.x), vec2(0.0, 0.2), vec2(1.0, reach), vec2(0.001, blur.x));
  float shade = step(key, 0.34) + 0.45 * step(0.34, key) * step(key, 0.62);
  float row = floor(way.x / 0.3);
  vec2 cell = vec2(way.y / 0.6 + 0.5 * mod(row, 2.0), way.x / 0.3);
  float loose = step(1.7, way.x) * step(0.83, hash21(floor(cell) + 11.0));
  float from = smoothstep(0.15, 0.7, blur.y);
  float cover = mix(max(strip * shade, loose), 0.27 * step(way.x, 1.2) + 0.1, from);
  city.tone = mix(city.tone, dark, 0.86 * cover);
}

// Bubutan: ubin abu terang berselang gelap yang melintang, dengan tutup got beton.
void layStripes(inout CitySurface city, vec2 way, vec2 blur) {
  float far = smoothstep(0.3, 1.2, blur.y);
  float dark = mix(insideBox(vec2(fract(way.y / 1.2), 0.5), vec2(0.0), vec2(0.5, 1.0), vec2(blur.y / 1.2 + 0.001, 0.01)), 0.5, far);
  city.tone *= mix(1.0, 0.5, dark);
  vec2 lid = vec2(way.x - 1.1, toNearest(way.y, 9.6));
  city.tone = mix(city.tone, vec3(0.2, 0.19, 0.175), insideBox(lid, vec2(-0.4), vec2(0.4), blur));
}

// Ubin trotoar, dengan jalur pemandu kuning di jalan yang lebar.
void paintTiles(inout CitySurface city, vec2 place, Spot way, vec4 tile, vec2 blur) {
  float style = floor(vRoad.z * ${MAX_TONE}.0 + 0.5);
  if (style == ${WALK_STYLE.terracotta}.0) layBands(city, way.at, blur);
  else if (style == ${WALK_STYLE.piano}.0) layPiano(city, way.at, blur);
  else if (style == ${WALK_STYLE.striped}.0) layStripes(city, way.at, blur);
  float stain = softNoise(place * 0.4 + 9.0);
  float guide = step(style, 0.5) * step(2.5, vRoad.y) * insideBox(vec2(way.at.x, 0.5), vec2(0.6, 0.0), vec2(0.9, 1.0), vec2(blur.x, 0.01));
  city.tone = mix(city.tone, vec3(0.65, 0.36, 0.045), guide * 0.85);
  city.tone *= (0.4 + 1.2 * tile.r) * (0.82 + 0.3 * stain);
  city.gloss = 0.75 * tile.r * (1.0 - 0.5 * stain);
  city.rough = 0.38;
  dent(city, tile, 0.6);
}

// Trotoar Tunjungan: ubin besar tiga warna, jalur pemandu gelap berusuk, dan tutup got besi cor.
void paintSlabs(inout CitySurface city, vec2 place, Spot way, vec4 slab, vec2 blur) {
  float stain = softNoise(place * 0.4 + 9.0);
  city.tone = mix(city.tone, vec3(0.62, 0.36, 0.27), slab.a * 0.85) * (0.3 + 1.4 * slab.r) * (0.85 + 0.25 * stain);
  float guide = insideBox(vec2(way.at.x, 0.5), vec2(1.62, 0.0), vec2(1.98, 1.0), vec2(blur.x, 0.01));
  float rib = 0.75 + 0.5 * seam(toNearest(way.at.x, 0.09), 0.035, blur.x);
  city.tone = mix(city.tone, vec3(0.085, 0.087, 0.09) * rib, guide);
  city.gloss = slab.r * (1.0 - 0.5 * stain) * (1.0 - 0.7 * guide);
  city.rough = 0.3;
  dent(city, slab, 0.5);
  vec2 lid = vec2(way.at.x - 1.15, toNearest(way.at.y + 4.0, 17.0));
  float cover = insideBox(lid, vec2(-0.34), vec2(0.34), blur);
  float ring = seam(toNearest(length(lid) + 0.03 * sin(atan(lid.y, lid.x) * 8.0), 0.11), 0.045, blur.x);
  city.tone = mix(city.tone, vec3(0.05, 0.044, 0.04) * (0.7 + 0.9 * ring), cover);
  city.gloss = max(city.gloss, 0.6 * cover);
}
`;
