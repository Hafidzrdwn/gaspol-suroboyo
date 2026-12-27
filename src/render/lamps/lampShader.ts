import { DataTexture, LinearFilter, RepeatWrapping } from 'three';

/** Peta cahayanya berulang tiap sekian meter. */
export const LAMP_MAP_M = 1024;
/** Sebaran lampu cukup lembut untuk satu titik per dua meter. */
export const LAMP_TEXEL_M = 2;
export const LAMP_MAP_PX = LAMP_MAP_M / LAMP_TEXEL_M;
/** Lebih jauh dari ini dari pemain, petanya belum tentu terisi. */
export const LAMP_REACH_M = 440;
/** Terang terbesar yang bisa disimpan, dihitung dari satu lampu jalan penuh. */
export const MOST_LIGHT = 2;
/** Tinggi kepala lampu jalan dan lampu taman. */
export const LAMP_HEIGHT_M = { street: 6.9, garden: 3.6 } as const;
/** Lampu taman dikenali dari warnanya yang kuning. */
export const GARDEN_WARMTH = { from: 0.45, to: 0.7 } as const;
/** Kemiringan sinar disimpan sebagai jarak mendatar terhadap tinggi ini. */
export const LEAN_HEIGHT_M = 7;
/** Bagian cahaya yang mengikuti arah permukaan. Sisanya datang dari pantulan di sekitarnya. */
export const FACING = 0.86;

const lampMap = new DataTexture(new Uint8Array(LAMP_MAP_PX ** 2 * 4), LAMP_MAP_PX, LAMP_MAP_PX);
lampMap.minFilter = lampMap.magFilter = LinearFilter;
lampMap.wrapS = lampMap.wrapT = RepeatWrapping;
// Three menggandakan tekstur di uniform bawaannya. Semua bahan harus membaca peta yang sama.
lampMap.clone = () => lampMap;

const ROWS = 4;
/**
 * Empat angka per baris: pusat peta (x, z) dan kekuatan lampu jalan; letak dan kekuatan lampu depan;
 * arah sorotnya dan separuh jarak lampu kiri ke kanan; arah kirinya.
 */
const LAMPS = new Float32Array(ROWS * 4);

export const lampUniforms = { uLampMap: { value: lampMap }, uLamp: { value: LAMPS } };

/** Lebih jauh dari ini lampu dekat sudah tidak terasa. */
const BEAM_REACH_M = 90;

const float = (value: number) => value.toFixed(3);

/** Lampu jalan dari satu bacaan peta: terang putih, terang kuning, lalu arah datangnya. */
const STREET = /* glsl */ `
vec3 streetLight(vec3 at, vec3 way) {
  vec2 apart = abs(at.xz - uLamp[0].xy);
  float inside = 1.0 - smoothstep(${float(LAMP_REACH_M * 0.8)}, ${float(LAMP_REACH_M)}, max(apart.x, apart.y));
  vec4 seen = textureLod(uLampMap, at.xz / ${float(LAMP_MAP_M)}, 0.0);
  vec2 power = seen.rg * seen.rg * ${float(MOST_LIGHT)};
  float total = power.x + power.y;
  if (total * inside < 0.004) return vec3(0.0);
  float isLow = smoothstep(${float(GARDEN_WARMTH.from)}, ${float(GARDEN_WARMTH.to)}, power.y / max(total, 0.001));
  float high = mix(${float(LAMP_HEIGHT_M.street)}, ${float(LAMP_HEIGHT_M.garden)}, isLow);
  vec2 lean = (seen.ba * 255.0 - 128.0) / 127.0;
  lean *= ${float(LEAN_HEIGHT_M)} / sqrt(max(1.0 - dot(lean, lean), 0.05));
  float drop = high - at.y;
  float flat2 = dot(lean, lean);
  float away2 = flat2 + drop * drop + 0.5;
  // Makin dekat ke kepala lampu makin terang. Di atasnya hanya lampu taman yang masih bersinar.
  float closer = min((flat2 + high * high) / away2, 5.0);
  float under = mix(smoothstep(-1.2, 0.6, drop), 1.0, 0.5 * isLow);
  float facing = dot(way, vec3(lean.x, drop, lean.y)) / sqrt(away2);
  vec3 tint = power.x * vec3(1.0, 0.93, 0.82) + power.y * vec3(1.0, 0.63, 0.3);
  return tint * closer * under * inside * uLamp[0].z * (max(facing, 0.0) * ${float(FACING)} + ${float(1 - FACING)});
}
`;

/**
 * Lampu dekat: terang di bawah garis batas, dan garisnya naik ke kiri supaya trotoar ikut terlihat tanpa
 * menyilaukan yang datang dari kanan.
 */
const BEAM = /* glsl */ `
vec3 beamLight(vec3 at, vec3 way) {
  vec3 ray = at - uLamp[1].xyz;
  float ahead = dot(ray, uLamp[2].xyz);
  if (ahead < 0.08 || ahead > ${float(BEAM_REACH_M)}) return vec3(0.0);
  float rise = dot(ray, cross(uLamp[2].xyz, uLamp[3].xyz)) / ahead;
  vec2 turn = (dot(ray, uLamp[3].xyz) + vec2(uLamp[2].w, -uLamp[2].w)) / ahead;
  vec2 line = clamp(turn * 0.27, 0.0, 0.055) - 0.014;
  float blur = 0.007 + 0.03 / (1.0 + ahead);
  vec2 below = smoothstep(line + blur, line - blur, vec2(rise));
  vec2 wide = 0.42 * exp(-4.5 * turn * turn) + exp(-34.0 * turn * turn);
  float foot = exp(4.0 * min(rise, 0.0));
  float away2 = dot(ray, ray);
  float power = dot(wide * mix(vec2(0.02), vec2(1.0), below), vec2(0.5)) * foot * uLamp[1].w / (1.0 + away2 / 260.0) * (1.0 - ahead / ${float(BEAM_REACH_M)});
  // Aspal kasar memantul balik walau disorot sangat landai.
  power *= 0.26 + 0.74 * max(dot(way, -ray) / sqrt(away2), 0.0);
  // Mata menyesuaikan dengan yang paling terang, jadi dinding dekat tidak pernah putih polos.
  return vec3(1.0, 0.95, 0.85) * power / (1.0 + power * 0.2);
}
`;

export const LAMP_HEAD = /* glsl */ `
uniform sampler2D uLampMap;
uniform vec4 uLamp[${ROWS}];
${STREET}
${BEAM}
// Semua cahaya buatan di satu titik dunia yang menghadap \`way\`.
vec3 lampLight(vec3 at, vec3 way) {
  vec3 sum = vec3(0.0);
  if (uLamp[0].z > 0.0) sum += streetLight(at, way);
  if (uLamp[1].w > 0.0) sum += beamLight(at, way);
  return sum;
}
`;

/** Disisipkan sekali untuk semua bahan yang memakai cahaya Lambert. */
export const LAMP_END = /* glsl */ `
#if defined( LAMBERT ) && defined( USE_FOG )
reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb)
  * lampLight(cameraPosition + vAirRay, (vec4(normal, 0.0) * viewMatrix).xyz);
#endif
`;
