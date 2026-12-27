import { AdditiveBlending, Box3, BufferGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import { attributesOf, HALO_FRAGMENT, HALO_VERTEX, type HaloSpot, haloQuads } from '../halo';
import type { VehicleModel } from './vehicleModel';

const FRONT_M = 0.9;
const REAR_M = 0.75;
/** Lampu kiri dan kanan yang lebih renggang dari ini memendar sendiri-sendiri. */
const PAIR_GAP_M = 0.3;

const VERTEX = /* glsl */ `
attribute vec2 corner;
attribute float halo;
attribute float ahead;
uniform float uFront;
uniform float uRear;
varying vec2 vSpread;
varying vec3 vPower;
${HALO_VERTEX}
void main() {
  vSpread = corner;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  // Hanya memendar ke arah sorotnya.
  vec3 beam = normalize((modelViewMatrix * vec4(ahead, 0.0, 0.0, 0.0)).xyz);
  float facing = smoothstep(0.05, 0.8, dot(beam, normalize(-seen.xyz)));
  vPower = facing * (ahead > 0.0 ? vec3(1.0, 0.94, 0.8) * uFront : vec3(1.0, 0.12, 0.07) * uRear);
  gl_Position = projectionMatrix * faceEye(seen, corner, halo);
}
`;
const FRAGMENT = /* glsl */ `
varying vec2 vSpread;
varying vec3 vPower;
${HALO_FRAGMENT}
void main() {
  gl_FragColor = vec4(onScreen(vPower * haloAt(vSpread)), 1.0);
}
`;

/** Tengah tiap lampu. Satu lampu lebar dihitung satu. */
function spotsOf({ geometry }: Mesh, sizeM: number): HaloSpot[] {
  const position = geometry.getAttribute('position');
  const [right, left] = [new Box3(), new Box3()];
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    (p.z > 0 ? right : left).expandByPoint(p);
  }
  const lamps = right.min.z - left.max.z > PAIR_GAP_M ? [right, left] : [right.union(left)];
  return lamps.map((lamp) => ({ at: lamp.getCenter(p).toArray(), sizeM }));
}

export const headlightSpots = ({ headlights }: VehicleModel) => spotsOf(headlights, FRONT_M);

/** Pendar lampu depan, belakang, dan rem di satu mesh kecil yang ikut badan kendaraan. */
export class LampHalo {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor(model: VehicleModel) {
    const front = headlightSpots(model);
    const rear = spotsOf(model.brakeLights, REAR_M);
    const { position, corner, halo } = haloQuads([...front, ...rear]);
    const perSpot = halo.length / (front.length + rear.length);
    const ahead = halo.map((_, i) => (i < front.length * perSpot ? 1 : -1));
    const shape = attributesOf(new BufferGeometry(), {
      position: [position, 3],
      corner: [corner, 2],
      halo: [halo, 1],
      ahead: [ahead, 1],
    });
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uFront: { value: 0 }, uRear: { value: 0 } },
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new Mesh(shape, material);
    this.mesh.frustumCulled = false;
  }

  /** Lampu rem tetap memendar di siang hari, hanya lebih redup. */
  set(lamps: number, isBraking: boolean): void {
    const { uFront, uRear } = this.mesh.material.uniforms;
    uFront!.value = lamps;
    uRear!.value = isBraking ? 0.5 + 0.5 * lamps : 0.6 * lamps;
    this.mesh.visible = uFront!.value + uRear!.value > 0;
  }
}
