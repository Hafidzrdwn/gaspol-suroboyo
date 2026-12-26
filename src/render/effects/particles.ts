import {
  type Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Vector3,
} from 'three';

const CAPACITY = 80;
/** Debu dan asap tidak turun menembus jalan. */
const FLOOR_M = 0.03;

const VERTEX = /* glsl */ `
attribute vec4 place;
attribute vec4 tone;
varying vec4 vTone;
varying vec2 vSpread;
flat varying float vSeed;
void main() {
  vSeed = float(gl_InstanceID) * 2.4;
  vTone = tone;
  vSpread = position.xy * 2.0;
  vec4 seen = viewMatrix * vec4(place.xyz, 1.0);
  seen.xy += position.xy * place.w;
  gl_Position = projectionMatrix * seen;
}
`;
const FRAGMENT = /* glsl */ `
uniform float uRagged;
varying vec4 vTone;
varying vec2 vSpread;
flat varying float vSeed;
float grain(vec2 at) {
  vec2 cell = floor(at);
  vec2 f = smoothstep(0.0, 1.0, at - cell);
  vec4 corner = vec4(cell, cell + 1.0);
  vec4 v = fract(sin(corner.xzxz * 12.9898 + corner.yyww * 78.233 + vSeed) * 43758.5453);
  return mix(mix(v.x, v.y, f.x), mix(v.z, v.w, f.x), f.y);
}
void main() {
  float edge = max(0.0, 1.0 - dot(vSpread, vSpread));
  // Gumpalan air pecah jadi butiran, tidak bulat seperti asap.
  vec2 turn = vec2(cos(vSeed), sin(vSeed));
  vec2 at = mat2(turn.x, turn.y, -turn.y, turn.x) * vSpread;
  float clump = 0.55 * grain(at * 2.6 + 9.0) + 0.45 * grain(at * 8.0 + 31.0);
  edge = mix(edge, edge * smoothstep(0.55, 1.0, 0.7 * edge + 0.75 * clump), uRagged);
  gl_FragColor = vec4(vTone.rgb, vTone.a * edge);
  #include <colorspace_fragment>
}
`;

export interface Puff {
  color: Color;
  opacity: number;
  /** Diameter awal dan akhir. */
  fromM: number;
  toM: number;
  lifeS: number;
  /** Negatif berarti naik. */
  fallMS2: number;
}

interface Particle {
  puff: Puff;
  age: number;
  vx: number;
  vy: number;
  vz: number;
}

/** Bulatan lembut yang selalu menghadap kamera. Yang tertua dipakai ulang saat penuh. */
export class Particles {
  readonly mesh: Mesh;
  limit: number;
  private readonly place: InstancedBufferAttribute;
  private readonly tone: InstancedBufferAttribute;
  private readonly live: Array<Particle | null>;
  private readonly floorM: number;
  private next = 0;

  /** `ragged` 0 untuk asap dan debu yang lembut, 1 untuk percikan air. */
  constructor(capacity = CAPACITY, floorM = FLOOR_M, ragged = 0) {
    this.limit = capacity;
    this.floorM = floorM;
    this.live = Array.from({ length: capacity }, () => null);
    this.place = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.tone = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('place', this.place.setUsage(DynamicDrawUsage));
    geometry.setAttribute('tone', this.tone.setUsage(DynamicDrawUsage));
    geometry.instanceCount = capacity;
    const material = new ShaderMaterial({
      uniforms: { uRagged: { value: ragged } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** `light` meredupkan warnanya sesuai terang dunia. */
  emit(puff: Puff, at: Vector3, velocity: Vector3, light: number): void {
    if (this.limit === 0) return;
    const i = this.next % this.limit;
    this.next = i + 1;
    const { x: vx, y: vy, z: vz } = velocity;
    this.live[i] = { puff, age: 0, vx, vy, vz };
    this.place.setXYZW(i, at.x, at.y, at.z, puff.fromM);
    this.tone.setXYZW(i, puff.color.r * light, puff.color.g * light, puff.color.b * light, puff.opacity);
  }

  update(dt: number): void {
    let shown = false;
    for (const [i, particle] of this.live.entries()) {
      if (!particle) continue;
      const { puff } = particle;
      particle.age += dt;
      const share = particle.age / puff.lifeS;
      if (share >= 1 || i >= this.limit) {
        this.live[i] = null;
        this.place.setW(i, 0);
        continue;
      }
      shown = true;
      particle.vy -= puff.fallMS2 * dt;
      const { place } = this;
      place.setXYZ(
        i,
        place.getX(i) + particle.vx * dt,
        Math.max(this.floorM, place.getY(i) + particle.vy * dt),
        place.getZ(i) + particle.vz * dt,
      );
      place.setW(i, puff.fromM + (puff.toM - puff.fromM) * share);
      this.tone.setW(i, puff.opacity * (1 - share));
    }
    this.mesh.visible = shown;
    this.place.needsUpdate = shown;
    this.tone.needsUpdate = shown;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
  }
}
