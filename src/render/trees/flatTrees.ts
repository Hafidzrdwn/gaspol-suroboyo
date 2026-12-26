import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type Material,
  Mesh,
  type Scene,
} from 'three';

const FIRST_ROOM = 2048;
const FLOATS = 4;

/** Tempat pohon satu chunk di dalam daftar bersama. */
interface Slot {
  start: number;
  count: number;
}

/** Dua segitiga. `low` tepi bawahnya: 0 untuk berdiri dari tanah, -1 untuk bidang di sekitar pusat. */
function quad(low: 0 | -1): BufferGeometry {
  const position = [-1, low, 0, 1, low, 0, 1, 1, 0, -1, 1, 0];
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(position, 3))
    .setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
    .setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
    .setIndex([0, 1, 2, 0, 2, 3]);
}

const attributeOf = (room: number) => new InstancedBufferAttribute(new Float32Array(room * FLOATS), FLOATS);

/**
 * Semua pohon yang termuat, sebagai gambar datar dan bayangannya. Shader yang memilih mana yang tampil.
 * Tiap chunk punya tempat sendiri, jadi chunk baru tidak mengirim ulang pohon yang lama.
 */
export class FlatTrees {
  private readonly meshes: Mesh<InstancedBufferGeometry>[];
  private readonly slots = new Map<string, Slot>();
  private readonly empty: Slot[] = [];
  private place = attributeOf(FIRST_ROOM);
  private look = attributeOf(FIRST_ROOM);
  /** Semua tempat sesudah ini belum pernah diisi. */
  private end = 0;

  constructor(scene: Scene, standing: Material, lying: Material) {
    this.meshes = [
      { shape: quad(0), material: standing },
      { shape: quad(-1), material: lying },
    ].map(({ shape, material }) => {
      const mesh = new Mesh(new InstancedBufferGeometry().copy(shape as InstancedBufferGeometry), material);
      mesh.frustumCulled = false;
      return mesh;
    });
    this.attach();
    scene.add(...this.meshes);
  }

  /** `write` mengisi `place` dan `look` untuk pohon di chunk ini. */
  put(key: string, count: number, write: (place: Float32Array, look: Float32Array) => void): void {
    this.drop(key);
    if (count === 0) return;
    const slot = this.reserve(count);
    this.slots.set(key, slot);
    const [from, to] = [slot.start * FLOATS, (slot.start + count) * FLOATS];
    write(this.arrayOf(this.place).subarray(from, to), this.arrayOf(this.look).subarray(from, to));
    this.send(slot, [this.place, this.look]);
  }

  /** Pohon berskala nol tidak tergambar, jadi tempatnya cukup dikosongkan. */
  drop(key: string): void {
    const slot = this.slots.get(key);
    if (!slot) return;
    this.slots.delete(key);
    this.arrayOf(this.place).fill(0, slot.start * FLOATS, (slot.start + slot.count) * FLOATS);
    this.send(slot, [this.place]);
    this.empty.push(slot);
  }

  set shaded(on: boolean) {
    this.meshes[1]!.visible = on && this.end > 0;
  }

  private arrayOf(attribute: InstancedBufferAttribute): Float32Array {
    return attribute.array as Float32Array;
  }

  private reserve(count: number): Slot {
    const found = this.empty.findIndex((slot) => slot.count >= count);
    if (found >= 0) {
      const slot = this.empty[found]!;
      const rest = { start: slot.start + count, count: slot.count - count };
      if (rest.count > 0) this.empty[found] = rest;
      else this.empty.splice(found, 1);
      return { start: slot.start, count };
    }
    const slot = { start: this.end, count };
    this.end += count;
    if (this.end > this.place.count) this.grow();
    for (const { geometry } of this.meshes) geometry.instanceCount = this.end;
    this.meshes[0]!.visible = true;
    return slot;
  }

  private send({ start, count }: Slot, attributes: readonly InstancedBufferAttribute[]): void {
    for (const attribute of attributes) {
      attribute.addUpdateRange(start * FLOATS, count * FLOATS);
      attribute.needsUpdate = true;
    }
  }

  private grow(): void {
    const [place, look] = [this.arrayOf(this.place), this.arrayOf(this.look)];
    this.place = attributeOf(this.end * 2);
    this.look = attributeOf(this.end * 2);
    this.arrayOf(this.place).set(place);
    this.arrayOf(this.look).set(look);
    this.attach();
  }

  private attach(): void {
    for (const mesh of this.meshes) {
      // Buffer lama di GPU dilepas bersama geometri lamanya.
      const old = mesh.geometry;
      mesh.geometry = old.clone().setAttribute('place', this.place).setAttribute('look', this.look);
      mesh.geometry.instanceCount = this.end;
      mesh.visible = this.end > 0;
      old.dispose();
    }
  }
}
