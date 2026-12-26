import {
  AdditiveBlending,
  type Camera,
  Color,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Vector3,
  type WebGLRenderer,
} from 'three';
import { lag } from '../../sim/math';
import { ON_SCREEN } from '../halo';
import { PLAYER_ONLY_LAYER } from '../layers';

/** Sedikit di dalam kubah langit, lebih jauh dari semua gedung. */
const DISTANCE_M = 1150;
const PROBE_SIZE_M = 34;
/** Lebar pendar terhadap layar bersudut 90 derajat. */
const SPREAD = 0.62;
/** Pendar meredup dan menyala lagi pelan-pelan, jadi pohon yang lewat membuatnya berkedip lembut. */
const FADE_S = 0.12;
/** Di belakang pohon rapat pun masih ada sisa silau. */
const HIDDEN = 0.12;

const GLARE_VERTEX = /* glsl */ `
uniform vec3 uToSun;
varying vec2 vSpread;
void main() {
  vSpread = position.xy * 2.0;
  vec4 seen = projectionMatrix * vec4((viewMatrix * vec4(uToSun, 0.0)).xyz, 1.0);
  vec2 size = ${SPREAD} * vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  gl_Position = seen.w > 0.05 ? vec4(seen.xy / seen.w + vSpread * size, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`;
const GLARE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uPower;
varying vec2 vSpread;
${ON_SCREEN}
void main() {
  float away = length(vSpread);
  float fall = max(0.0, 1.0 - away);
  float veil = fall * fall * 0.16;
  float core = pow(fall, 9.0) * 0.5;
  float angle = atan(vSpread.y, vSpread.x);
  float rays = pow(fall, 4.0) * 0.12 * (0.5 + 0.5 * sin(angle * 9.0 + 1.3) * sin(angle * 5.0));
  gl_FragColor = vec4(onScreen(uColor * (veil + core + rays) * uPower), 1.0);
}
`;

/** Bertanya ke GPU apakah ada bagian matahari yang tidak tertutup. Jawabannya datang beberapa frame kemudian. */
class SunProbe {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  isSeen = true;
  private query: WebGLQuery | null = null;
  private isWaiting = false;
  private isOpen = false;

  constructor() {
    const material = new ShaderMaterial({ depthWrite: false, colorWrite: false });
    this.mesh = new Mesh(new PlaneGeometry(PROBE_SIZE_M, PROBE_SIZE_M), material);
    this.mesh.onBeforeRender = ({ getContext }: WebGLRenderer) => {
      const gl = getContext() as WebGL2RenderingContext;
      // Penggambar tanpa kueri, misalnya alat uji, menganggap matahari selalu terlihat.
      if (typeof gl.createQuery !== 'function') return;
      this.query ??= gl.createQuery();
      if (!this.query || !this.read(gl, this.query)) return;
      gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, this.query);
      this.isOpen = true;
    };
    this.mesh.onAfterRender = ({ getContext }: WebGLRenderer) => {
      if (!this.isOpen) return;
      const gl = getContext() as WebGL2RenderingContext;
      gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
      this.isOpen = false;
      this.isWaiting = true;
    };
  }

  /** Benar kalau kuerinya siap dipakai lagi. */
  private read(gl: WebGL2RenderingContext, query: WebGLQuery): boolean {
    if (!this.isWaiting) return true;
    if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return false;
    this.isSeen = Boolean(gl.getQueryParameter(query, gl.QUERY_RESULT));
    this.isWaiting = false;
    return true;
  }
}

/** Silau matahari: pendar tambahan di atas gambar, meredup saat mataharinya tertutup gedung atau pohon. */
export class SunGlare {
  readonly root = new Group();
  private readonly probe = new SunProbe();
  private readonly color = new Color();
  private readonly flare: Mesh<PlaneGeometry, ShaderMaterial>;
  private seen = 0;

  constructor(toSun: Vector3) {
    const material = new ShaderMaterial({
      vertexShader: GLARE_VERTEX,
      fragmentShader: GLARE_FRAGMENT,
      uniforms: { uToSun: { value: toSun }, uColor: { value: this.color }, uPower: { value: 0 } },
      blending: AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.flare = new Mesh(new PlaneGeometry(1, 1), material);
    this.flare.renderOrder = 9;
    this.probe.mesh.renderOrder = 2;
    for (const mesh of [this.probe.mesh, this.flare]) {
      mesh.frustumCulled = false;
      mesh.layers.set(PLAYER_ONLY_LAYER);
      this.root.add(mesh);
    }
  }

  /** `power` 0 mematikan silau, misalnya malam hari. */
  update(camera: Camera, toSun: Vector3, light: Color, power: number, dt: number): void {
    const { mesh, isSeen } = this.probe;
    const above = Math.min(1, Math.max(0, toSun.y / 0.05));
    this.root.visible = power * above > 0;
    if (!this.root.visible) return;
    mesh.position.copy(camera.position).addScaledVector(toSun, DISTANCE_M);
    mesh.quaternion.copy(camera.quaternion);
    this.seen = lag(this.seen, isSeen ? 1 : HIDDEN, dt, FADE_S);
    this.color.copy(light);
    this.flare.material.uniforms.uPower!.value = power * above * this.seen;
  }
}
