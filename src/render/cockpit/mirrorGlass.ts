import {
  type Bone,
  type BufferGeometry,
  type PerspectiveCamera as Camera,
  HalfFloatType,
  type IUniform,
  Mesh,
  PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIR_HEAD, airUniform } from '../sky/air';
import type { Vec3 } from '../vehicles/shapes';

/** Empat kali lebih lebar dari tingginya, sama dengan spion tengah mobil. */
const SIZE = { width: 640, height: 160 } as const;
const FOV_DEG = 19;
const NEAR_M = 0.5;
const FAR_M = 300;
const HALF_HEIGHT = Math.tan((FOV_DEG / 2) * (Math.PI / 180));
const HALF_WIDTH = (HALF_HEIGHT * SIZE.width) / SIZE.height;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const FRAGMENT = /* glsl */ `
uniform sampler2D uBehind;
uniform float uIsLive;
uniform vec3 uBack;
varying vec2 vUv;
${AIR_HEAD}
void main() {
  vec3 seen;
  if (uIsLive > 0.5) seen = texture2D(uBehind, vec2(1.0 - vUv.x, vUv.y)).rgb;
  else {
    vec3 right = vec3(uBack.z, 0.0, -uBack.x);
    vec2 at = vUv * 2.0 - 1.0;
    vec3 look = normalize(uBack + right * at.x * ${HALF_WIDTH.toFixed(3)} + vec3(0.0, at.y * ${HALF_HEIGHT.toFixed(3)}, 0.0));
    float day = dot(uAir[1].rgb, vec3(0.33));
    vec3 road = day * vec3(0.24, 0.235, 0.23);
    vec3 trees = day * vec3(0.1, 0.14, 0.05);
    seen = mix(road, airColor(vec3(look.x, max(look.y, 0.0), look.z)), smoothstep(-0.01, 0.0, look.y));
    float crown = 0.035 + 0.02 * sin(at.x * 23.0) + 0.012 * sin(at.x * 61.0);
    seen = mix(seen, trees, smoothstep(0.012, 0.0, look.y - crown * abs(at.x)) * step(0.0, look.y));
  }
#ifdef TONE_MAPPING
  // Gambar hidupnya sudah berwarna layar, lihat createTarget.
  if (uIsLive > 0.5) {
    gl_FragColor = vec4(seen * 0.96, 1.0);
    return;
  }
#endif
  gl_FragColor = vec4(seen * 0.92, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Shader kota lama disusunnya, dan three menyusun ulang semuanya untuk gambar yang warnanya belum siap tampil.
 * Penanda XR adalah satu-satunya cara memintanya memakai shader kanvas untuk gambar lain.
 */
function createTarget(isHdr: boolean): WebGLRenderTarget {
  const { width, height } = SIZE;
  if (isHdr) return new WebGLRenderTarget(width, height, { type: HalfFloatType });
  const target = new WebGLRenderTarget(width, height, {
    colorSpace: SRGBColorSpace,
    internalFormat: 'RGBA8',
  });
  return Object.assign(target, { isXRRenderTarget: true });
}

/** Pemandangan di belakang kendaraan. Satu gambar dipakai semua spion. */
export class RearView {
  readonly uniforms: {
    uBehind: IUniform<Texture | null>;
    uIsLive: IUniform<number>;
    uBack: IUniform<Vector3>;
  } = { uBehind: { value: null }, uIsLive: { value: 0 }, uBack: { value: new Vector3(-1, 0, 0) } };
  private readonly camera = new PerspectiveCamera(FOV_DEG, SIZE.width / SIZE.height, NEAR_M, FAR_M);
  private readonly at = new Vector3();
  private target: WebGLRenderTarget | null = null;
  private isOdd = false;
  private isHdr = false;

  /** Arah belakang untuk spion tanpa gambar hidup. */
  face(yaw: number): void {
    this.uniforms.uBack.value.set(-Math.cos(yaw), 0, Math.sin(yaw));
  }

  /**
   * Dipanggil setelah dunia digambar, jadi peta bayangannya tinggal dipakai lagi.
   * `isHdr` kalau dunia juga digambar ke gambar HDR dulu, bukan langsung ke kanvas.
   */
  draw(renderer: WebGLRenderer, scene: Scene, eye: Camera, isHdr: boolean): void {
    this.uniforms.uIsLive.value = 1;
    if (this.isHdr !== isHdr) this.dispose();
    this.isHdr = isHdr;
    this.isOdd = !this.isOdd;
    if (this.target && this.isOdd) return;
    this.target ??= createTarget(isHdr);
    this.uniforms.uBehind.value = this.target.texture;
    this.camera.position.copy(eye.position);
    this.camera.lookAt(this.at.copy(eye.position).add(this.uniforms.uBack.value));
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = true;
  }

  /** Tanpa gambar hidup, kaca spion hanya memantulkan langit dan jalan. */
  rest(): void {
    this.uniforms.uIsLive.value = 0;
    this.dispose();
  }

  dispose(): void {
    this.target?.dispose();
    this.target = null;
    this.uniforms.uBehind.value = null;
  }
}

/**
 * `shape` digambar di bidang XY menghadap +Z. `from` dan `to` adalah bagian pemandangan belakang yang
 * tampak di dalamnya, 0 paling kiri dan 1 paling kanan.
 */
export function mirrorGlass(shape: BufferGeometry, at: Vec3, from = 0, to = 1): BufferGeometry {
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  const position = shape.getAttribute('position');
  const uv = shape.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const across = (position.getX(i) - min.x) / (max.x - min.x);
    uv.setXY(i, from + (to - from) * across, (position.getY(i) - min.y) / (max.y - min.y));
  }
  return shape.rotateY(-Math.PI / 2).translate(...at);
}

export function attachMirrors(bone: Bone, glasses: BufferGeometry[], { uniforms }: RearView): void {
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { ...uniforms, uAir: airUniform },
  });
  const mesh = new Mesh(mergeGeometries(glasses), material);
  mesh.position.sub(bone.getWorldPosition(new Vector3()));
  bone.add(mesh);
}
