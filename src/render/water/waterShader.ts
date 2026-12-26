import { layerOf } from '../city/looks';
import { RINGS } from './rings';

export const WATER_VERTEX = /* glsl */ `
uniform mat4 uToMirror;
varying vec3 vPlace;
varying vec4 vMirrored;
#include <fog_pars_vertex>
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPlace = world.xyz;
  vMirrored = uToMirror * world;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

/** Dua lapis riak yang bergeser ke arah berbeda, ditambah cincin dari benda yang tercebur. */
const RIPPLES = /* glsl */ `
vec2 rippleAt(vec2 at, float size) {
  return texture(uSurfaces, vec3(at / size, ${layerOf('ripples')})).gb - 0.5;
}

vec2 ringsAt(vec2 at, out float foam) {
  vec2 slope = vec2(0.0);
  foam = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 ring = uRings[i];
    if (ring.w <= 0.0) continue;
    vec2 apart = at - ring.xy;
    float r = length(apart);
    float band = r - 0.4 - ring.z * 1.7;
    // Di depan muka gelombang air masih tenang, di belakangnya riak menyusul rapat.
    float wave = cos(band * 5.5) * exp(band > 0.0 ? -band * band * 6.0 : band * 0.55);
    float power = ring.w * exp(-ring.z * 0.55) / (1.0 + 0.2 * r);
    slope += apart / max(r, 0.2) * wave * power;
    foam += ring.w * ring.w * smoothstep(0.6 + 2.2 * ring.w, 0.0, r) * smoothstep(2.8, 0.2, ring.z);
  }
  return slope;
}
`;

/** Di tingkat rendah, pantulannya langit dan bayangan tanggul beserta pohon di seberang. */
const SHORE = /* glsl */ `
vec3 guessSeen(vec3 bounce) {
  float level = max(length(bounce.xz), 0.05);
  float climb = bounce.y / level;
  // Hanya bergantung pada arah, jadi memanjang ke arah mata seperti pantulan sungguhan.
  vec2 far = bounce.xz / level * 0.5 + cameraPosition.xz / 500.0;
  float crowns = texture(uSurfaces, vec3(far, ${layerOf('clouds')})).r;
  float roof = 0.04 + 0.42 * crowns;
  vec3 bank = uLit * mix(vec3(0.045, 0.06, 0.032), vec3(0.17, 0.165, 0.145), smoothstep(0.45, 0.6, crowns));
  return mix(bank, airColor(bounce), smoothstep(roof - 0.07, roof + 0.1, climb));
}
`;

export const WATER_FRAGMENT = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uSurfaces;
uniform sampler2D uMirror;
uniform float uMirrorShare;
uniform float uTime;
uniform vec3 uLit;
uniform vec3 uToShine;
uniform float uShine;
uniform vec4 uRings[${RINGS}];
varying vec3 vPlace;
varying vec4 vMirrored;
#include <fog_pars_fragment>
${RIPPLES}
${SHORE}
void main() {
  vec2 at = vPlace.xz;
  vec3 ray = vPlace - cameraPosition;
  float away = length(ray);
  vec3 look = ray / away;
  float foam;
  vec2 slope = 0.16 * rippleAt(at + uTime * vec2(0.09, -0.3), 7.0);
  slope += 0.1 * rippleAt(vec2(at.y, -at.x) * 1.07 + uTime * vec2(0.22, 0.13), 2.3) * smoothstep(60.0, 8.0, away);
  slope += 0.32 * ringsAt(at, foam);
  vec3 up = normalize(vec3(slope.x, 1.0, slope.y));

  // Hijau zaitun keruh, lebih cokelat di beberapa tempat.
  float silt = texture(uSurfaces, vec3(at / 85.0 + uTime * 0.0012, ${layerOf('clouds')})).r;
  vec3 murk = mix(vec3(0.058, 0.066, 0.031), vec3(0.076, 0.073, 0.039), smoothstep(0.35, 0.7, silt));
  if (cameraPosition.y < vPlace.y) {
    // Dari bawah, permukaannya selembar cahaya yang bergoyang.
    gl_FragColor = vec4(breatheAir(uLit * murk * max(0.4, 2.2 + 14.0 * slope.x + 11.0 * slope.y)), 1.0);
  } else {
    float facing = clamp(dot(-look, up), 0.0, 1.0);
    // Riak yang jauh lebih kecil dari satu piksel membuat permukaannya kurang mengilap.
    float fresnel = (0.045 + 0.955 * pow(1.0 - facing, 4.0)) * (1.0 - 0.3 * smoothstep(25.0, 160.0, away));
    vec3 bounce = reflect(look, up);
    bounce.y = max(bounce.y, 0.01);
    vec2 seat = vMirrored.xy / vMirrored.w;
    vec2 aside = normalize(vec2(-look.z, look.x) + 1e-5);
    seat += vec2(dot(slope, aside) * 0.35, dot(slope, normalize(look.xz + 1e-5)) * 0.8);
    // Riak di pinggir layar boleh sedikit melewati gambarnya, tapi arah spion tidak punya pantulan sama sekali.
    vec2 beyond = max(-seat, seat - 1.0);
    float inside = smoothstep(0.2, 0.1, max(beyond.x, beyond.y));
    float live = uMirrorShare * step(0.0, vMirrored.w) * inside;
    vec3 body = uLit * murk * (1.0 + 2.2 * dot(slope, uToShine.xz));
    float bubbles = foam * smoothstep(0.35, 0.75, foam * 0.6 + rippleAt(at * 1.3, 1.1).x + 0.5);
    body = mix(body, uLit * vec3(0.3, 0.31, 0.25), min(bubbles, 0.85));
    fresnel *= 1.0 - 0.7 * min(bubbles, 1.0);
    vec3 color = mix(body, guessSeen(bounce), fresnel * (1.0 - live));
    float spark = pow(max(dot(up, normalize(uToShine - look)), 0.0), 420.0);
    color += uAir[2].rgb * spark * uShine * (1.0 - live) * 3.0;
    gl_FragColor = vec4(breatheAir(color), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Gambar pantulannya sudah berkabut, dan sudah berwarna layar kalau tidak HDR.
    gl_FragColor.rgb = mix(gl_FragColor.rgb, texture2D(uMirror, seat).rgb, fresnel * live);
    return;
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
