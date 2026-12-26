import { InstancedBufferAttribute, type Material, type Scene, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type SignalColor, signalColor } from '../../sim/signals';
import type { Solid, SolidGrid } from '../../sim/solidProps';
import type { SignalLight } from '../../world/mapLoader';
import { solidMatrix } from './knockPose';
import type { LampUniforms } from './lampGlow';
import { PropLayers } from './propLayers';
import { createLensMaterial, LENS_ROWS, signalLenses, signalPole } from './signalShape';

const KEYS = { plain: 'lampu-merah', arm: 'lampu-merah-lengan' } as const;
const ROW_OF: Record<SignalColor, number> = {
  red: LENS_ROWS.indexOf('red'),
  yellow: LENS_ROWS.indexOf('yellow'),
  green: LENS_ROWS.indexOf('green'),
};

/** Jaraknya tidak dibatasi, jadi letak matanya tidak berpengaruh. */
const NOWHERE = new Vector3();

/** Tiang dengan bentuk yang sama. Lensa yang menyala dipilih lewat atribut `lit`. */
class SignalGroup {
  private readonly key: string;
  private readonly lights: readonly SignalLight[];
  private readonly lit: InstancedBufferAttribute;
  private readonly layers: PropLayers;
  /** Selalu digambar semua, karena jumlahnya kecil. */
  private readonly gaps: ReadonlyMap<string, number>;

  constructor(
    scene: Scene,
    material: Material,
    solids: SolidGrid,
    lights: readonly SignalLight[],
    uniforms: LampUniforms,
    hasArm: boolean,
  ) {
    this.key = hasArm ? KEYS.arm : KEYS.plain;
    this.gaps = new Map([[this.key, 0]]);
    this.lights = lights.filter((light) => light.hasArm === hasArm);
    this.lit = new InstancedBufferAttribute(new Float32Array(this.lights.length), 1);
    const lenses = mergeGeometries(signalLenses(hasArm)).setAttribute('lit', this.lit);
    this.layers = new PropLayers(scene, [
      { geometry: mergeGeometries(signalPole(hasArm)), material },
      { geometry: lenses, material: createLensMaterial(uniforms) },
    ]);
    const placed = this.lights.map(
      ({ x, y, yaw }, index): Solid => ({
        key: this.key,
        index,
        kind: 'trafficLight',
        form: 0,
        x,
        y,
        yaw,
        scale: 1,
        knock: null,
        bend: null,
      }),
    );
    solids.add(this.key, placed);
    this.layers.set(
      this.key,
      placed.map((solid) => solidMatrix(solid, this.layers.hull).clone()),
    );
  }

  move(solid: Solid): void {
    if (solid.key === this.key)
      this.layers.move(solid.key, solid.index, solidMatrix(solid, this.layers.hull));
  }

  update(seconds: number): void {
    for (const [i, { phase, phases }] of this.lights.entries()) {
      const row = ROW_OF[signalColor(phase, phases, seconds)];
      if (this.lit.array[i] === row) continue;
      this.lit.array[i] = row;
      this.lit.needsUpdate = true;
    }
    this.layers.flush(this.gaps, NOWHERE, Number.POSITIVE_INFINITY);
  }
}

/** Semua lampu merah kota. Selalu dimuat, karena jumlahnya kecil dan letaknya ada di graf jalan. */
export class SignalField {
  private readonly groups: SignalGroup[];

  constructor(
    scene: Scene,
    material: Material,
    solids: SolidGrid,
    lights: readonly SignalLight[],
    uniforms: LampUniforms,
  ) {
    this.groups = [false, true].map(
      (hasArm) => new SignalGroup(scene, material, solids, lights, uniforms, hasArm),
    );
  }

  move(solid: Solid): void {
    for (const group of this.groups) group.move(solid);
  }

  /** `seconds` adalah jam sim, jadi lampu ikut berhenti saat permainan dijeda. */
  update(seconds: number): void {
    for (const group of this.groups) group.update(seconds);
  }
}
