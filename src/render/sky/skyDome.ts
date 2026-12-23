import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

const RADIUS_M = 1200;

const VERTEX = /* glsl */ `
varying vec3 vToSky;
void main() {
  vToSky = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Di bawah garis kabut, langit persis sewarna kabut supaya gedung jauh melebur.
const FRAGMENT = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec3 uLight;
uniform vec3 uToSun;
uniform vec3 uToMoon;
uniform float uNight;
varying vec3 vToSky;

void main() {
  vec3 look = normalize(vToSky);
  float climb = clamp((look.y - 0.03) / 0.59, 0.0, 1.0);
  float clear = smoothstep(0.0, 0.05, look.y);
  float sun = max(dot(look, uToSun), 0.0);
  float moon = max(dot(look, uToMoon), 0.0);
  float day = 1.0 - uNight;
  vec3 color = mix(uBottom, uTop, pow(climb, 0.7));
  color = mix(color, uLight, 0.55 * pow(sun, 10.0) * min(1.0, climb * 6.0) * (0.35 + 0.65 * day));
  color += uLight * clear * (smoothstep(0.9988, 0.9994, sun) + 0.25 * pow(sun, 300.0));
  float disc = smoothstep(0.9993, 0.9996, moon);
  color += vec3(0.78, 0.84, 0.95) * clear * uNight * (disc + 0.12 * pow(moon, 180.0));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
  // Sedikit derau supaya gradasi malam tidak bergaris.
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
}
`;

export interface SkyColors {
  top: Color;
  bottom: Color;
  light: Color;
  toSun: Vector3;
  toMoon: Vector3;
  night: { value: number };
}

export const emptySky = (): SkyColors => ({
  top: new Color(),
  bottom: new Color(),
  light: new Color(),
  toSun: new Vector3(),
  toMoon: new Vector3(),
  night: { value: 0 },
});

/** Kubah langit yang ikut kamera, dengan matahari dan bulan. Warnanya dibaca langsung dari `sky`. */
export function createSkyDome(sky: SkyColors): Mesh {
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTop: { value: sky.top },
      uBottom: { value: sky.bottom },
      uLight: { value: sky.light },
      uToSun: { value: sky.toSun },
      uToMoon: { value: sky.toMoon },
      uNight: sky.night,
    },
    side: BackSide,
    depthWrite: false,
  });
  const dome = new Mesh(new SphereGeometry(RADIUS_M, 24, 16), material);
  // Digambar setelah benda padat, jadi langit yang tertutup gedung tidak dihitung.
  dome.renderOrder = 1;
  dome.frustumCulled = false;
  return dome;
}
