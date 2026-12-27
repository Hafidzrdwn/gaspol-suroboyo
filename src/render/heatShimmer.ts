import {
  FramebufferTexture,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import type { Daylight } from './sky/daylight';

/** Bagian tinggi layar yang disalin lalu digoyang. */
const STRIP_SHARE = 0.24;
/** Udara bergetar dari sedikit di atas kaki langit sampai aspal selandai ini, dalam tangen sudutnya. */
const ZONE = { above: 0.024, below: 0.075 } as const;
/** Yang lebih dekat dari ini, termasuk kendaraan sendiri, tidak ikut bergetar. */
const NEAREST_M = 42;
/** Bagian tinggi layar. Lebih dari satu piksel di 1080p sudah terlihat seperti di dalam air. */
const SWING = 0.00075;

const VERTEX = /* glsl */ `
uniform float uFrom;
uniform float uTall;
uniform float uDepth;
varying vec2 vScreen;
void main() {
  vScreen = vec2(position.x * 0.5 + 0.5, uFrom + (position.y * 0.5 + 0.5) * uTall);
  gl_Position = vec4(vScreen * 2.0 - 1.0, uDepth, 1.0);
}
`;
const FRAGMENT = /* glsl */ `
uniform sampler2D uSeen;
uniform vec4 uPart;
uniform vec3 uRise;
uniform vec2 uSwing;
uniform float uTime;
varying vec2 vScreen;
void main() {
  // Tangen sudut naik di piksel ini: nol tepat di kaki langit, walau kameranya miring.
  float rise = dot(uRise, vec3(vScreen * 2.0 - 1.0, 1.0));
  float zone = smoothstep(${ZONE.above.toFixed(3)}, 0.0, rise) * smoothstep(-${ZONE.below.toFixed(3)}, -0.012, rise);
  vec2 at = vec2(vScreen.x * 90.0, rise * 420.0);
  float slow = sin(at.x * 0.7 + uTime * 1.1) + sin(at.x * 1.9 - uTime * 1.7 + at.y * 0.31);
  vec2 wave = vec2(sin(at.y - uTime * 6.3 + slow * 2.4), sin(at.y * 1.7 - uTime * 8.9 + at.x));
  // Gumpalan udara panas naik tidak serempak, jadi tepinya tidak bergerigi teratur.
  wave *= 0.5 + 0.5 * sin(at.y * 0.23 - uTime * 2.1 + slow * 1.7);
  vec2 from = vScreen + wave * uSwing * zone;
  gl_FragColor = vec4(texture2D(uSeen, (from - uPart.xy) / uPart.zw).rgb, 1.0);
}
`;

/** Udara panas yang bergetar di atas aspal. Digambar setelah dunia dan sebelum kokpit. */
export class HeatShimmer {
  private strip: FramebufferTexture | null = null;
  private readonly uniforms = {
    uSeen: { value: null as Texture | null },
    uPart: { value: new Vector4(0, 0, 1, 1) },
    uRise: { value: new Vector3() },
    uSwing: { value: new Vector2() },
    uFrom: { value: 0 },
    uTall: { value: STRIP_SHARE },
    uDepth: { value: 1 },
    uTime: { value: 0 },
  };
  private readonly quad = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: this.uniforms,
      depthWrite: false,
    }),
  );
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera();
  private readonly size = new Vector2();
  private readonly corner = new Vector2();
  private readonly ahead = new Vector3();

  constructor() {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /** `drawn` gambar HDR yang sudah berisi dunia. Tanpa itu, potongan kanvasnya disalin dulu. */
  render(renderer: WebGLRenderer, world: Daylight, camera: PerspectiveCamera, drawn: Texture | null): void {
    const { uniforms, size } = this;
    const { effects, quality, isUnderwater } = world;
    if (!quality.shimmer || !effects.shimmer || !effects.heat || isUnderwater) return;
    const shimmer = world.heat * world.sunny;
    if (shimmer <= 0 || !this.aim(camera)) return;
    renderer.getDrawingBufferSize(size);
    uniforms.uSwing.value.set((SWING * 0.7 * shimmer * size.y) / size.x, SWING * shimmer);
    uniforms.uTime.value = world.seconds;
    uniforms.uSeen.value = drawn ?? this.copyStrip(renderer);
    if (drawn) uniforms.uPart.value.set(0, 0, 1, 1);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.render(this.scene, this.camera);
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.strip?.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }

  /** Mencari kaki langit di layar. `false` kalau kamera menengadah atau menunduk melewatinya. */
  private aim({ matrixWorld, projectionMatrix, position }: PerspectiveCamera): boolean {
    const { uniforms, ahead } = this;
    const [m, p] = [matrixWorld.elements, projectionMatrix.elements];
    uniforms.uRise.value.set(m[1]! / p[0]!, m[5]! / p[5]!, -m[9]!);
    const { x, y, z } = uniforms.uRise.value;
    if (y < 0.05) return false;
    const horizon = (-z / y) * 0.5 + 0.5;
    const tilt = Math.abs(x / y) * 0.5;
    uniforms.uFrom.value = Math.min(1 - STRIP_SHARE, Math.max(0, horizon - STRIP_SHARE * 0.68));
    ahead.set(0, 0, -NEAREST_M);
    uniforms.uDepth.value = ahead.applyMatrix4(projectionMatrix).z;
    return position.y > 0 && horizon > -tilt && horizon < 1 + tilt;
  }

  private copyStrip(renderer: WebGLRenderer): Texture {
    const { size, corner, uniforms } = this;
    const tall = Math.ceil(size.y * STRIP_SHARE);
    if (this.strip?.image.width !== size.x || this.strip.image.height !== tall) {
      this.strip?.dispose();
      this.strip = new FramebufferTexture(size.x, tall);
      this.strip.minFilter = this.strip.magFilter = LinearFilter;
    }
    corner.set(0, Math.min(size.y - tall, Math.floor(uniforms.uFrom.value * size.y)));
    renderer.copyFramebufferToTexture(this.strip, corner);
    uniforms.uPart.value.set(0, corner.y / size.y, 1, tall / size.y);
    return this.strip;
  }
}
