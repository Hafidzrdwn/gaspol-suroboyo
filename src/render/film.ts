import {
  HalfFloatType,
  type PerspectiveCamera,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { drawLayers, type Overlay } from './renderer';
import type { Daylight } from './sky/daylight';

/** Tepi halus saat menggambar ke gambar HDR. Kanvas biasa sudah punya sendiri. */
const SAMPLES = 4;
const BLOOM = { day: 0.07, night: 0.42, radius: 0.55, threshold: 1.1 } as const;
/** Berkas cahaya dihitung di gambar kecil, karena hasilnya memang kabur. */
const SHAFT_SCALE = 0.25;
const SHAFT_POWER = 0.5;
const SHAFT_STEPS = 28;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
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
uniform float uPower;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(uWorld, vUv).rgb + texture2D(uShafts, vUv).rgb * uPower, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const pass = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
  new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false });

/** Pendar layar penuh dan berkas cahaya untuk Ultra di laptop. */
export class Film {
  private readonly renderer: WebGLRenderer;
  private readonly world = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: SAMPLES });
  private readonly small = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly bloom = new UnrealBloomPass(new Vector2(2, 2), 0, BLOOM.radius, BLOOM.threshold);
  private readonly sun = new Vector2();
  private readonly seen: { value: Texture } = { value: this.world.texture };
  private readonly shafts = pass(SHAFTS, { uWorld: this.seen, uSun: { value: this.sun } });
  private readonly print = pass(PRINT, {
    uWorld: this.seen,
    uShafts: { value: this.small.texture },
    uPower: { value: 0 },
  });
  private readonly quad = new FullScreenQuad(this.print);
  private readonly size = new Vector2();
  private readonly toSun = new Vector3();

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
  }

  render(world: Daylight, camera: PerspectiveCamera, overlay: Overlay | null): void {
    const { renderer } = this;
    this.fit();
    renderer.setRenderTarget(this.world);
    drawLayers(renderer, world.scene, camera, overlay);
    this.bloom.strength = BLOOM.day + (BLOOM.night - BLOOM.day) * world.lamps;
    this.bloom.render(renderer, this.world, this.world, 0, false);
    const power = this.aimAtSun(world, camera);
    this.print.uniforms.uPower!.value = power;
    if (power > 0) this.draw(this.shafts, this.small);
    this.draw(this.print, null);
  }

  dispose(): void {
    for (const part of [this.world, this.small, this.bloom, this.shafts, this.print, this.quad])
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

  private draw(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.renderer.setRenderTarget(target);
    this.quad.material = material;
    this.quad.render(this.renderer);
  }

  private fit(): void {
    const { x, y } = this.renderer.getDrawingBufferSize(this.size);
    if (x === this.world.width && y === this.world.height) return;
    this.world.setSize(x, y);
    this.small.setSize(Math.ceil(x * SHAFT_SCALE), Math.ceil(y * SHAFT_SCALE));
    this.bloom.setSize(x, y);
  }
}
