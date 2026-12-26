/** Isi jendela, pintu, dan etalase. Ukuran dalam meter dari sudut kiri bawah bukaan. */
export const OPENING_HEAD = /* glsl */ `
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

// Rak barang: produk yang sama berjajar beberapa, warnanya kemasan yang agak kusam.
vec3 stockedShelf(vec2 at, vec2 blur, float chance) {
  float rack = at.y / 0.36;
  float level = floor(rack) + floor(chance * 53.0) * 9.0;
  vec2 brand = vec2(floor(at.x / 0.42 + hash21(vec2(level, 7.0))), level);
  float hue = hash21(brand);
  vec3 pack = mix(vec3(0.62, 0.1, 0.07), vec3(0.72, 0.5, 0.12), step(0.3, hue));
  pack = mix(pack, vec3(0.1, 0.26, 0.5), step(0.5, hue));
  pack = mix(pack, vec3(0.12, 0.36, 0.16), step(0.68, hue));
  pack = mix(pack, vec3(0.72, 0.7, 0.62), step(0.8, hue));
  float item = 1.0 - 0.45 * seam(toNearest(at.x, 0.105), 0.02, blur.x);
  float board = smoothstep(0.7, 0.78, fract(rack)) * (1.0 - smoothstep(0.1, 0.3, blur.y));
  return mix(pack * item * (0.7 + 0.5 * hash21(brand + 3.0)), vec3(0.1), board);
}

// Bunga potong di balik kaca: gerombol kuntum yang besar dan letaknya tidak rata, daun, lalu kertasnya.
vec3 flowerDisplay(vec2 at, vec2 blur, vec3 room, float chance) {
  vec2 size = vec2(0.34, 0.6);
  vec2 grid = at / size + vec2(0.5 * mod(floor(at.y / size.y), 2.0) + chance, 0.0);
  vec2 cell = floor(grid) + floor(chance * 61.0) * 7.0;
  float hue = hash21(cell);
  float reach = 0.13 + 0.05 * hash21(cell + 3.1);
  vec2 from = (fract(grid) - vec2(0.42 + 0.16 * hash21(cell + 9.7), 0.62 + 0.1 * hash21(cell + 5.3))) * size;
  vec3 petal = mix(vec3(0.7, 0.24, 0.32), vec3(0.26, 0.06, 0.34), step(0.26, hue));
  petal = mix(petal, vec3(0.8, 0.78, 0.64), step(0.42, hue));
  petal = mix(petal, vec3(0.72, 0.4, 0.04), step(0.68, hue));
  petal = mix(petal, vec3(0.45, 0.015, 0.03), step(0.84, hue));
  vec2 bud = at / 0.055 + vec2(0.5 * mod(floor(at.y / 0.055), 2.0), 0.0);
  float pick = hash21(floor(bud) + cell);
  float round = 1.0 - smoothstep(0.2, 0.62, length(fract(bud) - 0.5));
  vec3 head = mix(petal * (0.5 + 0.7 * pick), vec3(0.07, 0.14, 0.035), step(0.8, pick)) * (0.45 + 0.75 * round);
  float ragged = reach * (0.8 + 0.3 * pick);
  float bloom = 1.0 - smoothstep(ragged - blur.x, ragged + 0.012 + blur.x, length(from * vec2(1.0, 1.2)));
  float wrap = step(abs(from.x), 0.035 + 0.36 * (from.y + 0.36)) * step(from.y, 0.0) * step(-0.36, from.y);
  vec3 sheet = mix(vec3(0.5, 0.48, 0.42), petal * 0.7 + 0.16, step(0.5, fract(hue * 9.0)));
  vec3 tone = mix(room * 0.3, sheet * (0.75 + 0.35 * step(0.0, from.x)), wrap);
  tone = mix(tone, head, bloom);
  return mix(tone, mix(room * 0.45, petal, 0.4), smoothstep(0.08, 0.22, blur.x));
}

// Meja kasir dan sandaran kursi di bawah, lampu gantung di atasnya.
vec3 diningRoom(vec2 at, vec2 blur, vec3 room, vec3 light) {
  float seat = step(at.y, 0.62 + 0.4 * step(0.6, hash21(vec2(floor(at.x / 1.1), 5.0))));
  float menu = insideBox(vec2(fract(at.x / 2.3), at.y), vec2(0.15, 1.75), vec2(0.85, 2.2), blur);
  vec2 bulb = vec2(toNearest(at.x, 0.9), at.y - 1.62);
  vec3 tone = mix(mix(room, light * 0.24, 0.85 * seat), light * 0.12, 0.8 * menu);
  return tone + light * 2.2 * (1.0 - smoothstep(0.05, 0.09 + blur.x, length(bulb)));
}

// Bagian dalam toko yang terang di balik kaca lebar.
Opening storeGlass(vec2 at, vec2 size, vec2 blur, vec3 light, float shelves, float chance) {
  vec3 room = light * (0.42 + 0.7 * smoothstep(0.2, size.y, at.y));
  vec3 tone = shelves > 1.5 ? mix(room, flowerDisplay(at, blur, room, chance), step(at.y, 1.74)) : shelves > 0.5 ? mix(room, stockedShelf(at, blur, chance), step(at.y, 1.44)) : diningRoom(at, blur, room, light);
  tone = mix(tone, light * 2.2, insideBox(vec2(fract(at.x / 1.3), at.y), vec2(0.12, size.y - 0.3), vec2(0.88, size.y - 0.2), blur));
  float bars = mullions(at, size, vec2(2.0, 1.0), blur);
  return Opening(0.42 * (1.0 - bars), mix(tone, vec3(0.2, 0.2, 0.19), bars));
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
`;
