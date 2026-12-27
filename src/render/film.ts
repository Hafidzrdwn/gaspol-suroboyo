import {
  type PerspectiveCamera,
  RGBFormat,
  type Texture,
  UnsignedInt101111Type,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { Glow } from './glow';
import { drawLayers, type Overlay, type Stage } from './renderer';
import { ScreenPass, screenMaterial } from './screenPass';
import type { Daylight } from './sky/daylight';

/** Tepi halus saat menggambar ke gambar HDR. Kanvas biasa sudah punya sendiri. */
const SAMPLES = 4;
/** HDR tanpa alfa, separuh ukuran gambar 16 bit. */
const HDR = { type: UnsignedInt101111Type, format: RGBFormat } as const;
const GLOW = { day: 0.042, night: 0.25 } as const;
/** Berkas cahaya dihitung di gambar kecil, karena hasilnya memang kabur. */
const SHAFT_SCALE = 0.25;
const SHAFT_POWER = 0.5;
const SHAFT_STEPS = 28;

/** Menyapu langit terang dari arah matahari. Daun dan gedung yang menutupinya menjadi celah gelap. */
const SHAFTS = /* glsl */ `
uniform sampler2D uWorld;
uniform vec2 uSun;
varying vec2 vUv;
void main() {
  vec2 stride = (uSun - vUv) * 0.9 / ${SHAFT_STEPS}.0;
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec2 at = vUv + stride * jitter;
  vec3 sum = vec3(0.0);
  float fade = 1.0;
  for (int i = 0; i < ${SHAFT_STEPS}; i++) {
    vec3 seen = min(texture2D(uWorld, at).rgb, vec3(6.0));
    sum += max(seen - 1.3, 0.0) * fade;
    fade *= 0.95;
    at += stride;
  }
  float near = smoothstep(1.3, 0.1, length(vUv - uSun));
  gl_FragColor = vec4(sum / ${SHAFT_STEPS}.0 * near, 1.0);
}
`;
const PRINT = /* glsl */ `
uniform sampler2D uWorld;
uniform sampler2D uShafts;
uniform sampler2D uGlow;
uniform float uPower;
uniform float uGlowPower;
varying vec2 vUv;
void main() {
  vec3 added = texture2D(uShafts, vUv).rgb * uPower + texture2D(uGlow, vUv).rgb * uGlowPower;
  gl_FragColor = vec4(texture2D(uWorld, vUv).rgb + added, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Pendar layar penuh dan berkas cahaya untuk Ultra di laptop. */
export class Film {
  private readonly renderer: WebGLRenderer;
  private readonly world = new WebGLRenderTarget(1, 1, {
    ...HDR,
    samples: SAMPLES,
    resolveDepthBuffer: false,
  });
  private readonly small = new WebGLRenderTarget(1, 1, { ...HDR, depthBuffer: false });
  private readonly glow = new Glow(HDR);
  private readonly sun = new Vector2();
  private readonly seen: { value: Texture } = { value: this.world.texture };
  private readonly shafts = screenMaterial(SHAFTS, { uWorld: this.seen, uSun: { value: this.sun } });
  private readonly print = screenMaterial(PRINT, {
    uWorld: this.seen,
    uShafts: { value: this.small.texture },
    uGlow: { value: this.glow.texture },
    uPower: { value: 0 },
    uGlowPower: { value: 0 },
  });
  private readonly screen: ScreenPass;
  private readonly size = new Vector2();
  private readonly toSun = new Vector3();

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    this.screen = new ScreenPass(renderer);
  }

  render(stage: Stage, world: Daylight, overlay: Overlay | null): void {
    const { renderer, screen, print } = this;
    this.fit();
    renderer.setRenderTarget(this.world);
    // Gambar bertepi halus dilukis terpisah dari teksturnya, jadi teksturnya boleh dibaca sambil melukis.
    drawLayers(stage, world, overlay, this.world.texture);
    this.glow.render(screen, this.world);
    const power = this.aimAtSun(world, stage.camera);
    print.uniforms.uPower!.value = power;
    print.uniforms.uGlowPower!.value = GLOW.day + (GLOW.night - GLOW.day) * world.lamps;
    if (power > 0) screen.draw(this.shafts, this.small);
    screen.draw(print, null);
  }

  dispose(): void {
    for (const part of [this.world, this.small, this.glow, this.shafts, this.print, this.screen])
      part.dispose();
  }

  /** Letak matahari di layar. Kekuatannya nol kalau matahari di belakang kamera. */
  private aimAtSun({ toShine, glarePower }: Daylight, camera: PerspectiveCamera): number {
    const ahead = -this.toSun.copy(toShine).transformDirection(camera.matrixWorldInverse).z;
    if (ahead <= 0.05) return 0;
    this.toSun.copy(toShine).multiplyScalar(camera.far).add(camera.position).project(camera);
    this.sun.set(this.toSun.x * 0.5 + 0.5, this.toSun.y * 0.5 + 0.5);
    return SHAFT_POWER * glarePower * Math.min(1, ahead * 2);
  }

  private fit(): void {
    const { x, y } = this.renderer.getDrawingBufferSize(this.size);
    if (x === this.world.width && y === this.world.height) return;
    this.world.setSize(x, y);
    this.small.setSize(Math.ceil(x * SHAFT_SCALE), Math.ceil(y * SHAFT_SCALE));
    this.glow.setSize(x, y);
  }
}
