import type { Material, Scene, Vector3 } from 'three';
import type { Solid, SolidGrid } from '../../sim/solidProps';
import { isSolidKind, type SolidKind } from '../../sim/solidRules';
import type { DecodedProps } from '../../world/decodeChunk';
import { chunkCenter } from '../../world/mapFormat';
import type { BakedModel } from '../../world/modelLoader';
import { isTreeKind } from '../../world/treeKinds';
import type { TreeField } from '../trees/treeField';
import { bakedShape } from './bakedShape';
import { gapToChunk } from './chunkMesh';
import { solidMatrix } from './knockPose';
import { createGlowShape, createLampGlow, isLampKind } from './lampGlow';
import { type Layer, PropLayers } from './propLayers';
import { createPropMaterial, type PropUniforms } from './propMaterial';
import { buildPropShape } from './propShapes';
import type { ReadyChunk } from './readyChunk';

/** Jarak gambar terhadap `propsM`. Pot dan pagar gang sangat banyak, dan di gang sempit yang jauh tertutup. */
const REACH: Readonly<Record<string, number>> = {
  utilityPole: 2,
  'streetLamp/4': 2,
  'planter/5': 0.5,
  'planter/6': 0.5,
  'planter/7': 0.5,
  'planter/8': 0.5,
  'fence/3': 0.6,
  'fence/4': 0.6,
  'fence/5': 0.6,
  flowerStall: 0.62,
};
/** Terlihat dari jauh, jadi digambar sampai batas kabut. */
const TALL: ReadonlySet<string> = new Set([
  'streetLamp/0',
  'streetLamp/1',
  'streetLamp/2',
  'streetLamp/3',
  'flag/0',
  'flag/1',
  'flag/2',
]);

/** Daftar yang disusun ulang per frame saat kamera bergeser. Sisanya menyusul di frame berikutnya. */
const RESORTS_PER_FRAME = 8;

/** Pohon, tiang, dan benda jalan dari data peta. Yang terlihat selalu bisa ditabrak. */
export class PropField {
  readonly solid: Material;
  /** Titik tengah tiap chunk yang dimuat, dan jarak mata ke tepinya. */
  private readonly centers = new Map<string, readonly [x: number, y: number]>();
  private readonly gaps = new Map<string, number>();
  private readonly glow: Material;
  /** `null` untuk tiang papan, yang digambar bersama papannya di mesh chunk. */
  private readonly kinds = new Map<string, PropLayers | null>();
  private readonly scene: Scene;
  private readonly solids: SolidGrid;
  private readonly trees: TreeField;
  private readonly models: ReadonlyMap<string, BakedModel>;

  constructor(
    scene: Scene,
    uniforms: PropUniforms,
    solids: SolidGrid,
    trees: TreeField,
    models: ReadonlyMap<string, BakedModel>,
  ) {
    this.models = models;
    this.trees = trees;
    this.scene = scene;
    this.solids = solids;
    this.solid = createPropMaterial(uniforms);
    this.glow = createLampGlow(uniforms);
  }

  add(key: string, chunk: ReadyChunk): void {
    this.centers.set(key, [chunkCenter(chunk.cx), chunkCenter(chunk.cy)]);
    for (const part of chunk.props) {
      if (!isSolidKind(part.kind)) continue;
      const solids = this.solidsOf(key, part.kind, part, chunk);
      this.solids.add(key, solids);
      if (isTreeKind(part.kind)) this.trees.add(key, part.kind, part.form, solids);
      else {
        const layers = this.layersOf(part.kind, part.form);
        layers?.set(
          key,
          solids.map((solid) => solidMatrix(solid, layers.hull).clone()),
        );
      }
    }
  }

  remove(key: string): void {
    for (const layers of this.kinds.values()) layers?.delete(key);
    this.centers.delete(key);
    this.gaps.delete(key);
    this.solids.remove(key);
    this.trees.remove(key);
  }

  move(solid: Solid): void {
    const layers = this.kinds.get(`${solid.kind}/${solid.form}`);
    layers?.move(solid.key, solid.index, solidMatrix(solid, layers.hull));
  }

  /** Dipanggil tiap frame. Chunk yang lebih jauh dari `farM` dilewati. */
  update(lampsOn: boolean, eye: Vector3, farM: number, propsM: number): void {
    for (const [key, [x, y]] of this.centers) this.gaps.set(key, gapToChunk(eye, x, -y));
    this.glow.visible = lampsOn;
    let resorted = 0;
    for (const [key, layers] of this.kinds) {
      if (!layers) continue;
      const share = REACH[key] ?? REACH[key.split('/')[0]!] ?? 1;
      if (layers.isLate(eye)) resorted++;
      layers.flush(this.gaps, eye, TALL.has(key) ? farM : propsM * share, resorted > RESORTS_PER_FRAME);
    }
  }

  private solidsOf(
    key: string,
    kind: SolidKind,
    { form, instances }: DecodedProps,
    chunk: ReadyChunk,
  ): Solid[] {
    const solids: Solid[] = [];
    for (let i = 0; i < instances.length; i += 4) {
      const x = instances[i]! + chunkCenter(chunk.cx);
      const y = instances[i + 1]! + chunkCenter(chunk.cy);
      const [yaw, scale] = [instances[i + 2]!, instances[i + 3]!];
      solids.push({ key, index: solids.length, kind, form, x, y, yaw, scale, knock: null, bend: null });
    }
    return solids;
  }

  private layersOf(kind: SolidKind, form: number): PropLayers | null {
    const found = this.kinds.get(`${kind}/${form}`);
    if (found !== undefined) return found;
    const model = this.models.get(`${kind}/${form}`);
    const shape = model ? bakedShape(model) : buildPropShape(kind, form);
    const layers: Layer[] = shape ? [{ geometry: shape, material: this.solid }] : [];
    if (shape && isLampKind(kind))
      layers.push({ geometry: createGlowShape(kind, shape), material: this.glow });
    const made = shape && new PropLayers(this.scene, layers, !TALL.has(`${kind}/${form}`));
    this.kinds.set(`${kind}/${form}`, made);
    return made;
  }
}
