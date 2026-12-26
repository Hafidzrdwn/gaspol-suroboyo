import { type Color, ShaderChunk, ShaderLib, type Vector3 } from 'three';

const ROWS = 4;

/**
 * Warna langit dan kabut untuk semua bahan, empat angka per baris:
 * langit atas dan lebar silau, kaki langit dan jarak kabut penuh, cahaya dan kuat silau, arah matahari
 * dan tebal kabut tipis per meter.
 */
const AIR = new Float32Array(ROWS * 4);
export const airUniform = { value: AIR };

export interface Air {
  top: Color;
  bottom: Color;
  light: Color;
  toSun: Vector3;
  /** 0 tanpa silau. */
  glare: number;
  hazePerM: number;
  /** Benda sejauh ini sudah sewarna langit. */
  farM: number;
}

export function setAir({ top, bottom, light, toSun, glare, hazePerM, farM }: Air): void {
  AIR.set([top.r, top.g, top.b, 0, bottom.r, bottom.g, bottom.b, farM]);
  AIR.set([light.r, light.g, light.b, glare, toSun.x, toSun.y, toSun.z, hazePerM], 8);
}

/** `airColor` warna langit tanpa awan di arah mana pun, dipakai kubah langit, kabut, dan pantulan. */
export const AIR_HEAD = /* glsl */ `
uniform vec4 uAir[${ROWS}];
vec3 airColor(vec3 look) {
  float climb = clamp(look.y * 1.55, 0.0, 1.0);
  float toSun = max(dot(look, uAir[3].xyz), 0.0);
  float wide = toSun * toSun * toSun;
  float near = wide * wide * wide;
  vec3 sky = mix(uAir[1].rgb, uAir[0].rgb, pow(climb, 0.6));
  // Di sekitar matahari langitnya memutih, tidak ikut sejingga cahayanya.
  vec3 glow = mix(uAir[2].rgb, vec3(1.0, 0.95, 0.86), 0.6);
  return sky + glow * uAir[2].w * (0.16 * wide + 0.5 * near + 1.4 * near * near * near);
}
`;

const HAZE_HEAD = /* glsl */ `
${AIR_HEAD}
#ifdef USE_FOG
varying vec3 vAirRay;
// Menebal ke arah matahari dan dekat tanah, lalu menutup penuh sebelum kota habis.
vec3 breatheAir(vec3 color) {
  float away = length(vAirRay);
  vec3 look = vAirRay / max(away, 0.001);
  float height = max(cameraPosition.y + 0.5 * vAirRay.y, 0.0);
  float toSun = max(dot(look, uAir[3].xyz), 0.0);
  float thick = uAir[3].w * exp(-0.03 * height) * (1.0 + 1.3 * uAir[2].w * toSun * toSun);
  float clear = exp(-away * thick) * (1.0 - smoothstep(uAir[1].w * 0.45, uAir[1].w, away));
  return mix(airColor(vec3(look.x, max(look.y, 0.0), look.z)), color, clear);
}
#endif
`;

/**
 * Mengganti kabut bawaan Three. Kabutnya dicampur sebelum kurva film, jadi silau di dalam kabut
 * memutih seperti di kamera. Harus dipanggil sebelum bahan pertama digambar.
 */
export function installAir(): void {
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vAirRay;\n#endif';
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvAirRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
  ShaderChunk.fog_pars_fragment = HAZE_HEAD;
  ShaderChunk.fog_fragment = '';
  const { opaque_fragment: opaque } = ShaderChunk;
  if (!opaque.includes('breatheAir'))
    ShaderChunk.opaque_fragment = `${opaque}\n#ifdef USE_FOG\ngl_FragColor.rgb = breatheAir(gl_FragColor.rgb);\n#endif`;
  // Larik bertipe tidak ikut disalin saat Three menggandakan uniform, jadi satu larik untuk semua bahan.
  for (const { uniforms } of Object.values(ShaderLib)) if ('fogColor' in uniforms) uniforms.uAir = airUniform;
}
