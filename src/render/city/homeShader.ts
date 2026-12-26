/** Dinding dan bukaan rumah kampung. Dipakai `paintWall` untuk tipe yang `aged`. */
export const HOME_HEAD = /* glsl */ `
// Cat kusen, pintu, dan daun jendela: krem, toska, cokelat, merah tua, hijau muda, atau putih.
vec3 joineryPaint(float seed) {
  float pick = hash21(vec2(seed, 17.0));
  vec3 coat = mix(vec3(0.5, 0.4, 0.2), vec3(0.03, 0.17, 0.14), step(0.24, pick));
  coat = mix(coat, vec3(0.1, 0.05, 0.028), step(0.44, pick));
  coat = mix(coat, vec3(0.13, 0.026, 0.024), step(0.62, pick));
  coat = mix(coat, vec3(0.2, 0.33, 0.21), step(0.76, pick));
  return mix(coat, vec3(0.55, 0.54, 0.5), step(0.88, pick));
}

// Kaki dinding bercat atau berkeramik, cat yang mengelupas, dan lumut yang naik dari tanah.
void weatherHome(inout CitySurface city, vec2 at, vec2 blur, float up, float seed, float isTiled) {
  float pick = max(hash21(vec2(seed, 11.0)), isTiled * 0.55);
  float footM = isTiled > 0.5 ? 1.15 : 0.7 + 0.35 * hash21(vec2(seed, 13.0));
  vec3 foot = mix(vec3(0.15, 0.02, 0.022), vec3(0.2, 0.2, 0.19), step(0.66, pick));
  foot = mix(foot, vec3(0.07, 0.24, 0.21), step(0.92, pick));
  float grout = max(seam(toNearest(at.x, 0.24), 0.012, blur.x), seam(toNearest(up, 0.12), 0.012, blur.y));
  foot *= mix(1.0, 1.0 + 1.4 * grout, step(pick, 0.66));
  float isFoot = step(0.5, pick) * (1.0 - smoothstep(footM - blur.y, footM + blur.y, up));
  float peel = softNoise(at * 1.3 + seed) * 0.42 + softNoise(at * 4.7) * 0.3 + softNoise(at * 17.0) * 0.28;
  float age = hash21(vec2(seed, 19.0)) * (1.0 - isTiled);
  float bare = smoothstep(0.66 - 0.1 * age, 0.8 - 0.1 * age, peel + 0.12 * (1.0 - smoothstep(0.0, 2.2, up)));
  city.tone = mix(city.tone, city.tone * vec3(0.62, 0.58, 0.51) + 0.03, 0.8 * bare);
  city.tone = mix(city.tone, foot, isFoot);
  float damp = (1.0 - smoothstep(0.0, 1.25, up)) * (0.55 + 0.7 * softNoise(vec2(at.x * 1.3, up * 0.9) + 9.0));
  city.tone = mix(city.tone, vec3(0.05, 0.058, 0.042), (0.8 - 0.45 * isTiled) * smoothstep(0.42, 0.95, damp));
}

// Bilah daun jendela yang terbuka di kiri dan kanan, atau hanya kusennya.
Opening homeWindow(vec2 inside, vec2 at, vec2 size, vec2 blur, vec3 paint, float hasShutters, float chance) {
  float leaf = 0.24 * hasShutters;
  float fromSide = min(inside.x, 1.0 - inside.x);
  float louver = 0.55 + 0.6 * smoothstep(0.012, 0.045, toNearest(at.y, 0.075) + 0.6 * blur.y);
  float stile = step(fromSide * size.x, 0.05) + step(abs(fromSide - leaf) * size.x, 0.035);
  vec3 shutter = paint * mix(louver, 1.0, min(1.0, stile));
  float middle = (inside.x - leaf) / max(1.0 - 2.0 * leaf, 0.1);
  vec2 room = vec2(middle * size.x * (1.0 - 2.0 * leaf), at.y);
  float frame = max(mullions(room, vec2(size.x * (1.0 - 2.0 * leaf), size.y), vec2(2.0, 3.0), blur), step(at.y, 0.05));
  float grille = seam(toNearest(room.x, 0.13), 0.014, blur.x) * step(0.45, chance);
  vec3 curtain = mix(vec3(0.33, 0.28, 0.2), vec3(0.1, 0.12, 0.13), step(0.4, fract(chance * 9.0)));
  vec3 pane = mix(vec3(0.035, 0.04, 0.042), curtain, 0.6 * step(0.5, fract(chance * 5.0)));
  vec3 tone = mix(mix(pane, vec3(0.3), 0.6 * grille), paint, frame);
  float isLeaf = step(fromSide, leaf) * step(0.5, hasShutters);
  return Opening((1.0 - frame) * (1.0 - isLeaf), mix(tone, shutter, isLeaf));
}

// Pintu dua daun dengan kisi angin di atasnya.
Opening homeDoor(vec2 at, vec2 size, vec2 blur, vec3 paint) {
  float vent = step(size.y - 0.36, at.y);
  float panel = mullions(at, vec2(size.x, size.y - 0.36), vec2(2.0, 3.0), blur);
  float slat = seam(toNearest(at.x, 0.1), 0.03, blur.x);
  vec3 door = paint * (0.82 - 0.4 * panel);
  return Opening(0.0, mix(door, mix(vec3(0.03), paint, slat), vent));
}

// Lengkung lancip di atas jendela masjid.
float archMask(vec2 f, vec4 box, vec2 blur) {
  vec2 local = (f - box.xy) / (box.zw - box.xy);
  float rise = clamp((local.y - 0.56) / 0.44, 0.0, 1.0);
  float halfWidth = 0.5 * (1.0 - pow(rise, 1.9));
  float soft = max(blur.x / (box.z - box.x), 0.01);
  return 1.0 - smoothstep(halfWidth - soft, halfWidth + soft, abs(local.x - 0.5));
}
`;
