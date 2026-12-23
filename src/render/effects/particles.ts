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

const CAPACITY = 60;

const VERTEX = /* glsl */ `
attribute vec4 place;
attribute vec4 tone;
varying vec4 vTone;
varying vec2 vSpread;
void main() {
  vTone = tone;
  vSpread = position.xy * 2.0;
  vec4 seen = viewMatrix * vec4(place.xyz, 1.0);
  seen.xy += position.xy * place.w;
  gl_Position = projectionMatrix * seen;
}
`;
const FRAGMENT = /* glsl */ `
varying vec4 vTone;
varying vec2 vSpread;
void main() {
  float edge = max(0.0, 1.0 - dot(vSpread, vSpread));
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
  limit = CAPACITY;
  private readonly place = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
  private readonly tone = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
  private readonly live: Array<Particle | null> = Array.from({ length: CAPACITY }, () => null);
  private next = 0;

  constructor() {
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('place', this.place.setUsage(DynamicDrawUsage));
    geometry.setAttribute('tone', this.tone.setUsage(DynamicDrawUsage));
    geometry.instanceCount = CAPACITY;
    const material = new ShaderMaterial({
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
        Math.max(0.03, place.getY(i) + particle.vy * dt),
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
